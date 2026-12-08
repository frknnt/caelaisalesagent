-- P6.3 flow canvas and template marketplace: the canvas saves through the
-- existing conversion schema RPCs; cycles, dead ends, unreachable branches and
-- broken connectors are refused; rollback restores the previous version and
-- its canvas; templates carry no tenant bindings, are scanned in the database,
-- and a public version is usable only after an outside reviewer approves it.
begin;
\ir _support/seed_baseline.psql
select plan(75);

\set def1 '{"contractVersion":1,"title":"Lead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","interest"]},{"id":"needs_step","title":"Needs","fieldIds":["details"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"interest","type":"select","label":"Interest","required":true,"options":[{"value":"demo","label":"Demo"},{"value":"pricing","label":"Pricing"}]},{"id":"details","type":"textarea","label":"Details","required":false,"conditions":[{"fieldId":"interest","operator":"equals","value":"demo"}]}],"successAction":{"type":"message","message":"Thanks"}}'
\set def2 '{"contractVersion":1,"title":"Lead v2","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","interest"]},{"id":"needs_step","title":"Needs","fieldIds":["details"]}],"fields":[{"id":"work_email","type":"email","label":"Business email","required":true},{"id":"interest","type":"select","label":"Interest","required":true,"options":[{"value":"demo","label":"Demo"},{"value":"pricing","label":"Pricing"}]},{"id":"details","type":"textarea","label":"Details","required":true,"conditions":[{"fieldId":"interest","operator":"equals","value":"demo"}]}],"successAction":{"type":"handoff","message":"A person will continue"}}'
\set self_cycle '{"contractVersion":1,"title":"Cycle","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","details"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"details","type":"text","label":"Details","required":false,"conditions":[{"fieldId":"details","operator":"is_set"}]}],"successAction":{"type":"message","message":"Thanks"}}'
\set back_cycle '{"contractVersion":1,"title":"Cycle","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","details"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true,"conditions":[{"fieldId":"details","operator":"is_set"}]},{"id":"details","type":"text","label":"Details","required":false,"conditions":[{"fieldId":"work_email","operator":"is_set"}]}],"successAction":{"type":"message","message":"Thanks"}}'
\set unreachable_def '{"contractVersion":1,"title":"Dead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["interest","details"]}],"fields":[{"id":"interest","type":"select","label":"Interest","required":true,"options":[{"value":"demo","label":"Demo"}]},{"id":"details","type":"text","label":"Details","required":false,"conditions":[{"fieldId":"interest","operator":"equals","value":"support"}]}],"successAction":{"type":"message","message":"Thanks"}}'
\set secret_def '{"contractVersion":1,"title":"Leaky","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email"]}],"fields":[{"id":"work_email","type":"email","label":"Key sk_live_abcdefghijkl123","required":true}],"successAction":{"type":"message","message":"Thanks"}}'
\set pii_def '{"contractVersion":1,"title":"Contact","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email"]}],"fields":[{"id":"work_email","type":"email","label":"Or write to sales@tenant-a.example","required":true}],"successAction":{"type":"message","message":"Thanks"}}'
\set script_def '{"contractVersion":1,"title":"Script","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email"]}],"fields":[{"id":"work_email","type":"email","label":"<script>alert(1)</script>","required":true}],"successAction":{"type":"message","message":"Thanks"}}'
\set redos_def '{"contractVersion":1,"title":"Pattern","steps":[{"id":"contact_step","title":"Contact","fieldIds":["code"]}],"fields":[{"id":"code","type":"text","label":"Code","required":true,"validations":{"pattern":"^(a+)+$"}}],"successAction":{"type":"message","message":"Thanks"}}'
\set layout_ok '{"positions":{"step:contact_step":{"x":10,"y":20},"field:work_email":{"x":40,"y":80},"tool:crm_push":{"x":5,"y":5}},"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"a0000000-0000-4000-8000-000000006301","stepId":"needs_step"},{"nodeId":"route_sales","kind":"route","targetId":"a0000000-0000-4000-8000-000000006311","stepId":"needs_step"}]}'
\set layout_b_conn '{"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"b0000000-0000-4000-8000-000000006304","stepId":"needs_step"}]}'
\set layout_disabled '{"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"a0000000-0000-4000-8000-000000006302","stepId":"needs_step"}]}'
\set layout_expired '{"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"a0000000-0000-4000-8000-000000006303","stepId":"needs_step"}]}'
\set layout_missing '{"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"a0000000-0000-4000-8000-000000006399","stepId":"needs_step"}]}'
\set layout_detached '{"bindings":[{"nodeId":"crm_push","kind":"tool","targetId":"a0000000-0000-4000-8000-000000006301","stepId":"gone_step"}]}'
\set layout_result '{"bindings":[{"nodeId":"show_result","kind":"result","targetId":"a0000000-0000-4000-8000-000000006399","stepId":"needs_step"}]}'
\set layout_bad '{"positions":{"step:contact_step":{"x":"10","y":20}},"extra":true}'

