create schema if not exists private;

create table private.owner_bootstrap (
  singleton boolean primary key default true check (singleton),
  owner_email text not null,
  completed_at timestamptz,
  completed_user_id uuid references auth.users(id)
);

insert into private.owner_bootstrap(singleton, owner_email)
values (true, 'brucerodriguez2005@gmail.com')
on conflict (singleton) do nothing;

revoke all on schema private from public, anon, authenticated;
revoke all on table private.owner_bootstrap from public, anon, authenticated;

create or replace function public.bootstrap_initial_admin(p_full_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_user_email text;
  v_branch_id uuid;
  v_owner_email text;
begin
  if v_user_id is null then
    raise exception 'Inicia sesión para activar el acceso inicial.';
  end if;

  select lower(u.email)
    into v_user_email
    from auth.users u
   where u.id = v_user_id
     and u.email_confirmed_at is not null;

  if v_user_email is null then
    raise exception 'Primero confirma el correo de tu cuenta.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('imperium-initial-admin-bootstrap'));

  select owner_email into v_owner_email
    from private.owner_bootstrap
   where singleton and completed_at is null;

  if v_owner_email is null or v_user_email <> lower(v_owner_email) then
    raise exception 'Este correo no está autorizado para activar el primer administrador.';
  end if;

  if exists (select 1 from public.branch_memberships) then
    raise exception 'El acceso inicial ya fue configurado.';
  end if;

  select id into v_branch_id
    from public.branches
   where is_active
   order by created_at, id
   limit 1;

  if v_branch_id is null then
    insert into public.branches(name)
    values ('Sucursal principal')
    returning id into v_branch_id;
  end if;

  insert into public.profiles(user_id, full_name)
  values (v_user_id, coalesce(nullif(pg_catalog.btrim(p_full_name), ''), 'Administrador'))
  on conflict (user_id) do update
    set full_name = excluded.full_name;

  insert into public.branch_memberships(branch_id, user_id, role, is_active)
  values (v_branch_id, v_user_id, 'admin', true);

  update private.owner_bootstrap
     set completed_at = pg_catalog.now(), completed_user_id = v_user_id
   where singleton;

  return v_branch_id;
end;
$$;

revoke all on function public.bootstrap_initial_admin(text) from public, anon;
grant execute on function public.bootstrap_initial_admin(text) to authenticated;
