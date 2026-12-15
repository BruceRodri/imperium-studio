-- Barber product sales are requests for admin review; only administration
-- records the final sale and inventory movement.
create table if not exists public.product_sale_requests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  barber_user_id uuid not null references auth.users(id) on delete restrict,
  customer_name text,
  payment_method text not null check (payment_method in ('cash', 'transfer')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  status text not null default 'pending' check (status in ('pending', 'registered', 'rejected')),
  registered_sale_id uuid references public.sales(id) on delete restrict,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (branch_id, barber_user_id) references public.branch_memberships(branch_id, user_id)
);
create index if not exists product_sale_requests_branch_pending_idx
  on public.product_sale_requests(branch_id, created_at desc) where status = 'pending';
alter table public.product_sale_requests enable row level security;
create policy "admin or requesting barber read product sale requests"
  on public.product_sale_requests for select to authenticated
  using (
    public.has_branch_role(branch_id, array['admin']::public.app_role[])
    or (barber_user_id = (select auth.uid()) and public.has_branch_role(branch_id, array['barber']::public.app_role[]))
  );
grant select on public.product_sale_requests to authenticated;

create or replace function public.record_barber_sales_and_request(
  p_branch_id uuid,
  p_customer_name text,
  p_payment_method text,
  p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_item jsonb;
  v_service_items jsonb := '[]'::jsonb;
  v_product_items jsonb := '[]'::jsonb;
  v_product public.products%rowtype;
  v_sale_id uuid;
  v_request_id uuid;
begin
  if v_user_id is null or not public.has_branch_role(p_branch_id, array['barber']::public.app_role[]) then
    raise exception 'Solo un barbero activo puede enviar sus servicios y ventas de producto';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un servicio o producto';
  end if;
  if p_payment_method not in ('cash', 'transfer') then raise exception 'Método de pago inválido'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce((v_item->>'quantity')::numeric, 0) <= 0 then raise exception 'La cantidad debe ser mayor a cero'; end if;
    if v_item->>'item_type' = 'service' then
      if not exists (
        select 1 from public.services s
        where s.id = (v_item->>'service_id')::uuid and s.branch_id = p_branch_id and s.is_active
      ) then raise exception 'El servicio ya no está disponible'; end if;
      v_service_items := v_service_items || jsonb_build_array(jsonb_build_object(
        'item_type', 'service', 'service_id', v_item->>'service_id',
        'quantity', (v_item->>'quantity')::numeric, 'barber_user_id', v_user_id
      ));
    elsif v_item->>'item_type' = 'product' then
      select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and branch_id = p_branch_id and is_active;
      if not found then raise exception 'El producto ya no está disponible'; end if;
      v_product_items := v_product_items || jsonb_build_array(jsonb_build_object(
        'product_id', v_product.id, 'product_name', v_product.name,
        'quantity', (v_item->>'quantity')::numeric, 'unit_price', v_product.sale_price
      ));
    else
      raise exception 'Tipo de artículo inválido';
    end if;
  end loop;

  if jsonb_array_length(v_service_items) > 0 then
    v_sale_id := public.record_sale(p_branch_id, p_customer_name, 0, p_payment_method, v_service_items);
  end if;
  if jsonb_array_length(v_product_items) > 0 then
    insert into public.product_sale_requests(branch_id, barber_user_id, customer_name, payment_method, items)
    values (p_branch_id, v_user_id, nullif(trim(coalesce(p_customer_name, '')), ''), p_payment_method, v_product_items)
    returning id into v_request_id;
  end if;
  return jsonb_build_object('sale_id', v_sale_id, 'product_request_id', v_request_id);
end;
$$;
revoke all on function public.record_barber_sales_and_request(uuid,text,text,jsonb) from public, anon;
grant execute on function public.record_barber_sales_and_request(uuid,text,text,jsonb) to authenticated;

create or replace function public.confirm_product_sale_request(p_request_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.product_sale_requests%rowtype;
  v_sale_items jsonb;
  v_sale_id uuid;
begin
  select * into v_request from public.product_sale_requests where id = p_request_id for update;
  if not found then raise exception 'La solicitud de producto no existe'; end if;
  if not public.has_branch_role(v_request.branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar esta venta';
  end if;
  if v_request.status <> 'pending' then raise exception 'Esta solicitud ya fue procesada'; end if;

  select jsonb_agg(jsonb_build_object(
    'item_type', 'product', 'product_id', item->>'product_id',
    'quantity', (item->>'quantity')::numeric, 'barber_user_id', null
  )) into v_sale_items
  from jsonb_array_elements(v_request.items) item;

  v_sale_id := public.record_sale(v_request.branch_id, v_request.customer_name, 0, v_request.payment_method, v_sale_items);
  update public.product_sale_requests
    set status = 'registered', registered_sale_id = v_sale_id,
        processed_by = (select auth.uid()), processed_at = now()
    where id = p_request_id;
  return v_sale_id;
end;
$$;
revoke all on function public.confirm_product_sale_request(uuid) from public, anon;
grant execute on function public.confirm_product_sale_request(uuid) to authenticated;

create or replace function public.reject_product_sale_request(p_request_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_request public.product_sale_requests%rowtype;
begin
  select * into v_request from public.product_sale_requests where id = p_request_id for update;
  if not found then raise exception 'La solicitud de producto no existe'; end if;
  if not public.has_branch_role(v_request.branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede procesar esta solicitud';
  end if;
  if v_request.status <> 'pending' then raise exception 'Esta solicitud ya fue procesada'; end if;
  update public.product_sale_requests set status = 'rejected', processed_by = (select auth.uid()), processed_at = now()
  where id = p_request_id;
end;
$$;
revoke all on function public.reject_product_sale_request(uuid) from public, anon;
grant execute on function public.reject_product_sale_request(uuid) to authenticated;

-- Prevent direct record_sale calls from attributing products to a barber.
create or replace function public.prevent_barber_product_sale()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.item_type = 'product'
    and public.has_branch_role(new.branch_id, array['barber']::public.app_role[])
    and not public.has_branch_role(new.branch_id, array['admin']::public.app_role[]) then
    raise exception 'Envía la venta del producto a administración para que la registre';
  end if;
  return new;
end;
$$;
drop trigger if exists sale_items_prevent_barber_product on public.sale_items;
create trigger sale_items_prevent_barber_product
  before insert on public.sale_items for each row execute function public.prevent_barber_product_sale();

-- The public booking RPC enforces the same opening hours as the admin calendar.
create or replace function public.create_public_appointment(
  p_branch_id uuid,
  p_service_id uuid,
  p_barber_user_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_starts_at timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_timezone text;
  v_local_start timestamp without time zone;
begin
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Escribe tu nombre para reservar';
  end if;
  if trim(coalesce(p_customer_phone,'')) !~ '^0[0-9]{9}$' then
    raise exception 'El teléfono debe tener 10 dígitos y comenzar con 0';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '90 days' then
    raise exception 'Elige una fecha futura dentro de los próximos 90 días';
  end if;
  select b.timezone into v_timezone from public.branches b where b.id = p_branch_id and b.is_active;
  if not found then raise exception 'Este local no está disponible para reservas'; end if;
  v_local_start := p_starts_at at time zone v_timezone;
  if v_local_start::time < time '08:30' or v_local_start::time > time '20:30'
    or extract(minute from v_local_start)::int not in (0,30)
    or extract(second from v_local_start)::int <> 0 then
    raise exception 'Elige un horario entre 8:30 a. m. y 8:30 p. m.';
  end if;
  return public._insert_appointment_with_available_barber(
    p_branch_id, p_service_id, p_barber_user_id, p_customer_name, p_customer_phone, p_starts_at, null
  );
end;
$$;
revoke all on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) from public;
grant execute on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) to anon, authenticated;

-- Publish only the branch-scoped tables consumed by live admin views.
do $$
declare v_table text;
begin
  foreach v_table in array array['sales', 'appointments', 'product_sale_requests'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
