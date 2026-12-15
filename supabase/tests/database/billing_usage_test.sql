begin;
\ir _support/seed_baseline.psql
select plan(75);

-- Schema, grants and upgrade baseline ------------------------------------------
select ok((select relrowsecurity from pg_class where oid='public.billing_subscriptions'::regclass), 'subscriptions have RLS');
select ok((select relrowsecurity from pg_class where oid='public.usage_ledger'::regclass), 'usage ledger has RLS');
select ok(not has_table_privilege('anon','public.usage_ledger','select,insert,update,delete'), 'anon has no usage access');
select ok(has_table_privilege('authenticated','public.usage_ledger','select') and not has_table_privilege('authenticated','public.usage_ledger','insert,update,delete'), 'browser usage ledger is read-only');
select ok(
  has_function_privilege('service_role','public.apply_billing_event(text,text,uuid,bigint,text,text,text,timestamptz,timestamptz,text,timestamptz)','execute')
  and has_function_privilege('service_role','public.check_entitlement(uuid,text,bigint)','execute')
  and has_function_privilege('service_role','public.widget_post_message_metered(uuid,uuid,text)','execute')
  and has_function_privilege('service_role','public.billing_cost_reconciliation(timestamptz,timestamptz,uuid)','execute'),
  'billing RPCs are executable by the service role');
select ok(
  not has_function_privilege('authenticated','public.apply_billing_event(text,text,uuid,bigint,text,text,text,timestamptz,timestamptz,text,timestamptz)','execute')
  and not has_function_privilege('authenticated','public.check_entitlement(uuid,text,bigint)','execute')
  and not has_function_privilege('authenticated','public.change_subscription_plan(uuid,text,text)','execute')
  and not has_function_privilege('authenticated','public.set_entitlement_override(uuid,text,bigint,bigint,bigint,text,timestamptz)','execute')
  and not has_function_privilege('authenticated','public.billing_usage_overview(uuid)','execute')
  and not has_function_privilege('authenticated','public.widget_post_message_metered(uuid,uuid,text)','execute')
  and not has_function_privilege('anon','public.widget_post_message_metered(uuid,uuid,text)','execute')
  and not has_function_privilege('authenticated','private.consume_entitlement(uuid,text,bigint,text,text,text,timestamptz,boolean)','execute'),
  'browser roles cannot run billing or metering RPCs');
select is((select count(*) from public.plan_entitlements where plan_id='manual_default'),8::bigint,'all required entitlement metrics exist');
select is((select billing_mode from public.billing_subscriptions where organization_id='a0000000-0000-4000-8000-000000000001'),'manual_invoice','existing tenant receives manual invoice mode');
select ok(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='billing_webhook_events' and column_name in ('payload','email','secret')), 'webhook ledger stores no payload, PII or secret');
select is(
  (select used from public.billing_usage_overview('a0000000-0000-4000-8000-000000000001') where metric='site'),
  (select count(*) from public.sites where organization_id='a0000000-0000-4000-8000-000000000001'),
  'stock usage equals the tenant''s current sites');
select is(
  (select used from public.billing_usage_overview('a0000000-0000-4000-8000-000000000001') where metric='seat'),
  (select count(*) from public.memberships where organization_id='a0000000-0000-4000-8000-000000000001'),
  'seat usage equals current memberships');

set local role service_role;
insert into public.billing_plans(id,name,billing_mode) values
  ('test_limited','Test limited','manual_invoice'),
  ('test_tiny','Test tiny','manual_invoice'),
  ('test_flow','Test flow','manual_invoice');
insert into public.plan_entitlements(plan_id,metric,soft_limit,hard_limit,grace_amount)
select 'test_limited', metric,
  case metric when 'site' then 1 when 'message' then 1 end,
  case metric when 'site' then 2 when 'message' then 1 end,
  case metric when 'site' then 1 else 0 end
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) metric;
insert into public.plan_entitlements(plan_id,metric,soft_limit,hard_limit,grace_amount)
select 'test_tiny', metric, null, case when metric='site' then 1 end, 0
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) metric;
insert into public.plan_entitlements(plan_id,metric,soft_limit,hard_limit,grace_amount)
select 'test_flow', metric,
  case metric when 'message' then 1 end,
  case metric when 'message' then 2 when 'storage' then 1000 end, 0
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) metric;

