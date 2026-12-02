-- Prevent concurrent rent tenants and require payment method for every rent payment.
create unique index if not exists tenants_one_active_per_space
  on public.tenants(branch_id, space_id) where is_active;

alter table public.rent_payments alter column method set not null;

create or replace function public.close_cash_session(
  p_branch_id uuid,
  p_session_id uuid,
  p_counted numeric,
  p_notes text default null
) returns table(expected_cash numeric, difference numeric, closed_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.cash_sessions%rowtype;
  v_close_time timestamptz;
  v_cash_sales numeric(12,2);
  v_cash_expenses numeric(12,2);
  v_expected numeric(12,2);
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede cerrar caja';
  end if;
  if p_counted is null or p_counted < 0 then raise exception 'El efectivo contado no es válido'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_branch_id::text, 0));
  select * into v_session from public.cash_sessions
    where id=p_session_id and branch_id=p_branch_id and closed_at is null for update;
  if not found then raise exception 'La caja ya está cerrada o no pertenece a esta sucursal'; end if;
  v_close_time := clock_timestamp();

  select coalesce(sum(payment.amount),0) into v_cash_sales
    from public.sale_payments payment
    join public.sales sale on sale.id=payment.sale_id and sale.branch_id=payment.branch_id
    where payment.branch_id=p_branch_id and payment.method='cash' and sale.status='completed'
      and payment.created_at >= v_session.opened_at and payment.created_at <= v_close_time;
  select coalesce(sum(expense.amount),0) into v_cash_expenses
    from public.expenses expense
    where expense.branch_id=p_branch_id and expense.payment_method='cash'
      and expense.spent_at >= v_session.opened_at and expense.spent_at <= v_close_time;

  v_expected := v_session.opening_amount + v_cash_sales - v_cash_expenses;
  update public.cash_sessions set closed_at=v_close_time, closed_by=(select auth.uid()),
    closing_amount=p_counted, notes=nullif(trim(p_notes),'')
    where id=p_session_id and branch_id=p_branch_id;
  return query select v_expected, p_counted-v_expected, v_close_time;
end;
$$;
revoke all on function public.close_cash_session(uuid,uuid,numeric,text) from public, anon;
grant execute on function public.close_cash_session(uuid,uuid,numeric,text) to authenticated;

create or replace function public.record_rent_payment(
  p_branch_id uuid, p_charge_id uuid, p_amount numeric, p_method text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_due numeric(12,2); v_paid numeric(12,2);
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar cobros de arriendo';
  end if;
  if p_amount is null or p_amount <= 0 or p_method is null or p_method not in ('cash','transfer') then
    raise exception 'Pago inválido';
  end if;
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

-- Serialize sales and expense writes with cash closure to make the close instant authoritative.
create or replace function public.lock_financial_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.branch_id::text, 0));
  return new;
end;
$$;

drop trigger if exists sale_payment_financial_lock on public.sale_payments;
create trigger sale_payment_financial_lock before insert on public.sale_payments
  for each row execute function public.lock_financial_branch();
drop trigger if exists expense_financial_lock on public.expenses;
create trigger expense_financial_lock before insert on public.expenses
  for each row execute function public.lock_financial_branch();
