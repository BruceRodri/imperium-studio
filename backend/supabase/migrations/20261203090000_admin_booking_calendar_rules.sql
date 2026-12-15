-- Admin-created appointments use fixed half-hour slots for any future date.
-- Customer phone is mandatory for appointments entered from the admin calendar.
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
  if p_starts_at <= now() then
    raise exception 'Elige una fecha y hora futura';
  end if;

  select b.timezone into v_timezone
    from public.branches b
   where b.id = p_branch_id and b.is_active;
  if not found then raise exception 'Esta sucursal no está disponible'; end if;

  v_local_start := p_starts_at at time zone v_timezone;
  if v_local_start::time < time '08:30'
     or v_local_start::time > time '20:30'
     or extract(minute from v_local_start)::int not in (0,30)
     or extract(second from v_local_start)::int <> 0 then
    raise exception 'Elige un horario cada 30 minutos entre 8:30 a. m. y 8:30 p. m.';
  end if;

  return public._insert_appointment_with_available_barber(
    p_branch_id, p_service_id, p_barber_user_id, p_customer_name, p_customer_phone, p_starts_at, v_user_id
  );
end;
$$;

revoke all on function public.create_appointment(uuid,uuid,uuid,text,text,timestamptz) from public, anon;
grant execute on function public.create_appointment(uuid,uuid,uuid,text,text,timestamptz) to authenticated;

notify pgrst, 'reload schema';
