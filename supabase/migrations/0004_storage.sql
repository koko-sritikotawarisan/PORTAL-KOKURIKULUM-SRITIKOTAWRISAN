-- =====================================================================
-- 0004_storage.sql : Bucket peribadi + polisi Storage
-- Struktur laluan fail (WAJIB diikuti oleh aplikasi):
--   units/{unit_id}/reports/{report_id}/{fail}     -> gambar laporan
--   units/{unit_id}/docs/{fail}                     -> dokumen unit
--   students/{student_id}/{unit_id}/{fail}          -> sijil murid
-- Bucket TIDAK awam. Fail hanya dicapai melalui signed URL bertempoh.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('skw-files', 'skw-files', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false;

create or replace function public.storage_can_read(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    when split_part(p_name, '/', 1) = 'units' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 2)))
    when split_part(p_name, '/', 1) = 'students' then
      public.is_parent_of(public.try_uuid(split_part(p_name, '/', 2)))
      or public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 3)))
    else false
  end
$$;

create or replace function public.storage_can_write(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    when split_part(p_name, '/', 1) = 'units' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 2)))
    when split_part(p_name, '/', 1) = 'students' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 3)))
      and public.is_teacher_of_student(public.try_uuid(split_part(p_name, '/', 2)))
    else false
  end
$$;

create policy skw_files_select on storage.objects for select to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_read(name));

create policy skw_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'skw-files' and public.storage_can_write(name));

create policy skw_files_update on storage.objects for update to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_write(name))
  with check (bucket_id = 'skw-files' and public.storage_can_write(name));

create policy skw_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_write(name));
