-- Allow barbers to mark a confirmed appointment as attended from their dashboard.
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
  if not v_is_admin and p_status not in ('confirmed', 'no_show', 'completed') then
    raise exception 'Como barbero, solo puedes confirmar la llegada, marcar la cita como atendida o registrar una inasistencia';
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