-- Structure, RLS and grants ------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.marketplace_reviewers'::regclass, 'public.flow_canvas_overlays'::regclass, 'public.flow_templates'::regclass,
  'public.flow_template_versions'::regclass, 'public.flow_template_clones'::regclass, 'public.flow_template_events'::regclass)),
  'every P6.3 table has RLS');
select ok(not has_table_privilege('anon', 'public.flow_templates', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.flow_canvas_overlays', 'select'),
  'anon has no canvas or template privileges');
select ok(has_table_privilege('authenticated', 'public.flow_template_versions', 'select')
  and not has_table_privilege('authenticated', 'public.flow_template_versions', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.flow_canvas_overlays', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.flow_templates', 'insert,update,delete'),
  'members are read-only; writes go through RPCs');
select ok(not has_table_privilege('authenticated', 'public.marketplace_reviewers', 'select,insert,delete')
  and has_table_privilege('service_role', 'public.marketplace_reviewers', 'insert'),
  'the reviewer list is managed by Cael staff only');
select ok(not has_table_privilege('service_role', 'public.flow_template_versions', 'insert,update,delete')
  and not has_function_privilege('service_role', 'public.review_flow_template_version(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.clone_flow_template(uuid,uuid,text)', 'execute'),
  'no automatic or anonymous path publishes or clones a template');
select ok(not has_function_privilege('authenticated', 'private.scan_flow_template(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.flow_canvas_problems(uuid,uuid,jsonb,jsonb)', 'execute'),
  'private scan and problem helpers are not callable');

-- Scanner rules ------------------------------------------------------------------------------
select is((select jsonb_agg(f->>'code') from jsonb_array_elements(private.scan_flow_template(jsonb_build_object('definition', :'secret_def'::jsonb))) f),
  '["secret_key"]'::jsonb, 'an API key in a label is a secret finding');
select ok(private.scan_flow_template(jsonb_build_object('definition', :'secret_def'::jsonb))::text !~ 'sk_live',
  'findings never echo the secret');
select is((select jsonb_agg(f->>'code') from jsonb_array_elements(private.scan_flow_template(jsonb_build_object('definition', :'script_def'::jsonb))) f),
  '["script_injection"]'::jsonb, 'a script tag is a malware finding');
select is((select jsonb_agg(f->>'code') from jsonb_array_elements(private.scan_flow_template(jsonb_build_object('definition', :'redos_def'::jsonb))) f),
  '["unsafe_pattern"]'::jsonb, 'a nested quantifier pattern is a ReDoS finding');
select is(private.scan_flow_template(jsonb_build_object('definition', :'def1'::jsonb)), '[]'::jsonb,
  'a clean schema has no findings');

-- Fixtures ------------------------------------------------------------------------------
insert into auth.sessions(id, user_id, created_at, updated_at, aal, not_after, refreshed_at) values
  ('e6300000-0000-4000-8000-000000000901', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e6300000-0000-4000-8000-000000000902', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e6300000-0000-4000-8000-000000000903', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e6300000-0000-4000-8000-000000000904', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e6300000-0000-4000-8000-000000000905', 'a3333333-3333-4333-8333-333333333333', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after;
insert into public.connector_configs (id, organization_id, kind, name, endpoint_url, vault_secret_id, enabled, token_expires_at) values
  ('a0000000-0000-4000-8000-000000006301', 'a0000000-0000-4000-8000-000000000001', 'generic_crm', 'P63 CRM', 'https://crm.example.test/', vault.create_secret('p63-a'), true, null),
  ('a0000000-0000-4000-8000-000000006302', 'a0000000-0000-4000-8000-000000000001', 'webhook', 'P63 disabled', 'https://hook.example.test/', vault.create_secret('p63-b'), false, null),
  ('a0000000-0000-4000-8000-000000006303', 'a0000000-0000-4000-8000-000000000001', 'calendar', 'P63 expired', 'https://cal.example.test/', vault.create_secret('p63-c'), true, now() - interval '1 hour'),
  ('b0000000-0000-4000-8000-000000006304', 'b0000000-0000-4000-8000-000000000001', 'generic_crm', 'P63 B CRM', 'https://crm-b.example.test/', vault.create_secret('p63-d'), true, null);
insert into public.qualification_rubrics (id, organization_id, site_id, rubric_key, name) values
  ('a0000000-0000-4000-8000-000000006311', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'p63-route', 'P63 route');
insert into public.marketplace_reviewers (user_id) values
  ('b1111111-1111-4111-8111-111111111111'), ('a3333333-3333-4333-8333-333333333333');

-- Canvas: owner saves with tool and route bindings --------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000901"}';
select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 canvas form', :'def1'::jsonb, :'layout_ok'::jsonb) as v1 \gset
select schema_id as canvas_schema from public.conversion_schema_versions where id = :'v1' \gset
select is((select definition from public.conversion_schema_versions where id = :'v1'), :'def1'::jsonb,
  'canvas save stores the schema unchanged through the P2.1 RPC');
select is((select jsonb_array_length(layout->'bindings') from public.flow_canvas_overlays where version_id = :'v1'), 2,
  'the overlay keeps tool and route bindings for that version');
select is((select action from public.conversion_schema_events where to_version_id = :'v1'), 'draft_saved',
  'the canvas draft is a normal schema version event');

-- Cycle, dead end, unreachable and invalid layout --------------------------------------------------
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 self', '$$ || :'self_cycle' || $$'::jsonb, '{}'::jsonb)$$,
  '22023', 'invalid_conversion_schema', 'a condition on itself (cycle) is refused');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 back', '$$ || :'back_cycle' || $$'::jsonb, '{}'::jsonb)$$,
  '22023', 'invalid_conversion_schema', 'a condition on a later field (back edge cycle) is refused');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 detached', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_detached' || $$'::jsonb)$$,
  '22023', 'flow_dead_end', 'a node attached to a missing step is a dead end');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 dead', '$$ || :'unreachable_def' || $$'::jsonb, '{}'::jsonb)$$,
  '22023', 'flow_unreachable_field', 'a condition no option can satisfy is refused');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 layout', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_bad' || $$'::jsonb)$$,
  '22023', 'flow_invalid_layout', 'an invalid layout is refused');

