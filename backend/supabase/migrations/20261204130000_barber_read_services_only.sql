-- Enforce the barber sales view at the database layer too. Admins may still
-- attribute product sales to a barber, but that barber cannot read those rows.
drop policy if exists "admin or own sale items" on public.sale_items;
create policy "admin or own service sale items"
  on public.sale_items for select to authenticated
  using (
    public.has_branch_role(branch_id, array['admin']::public.app_role[])
    or (
      item_type = 'service'
      and barber_user_id = (select auth.uid())
      and public.has_branch_role(branch_id, array['barber']::public.app_role[])
    )
  );
