alter table public.tenants add column if not exists monthly_rent numeric(12,2);

update public.tenants t
set monthly_rent = s.monthly_rent
from public.rental_spaces s
where s.id = t.space_id and s.branch_id = t.branch_id and t.monthly_rent is null;

alter table public.tenants alter column monthly_rent set not null;
alter table public.tenants add constraint tenants_monthly_rent_nonnegative check (monthly_rent >= 0);

create or replace function public.generate_rent_charges(p_branch_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant record;
  v_today date;
  v_timezone text;
  v_period date;
  v_due date;
  v_end_period date;
  v_created integer := 0;
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede generar cobros';
  end if;
  select timezone into v_timezone from public.branches where id = p_branch_id;
  v_today := timezone(coalesce(v_timezone, 'America/Guayaquil'), now())::date;
  v_end_period := (date_trunc('month', v_today) + interval '1 month')::date;

  for v_tenant in
    select id, branch_id, start_date, end_date, monthly_rent
    from public.tenants
    where branch_id = p_branch_id and is_active
  loop
    v_period := date_trunc('month', v_tenant.start_date)::date;
    update public.rent_charges c
    set status = 'voided'
    where c.branch_id = v_tenant.branch_id
      and c.tenant_id = v_tenant.id
      and c.period < v_period
      and c.due_date >= v_today
      and c.status = 'pending'
      and not exists (select 1 from public.rent_payments p where p.charge_id = c.id);
    while v_period <= v_end_period loop
      v_due := (v_period + (least(extract(day from v_tenant.start_date)::integer,
        extract(day from (v_period + interval '1 month - 1 day'))::integer) - 1) * interval '1 day')::date;
      if v_due >= v_tenant.start_date and (v_tenant.end_date is null or v_due <= v_tenant.end_date) then
        insert into public.rent_charges(branch_id, tenant_id, period, amount, due_date, status)
        values (v_tenant.branch_id, v_tenant.id, v_period, v_tenant.monthly_rent, v_due, 'pending')
        on conflict (tenant_id, period) do update
        set amount = excluded.amount, due_date = excluded.due_date, status = 'pending'
        where public.rent_charges.due_date >= v_today
          and not exists (select 1 from public.rent_payments p where p.charge_id = public.rent_charges.id)
          and (public.rent_charges.amount is distinct from excluded.amount
            or public.rent_charges.due_date is distinct from excluded.due_date
            or public.rent_charges.status is distinct from 'pending');
        if found then v_created := v_created + 1; end if;
      end if;
      v_period := (v_period + interval '1 month')::date;
    end loop;
  end loop;
  return v_created;
end;
$$;

revoke all on function public.generate_rent_charges(uuid) from public;
grant execute on function public.generate_rent_charges(uuid) to authenticated;

create or replace function public.archive_rental_space(p_branch_id uuid, p_space_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_today date;
begin
  if not public.has_branch_role(p_branch_id, array['admin']::public.app_role[]) then
    raise exception 'Solo administración puede archivar puestos';
  end if;
  select timezone into v_timezone from public.branches where id = p_branch_id;
  v_today := timezone(coalesce(v_timezone, 'America/Guayaquil'), now())::date;
  update public.tenants
  set is_active = false, end_date = v_today
  where branch_id = p_branch_id and space_id = p_space_id and is_active;

  update public.rent_charges c
  set status = 'voided'
  from public.tenants t
  where t.id = c.tenant_id and t.branch_id = c.branch_id
    and t.branch_id = p_branch_id and t.space_id = p_space_id
    and c.status = 'pending' and c.due_date > v_today
    and not exists (select 1 from public.rent_payments p where p.charge_id = c.id);

  update public.rental_spaces
  set is_active = false
  where id = p_space_id and branch_id = p_branch_id;
  if not found then raise exception 'El puesto no existe en esta sucursal'; end if;
end;
$$;

revoke all on function public.archive_rental_space(uuid, uuid) from public;
grant execute on function public.archive_rental_space(uuid, uuid) to authenticated;
