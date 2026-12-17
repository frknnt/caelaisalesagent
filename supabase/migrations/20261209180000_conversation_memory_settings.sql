-- Site-level controls for consent-aware summaries and cross-conversation memory.
-- These are product capabilities for every customer, not plan entitlements.

alter table public.sites
  add column conversation_summaries_enabled boolean;
alter table public.sites alter column conversation_summaries_enabled set default true;
update public.sites set conversation_summaries_enabled = default where conversation_summaries_enabled is null;
alter table public.sites alter column conversation_summaries_enabled set not null;
alter table public.sites
  add column customer_profile_memory_enabled boolean;
alter table public.sites alter column customer_profile_memory_enabled set default true;
update public.sites set customer_profile_memory_enabled = default where customer_profile_memory_enabled is null;
alter table public.sites alter column customer_profile_memory_enabled set not null;
alter table public.sites
  add column cross_conversation_personalization_enabled boolean;
alter table public.sites alter column cross_conversation_personalization_enabled set default true;
update public.sites set cross_conversation_personalization_enabled = default where cross_conversation_personalization_enabled is null;
alter table public.sites alter column cross_conversation_personalization_enabled set not null;
alter table public.sites
  add constraint sites_cross_conversation_memory_requires_profile
    check (
      not cross_conversation_personalization_enabled
      or customer_profile_memory_enabled
    ) not valid;
alter table public.sites validate constraint sites_cross_conversation_memory_requires_profile;

