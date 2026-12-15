-- Keep the public booking phone rule enforced even when the RPC is called directly.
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
  v_id uuid;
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
