-- Allow staff to browse the app while requiring an open cash session for
-- financial records. The branch lock keeps these writes serialized with close.
create or replace function public.require_open_cash_for_financial_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.branch_id::text, 0));

  select branch.timezone into v_timezone
  from public.branches as branch
  where branch.id = new.branch_id and branch.is_active;

  if v_timezone is null or not exists (
    select 1
    from public.cash_sessions as session
    where session.branch_id = new.branch_id
      and session.closed_at is null
      and (session.opened_at at time zone v_timezone)::date = (clock_timestamp() at time zone v_timezone)::date
  ) then
    raise exception using message = 'CASH_SESSION_REQUIRED';
  end if;

  return new;
end;
$$;

drop trigger if exists sales_require_open_cash on public.sales;
create trigger sales_require_open_cash
before insert on public.sales
for each row execute function public.require_open_cash_for_financial_record();

drop trigger if exists expenses_require_open_cash on public.expenses;
create trigger expenses_require_open_cash
before insert on public.expenses
for each row execute function public.require_open_cash_for_financial_record();

revoke all on function public.require_open_cash_for_financial_record() from public, anon, authenticated;
