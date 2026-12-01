-- Attributing a sale and changing stock are one database transaction.
-- Historical rows remain attached to the branch membership even after it is deactivated.

drop policy if exists "admin read sales" on public.sales;
create policy "admin or owner can read sale" on public.sales
for select to authenticated using (
  public.has_branch_role(branch_id, array['admin']::public.app_role[])
  or exists (
    select 1 from public.sale_items si
    where si.sale_id = sales.id and si.branch_id = sales.branch_id
      and si.barber_user_id = (select auth.uid())
      and public.has_branch_role(sales.branch_id, array['barber']::public.app_role[])
  )
);

-- Barbers are deactivated by updating is_active. The app role cannot physically delete memberships.
revoke delete on table public.branch_memberships from authenticated;

create or replace function public.record_sale(
  p_branch_id uuid,
  p_customer_name text,
  p_discount numeric,
  p_payment_method text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role public.app_role;
  v_sale_id uuid := gen_random_uuid();
  v_item jsonb;
  v_barber_id uuid;
  v_service public.services%rowtype;
  v_product public.products%rowtype;
  v_name text;
  v_price numeric(12,2);
  v_quantity numeric(12,3);
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_line_id uuid;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión para registrar una venta'; end if;
  select bm.role into v_role from public.branch_memberships bm
    where bm.branch_id = p_branch_id and bm.user_id = v_user_id and bm.is_active;
  if v_role is null then raise exception 'No tienes acceso activo a esta sucursal'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un servicio o producto';
  end if;
  if p_payment_method not in ('cash','card','transfer','other') then raise exception 'Método de pago inválido'; end if;

  -- Resolve authoritative prices from the active branch catalog and lock stock rows.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::numeric;
    if v_quantity <= 0 then raise exception 'La cantidad debe ser mayor a cero'; end if;
    if v_role = 'barber' then
      v_barber_id := v_user_id;
      if nullif(v_item->>'barber_user_id','') is not null and (v_item->>'barber_user_id')::uuid <> v_user_id then
        raise exception 'Solo puedes atribuir la venta a tu usuario';
      end if;
    else
      v_barber_id := nullif(v_item->>'barber_user_id','')::uuid;
    end if;
    if v_barber_id is not null and not exists (
      select 1 from public.branch_memberships bm
      where bm.branch_id=p_branch_id and bm.user_id=v_barber_id and bm.role='barber' and bm.is_active
    ) then raise exception 'El barbero elegido no está activo en esta sucursal'; end if;

    if v_item->>'item_type' = 'service' then
      if v_barber_id is null then raise exception 'Asigna cada servicio al barbero que lo realizó'; end if;
      select * into v_service from public.services
        where id=(v_item->>'service_id')::uuid and branch_id=p_branch_id and is_active;
      if not found then raise exception 'El servicio ya no está disponible'; end if;
      v_name := v_service.name; v_price := v_service.price;
    elsif v_item->>'item_type' = 'product' then
      select * into v_product from public.products
        where id=(v_item->>'product_id')::uuid and branch_id=p_branch_id and is_active for update;
      if not found then raise exception 'El producto ya no está disponible'; end if;
      if v_product.stock_on_hand < v_quantity then raise exception 'Existencias insuficientes para %', v_product.name; end if;
      v_name := v_product.name; v_price := v_product.sale_price;
    else raise exception 'Tipo de artículo inválido'; end if;
    v_subtotal := v_subtotal + round(v_quantity * v_price, 2);
  end loop;

  if coalesce(p_discount,0) < 0 or coalesce(p_discount,0) > v_subtotal then raise exception 'Descuento inválido'; end if;
  v_total := v_subtotal - coalesce(p_discount,0);
  if v_total <= 0 then raise exception 'El total de la venta debe ser mayor a cero'; end if;
  insert into public.sales(id,branch_id,customer_name,subtotal,discount,total_amount,created_by)
    values(v_sale_id,p_branch_id,nullif(trim(p_customer_name),''),v_subtotal,coalesce(p_discount,0),v_total,v_user_id);

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::numeric;
    v_barber_id := case when v_role='barber' then v_user_id else nullif(v_item->>'barber_user_id','')::uuid end;
    if v_item->>'item_type' = 'service' then
      select * into v_service from public.services where id=(v_item->>'service_id')::uuid and branch_id=p_branch_id;
      insert into public.sale_items(branch_id,sale_id,item_type,service_id,barber_user_id,item_name,quantity,unit_price,commission_percent)
        values(p_branch_id,v_sale_id,'service',v_service.id,v_barber_id,v_service.name,v_quantity,v_service.price,
          coalesce((select bm.commission_percent from public.branch_memberships bm where bm.branch_id=p_branch_id and bm.user_id=v_barber_id),0))
        returning id into v_line_id;
    else
      select * into v_product from public.products where id=(v_item->>'product_id')::uuid and branch_id=p_branch_id;
      insert into public.sale_items(branch_id,sale_id,item_type,product_id,barber_user_id,item_name,quantity,unit_price)
        values(p_branch_id,v_sale_id,'product',v_product.id,v_barber_id,v_product.name,v_quantity,v_product.sale_price)
        returning id into v_line_id;
      insert into public.inventory_movements(branch_id,product_id,quantity_delta,movement_type,sale_item_id,created_by)
        values(p_branch_id,v_product.id,-v_quantity,'sale',v_line_id,v_user_id);
    end if;
  end loop;

  insert into public.sale_payments(branch_id,sale_id,method,amount)
    values(p_branch_id,v_sale_id,p_payment_method,v_total);
  return v_sale_id;
end;
$$;

revoke all on function public.record_sale(uuid,text,numeric,text,jsonb) from public, anon;
grant execute on function public.record_sale(uuid,text,numeric,text,jsonb) to authenticated;

create or replace function public.create_product(
  p_branch_id uuid,p_name text,p_sku text,p_cost_price numeric,p_sale_price numeric,p_reorder_level numeric,p_initial_stock numeric
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_product_id uuid := gen_random_uuid();
begin
  if not public.has_branch_role(p_branch_id,array['admin']::public.app_role[]) then raise exception 'Solo administración puede crear productos'; end if;
  if nullif(trim(p_name),'') is null or p_cost_price<0 or p_sale_price<0 or p_reorder_level<0 or p_initial_stock<0 then raise exception 'Datos de producto inválidos'; end if;
  insert into public.products(id,branch_id,name,sku,cost_price,sale_price,reorder_level,stock_on_hand)
    values(v_product_id,p_branch_id,trim(p_name),nullif(trim(p_sku),''),p_cost_price,p_sale_price,p_reorder_level,0);
  if p_initial_stock>0 then
    insert into public.inventory_movements(branch_id,product_id,quantity_delta,movement_type,reason)
      values(p_branch_id,v_product_id,p_initial_stock,'adjustment','Existencia inicial');
  end if;
  return v_product_id;
end $$;

create or replace function public.adjust_inventory(p_branch_id uuid,p_product_id uuid,p_delta numeric,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.has_branch_role(p_branch_id,array['admin']::public.app_role[]) then raise exception 'Solo administración puede ajustar inventario'; end if;
  if p_delta=0 or nullif(trim(p_reason),'') is null then raise exception 'Indica una cantidad distinta de cero y el motivo'; end if;
  insert into public.inventory_movements(branch_id,product_id,quantity_delta,movement_type,reason)
    values(p_branch_id,p_product_id,p_delta,'adjustment',trim(p_reason));
end $$;
revoke all on function public.create_product(uuid,text,text,numeric,numeric,numeric,numeric) from public,anon;
revoke all on function public.adjust_inventory(uuid,uuid,numeric,text) from public,anon;
grant execute on function public.create_product(uuid,text,text,numeric,numeric,numeric,numeric) to authenticated;
grant execute on function public.adjust_inventory(uuid,uuid,numeric,text) to authenticated;
