-- Site-level controls for the existing human handoff and inbox system.
-- Live chat is a product capability, not an entitlement-gated add-on.

alter table public.sites
  add column live_chat_enabled boolean;
alter table public.sites alter column live_chat_enabled set default true;
update public.sites set live_chat_enabled = default where live_chat_enabled is null;
alter table public.sites alter column live_chat_enabled set not null;
alter table public.sites
  add column live_chat_time_zone text
    check (char_length(live_chat_time_zone) between 1 and 64);
alter table public.sites alter column live_chat_time_zone set default 'Europe/Istanbul';
update public.sites set live_chat_time_zone = default where live_chat_time_zone is null;
alter table public.sites alter column live_chat_time_zone set not null;
alter table public.sites
  add column live_chat_schedule jsonb
    check (jsonb_typeof(live_chat_schedule) = 'array');
alter table public.sites alter column live_chat_schedule set default '[{"day":0,"enabled":false,"start":"09:00","end":"18:00"},{"day":1,"enabled":true,"start":"09:00","end":"18:00"},{"day":2,"enabled":true,"start":"09:00","end":"18:00"},{"day":3,"enabled":true,"start":"09:00","end":"18:00"},{"day":4,"enabled":true,"start":"09:00","end":"18:00"},{"day":5,"enabled":true,"start":"09:00","end":"18:00"},{"day":6,"enabled":false,"start":"09:00","end":"18:00"}]'::jsonb;
update public.sites set live_chat_schedule = default where live_chat_schedule is null;
alter table public.sites alter column live_chat_schedule set not null;
alter table public.sites
  add column live_chat_online_message text
    check (char_length(live_chat_online_message) between 10 and 500);
alter table public.sites alter column live_chat_online_message set default 'Talebiniz ekibimize ulaştı. Müsait bir temsilci bu konuşmadan yanıt verecek.';
update public.sites set live_chat_online_message = default where live_chat_online_message is null;
alter table public.sites alter column live_chat_online_message set not null;
alter table public.sites
  add column live_chat_offline_message text
    check (char_length(live_chat_offline_message) between 10 and 500);
alter table public.sites alter column live_chat_offline_message set default 'Şu anda çevrimdışıyız. Mesajınız ekibimize ulaştı; çalışma saatlerinde yanıtlayacağız.';
update public.sites set live_chat_offline_message = default where live_chat_offline_message is null;
alter table public.sites alter column live_chat_offline_message set not null;

