-- Each appointment reserves a barber for one hour. Start times remain available
-- every 30 minutes, so adjacent starts are blocked when their intervals overlap.
alter table public.appointments add column if not exists ends_at timestamptz;
update public.appointments set ends_at = starts_at + interval '1 hour' where ends_at is null;
alter table public.appointments alter column ends_at set not null;
alter table public.appointments drop constraint if exists appointments_valid_interval;
alter table public.appointments
  add constraint appointments_valid_interval check (ends_at = starts_at + interval '1 hour');

create or replace function public.set_appointment_end_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.ends_at := new.starts_at + interval '1 hour';
  return new;
end;
$$;
drop trigger if exists appointments_set_end_time on public.appointments;
create trigger appointments_set_end_time
  before insert or update of starts_at, ends_at on public.appointments
  for each row execute function public.set_appointment_end_time();

create extension if not exists btree_gist with schema extensions;
set search_path to public, extensions;
alter table public.appointments drop constraint if exists appointments_no_barber_overlap;
alter table public.appointments
  add constraint appointments_no_barber_overlap
  exclude using gist (
    branch_id with =,
    barber_user_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (barber_user_id is not null and status <> 'cancelled');
drop index if exists public.appointments_one_booking_per_barber_time;

revoke all on function public.set_appointment_end_time() from public, anon, authenticated;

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
      raise exception 'Ese barbero ya tiene una cita en ese horario. Elige otra hora o barbero';
    end;
  end if;

  for v_candidate in
    select bm.user_id from public.branch_memberships bm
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

  raise exception 'No hay barberos disponibles en ese horario. Elige otra hora';
end;
$$;
revoke all on function public._insert_appointment_with_available_barber(uuid,uuid,uuid,text,text,timestamptz,uuid) from public, anon, authenticated;

create or replace function public.get_public_booking_availability(
  p_branch_id uuid,
  p_date date,
  p_barber_user_id uuid default null
) returns table (start_time text, available boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_timezone text;
begin
  select b.timezone into v_timezone from public.branches b
   where b.id = p_branch_id and b.is_active;
  if not found then raise exception 'Este local no está disponible para reservas'; end if;
  if p_date < (now() at time zone v_timezone)::date
     or p_date > ((now() at time zone v_timezone)::date + 90) then
    raise exception 'Elige una fecha dentro de los próximos 90 días';
  end if;
  if p_barber_user_id is not null and not exists (
    select 1 from public.branch_memberships bm
     where bm.branch_id = p_branch_id and bm.user_id = p_barber_user_id
       and bm.role = 'barber' and bm.is_active
  ) then
    raise exception 'El barbero seleccionado no está disponible';
  end if;

  return query
  with slots as (
    select generated.local_start,
           generated.local_start at time zone v_timezone as starts_at
      from generate_series(p_date + time '08:30', p_date + time '19:30', interval '30 minutes')
           as generated(local_start)
  ), active_barbers as (
    select bm.user_id from public.branch_memberships bm
     where bm.branch_id = p_branch_id and bm.role = 'barber' and bm.is_active
       and (p_barber_user_id is null or bm.user_id = p_barber_user_id)
  )
  select to_char(slots.local_start, 'HH24:MI'),
         slots.starts_at > now()
         and slots.starts_at + interval '1 hour' <= now() + interval '90 days'
         and exists (
           select 1 from active_barbers barber
            where not exists (
              select 1 from public.appointments appointment
               where appointment.branch_id = p_branch_id
                 and appointment.barber_user_id = barber.user_id
                 and appointment.starts_at < slots.starts_at + interval '1 hour'
                 and appointment.ends_at > slots.starts_at
                 and appointment.status <> 'cancelled'
            )
         )
    from slots order by slots.local_start;
end;
$$;
revoke all on function public.get_public_booking_availability(uuid,date,uuid) from public;
grant execute on function public.get_public_booking_availability(uuid,date,uuid) to anon, authenticated;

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
  v_local_start timestamp without time zone;
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede registrar citas';
  end if;
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Escribe el nombre del cliente';
  end if;
  if trim(coalesce(p_customer_phone,'')) !~ '^0[0-9]{9}$' then
    raise exception 'El teléfono debe tener 10 dígitos y comenzar con 0';
  end if;
  if p_starts_at <= now() then raise exception 'Elige una fecha y hora futura'; end if;
  select b.timezone into v_timezone from public.branches b where b.id = p_branch_id and b.is_active;
  if not found then raise exception 'Esta sucursal no está disponible'; end if;
  v_local_start := p_starts_at at time zone v_timezone;
  if v_local_start::time < time '08:30' or v_local_start::time > time '19:30'
     or extract(minute from v_local_start)::int not in (0,30)
     or extract(second from v_local_start)::int <> 0 then
    raise exception 'Elige el inicio de una cita de una hora entre 8:30 a. m. y 7:30 p. m.';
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
  if v_local_start::time < time '08:30' or v_local_start::time > time '19:30'
     or extract(minute from v_local_start)::int not in (0,30)
     or extract(second from v_local_start)::int <> 0 then
    raise exception 'Elige el inicio de una cita de una hora entre 8:30 a. m. y 7:30 p. m.';
  end if;
  return public._insert_appointment_with_available_barber(
    p_branch_id, p_service_id, p_barber_user_id, p_customer_name, p_customer_phone, p_starts_at, null
  );
end;
$$;
revoke all on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) from public;
grant execute on function public.create_public_appointment(uuid,uuid,uuid,text,text,timestamptz) to anon, authenticated;

notify pgrst, 'reload schema';
