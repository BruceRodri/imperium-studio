-- Keep prior payment history intact while restricting all new sales payments.
alter table public.sale_payments
  drop constraint if exists sale_payments_method_check;

alter table public.sale_payments
  add constraint sale_payments_cash_transfer_check
  check (method in ('cash', 'transfer')) not valid;