-- Broken connector ---------------------------------------------------------------------------
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 b conn', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_b_conn' || $$'::jsonb)$$,
  '22023', 'flow_broken_connector', 'another tenant''s connector cannot be bound');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 disabled', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_disabled' || $$'::jsonb)$$,
  '22023', 'flow_broken_connector', 'a disabled connector is broken');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 expired', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_expired' || $$'::jsonb)$$,
  '22023', 'flow_broken_connector', 'a connector with an expired token is broken');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 missing', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_missing' || $$'::jsonb)$$,
  '22023', 'flow_broken_connector', 'a deleted connector is broken');
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 result', '$$ || :'def1' || $$'::jsonb, '$$ || :'layout_result' || $$'::jsonb)$$,
  '22023', 'flow_missing_result_template', 'a result node needs a published result template of this site');

-- Publish re-checks the connector at publish time -----------------------------------------------
reset role;
update public.connector_configs set enabled = false where id = 'a0000000-0000-4000-8000-000000006301';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000901"}';
select throws_ok($$select public.publish_flow_canvas_version('$$ || :'canvas_schema' || $$', '$$ || :'v1' || $$')$$,
  '22023', 'flow_broken_connector', 'publishing is refused when a bound connector broke after the draft');
select is((select published_version_id from public.conversion_schemas where id = :'canvas_schema'), null::uuid,
  'nothing was published while the connector was broken');
