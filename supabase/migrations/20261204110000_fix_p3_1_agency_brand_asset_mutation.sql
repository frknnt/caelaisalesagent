-- P3.1 hardening: agency-level brand assets need the same owner/admin rotation
-- path as client assets. Client and agency scopes remain mutually exclusive.

drop policy brand_assets_editor_update on storage.objects;
drop policy brand_assets_editor_delete on storage.objects;

create policy brand_assets_editor_update on storage.objects
for update to authenticated
using (
  bucket_id = 'brand-assets'
  and (
    (
      (storage.foldername(name))[1] = 'agency'
      and (select private.has_agency_role(
        ((storage.foldername(name))[2])::uuid,
        array['owner', 'admin']
      ))
    )
    or (
      (storage.foldername(name))[1] <> 'agency'
      and (select private.has_organization_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin', 'editor']
      ))
    )
  )
)
with check (
  bucket_id = 'brand-assets'
  and (
    (
      (storage.foldername(name))[1] = 'agency'
      and (select private.has_agency_role(
        ((storage.foldername(name))[2])::uuid,
        array['owner', 'admin']
      ))
    )
    or (
      (storage.foldername(name))[1] <> 'agency'
      and (select private.has_organization_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin', 'editor']
      ))
    )
  )
);

create policy brand_assets_editor_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'brand-assets'
  and (
    (
      (storage.foldername(name))[1] = 'agency'
      and (select private.has_agency_role(
        ((storage.foldername(name))[2])::uuid,
        array['owner', 'admin']
      ))
    )
    or (
      (storage.foldername(name))[1] <> 'agency'
      and (select private.has_organization_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin', 'editor']
      ))
    )
  )
);
