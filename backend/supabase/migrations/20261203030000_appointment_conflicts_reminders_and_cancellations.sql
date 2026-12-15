-- Restore service duration as a first-class scheduling input.
alter table public.services
  add column if not exists duration_minutes integer not null default 30;

alter table public.services drop constraint if exists services_duration_minutes_check;
alter table public.services
  add constraint services_duration_minutes_check check (duration_minutes between 15 and 360);

-- Store the full appointment interval so overlapping services can be rejected,
-- including concurrent requests from the public booking page.
alter table public.appointments add column if not exists ends_at timestamptz;
update public.appointments a
set ends_at = a.starts_at + make_interval(mins => coalesce(s.duration_minutes, 30))
from public.services s
where s.id = a.service_id and a.ends_at is null;
update public.appointments
set ends_at = starts_at + interval '30 minutes'
where ends_at is null;
alter table public.appointments alter column ends_at set not null;
alter table public.appointments drop constraint if exists appointments_valid_interval;
alter table public.appointments
  add constraint appointments_valid_interval check (ends_at > starts_at);

alter table public.appointments
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id) on delete set null,
  add column if not exists cancellation_reason text;

drop index if exists public.appointments_one_booking_per_barber_time;

create extension if not exists btree_gist with schema extensions;
set search_path to public, extensions;

alter table public.appointments
  drop constraint if exists appointments_no_barber_overlap;
alter table public.appointments
  add constraint appointments_no_barber_overlap
  exclude using gist (
    branch_id with =,
    barber_user_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (barber_user_id is not null and status <> 'cancelled');

create index if not exists appointments_cancellation_followup_idx
  on public.appointments(branch_id, cancelled_at desc)
  where status = 'cancelled';

create or replace function public.set_appointment_end_time()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_duration integer;
begin
  select s.duration_minutes into v_duration
  from public.services s
  where s.id = new.service_id and s.branch_id = new.branch_id;

  if not found then
    raise exception 'El servicio no está disponible en esta sucursal';
  end if;

  if new.status <> 'cancelled' and new.barber_user_id is null then
    raise exception 'Asigna un barbero antes de guardar la cita';
  end if;

  new.ends_at := new.starts_at + make_interval(mins => v_duration);
  return new;
end;
$$;

drop trigger if exists appointments_set_end_time on public.appointments;
create trigger appointments_set_end_time
before insert or update of branch_id, service_id, starts_at, barber_user_id, status
on public.appointments
for each row execute function public.set_appointment_end_time();

create or replace function public.sync_service_appointment_durations()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.duration_minutes is distinct from old.duration_minutes then
    update public.appointments a
    set ends_at = a.starts_at + make_interval(mins => new.duration_minutes)
    where a.service_id = new.id
      and a.ends_at is distinct from a.starts_at + make_interval(mins => new.duration_minutes);
  end if;
  return new;
end;
$$;

drop trigger if exists services_sync_appointment_durations on public.services;
create trigger services_sync_appointment_durations
after update of duration_minutes on public.services
for each row execute function public.sync_service_appointment_durations();

-- Keep public catalog output in sync with service durations.
create or replace function public.get_public_booking_catalog(p_branch_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'branch', jsonb_build_object('id', b.id, 'name', b.name, 'address', b.address, 'phone', b.phone, 'timezone', b.timezone),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'price', s.price, 'duration_minutes', s.duration_minutes) order by s.name)
      from public.services s where s.branch_id = b.id and s.is_active
    ), '[]'::jsonb),
    'barbers', coalesce((
      select jsonb_agg(jsonb_build_object('id', bm.user_id, 'name', coalesce(nullif(p.full_name,''),'Barbero')) order by p.full_name)
      from public.branch_memberships bm left join public.profiles p on p.user_id = bm.user_id
      where bm.branch_id = b.id and bm.role = 'barber' and bm.is_active
    ), '[]'::jsonb),
    'promotions', coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'title', pr.title, 'description', pr.description, 'price', pr.price, 'is_membership', pr.is_membership) order by pr.created_at desc)
      from public.promotions pr where pr.branch_id = b.id and pr.is_active
    ), '[]'::jsonb)
  )
  from public.branches b
  where b.id = p_branch_id and b.is_active;
$$;
revoke all on function public.get_public_booking_catalog(uuid) from public;
grant execute on function public.get_public_booking_catalog(uuid) to anon, authenticated;

