-- P6.2 voice sessions and commerce actions: AI disclosure, transcript consent,
-- human transfer, server-quoted checkout, payment side effects only from a
-- provider event, verified identity for order status and tenant isolation.
begin;
\ir _support/seed_baseline.psql
select plan(58);

-- Structure, RLS and grants ------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.voice_sessions'::regclass,'public.voice_transcript_segments'::regclass,
  'public.commerce_checkouts'::regclass,'public.commerce_payment_events'::regclass,
  'public.commerce_orders'::regclass,'public.commerce_identity_challenges'::regclass)), 'all P6.2 tables have RLS');
select ok(not has_table_privilege('anon','public.voice_transcript_segments','select')
  and not has_table_privilege('anon','public.commerce_checkouts','select')
  and not has_table_privilege('anon','public.commerce_orders','select'), 'anon reads nothing');
select ok(has_table_privilege('authenticated','public.commerce_orders','select')
  and not has_table_privilege('authenticated','public.commerce_orders','insert,update,delete')
  and not has_table_privilege('authenticated','public.commerce_checkouts','insert,update,delete')
  and not has_table_privilege('authenticated','public.voice_transcript_segments','insert,update,delete'), 'members are read-only');
select ok(not has_table_privilege('service_role','public.commerce_checkouts','insert,update,delete')
  and not has_table_privilege('service_role','public.commerce_orders','insert,update,delete')
  and not has_table_privilege('service_role','public.voice_transcript_segments','insert,update,delete'), 'even service_role writes only through RPCs');
select ok(not has_table_privilege('authenticated','public.commerce_identity_challenges','select')
  and not has_table_privilege('service_role','public.commerce_identity_challenges','select'), 'identity challenges are never listed');
select ok(has_function_privilege('service_role','public.commerce_apply_payment_event(text,text,text,text,bigint,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.commerce_apply_payment_event(text,text,text,text,bigint,text,text,text)','execute')
  and not has_function_privilege('anon','public.commerce_apply_payment_event(text,text,text,text,bigint,text,text,text)','execute'), 'payment events are service-only');
select ok(not has_function_privilege('authenticated','public.commerce_confirm_checkout(uuid,uuid,uuid,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.voice_append_segment(uuid,uuid,text,text,boolean,integer)','execute')
  and not has_function_privilege('authenticated','public.commerce_verified_order_status(uuid,uuid,uuid,text)','execute'), 'members cannot drive visitor actions');
select ok(not has_function_privilege('service_role','private.commerce_lines_total(jsonb)','execute')
  and not has_function_privilege('service_role','private.lock_voice_session(uuid,uuid)','execute'), 'private helpers are not callable');
select is((select erasure from private.personal_data_inventory where table_name='commerce_identity_challenges'),'delete','identity challenges are in the privacy inventory');

-- Fixtures -------------------------------------------------------------------------
insert into public.site_keys(id,organization_id,site_id,public_key,environment) values
  ('e6200000-0000-4000-8000-000000000a01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','cael_pk_e6200000000040008000000000000a01','production'),
  ('e6200000-0000-4000-8000-000000000a02','b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101','cael_pk_e6200000000040008000000000000a02','production');
insert into public.widget_sessions(id,organization_id,site_id,site_key_id,bootstrap_id,origin,expires_at) values
  ('e6200000-0000-4000-8000-000000000b01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000a01','e6200000-0000-4000-8000-000000000c01','https://tenant-a.example.test',now()+interval '30 minutes'),
  ('e6200000-0000-4000-8000-000000000b02','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000a01','e6200000-0000-4000-8000-000000000c02','https://tenant-a.example.test',now()+interval '30 minutes'),
  ('e6200000-0000-4000-8000-000000000b03','b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000a02','e6200000-0000-4000-8000-000000000c03','https://tenant-b.example.test',now()+interval '30 minutes');

set local role service_role;

-- Voice: disclosure, consent, transcript, transfer -----------------------------------
select throws_ok($$select public.voice_start_session('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','fake',repeat('a',64),null)$$,
  '22023','voice_ai_disclosure_required','a voice session needs the AI disclosure first');
