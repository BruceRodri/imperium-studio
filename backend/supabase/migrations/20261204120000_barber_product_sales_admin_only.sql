-- Product sales are entered in the app by administration only. Barbers handle
-- the physical sale and tell the admin in person, without creating a request.
revoke all on function public.record_barber_sales_and_request(uuid,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.confirm_product_sale_request(uuid) from public, anon, authenticated;
revoke all on function public.reject_product_sale_request(uuid) from public, anon, authenticated;
drop function if exists public.record_barber_sales_and_request(uuid,text,text,jsonb);
drop function if exists public.confirm_product_sale_request(uuid);
drop function if exists public.reject_product_sale_request(uuid);
drop table if exists public.product_sale_requests;

-- Keep the guard so an API caller cannot create product sales as a barber.
-- Administration can still register the product sale manually through record_sale.
notify pgrst, 'reload schema';
