-- Keep appointment prices at booking time and track temporary barber credentials.
alter table public.appointments add column if not exists service_price numeric(12,2);
update public.appointments a set service_price = s.price from public.services s where s.id = a.service_id and a.service_price is null;
update public.appointments set service_price = 0 where service_price is null;
alter table public.appointments alter column service_price set not null;
alter table public.appointments drop constraint if exists appointments_service_price_nonnegative;
alter table public.appointments add constraint appointments_service_price_nonnegative check (service_price >= 0);

create or replace function public.snapshot_appointment_service_price()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_price numeric(12,2);
begin
  if tg_op = 'UPDATE' and new.service_id is not distinct from old.service_id then
    new.service_price := old.service_price;
    return new;
  end if;
  select s.price into v_price from public.services s where s.id = new.service_id and s.branch_id = new.branch_id;
  if not found then raise exception 'El servicio no está disponible en esta sucursal'; end if;
  new.service_price := v_price;
  return new;
end;
$$;
drop trigger if exists appointments_snapshot_service_price on public.appointments;
create trigger appointments_snapshot_service_price
before insert or update on public.appointments
for each row execute function public.snapshot_appointment_service_price();

alter table public.profiles add column if not exists must_change_password boolean not null default false;
create or replace function public.clear_temporary_password_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.profiles set must_change_password = false where user_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists auth_password_change_notice on auth.users;
create trigger auth_password_change_notice
after update of encrypted_password on auth.users
for each row execute function public.clear_temporary_password_notice();

-- Barbers can finish a booked appointment directly; the arrival-confirmed step is optional.
create or replace function public.update_appointment_status(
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
  if not v_is_admin and p_status not in ('no_show', 'completed') then
    raise exception 'Como barbero, elige si la cita fue atendida o si el cliente no asistió';
  end if;
  if p_status = 'cancelled' and (not v_is_admin or length(trim(coalesce(p_cancellation_reason,''))) < 3 or length(trim(p_cancellation_reason)) > 300) then
    raise exception 'Administración debe indicar un motivo de cancelación de 3 a 300 caracteres';
  end if;
  if v_appointment.status not in ('booked', 'confirmed') then raise exception 'Esta cita ya tiene un resultado definitivo'; end if;
  if p_status = 'confirmed' and v_appointment.status <> 'booked' then raise exception 'Solo puedes confirmar citas por confirmar'; end if;
  if p_status = 'completed' and v_appointment.starts_at > now() then
    raise exception 'Marca la cita como atendida después de la hora programada';
  end if;
  if p_status = 'no_show' and v_appointment.starts_at > now() then
    raise exception 'Registra la inasistencia después de la hora programada';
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