select throws_ok($$select public.voice_start_session('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101','fake',repeat('a',64),'ai-voice-2026-12-06')$$,
  '42501','p62_tenant_denied','a session cannot target another tenant''s site');
select ok(public.voice_start_session('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','fake',repeat('a',64),'ai-voice-2026-12-06') is not null, 'voice session starts after disclosure');
select is(public.voice_start_session('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','fake',repeat('a',64),'ai-voice-2026-12-06'),
  (select id from public.voice_sessions where call_ref_hash=repeat('a',64)), 'a provider retry returns the same session');
select throws_ok($$select public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'caller','Merhaba')$$,
  '42501','voice_transcript_consent_required','no transcript row before consent');
select is(public.voice_record_consent('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),true,'voice-consent-2026-12-06'),'granted','consent is recorded');
select is(public.voice_record_consent('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),false,'voice-consent-2026-12-06'),'granted','consent is recorded once, a replay cannot flip it');
select ok((select consent_purpose='call_transcript' and consent_source='voice_prompt' and consent_recorded_at is not null
  from public.voice_sessions where call_ref_hash=repeat('a',64)), 'purpose, source, version and time are kept');
select is(public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'caller','Fiyat nedir?'),1,'caller segment is stored');
select is(public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'agent','Kontrol ediyorum',true,420),2,'interrupted agent segment is stored');
select ok((select interruption_count=1 and turn_count=1 and max_first_audio_ms=420 from public.voice_sessions where call_ref_hash=repeat('a',64)), 'latency and interruption counters follow the segments');
select throws_ok($$select public.voice_append_segment('b0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'caller','x')$$,
  'P0002','voice_session_not_found','another tenant cannot write to the session');
select is(public.voice_transfer_session('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'caller_request'),'transferred','transfer to a human');
select throws_ok($$select public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'agent','Ben hala buradayim')$$,
  '55000','voice_agent_silenced','the agent is silent after the transfer');
select is(public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('a',64)),'human','Merhaba, ben temsilci'),3,'the human keeps talking');
select ok(public.voice_start_session('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','fake',repeat('b',64),'ai-voice-2026-12-06') is not null, 'second call starts');
select is(public.voice_record_consent('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('b',64)),false,'voice-consent-2026-12-06'),'declined','declined consent is recorded');
select throws_ok($$select public.voice_append_segment('a0000000-0000-4000-8000-000000000001',(select id from public.voice_sessions where call_ref_hash=repeat('b',64)),'caller','Merhaba')$$,
  '42501','voice_transcript_consent_required','declined consent keeps the transcript empty');

-- Commerce: quote, confirm, payment side effect -------------------------------------
select throws_ok($$select public.commerce_create_checkout('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b01','fake','turn-0001:cart',
  'TRY','[{"sku":"KAHVE-1","name":"Kahve","quantity":1,"unitPriceMinor":-5}]',repeat('c',64))$$,
  '22023','commerce_cart_invalid','negative prices are rejected');
select throws_ok($$select public.commerce_create_checkout('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b03','fake','turn-0001:cart',
  'TRY','[{"sku":"KAHVE-1","name":"Kahve","quantity":1,"unitPriceMinor":100}]',repeat('c',64))$$,
  '42501','p62_tenant_denied','a checkout cannot use another tenant''s widget session');
select ok(public.commerce_create_checkout('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b01','fake','turn-0001:cart',
  'TRY','[{"sku":"KAHVE-1","name":"Kahve","quantity":2,"unitPriceMinor":12950},{"sku":"FINCAN-2","name":"Fincan","quantity":1,"unitPriceMinor":4500}]',repeat('c',64)) is not null, 'server quote is stored');
select is((select total_minor from public.commerce_checkouts where idempotency_key='turn-0001:cart'),30400::bigint,'the database computes the total itself');
select throws_ok($$select public.commerce_create_checkout('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b01','fake','turn-0001:cart',
  'TRY','[{"sku":"KAHVE-1","name":"Kahve","quantity":2,"unitPriceMinor":1}]',repeat('d',64))$$,
  '23505','commerce_idempotency_conflict','the same key cannot carry a different quote');
select throws_ok($$select public.commerce_apply_payment_event('fake','evt-early','chk-unknown','succeeded',30400,'TRY','ORD-1',repeat('e',64))$$,
  'P0002','commerce_checkout_unknown','no payment without a confirmed provider checkout');
select throws_ok($$select public.commerce_confirm_checkout('a0000000-0000-4000-8000-000000000001',(select id from public.commerce_checkouts where idempotency_key='turn-0001:cart'),
  'e6200000-0000-4000-8000-000000000b02',repeat('c',64),'chk-0001','https://pay.example.test/c/chk-0001')$$,
  'P0002','commerce_checkout_not_found','another visitor cannot confirm the cart');
select throws_ok($$select public.commerce_confirm_checkout('a0000000-0000-4000-8000-000000000001',(select id from public.commerce_checkouts where idempotency_key='turn-0001:cart'),
  'e6200000-0000-4000-8000-000000000b01',repeat('f',64),'chk-0001','https://pay.example.test/c/chk-0001')$$,
  '55000','commerce_quote_changed','a changed quote needs a new confirmation');
select throws_ok($$select public.commerce_confirm_checkout('a0000000-0000-4000-8000-000000000001',(select id from public.commerce_checkouts where idempotency_key='turn-0001:cart'),
  'e6200000-0000-4000-8000-000000000b01',repeat('c',64),'chk-0001','http://pay.example.test/c/chk-0001')$$,
  '22023','commerce_redirect_invalid','only an https provider redirect is accepted');
select is(public.commerce_confirm_checkout('a0000000-0000-4000-8000-000000000001',(select id from public.commerce_checkouts where idempotency_key='turn-0001:cart'),
  'e6200000-0000-4000-8000-000000000b01',repeat('c',64),'chk-0001','https://pay.example.test/c/chk-0001'),'https://pay.example.test/c/chk-0001','visitor confirmation returns the provider redirect');
select is((select status from public.commerce_checkouts where idempotency_key='turn-0001:cart'),'redirected','confirmation alone does not mark it paid');
select is(public.commerce_apply_payment_event('fake','evt-0001','chk-0001','succeeded',100,'TRY','ORD-1',repeat('e',64)),'amount_mismatch','a wrong amount does not mark it paid');
select ok((select status='review' and paid_at is null from public.commerce_checkouts where idempotency_key='turn-0001:cart')
  and not exists(select 1 from public.commerce_orders where order_ref='ORD-1'), 'amount mismatch goes to review without an order');

-- Second checkout: a clean payment and a replayed event
select public.commerce_create_checkout('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b01','fake','turn-0002:cart',
  'TRY','[{"sku":"KAHVE-1","name":"Kahve","quantity":1,"unitPriceMinor":12950}]',repeat('1',64));
select public.commerce_confirm_checkout('a0000000-0000-4000-8000-000000000001',(select id from public.commerce_checkouts where idempotency_key='turn-0002:cart'),
  'e6200000-0000-4000-8000-000000000b01',repeat('1',64),'chk-0002','https://pay.example.test/c/chk-0002');
select is(public.commerce_apply_payment_event('fake','evt-0002','chk-0002','succeeded',12950,'TRY','ORD-2',encode(sha256('a-contact'::bytea),'hex')),'paid','matching provider event marks it paid');
select is(public.commerce_apply_payment_event('fake','evt-0002','chk-0002','succeeded',12950,'TRY','ORD-2',encode(sha256('a-contact'::bytea),'hex')),'paid','a replayed event returns the first result');
select is((select count(*)::integer from public.commerce_orders where order_ref='ORD-2'),1,'the replay created no second order');
select is(public.commerce_apply_payment_event('fake','evt-0003','chk-0002','failed',0,'TRY','ORD-2',encode(sha256('a-contact'::bytea),'hex')),'ignored','a late failure cannot undo a paid checkout');
select is(public.commerce_update_order_status('a0000000-0000-4000-8000-000000000001','fake','ORD-2','shipped'),'shipped','provider status update');
select throws_ok($$select public.commerce_update_order_status('b0000000-0000-4000-8000-000000000001','fake','ORD-2','cancelled')$$,
  'P0002','commerce_order_not_found','another tenant cannot touch the order');

-- Verified identity for order status -----------------------------------------------
select ok(set_config('p62.challenge',public.commerce_start_identity_challenge('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e6200000-0000-4000-8000-000000000b01',
  encode(sha256('a-contact'::bytea),'hex'),repeat('9',64))::text,true) is not null, 'identity challenge starts');
select is((select count(*)::integer from public.commerce_verified_order_status('a0000000-0000-4000-8000-000000000001','e6200000-0000-4000-8000-000000000b01',
  current_setting('p62.challenge')::uuid,'ORD-2')),0,'unverified identity sees nothing');
select ok(not public.commerce_verify_identity_challenge('a0000000-0000-4000-8000-000000000001',current_setting('p62.challenge')::uuid,
  'e6200000-0000-4000-8000-000000000b01',repeat('8',64)), 'a wrong code fails');
select ok(not public.commerce_verify_identity_challenge('a0000000-0000-4000-8000-000000000001',current_setting('p62.challenge')::uuid,
  'e6200000-0000-4000-8000-000000000b02',repeat('9',64)), 'the right code from another session fails');
select ok(public.commerce_verify_identity_challenge('a0000000-0000-4000-8000-000000000001',current_setting('p62.challenge')::uuid,
  'e6200000-0000-4000-8000-000000000b01',repeat('9',64)), 'the right code in the same session verifies');
select is((select status from public.commerce_verified_order_status('a0000000-0000-4000-8000-000000000001','e6200000-0000-4000-8000-000000000b01',
  current_setting('p62.challenge')::uuid,'ORD-2')),'shipped','verified owner sees the order status');
select is((select count(*)::integer from public.commerce_verified_order_status('a0000000-0000-4000-8000-000000000001','e6200000-0000-4000-8000-000000000b02',
  current_setting('p62.challenge')::uuid,'ORD-2')),0,'another session cannot reuse the verification');
select is((select count(*)::integer from public.commerce_verified_order_status('b0000000-0000-4000-8000-000000000001','e6200000-0000-4000-8000-000000000b01',
  current_setting('p62.challenge')::uuid,'ORD-2')),0,'another tenant sees nothing');

-- Member reads: tenant A yes, tenant B no ------------------------------------------
reset role;
insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after,refreshed_at) values
  ('e6200000-0000-4000-8000-000000000901','a1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now()),
  ('e6200000-0000-4000-8000-000000000904','b1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now())
on conflict(id) do update set not_after=excluded.not_after;
set local role authenticated;
set local request.jwt.claims='{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6200000-0000-4000-8000-000000000901"}';
select is((select count(*)::integer from public.voice_transcript_segments s join public.voice_sessions v on v.id=s.session_id where v.call_ref_hash=repeat('a',64)),3,'tenant A member reads the transcript');
select throws_ok($$update public.commerce_checkouts set status='paid', paid_at=now() where idempotency_key='turn-0001:cart'$$,
  '42501',null,'a member cannot mark a checkout paid directly');
set local request.jwt.claims='{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e6200000-0000-4000-8000-000000000904"}';
select is((select count(*)::integer from public.voice_sessions where organization_id='a0000000-0000-4000-8000-000000000001')
  + (select count(*)::integer from public.commerce_orders where organization_id='a0000000-0000-4000-8000-000000000001'),0,'tenant B sees no tenant A voice or order rows');
reset role;
set local role anon;
select throws_ok($$select count(*) from public.commerce_orders$$,'42501',null,'anon cannot read orders');

select * from finish();
rollback;