reset role;
update public.connector_configs set enabled = true where id = 'a0000000-0000-4000-8000-000000006301';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000901"}';
select lives_ok($$select public.publish_flow_canvas_version('$$ || :'canvas_schema' || $$', '$$ || :'v1' || $$')$$,
  'publishing works once the connector is healthy');

-- Rollback --------------------------------------------------------------------------------------
select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', :'canvas_schema', null, 'P63 canvas form', :'def2'::jsonb, '{"positions":{"step:contact_step":{"x":300,"y":20}}}'::jsonb) as v2 \gset
select public.publish_flow_canvas_version(:'canvas_schema', :'v2');
select is((select definition->>'title' from public.conversion_schema_versions v join public.conversion_schemas s on s.published_version_id = v.id where s.id = :'canvas_schema'),
  'Lead v2', 'version 2 is live');
select lives_ok($$select public.rollback_conversion_schema_version('$$ || :'canvas_schema' || $$', '$$ || :'v1' || $$')$$,
  'the existing rollback RPC rolls a canvas version back');
select is((select published_version_id from public.conversion_schemas where id = :'canvas_schema'), :'v1'::uuid,
  'rollback makes version 1 live again');
select is((select definition from public.conversion_schema_versions where id = :'v1'), :'def1'::jsonb,
  'rolled back definition is byte-for-byte version 1');
select is((select layout from public.flow_canvas_overlays where version_id = :'v1'),
  (:'layout_ok'::jsonb), 'version 1 canvas (positions and bindings) comes back with it');
select is((select layout->'positions'->'step:contact_step'->>'x' from public.flow_canvas_overlays where version_id = :'v2'), '300',
  'version 2 canvas stays in history');

-- Canvas access control -----------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"e6300000-0000-4000-8000-000000000903"}';
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 viewer', '$$ || :'def1' || $$'::jsonb, '{}'::jsonb)$$,
  '42501', 'flow_permission_denied', 'a viewer cannot save a canvas');
select is((select count(*)::int from public.flow_canvas_overlays where schema_id = :'canvas_schema'), 2,
  'a viewer can read the canvas of its own tenant');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000904"}';
select throws_ok($$select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 tenant b', '$$ || :'def1' || $$'::jsonb, '{}'::jsonb)$$,
  '42501', 'flow_permission_denied', 'tenant B cannot save on a tenant A site');
select is((select count(*)::int from public.flow_canvas_overlays where schema_id = :'canvas_schema'), 0,
  'tenant B cannot read tenant A canvas');
select throws_ok($$select public.publish_flow_canvas_version('$$ || :'canvas_schema' || $$', '$$ || :'v2' || $$')$$,
  '42501', 'flow_permission_denied', 'tenant B cannot publish tenant A canvas');

-- Templates: tenant leakage and scan -----------------------------------------------------------
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000901"}';
select public.create_flow_template(:'v1', 'P63 private lead', 'Two step lead form', 'private', null, null) as private_template \gset
select id as private_v1 from public.flow_template_versions where template_id = :'private_template' and version = 1 \gset
select is((select layout->'bindings' from public.flow_template_versions where id = :'private_v1'), '[]'::jsonb,
  'tool and route bindings are stripped from template content');
select ok((select (definition::text || layout::text) !~ '6301|6311|a0000000-0000-4000-8000' from public.flow_template_versions where id = :'private_v1'),
  'no tenant connector, rubric or organization id is copied into the template');
select ok((select layout->'positions' ? 'step:contact_step' and not (layout->'positions' ? 'tool:crm_push') from public.flow_template_versions where id = :'private_v1'),
  'schema node positions are kept, tenant binding node positions are not');
