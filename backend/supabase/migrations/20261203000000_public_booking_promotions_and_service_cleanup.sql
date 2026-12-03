-- Public reservations, customer facing promotions, and removal of service durations.
alter table public.services drop column if exists duration_minutes;

update public.branches set name='Mercier Barberi' where name='Sucursal principal';

alter table public.appointments alter column barber_user_id drop not null;
alter table public.appointments alter column created_by drop not null;
alter table public.appointments drop column if exists ends_at;
alter table public.appointments drop constraint if exists appointments_check;

create index if not exists appointments_branch_barber_start_idx
  on public.appointments(branch_id, barber_user_id, starts_at);
create unique index if not exists appointments_one_booking_per_barber_time
  on public.appointments(branch_id, barber_user_id, starts_at)
  where barber_user_id is not null and status not in ('cancelled');

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 100),
  description text not null default '',
  price numeric(12,2),
  is_membership boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (price is null or price >= 0)
);
alter table public.promotions enable row level security;
create policy "admin manage promotions" on public.promotions
  for all to authenticated
  using (public.has_branch_role(branch_id, array['admin']::public.app_role[]))
  with check (public.has_branch_role(branch_id, array['admin']::public.app_role[]));
grant select, insert, update, delete on public.promotions to authenticated;

create or replace function public.get_public_booking_catalog(p_branch_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'branch', jsonb_build_object('id', b.id, 'name', b.name, 'address', b.address, 'phone', b.phone, 'timezone', b.timezone),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'price', s.price) order by s.name) from public.services s where s.branch_id=b.id and s.is_active), '[]'::jsonb),
    'barbers', coalesce((select jsonb_agg(jsonb_build_object('id', bm.user_id, 'name', coalesce(nullif(p.full_name,''),'Barbero')) order by p.full_name) from public.branch_memberships bm left join public.profiles p on p.user_id=bm.user_id where bm.branch_id=b.id and bm.role='barber' and bm.is_active), '[]'::jsonb),
    'promotions', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'title', pr.title, 'description', pr.description, 'price', pr.price, 'is_membership', pr.is_membership) order by pr.created_at desc) from public.promotions pr where pr.branch_id=b.id and pr.is_active), '[]'::jsonb)
  ) from public.branches b where b.id=p_branch_id and b.is_active;
$$;
revoke all on function public.get_public_booking_catalog(uuid) from public;
grant execute on function public.get_public_booking_catalog(uuid) to anon, authenticated;

create or replace function public.create_public_appointment(
  p_branch_id uuid, p_service_id uuid, p_barber_user_id uuid,
  p_customer_name text, p_customer_phone text, p_starts_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_timezone text;
begin
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Escribe tu nombre para reservar';
  end if;
  if length(trim(coalesce(p_customer_phone,''))) < 7 or length(trim(coalesce(p_customer_phone,''))) > 30 then
    raise exception 'Escribe un teléfono válido';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '90 days' then
    raise exception 'Elige una fecha futura dentro de los próximos 90 días';
  end if;
  select timezone into v_timezone from public.branches where id=p_branch_id and is_active;
  if not found then
    raise exception 'Este local no está disponible para reservas';
  end if;
  if extract(minute from p_starts_at at time zone v_timezone)::int not in (0,30)
     or extract(second from p_starts_at at time zone v_timezone)::int <> 0 then
    raise exception 'Elige una hora en punto o a la media hora';
  end if;
  if not exists (select 1 from public.services where id=p_service_id and branch_id=p_branch_id and is_active) then
    raise exception 'El servicio ya no está disponible';
  end if;
  if p_barber_user_id is not null and not exists (
    select 1 from public.branch_memberships where branch_id=p_branch_id and user_id=p_barber_user_id and role='barber' and is_active
  ) then raise exception 'El barbero seleccionado no está disponible'; end if;
  insert into public.appointments(branch_id,barber_user_id,service_id,customer_name,customer_phone,starts_at,status,created_by)
  values(p_branch_id,p_barber_user_id,p_service_id,trim(p_customer_name),trim(p_customer_phone),p_starts_at,'booked',null)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'Ese horario acaba de ocuparse. Elige otro horario';
end;
$$;
revoke all on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) from public;
grant execute on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) to anon, authenticated;

create policy "barber read assigned appointments" on public.appointments
  for select to authenticated using (barber_user_id=(select auth.uid()) and public.has_branch_role(branch_id,array['barber']::public.app_role[]));

create or replace function public.update_appointment_status(
  p_appointment_id uuid, p_status public.appointment_status
) returns void language plpgsql security definer set search_path = '' as $$
declare v_appointment public.appointments%rowtype; v_user_id uuid := (select auth.uid()); v_is_admin boolean;
begin
  select * into v_appointment from public.appointments where id=p_appointment_id for update;
  if not found then raise exception 'La cita no existe'; end if;
  v_is_admin := public.has_branch_role(v_appointment.branch_id,array['admin']::public.app_role[]);
  if not v_is_admin and (not public.has_branch_role(v_appointment.branch_id,array['barber']::public.app_role[]) or v_appointment.barber_user_id <> v_user_id) then
    raise exception 'No tienes permiso para modificar esta cita';
  end if;
  if p_status='no_show' and v_appointment.starts_at > now() then raise exception 'La cita todavía no ha comenzado'; end if;
  if v_appointment.status not in ('booked','confirmed') then raise exception 'Esta cita ya no se puede modificar'; end if;
  if p_status='confirmed' and v_appointment.status <> 'booked' then raise exception 'Solo puedes confirmar citas por confirmar'; end if;
  if p_status='completed' and (v_appointment.status <> 'confirmed' or v_appointment.starts_at > now()) then raise exception 'Confirma la llegada y espera el horario de la cita'; end if;
  update public.appointments set status=p_status where id=p_appointment_id;
end;
$$;
revoke all on function public.update_appointment_status(uuid,public.appointment_status) from public, anon;
grant execute on function public.update_appointment_status(uuid,public.appointment_status) to authenticated;
