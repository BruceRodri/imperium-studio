-- Restore the original fixed-slot booking model. Cancellation tracking remains.
drop trigger if exists appointments_set_end_time on public.appointments;
drop trigger if exists services_sync_appointment_durations on public.services;
drop function if exists public.set_appointment_end_time();
drop function if exists public.sync_service_appointment_durations();

alter table public.appointments drop constraint if exists appointments_no_barber_overlap;
alter table public.appointments drop constraint if exists appointments_valid_interval;
alter table public.appointments drop column if exists ends_at;
alter table public.services drop constraint if exists services_duration_minutes_check;
alter table public.services drop column if exists duration_minutes;

create unique index if not exists appointments_one_booking_per_barber_time
  on public.appointments(branch_id, barber_user_id, starts_at)
  where barber_user_id is not null and status not in ('cancelled');

create or replace function public.get_public_booking_catalog(p_branch_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'branch', jsonb_build_object('id', b.id, 'name', b.name, 'address', b.address, 'phone', b.phone, 'timezone', b.timezone),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'price', s.price) order by s.name)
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