select is((select review_status || '/' || scan_status from public.flow_template_versions where id = :'private_v1'), 'not_required/passed',
  'a clean private template is usable inside its own organization');

-- Secret and malware scanning block publication -------------------------------------------------
select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 secret form', :'secret_def'::jsonb, '{}'::jsonb) as secret_version \gset
select public.create_flow_template(:'secret_version', 'P63 secret template', '', 'private', null, null) as secret_template \gset
select is((select review_status || '/' || scan_status from public.flow_template_versions where template_id = :'secret_template'), 'blocked/failed',
  'a secret blocks even a private template');
select is((select published_version from public.flow_templates where id = :'secret_template'), null::integer,
  'a blocked template is not published');
select ok((select scan_findings::text !~ 'sk_live' from public.flow_template_versions where template_id = :'secret_template'),
  'stored findings do not contain the secret');
select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 script form', :'script_def'::jsonb, '{}'::jsonb) as script_version \gset
select public.create_flow_template(:'script_version', 'P63 script template', '', 'public', 'Partner Co', 'https://partner.example') as script_template \gset
select is((select review_status from public.flow_template_versions where template_id = :'script_template'), 'blocked',
  'script injection blocks a public template before review');
select public.save_flow_canvas_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P63 pii form', :'pii_def'::jsonb, '{}'::jsonb) as pii_version \gset
select public.create_flow_template(:'pii_version', 'P63 pii public', '', 'public', null, null) as pii_public \gset
select public.create_flow_template(:'pii_version', 'P63 pii private', '', 'private', null, null) as pii_private \gset
select is((select review_status from public.flow_template_versions where template_id = :'pii_public'), 'blocked',
  'tenant contact data blocks a public template');
select is((select review_status from public.flow_template_versions where template_id = :'pii_private'), 'not_required',
  'the same contact data may stay in a private template of its own tenant');

-- Public template: pending until an outside human reviewer approves -------------------------------
select public.create_flow_template(:'v1', 'P63 public lead', 'Lead form for agencies', 'public', 'Partner Co', 'https://partner.example/flows') as public_template \gset
select id as public_v1 from public.flow_template_versions where template_id = :'public_template' and version = 1 \gset
select is((select review_status from public.flow_template_versions where id = :'public_v1'), 'pending',
  'a clean public template waits for review');
select throws_ok($$select public.review_flow_template_version('$$ || :'public_v1' || $$', 'approved', 'Looks fine')$$,
  '42501', 'flow_review_permission_denied', 'the author is not a reviewer and cannot approve');
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"e6300000-0000-4000-8000-000000000902"}';
select throws_ok($$select public.create_flow_template('$$ || :'v1' || $$', 'P63 editor public', '', 'public', null, null)$$,
  '42501', 'flow_permission_denied', 'an editor cannot publish to the public marketplace');
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"e6300000-0000-4000-8000-000000000905"}';
select throws_ok($$select public.review_flow_template_version('$$ || :'public_v1' || $$', 'approved', 'Own org')$$,
  '42501', 'flow_review_own_template', 'a reviewer cannot approve a template of its own organization');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000904"}';
select throws_ok($$select public.clone_flow_template('$$ || :'public_v1' || $$', 'b0000000-0000-4000-8000-000000000101', 'P63 early clone')$$,
  'P0002', 'flow_template_not_available', 'an unreviewed public version cannot be cloned');
select throws_ok($$select public.clone_flow_template('$$ || :'private_v1' || $$', 'b0000000-0000-4000-8000-000000000101', 'P63 private clone')$$,
  'P0002', 'flow_template_not_available', 'another tenant''s private template cannot be cloned');
select is((select count(*)::int from public.flow_templates where id = :'private_template'), 0,
  'another tenant cannot see a private template');
select throws_ok($$select public.review_flow_template_version('$$ || :'public_v1' || $$', 'approved', '')$$,
  '22023', 'flow_review_note_required', 'approval needs a review note');
select lives_ok($$select public.review_flow_template_version('$$ || :'public_v1' || $$', 'approved', 'Checked fields and copy')$$,
  'an outside reviewer approves a scanned public template');