-- Internal insert attempts each active barber when the customer chose
-- "Cualquiera disponible". The exclusion constraint serializes races safely.
create or replace function public._insert_appointment_with_available_barber(
  p_branch_id uuid,
  p_service_id uuid,
  p_barber_user_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_starts_at timestamptz,
  p_created_by uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidate uuid;
  v_appointment_id uuid;
begin
  if not exists (
    select 1 from public.services s
    where s.id = p_service_id and s.branch_id = p_branch_id and s.is_active
  ) then
    raise exception 'El servicio ya no está disponible';
  end if;

  if p_barber_user_id is not null then
    if not exists (
      select 1 from public.branch_memberships bm
      where bm.branch_id = p_branch_id and bm.user_id = p_barber_user_id
        and bm.role = 'barber' and bm.is_active
    ) then
      raise exception 'El barbero seleccionado no está disponible';
    end if;

    begin
      insert into public.appointments(branch_id, barber_user_id, service_id, customer_name, customer_phone, starts_at, status, created_by)
      values (p_branch_id, p_barber_user_id, p_service_id, trim(p_customer_name), nullif(trim(coalesce(p_customer_phone,'')), ''), p_starts_at, 'booked', p_created_by)
      returning id into v_appointment_id;
      return v_appointment_id;
    exception when exclusion_violation or unique_violation then
      raise exception 'Ese barbero ya tiene una cita que se cruza con ese horario. Elige otra hora o barbero';
    end;
  end if;

  for v_candidate in
    select bm.user_id
    from public.branch_memberships bm
    where bm.branch_id = p_branch_id and bm.role = 'barber' and bm.is_active
    order by bm.user_id
  loop
    begin
      insert into public.appointments(branch_id, barber_user_id, service_id, customer_name, customer_phone, starts_at, status, created_by)
      values (p_branch_id, v_candidate, p_service_id, trim(p_customer_name), nullif(trim(coalesce(p_customer_phone,'')), ''), p_starts_at, 'booked', p_created_by)
      returning id into v_appointment_id;
      return v_appointment_id;
    exception when exclusion_violation or unique_violation then
      null;
    end;
  end loop;

  raise exception 'No hay barberos disponibles para la duración de este servicio. Elige otro horario';
end;
$$;
revoke all on function public._insert_appointment_with_available_barber(uuid,uuid,uuid,text,text,timestamptz,uuid) from public, anon, authenticated;

create or replace function public.create_appointment(
  p_branch_id uuid,
  p_service_id uuid,
  p_barber_user_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_starts_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar citas';
  end if;
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Escribe el nombre del cliente';
  end if;
  if length(trim(coalesce(p_customer_phone,''))) > 30 then
    raise exception 'El teléfono no es válido';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '90 days' then
    raise exception 'Elige una fecha futura dentro de los próximos 90 días';
  end if;
  select b.timezone into v_timezone from public.branches b where b.id = p_branch_id and b.is_active;
  if not found then raise exception 'Esta sucursal no está disponible'; end if;
  if extract(minute from p_starts_at at time zone v_timezone)::int not in (0,30)
    or extract(second from p_starts_at at time zone v_timezone)::int <> 0 then
    raise exception 'Elige una hora en punto o a la media hora';
  end if;

  return public._insert_appointment_with_available_barber(
    p_branch_id, p_service_id, p_barber_user_id, p_customer_name, p_customer_phone, p_starts_at, v_user_id
  );
end;
$$;
revoke all on function public.create_appointment(uuid,uuid,uuid,text,text,timestamptz) from public, anon;
grant execute on function public.create_appointment(uuid,uuid,uuid,text,text,timestamptz) to authenticated;

create or replace function public.create_public_appointment(
  p_branch_id uuid,
  p_service_id uuid,
  p_barber_user_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_starts_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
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
  if extract(minute from p_starts_at at time zone v_timezone)::int not in (0,30)
    or extract(second from p_starts_at at time zone v_timezone)::int <> 0 then
    raise exception 'Elige una hora en punto o a la media hora';
  end if;

  return public._insert_appointment_with_available_barber(
    p_branch_id, p_service_id, p_barber_user_id, p_customer_name, p_customer_phone, p_starts_at, null
  );
end;
$$;
revoke all on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) from public;
grant execute on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) to anon, authenticated;

drop function if exists public.update_appointment_status(uuid, public.appointment_status);
create function public.update_appointment_status(
  p_appointment_id uuid,
  p_status public.appointment_status,
  p_cancellation_reason text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_appointment public.appointments%rowtype;
  v_is_admin boolean;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión para actualizar una cita'; end if;
  select * into v_appointment from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'No se encontró la cita'; end if;

  v_is_admin := public.has_branch_role(v_appointment.branch_id, array['admin']::public.app_role[]);
  if not v_is_admin and not public.has_branch_role(v_appointment.branch_id, array['barber']::public.app_role[]) then
    raise exception 'No tienes acceso a esta sucursal';
  end if;
  if not v_is_admin and v_appointment.barber_user_id <> v_user_id then
    raise exception 'Solo puedes actualizar tus propias citas';
  end if;
  if p_status is null or p_status not in ('confirmed', 'cancelled', 'completed', 'no_show') then
    raise exception 'Estado de cita no válido';
  end if;
  if not v_is_admin and p_status not in ('confirmed', 'no_show') then
    raise exception 'Como barbero, solo puedes confirmar la llegada o registrar una inasistencia';
  end if;
  if p_status = 'cancelled' and (not v_is_admin or length(trim(coalesce(p_cancellation_reason,''))) < 3 or length(trim(p_cancellation_reason)) > 300) then
    raise exception 'Administración debe indicar un motivo de cancelación de 3 a 300 caracteres';
  end if;
  if not v_is_admin and p_status = 'no_show' and v_appointment.status <> 'booked' then
    raise exception 'Solo puedes registrar inasistencia para una cita agendada';
  end if;
  if v_appointment.status not in ('booked', 'confirmed') then raise exception 'Esta cita ya tiene un resultado definitivo'; end if;
  if p_status = 'confirmed' and v_appointment.status <> 'booked' then raise exception 'Solo puedes confirmar citas por confirmar'; end if;
  if p_status = 'completed' and (v_appointment.status <> 'confirmed' or v_appointment.starts_at > now()) then
    raise exception 'Confirma la llegada y espera el horario de la cita';
  end if;
  if p_status = 'no_show' and v_appointment.starts_at > now() then
    raise exception 'Marca la inasistencia cuando termine el horario reservado';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_at = case when p_status = 'cancelled' then now() else null end,
      cancelled_by = case when p_status = 'cancelled' then v_user_id else null end,
      cancellation_reason = case when p_status = 'cancelled' then trim(p_cancellation_reason) else null end
  where id = p_appointment_id;
end;
$$;
revoke all on function public.update_appointment_status(uuid, public.appointment_status, text) from public, anon;
grant execute on function public.update_appointment_status(uuid, public.appointment_status, text) to authenticated;
