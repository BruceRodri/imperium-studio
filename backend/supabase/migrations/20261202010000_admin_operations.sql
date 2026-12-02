-- Keep cash sessions unique per branch and enforce tenant boundaries on linked rows.
create unique index if not exists cash_sessions_one_open_per_branch
  on public.cash_sessions(branch_id) where closed_at is null;

alter table public.rent_charges
  add constraint rent_charges_branch_id_id_key unique (branch_id, id);

alter table public.rent_payments
  drop constraint if exists rent_payments_charge_id_fkey;
alter table public.rent_payments
  add constraint rent_payments_charge_branch_fkey
  foreign key (branch_id, charge_id) references public.rent_charges(branch_id, id) on delete restrict;

alter table public.purchases
  add constraint purchases_branch_id_id_key unique (branch_id, id);
alter table public.suppliers
  add constraint suppliers_branch_id_id_key unique (branch_id, id);
alter table public.purchases
  drop constraint if exists purchases_supplier_id_fkey;
alter table public.purchases
  add constraint purchases_supplier_branch_fkey
  foreign key (branch_id, supplier_id) references public.suppliers(branch_id, id) on delete restrict;

create policy "admin update branch settings" on public.branches
  for update to authenticated
  using (public.has_branch_role(id, array['admin']::public.app_role[]))
  with check (public.has_branch_role(id, array['admin']::public.app_role[]));
grant update on public.branches to authenticated;

create or replace function public.record_rent_payment(
  p_branch_id uuid, p_charge_id uuid, p_amount numeric, p_method text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_due numeric(12,2); v_paid numeric(12,2);
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar cobros de arriendo';
  end if;
  if p_amount <= 0 or p_method not in ('cash','transfer') then raise exception 'Pago inválido'; end if;
  select amount into v_due from public.rent_charges
    where id=p_charge_id and branch_id=p_branch_id and status <> 'voided' for update;
  if not found then raise exception 'El cobro no existe o no pertenece a esta sucursal'; end if;
  select coalesce(sum(amount),0) into v_paid from public.rent_payments
    where branch_id=p_branch_id and charge_id=p_charge_id;
  if p_amount > v_due - v_paid then raise exception 'El pago supera el saldo pendiente'; end if;
  insert into public.rent_payments(branch_id,charge_id,amount,method)
    values(p_branch_id,p_charge_id,p_amount,p_method);
  select coalesce(sum(amount),0) into v_paid from public.rent_payments
    where branch_id=p_branch_id and charge_id=p_charge_id;
  update public.rent_charges set status=case when v_paid >= v_due then 'paid' else 'pending' end
    where id=p_charge_id and branch_id=p_branch_id;
end;
$$;
revoke all on function public.record_rent_payment(uuid,uuid,numeric,text) from public, anon;
grant execute on function public.record_rent_payment(uuid,uuid,numeric,text) to authenticated;
