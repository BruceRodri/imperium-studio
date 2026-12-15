drop function if exists public.record_rent_payment(uuid, uuid, numeric, text);

create function public.record_rent_payment(
  p_branch_id uuid,
  p_charge_id uuid,
  p_amount numeric,
  p_method text,
  p_paid_at timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due numeric(12,2);
  v_paid numeric(12,2);
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar cobros de arriendo';
  end if;
  if p_amount is null or p_amount <= 0
    or p_method is null or p_method not in ('cash','transfer')
    or p_paid_at is null then
    raise exception 'Pago inválido';
  end if;

  select amount into v_due
    from public.rent_charges
    where id = p_charge_id and branch_id = p_branch_id and status <> 'voided'
    for update;
  if not found then
    raise exception 'El cobro no existe o no pertenece a esta sucursal';
  end if;

  select coalesce(sum(amount), 0) into v_paid
    from public.rent_payments
    where branch_id = p_branch_id and charge_id = p_charge_id;
  if p_amount > v_due - v_paid then
    raise exception 'El pago supera el saldo pendiente';
  end if;

  insert into public.rent_payments(branch_id, charge_id, amount, method, paid_at)
    values (p_branch_id, p_charge_id, p_amount, p_method, p_paid_at);

  select coalesce(sum(amount), 0) into v_paid
    from public.rent_payments
    where branch_id = p_branch_id and charge_id = p_charge_id;
  update public.rent_charges
    set status = case when v_paid >= v_due then 'paid' else 'pending' end
    where id = p_charge_id and branch_id = p_branch_id;
end;
$$;

revoke all on function public.record_rent_payment(uuid, uuid, numeric, text, timestamptz) from public, anon;
grant execute on function public.record_rent_payment(uuid, uuid, numeric, text, timestamptz) to authenticated;
