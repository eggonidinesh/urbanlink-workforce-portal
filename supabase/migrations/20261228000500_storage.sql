-- Company logo. Anyone may view it; only people who manage settings may replace it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy branding_read on storage.objects for select to authenticated using (bucket_id = 'branding');
create policy branding_add on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and (select app.has_permission('settings.manage')));
create policy branding_remove on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and (select app.has_permission('settings.manage')));