-- Tenant C: soft, grace, hard and durable alerts ------------------------------
insert into public.organizations(id,name,public_name,slug)
values('c0000000-0000-4000-8000-000000000001','Tenant C Internal','Tenant C','tenant-c');
-- New organizations start pending (20261215140000); staff activated this one.
update public.billing_subscriptions set status='active' where organization_id='c0000000-0000-4000-8000-000000000001';
select ok(public.change_subscription_plan('c0000000-0000-4000-8000-000000000001','test_limited','SALES_APPROVED') > 1, 'operator changes a manual invoice plan');
insert into public.sites(id,organization_id,name,public_name,widget_title)
values('c0000000-0000-4000-8000-000000000101','c0000000-0000-4000-8000-000000000001','C Site One','C Site One','C Assistant');
select is((select sum(quantity) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site'),1::numeric,'first costly action is metered');
select is((select count(*) from public.usage_alerts where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site' and kind='soft_limit'),1::bigint,'soft limit creates one alert');
insert into public.sites(id,organization_id,name,public_name,widget_title) values
('c0000000-0000-4000-8000-000000000102','c0000000-0000-4000-8000-000000000001','C Site Two','C Site Two','C Assistant'),
('c0000000-0000-4000-8000-000000000103','c0000000-0000-4000-8000-000000000001','C Site Three','C Site Three','C Assistant');
select is((select sum(quantity) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site'),3::numeric,'grace permits bounded overage');
select throws_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title)
values('c0000000-0000-4000-8000-000000000104','c0000000-0000-4000-8000-000000000001','C Site Four','C Site Four','C Assistant')$$,
  'P0001','quota_exceeded','hard limit rejects costly action');
select is((select sum(quantity) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site'),3::numeric,'rejected action does not change usage');
select is((select threshold from public.usage_alerts where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site' and kind='hard_limit'),2::bigint,'hard limit alert survives the rejected insert');

-- Stock metrics are cumulative and released on delete.
delete from public.sites where id='c0000000-0000-4000-8000-000000000103';
select is((select used from public.billing_usage_overview('c0000000-0000-4000-8000-000000000001') where metric='site'),2::bigint,'deleting a site releases its stock usage');
select is((select count(*) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='site' and quantity<0),1::bigint,'release is an append-only negative row');
select lives_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title)
values('c0000000-0000-4000-8000-000000000104','c0000000-0000-4000-8000-000000000001','C Site Four','C Site Four','C Assistant')$$,
  'released capacity can be used again');
insert into public.memberships(organization_id,user_id,role)
values('c0000000-0000-4000-8000-000000000001','a2222222-2222-4222-8222-222222222222','viewer');
delete from public.memberships where organization_id='c0000000-0000-4000-8000-000000000001' and user_id='a2222222-2222-4222-8222-222222222222';
select is((select used from public.billing_usage_overview('c0000000-0000-4000-8000-000000000001') where metric='seat'),0::bigint,'removed seat is released');
insert into public.memberships(organization_id,user_id,role)
values('c0000000-0000-4000-8000-000000000001','a2222222-2222-4222-8222-222222222222','viewer');
select is((select used from public.billing_usage_overview('c0000000-0000-4000-8000-000000000001') where metric='seat'),1::bigint,'re-added seat is counted again, not deduplicated away');

-- Widget: message quota ends in a human handoff, never a generic failure.
reset role;
insert into public.site_keys (id, organization_id, site_id, public_key, environment)
values ('c0000000-0000-4000-8000-000000000501','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101','cael_pk_c0000000000000000000000000000501','production');
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
values ('c0000000-0000-4000-8000-000000000511','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101','c0000000-0000-4000-8000-000000000501','f0000000-0000-4000-8000-0000000c0511','https://c.example.test', now() + interval '30 minutes');
insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('c0000000-0000-4000-8000-000000000521','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101', repeat('c', 43));
insert into public.visitor_sessions (organization_id, site_id, widget_session_id, visitor_id, resumed)
values ('c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101','c0000000-0000-4000-8000-000000000511','c0000000-0000-4000-8000-000000000521', false);
set local role service_role;
select is((select outcome from public.widget_post_message_metered('c0000000-0000-4000-8000-000000000511','c0000000-0000-4000-8000-000000000551','Fiyat bilgisi alabilir miyim?')),'claimed','message inside quota reaches the agent');
select is((select outcome from public.widget_post_message_metered('c0000000-0000-4000-8000-000000000511','c0000000-0000-4000-8000-000000000552','Bir sorum daha var')),'quota_handoff','over-quota message is handed to a human');
select is((select handoff_state || ':' || handoff_reason from public.conversations where visitor_id='c0000000-0000-4000-8000-000000000521'),'human:quota_exceeded','conversation is owned by a human after the quota');
select is((select count(*) from public.messages m join public.conversations c on c.id=m.conversation_id where c.visitor_id='c0000000-0000-4000-8000-000000000521' and m.role='visitor'),2::bigint,'visitor message is kept for the human');
select is((select count(*) from public.messages m join public.conversations c on c.id=m.conversation_id where c.visitor_id='c0000000-0000-4000-8000-000000000521' and m.role='assistant'),1::bigint,'no model reply is claimed past the quota');
select is((select count(*) from public.usage_alerts where organization_id='c0000000-0000-4000-8000-000000000001' and metric='message' and kind='hard_limit'),1::bigint,'message hard-limit alert is durable');
select is((select count(*) from public.audit_events where organization_id='c0000000-0000-4000-8000-000000000001' and action='conversation.handoff_requested' and metadata->>'reason_code'='quota_exceeded'),1::bigint,'quota handoff is audited with a reason code');
select is((select outcome from public.widget_post_message_metered('c0000000-0000-4000-8000-000000000511','c0000000-0000-4000-8000-000000000552','Bir sorum daha var')),'human_active','resend of the handed-off message is idempotent');

-- LLM cost is measured exactly once, even past a limit.
insert into public.llm_call_metrics(id,organization_id,site_id,request_id,trace_id,provider,model,purpose,attempt,outcome,input_tokens,output_tokens,cached_input_tokens,latency_ms,cost_micros,pricing_version,is_simulated)
values
  ('c0000000-0000-4000-8000-000000000601','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101',gen_random_uuid(),repeat('a',32),'test','test-model','answer',1,'completed',10,4,0,20,123,'test-v1',false),
  ('c0000000-0000-4000-8000-000000000602','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101',gen_random_uuid(),repeat('b',32),'test','test-model','answer',1,'completed',10,4,0,20,999,'test-v1',true);
select is((select sum(quantity) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='llm_cost_micros'),123::numeric,'only real LLM cost is metered');
select ok(public.set_entitlement_override('c0000000-0000-4000-8000-000000000001','llm_cost_micros',null,100,0,'COST_CAP_TEST',now()+interval '1 day') is not null,'service admin can set an expiring override');
select lives_ok($$insert into public.llm_call_metrics(id,organization_id,site_id,request_id,trace_id,provider,model,purpose,attempt,outcome,input_tokens,output_tokens,cached_input_tokens,latency_ms,cost_micros,pricing_version,is_simulated)
values('c0000000-0000-4000-8000-000000000603','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101',gen_random_uuid(),repeat('c',32),'test','test-model','answer',1,'completed',10,4,0,20,50,'test-v1',false)$$,
  'incurred cost past the cap is still recorded');
select is((select sum(quantity) from public.usage_ledger where organization_id='c0000000-0000-4000-8000-000000000001' and metric='llm_cost_micros'),173::numeric,'cost ledger keeps every real call');
select is((select allowed from public.check_entitlement('c0000000-0000-4000-8000-000000000001','llm_cost_micros',1)),false,'pre-call entitlement check blocks new model spend over the cap');
select is((select count(*) from public.usage_ledger where idempotency_key='llm:c0000000-0000-4000-8000-000000000601'),1::bigint,'LLM cost is counted once');
select throws_ok($$update public.usage_ledger set quantity=999 where idempotency_key='llm:c0000000-0000-4000-8000-000000000601'$$,
  '55000','usage_ledger_append_only','raw usage cannot be rewritten');

-- Tenant based cost reconciliation.
select is(
  (select delta from public.billing_cost_reconciliation(now()-interval '1 day', now()+interval '1 day','c0000000-0000-4000-8000-000000000001') where metric='llm_cost_micros'),
  0::bigint,'tenant LLM cost reconciles exactly');
select is(
  (select source_total || '/' || ledger_total from public.billing_cost_reconciliation(now()-interval '1 day', now()+interval '1 day','c0000000-0000-4000-8000-000000000001') where metric='message'),
  '2/2','tenant message usage reconciles with stored visitor messages');
select is_empty($$select organization_id from public.billing_cost_reconciliation(now()-interval '1 day', now()+interval '1 day','c0000000-0000-4000-8000-000000000001') where organization_id <> 'c0000000-0000-4000-8000-000000000001'$$,
  'tenant reconciliation never includes another tenant');
select is_empty($$select organization_id from public.billing_cost_reconciliation('-infinity','infinity') where delta <> 0$$,
  'every tenant reconciles with zero delta');

-- Webhooks: duplicate, out-of-order, conflict and pause.
select is(public.apply_billing_event('testpay','evt_10','c0000000-0000-4000-8000-000000000001',10,'subscription_updated','test_limited','active',date_trunc('month',now()),date_trunc('month',now())+interval '1 month',repeat('a',64),now()),true,'new webhook event applies');
select is(public.apply_billing_event('testpay','evt_10','c0000000-0000-4000-8000-000000000001',10,'subscription_updated','test_limited','active',date_trunc('month',now()),date_trunc('month',now())+interval '1 month',repeat('a',64),now()),false,'duplicate webhook is a no-op');
select is((select count(*) from public.billing_webhook_events where event_id='evt_10'),1::bigint,'duplicate webhook is stored once');
select is(public.apply_billing_event('testpay','evt_09','c0000000-0000-4000-8000-000000000001',9,'subscription_paused','test_limited','paused',date_trunc('month',now()),date_trunc('month',now())+interval '1 month',repeat('b',64),now()),false,'out-of-order webhook is ignored');
select is((select status from public.billing_subscriptions where organization_id='c0000000-0000-4000-8000-000000000001'),'active','out-of-order event cannot roll state back');
select is((select outcome from public.billing_webhook_events where event_id='evt_09'),'out_of_order','out-of-order event remains auditable');
select throws_ok($$select public.apply_billing_event('testpay','evt_10','c0000000-0000-4000-8000-000000000001',10,'subscription_updated','test_tiny','active',date_trunc('month',now()),date_trunc('month',now())+interval '1 month',repeat('c',64),now())$$,
  '40001','billing_event_idempotency_conflict','changed payload under a seen event id conflicts');
select is(public.apply_billing_event('testpay','evt_11','c0000000-0000-4000-8000-000000000001',11,'subscription_paused','test_limited','paused',date_trunc('month',now()),date_trunc('month',now())+interval '1 month',repeat('d',64),now()),true,'newer pause event applies');
select throws_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title) values('c0000000-0000-4000-8000-000000000105','c0000000-0000-4000-8000-000000000001','C Site Five','C Site Five','C Assistant')$$,
  'P0001','entitlement_inactive','paused subscription blocks new costly actions');
select lives_ok($$delete from public.sites where id='c0000000-0000-4000-8000-000000000104'$$,'releases still work while paused');
select throws_ok($$select public.change_subscription_plan('c0000000-0000-4000-8000-000000000001','test_tiny','SALES_APPROVED')$$,
  'P0001','billing_provider_owned','provider-owned plan cannot be changed manually');

-- Tenant D: plan downgrade keeps history and blocks the next over-limit action.
insert into public.organizations(id,name,public_name,slug)
values('d0000000-0000-4000-8000-000000000001','Tenant D Internal','Tenant D','tenant-d');
-- New organizations start pending (20261215140000); staff activated this one.
update public.billing_subscriptions set status='active' where organization_id='d0000000-0000-4000-8000-000000000001';
do $$ begin perform public.change_subscription_plan('d0000000-0000-4000-8000-000000000001','test_limited','SALES_APPROVED'); end $$;
insert into public.sites(id,organization_id,name,public_name,widget_title) values
('d0000000-0000-4000-8000-000000000101','d0000000-0000-4000-8000-000000000001','D Site One','D Site One','D Assistant'),
('d0000000-0000-4000-8000-000000000102','d0000000-0000-4000-8000-000000000001','D Site Two','D Site Two','D Assistant'),
('d0000000-0000-4000-8000-000000000103','d0000000-0000-4000-8000-000000000001','D Site Three','D Site Three','D Assistant');
do $$ begin perform public.change_subscription_plan('d0000000-0000-4000-8000-000000000001','test_tiny','PLAN_DOWNGRADE'); end $$;
select is((select used from public.billing_usage_overview('d0000000-0000-4000-8000-000000000001') where metric='site'),3::bigint,'downgrade keeps existing usage');
select throws_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title)
values('d0000000-0000-4000-8000-000000000104','d0000000-0000-4000-8000-000000000001','D Site Four','D Site Four','D Assistant')$$,
  'P0001','quota_exceeded','plan downgrade blocks the next over-limit action');
delete from public.sites where id in ('d0000000-0000-4000-8000-000000000102','d0000000-0000-4000-8000-000000000103');
select throws_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title)
values('d0000000-0000-4000-8000-000000000104','d0000000-0000-4000-8000-000000000001','D Site Four','D Site Four','D Assistant')$$,
  'P0001','quota_exceeded','at the lower ceiling the tenant stays blocked');
