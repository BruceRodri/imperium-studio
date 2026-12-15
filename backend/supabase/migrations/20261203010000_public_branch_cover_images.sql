-- A public storefront cover image is stored once per branch in Supabase Storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branch-covers', 'branch-covers', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public can view branch covers"
  on storage.objects for select to public
  using (bucket_id = 'branch-covers');

create policy "Admins upload branch covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'branch-covers'
    and public.has_branch_role(
      case
        when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then ((storage.foldername(name))[1])::uuid
        else null
      end,
      array['admin']::public.app_role[]
    )
  );

create policy "Admins update branch covers"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'branch-covers'
    and public.has_branch_role(
      case
        when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then ((storage.foldername(name))[1])::uuid
        else null
      end,
      array['admin']::public.app_role[]
    )
  )
  with check (
    bucket_id = 'branch-covers'
    and public.has_branch_role(
      case
        when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then ((storage.foldername(name))[1])::uuid
        else null
      end,
      array['admin']::public.app_role[]
    )
  );