select is((select published_version from public.flow_templates where id = :'public_template'), 1,
  'the approved version is the published version');
select throws_ok($$select public.review_flow_template_version('$$ || :'public_v1' || $$', 'rejected', 'Second decision')$$,
  '40001', 'flow_review_not_pending', 'a decision is final');

-- Clone into tenant B -------------------------------------------------------------------------
select public.clone_flow_template(:'public_v1', 'b0000000-0000-4000-8000-000000000101', 'P63 cloned lead') as b_schema \gset
select is((select published_version_id from public.conversion_schemas where id = :'b_schema'), null::uuid,
  'a clone is a draft; nothing is published for visitors');
select is((select v.definition from public.conversion_schema_versions v join public.conversion_schemas s on s.draft_version_id = v.id where s.id = :'b_schema'),
  :'def1'::jsonb, 'the clone holds the reviewed definition');
select is((select o.layout->'bindings' from public.flow_canvas_overlays o join public.conversion_schemas s on s.draft_version_id = o.version_id where s.id = :'b_schema'),
  '[]'::jsonb, 'the clone receives no tenant A bindings');
select is((select organization_id from public.conversion_schemas where id = :'b_schema'), 'b0000000-0000-4000-8000-000000000001'::uuid,
  'the clone belongs to tenant B only');
select id as b_clone from public.flow_template_clones where schema_id = :'b_schema' \gset

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000901"}';
select is((select count(*)::int from public.flow_template_clones where id = :'b_clone'), 0,
  'the template author does not see who cloned it');
select is((select count(*)::int from public.flow_template_events where action = 'cloned' and template_id = :'public_template'), 0,
  'clone events stay with the cloning tenant');
select is((select count(*)::int from public.conversion_schemas where id = :'b_schema'), 0,
  'the author cannot read the cloned form');

-- Update notification and apply -------------------------------------------------------------------
select public.submit_flow_template_version(:'public_template', :'v2') as public_v2 \gset
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e6300000-0000-4000-8000-000000000904"}';
select throws_ok($$select public.apply_flow_template_update('$$ || :'b_clone' || $$', '$$ || :'public_v2' || $$')$$,
  'P0002', 'flow_template_not_available', 'an unreviewed update cannot be applied');
select ok((select t.published_version = c.template_version from public.flow_templates t join public.flow_template_clones c on c.template_id = t.id where c.id = :'b_clone'),
  'no update is announced before review');
select public.review_flow_template_version(:'public_v2', 'approved', 'Second version reviewed');
select ok((select t.published_version > c.template_version from public.flow_templates t join public.flow_template_clones c on c.template_id = t.id where c.id = :'b_clone'),
  'the clone sees that a newer reviewed version exists');
select lives_ok($$select public.apply_flow_template_update('$$ || :'b_clone' || $$', '$$ || :'public_v2' || $$')$$,
  'the update is applied as a new draft');
select is((select v.definition->>'title' || '/' || coalesce(s.published_version_id::text, 'none') from public.conversion_schemas s join public.conversion_schema_versions v on v.id = s.draft_version_id where s.id = :'b_schema'),
  'Lead v2/none', 'the update is a draft; a human still publishes it');
select is((select template_version from public.flow_template_clones where id = :'b_clone'), 2,
  'the clone now tracks version 2');
select throws_ok($$select public.apply_flow_template_update('$$ || :'b_clone' || $$', '$$ || :'public_v1' || $$')$$,
  '40001', 'flow_update_not_newer', 'an older version is not an update');

-- Immutability -------------------------------------------------------------------------------
reset role;
select throws_ok($$update public.flow_template_versions set definition = '{}'::jsonb where id = '$$ || :'public_v1' || $$'$$,
  '42501', 'flow_record_immutable', 'reviewed template content cannot be changed');
select throws_ok($$update public.flow_canvas_overlays set layout = '{}'::jsonb where version_id = '$$ || :'v1' || $$'$$,
  '42501', 'flow_record_immutable', 'a canvas overlay cannot be changed after save');

select * from finish();
rollback;