select ok((select public.set_entitlement_override('d0000000-0000-4000-8000-000000000001','site',null,3,0,'SUPPORT_APPROVED',now()+interval '1 day')) is not null,'admin override raises the ceiling');
select lives_ok($$insert into public.sites(id,organization_id,name,public_name,widget_title)
values('d0000000-0000-4000-8000-000000000104','d0000000-0000-4000-8000-000000000001','D Site Four','D Site Four','D Assistant')$$,
  'override permits the action without free text or secret');
select is((select overridden from public.billing_usage_overview('d0000000-0000-4000-8000-000000000001') where metric='site'),true,'overview reports the active override');

-- Tenant E: refusal is an outcome, idempotency and period semantics.
-- The metering core is private: only database owners and triggers call it.
reset role;
insert into public.organizations(id,name,public_name,slug)
values('e0000000-0000-4000-8000-000000000001','Tenant E Internal','Tenant E','tenant-e');
-- New organizations start pending (20261215140000); staff activated this one.
update public.billing_subscriptions set status='active' where organization_id='e0000000-0000-4000-8000-000000000001';
do $$ begin perform public.change_subscription_plan('e0000000-0000-4000-8000-000000000001','test_flow','SALES_APPROVED'); end $$;
select is((select string_agg(outcome, ',' order by n) from (
  select 1 n, outcome from private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',1,'message:e-proof-1','message','e-proof-1')
  union all select 2, outcome from private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',1,'message:e-proof-2','message','e-proof-2')
  union all select 3, outcome from private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',1,'message:e-proof-3','message','e-proof-3')) s),
  'consumed,consumed,rejected','refusal is returned as an outcome, not an exception');
select is((select count(*) from public.usage_alerts where organization_id='e0000000-0000-4000-8000-000000000001' and kind='hard_limit' and metric='message'),1::bigint,'returned refusal keeps one hard-limit alert');
select is((select outcome from private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',1,'message:e-proof-2','message','e-proof-2')),'duplicate','duplicate consumption is a no-op');
select throws_ok($$select private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',2,'message:e-proof-2','message','e-proof-2')$$,
  '40001','usage_idempotency_conflict','changed duplicate conflicts');
select throws_ok($$select private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',-1,'message:e-negative','message','e-negative')$$,
  '22023','usage_invalid','flow usage cannot be released');
select is((select allowed from public.check_entitlement('e0000000-0000-4000-8000-000000000001','storage',5000)),false,'oversized upload is refused before it runs');
select is((select used || '/' || threshold from public.usage_alerts where organization_id='e0000000-0000-4000-8000-000000000001' and metric='storage' and kind='hard_limit'),'0/1000','a refused jump past the limit is still alerted');
insert into public.sites(id,organization_id,name,public_name,widget_title)
values('e0000000-0000-4000-8000-000000000101','e0000000-0000-4000-8000-000000000001','E Site','E Site','E Assistant');
select is((select outcome from private.consume_entitlement('e0000000-0000-4000-8000-000000000001','message',1,'message:e-next-period','message','e-next-period',date_trunc('month',now())+interval '1 month 1 day')),'consumed','a new period opens a fresh message allowance');
select is((select string_agg(metric || '=' || used, ',' order by metric) from public.billing_usage_overview('e0000000-0000-4000-8000-000000000001') where metric in ('message','site')),
  'message=1,site=1','flow usage resets per period while stock usage carries over');

-- Browser roles ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims='{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select is((select count(*) from public.billing_subscriptions),1::bigint,'tenant owner sees only own subscription');
select ok(exists(select 1 from public.usage_ledger where organization_id='a0000000-0000-4000-8000-000000000001'),'tenant owner reads own usage');
select is_empty($$select organization_id from public.usage_ledger where organization_id<>'a0000000-0000-4000-8000-000000000001'$$,'tenant owner cannot read another tenant usage');
select throws_ok($$insert into public.usage_ledger(organization_id,metric,quantity,idempotency_key,source,source_id,period_start,period_end)
values('a0000000-0000-4000-8000-000000000001','site',-1,'forged:usage','site','forged',now(),now()+interval '1 month')$$,
  '42501','permission denied for table usage_ledger','browser cannot forge usage');
select throws_ok($$select public.check_entitlement('a0000000-0000-4000-8000-000000000001','site',1)$$,
  '42501',null,'browser cannot probe or write alerts through the entitlement RPC');
set local request.jwt.claims='{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select is_empty($$select id from public.entitlement_overrides$$,'viewer cannot read admin overrides');

set local role anon;
select throws_ok($$select count(*) from public.billing_subscriptions$$,'42501','permission denied for table billing_subscriptions','anonymous subscription read is denied');

select * from finish();
rollback;
