create or replace function public.can_bootstrap_initial_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from private.owner_bootstrap b
      join auth.users u on u.id = (select auth.uid())
     where b.singleton
       and b.completed_at is null
       and u.email_confirmed_at is not null
       and lower(u.email) = lower(b.owner_email)
  );
$$;

revoke all on function public.can_bootstrap_initial_admin() from public, anon;
grant execute on function public.can_bootstrap_initial_admin() to authenticated;

notify pgrst, 'reload schema';
