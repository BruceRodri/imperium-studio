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
  select cs.* into v_session from public.cash_sessions as cs
    where cs.id=p_session_id and cs.branch_id=p_branch_id and cs.closed_at is null for update;
  if not found then raise exception 'La caja ya está cerrada o no pertenece a esta sucursal'; end if;
  v_close_time := clock_timestamp();

  select coalesce(sum(payment.amount),0) into v_cash_sales
    from public.sale_payments as payment
    join public.sales as sale on sale.id=payment.sale_id and sale.branch_id=payment.branch_id
    where payment.branch_id=p_branch_id and payment.method='cash' and sale.status='completed'
      and payment.created_at >= v_session.opened_at and payment.created_at <= v_close_time;
  select coalesce(sum(expense.amount),0) into v_cash_expenses
    from public.expenses as expense
    where expense.branch_id=p_branch_id and expense.payment_method='cash'
      and expense.spent_at >= v_session.opened_at and expense.spent_at <= v_close_time;

  v_expected := v_session.opening_amount + v_cash_sales - v_cash_expenses;
  update public.cash_sessions as cs set closed_at=v_close_time, closed_by=(select auth.uid()),
    closing_amount=p_counted, notes=nullif(trim(p_notes),'')
    where cs.id=p_session_id and cs.branch_id=p_branch_id;
  return query select v_expected, p_counted-v_expected, v_close_time;
end;
$$;

revoke all on function public.close_cash_session(uuid,uuid,numeric,text) from public, anon;
grant execute on function public.close_cash_session(uuid,uuid,numeric,text) to authenticated;
