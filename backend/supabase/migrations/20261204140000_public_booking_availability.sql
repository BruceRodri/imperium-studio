-- Expose only open fixed booking slots, without returning customer or appointment data.
-- Slots remain fixed at 30-minute intervals; service duration does not affect them.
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
  select b.timezone into v_timezone
    from public.branches b
   where b.id = p_branch_id and b.is_active;

  if not found then
    raise exception 'Este local no está disponible para reservas';
  end if;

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
      from generate_series(
        p_date + time '08:30',
        p_date + time '20:30',
        interval '30 minutes'
      ) as generated(local_start)
  ), active_barbers as (
    select bm.user_id
      from public.branch_memberships bm
     where bm.branch_id = p_branch_id and bm.role = 'barber' and bm.is_active
       and (p_barber_user_id is null or bm.user_id = p_barber_user_id)
  )
  select to_char(slots.local_start, 'HH24:MI'),
         slots.starts_at > now()
         and slots.starts_at <= now() + interval '90 days'
         and exists (
           select 1 from active_barbers barber
            where not exists (
              select 1 from public.appointments appointment
               where appointment.branch_id = p_branch_id
                 and appointment.barber_user_id = barber.user_id
                 and appointment.starts_at = slots.starts_at
                 and appointment.status <> 'cancelled'
            )
         )
    from slots
   order by slots.local_start;
end;
$$;

revoke all on function public.get_public_booking_availability(uuid, date, uuid) from public;
grant execute on function public.get_public_booking_availability(uuid, date, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
