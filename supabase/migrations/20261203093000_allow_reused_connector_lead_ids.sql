-- A CRM upsert may legitimately return the same contact id for separate
-- conversations/qualifications that share a natural key such as email.
-- Keep one link per qualification and connector, while allowing that
-- authoritative contact id to be referenced by more than one dossier.
alter table public.external_lead_links
  drop constraint external_lead_links_connector_config_id_external_id_key;
