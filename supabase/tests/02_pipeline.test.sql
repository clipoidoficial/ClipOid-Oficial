-- Máquina de estados de punta a punta: Cazador → Ads → [Landing ∥ Creativos] → Pauta
-- Incluye las pruebas de que un agente NO puede aprobar ni activar gasto.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Oficina abierta y aprobación manual del brief: aquí se prueba el camino con socio
update settings set value = value || '{"open": true}' where key = 'office';
update settings set value = '{"brief_to_iris": false, "round_report_auto": false}' where key = 'autonomy';

-- ---------------------------------------------------------------- ayudantes
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;
create function tests.as_user(p_email text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select id from auth.users where email = p_email), 'role', 'authenticated')::text, true);
  perform set_config('app.actor', '', true);
  set local role authenticated;
end $$;
create function tests.as_service() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('app.actor', '', true);
  set local role service_role;
end $$;
-- El agente usa el conector de Supabase: rol de administrador, sin JWT
create function tests.as_agent() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('app.actor', '', true);
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;
create function tests.new_user(p_email text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email, '{}', '{}', now(), now());
  return v;
end $$;
-- Guarda y lee valores entre pasos
create function tests.put(k text, v anyelement) returns void language sql as $$ select set_config('t.' || k, v::text, false) $$;
create function tests.get(k text) returns text language sql as $$ select current_setting('t.' || k) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ---------------------------------------------------------------- datos
update settings set value = '["socio1@test.local", "socio2@test.local"]' where key = 'partner_emails';
update settings set value = value || '{"require_ready": false}' where key = 'dispatcher';
select tests.new_user('socio1@test.local');
select tests.new_user('socio2@test.local');
update profiles set telegram_user_id = 111 where email = 'socio1@test.local';

-- Manuales sincronizados (lo hace la Action con service_role)
select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author)
select a, 'manual ' || a, 'hash-' || a, 'abc123', 'socio1'
from unnest(array['cazador', 'inteligencia_ads', 'landing', 'creativos', 'pauta_meta']) a;

select tests.as_user('socio1@test.local');
insert into rounds (id, number, round_date, niche) values ('R91', 91, current_date, 'Prueba');
insert into tasks (agent, title, round_id, status, priority) values ('cazador', 'Ronda 91', 'R91', 'lista', 80);

select plan(56);

-- ================================================================ CAZADOR
select tests.as_agent();
select tests.put('run', agent_start_run());
select is((select count(*)::int from agent_next_tasks(tests.get('run')::uuid)), 1, 'El despachador ve 1 tarea lista');
select tests.put('round_task', (select id::text from tasks where round_id = 'R91' and agent = 'cazador'));

select throws_like($$select agent_claim_task(tests.get('run')::uuid, tests.get('round_task')::uuid, 'hash-viejo')$$,
  '%no coincide con el vigente%', 'No se reclama con un manual desactualizado');
select lives_ok($$select agent_claim_task(tests.get('run')::uuid, tests.get('round_task')::uuid, 'hash-cazador')$$,
  'El Cazador reclama su tarea con el hash vigente');
select is((select status::text from tasks where id = tests.get('round_task')::uuid), 'en_curso', 'Tarea en curso');

select tests.put('p_bad', agent_upsert_product(tests.get('run')::uuid, jsonb_build_object(
  'round_id', 'R91', 'name', 'Producto incompleto', 'status', 'en_investigacion', 'sale_model', 'lanzamiento',
  'economics', jsonb_build_object('commission_pct', 0.6,
    'price', jsonb_build_object('value', 300, 'tag', 'C', 'source', 'checkout', 'date', '2026-11-30')))));
select is(tests.get('p_bad'), 'R91-01', 'El ID se genera por ronda: R91-01');

select tests.put('p', agent_upsert_product(tests.get('run')::uuid, jsonb_build_object(
  'round_id', 'R91', 'name', 'Producto completo', 'status', 'en_investigacion', 'sale_model', 'lanzamiento',
  'economics', jsonb_build_object('commission_pct', 0.6,
    'price', jsonb_build_object('value', 300, 'tag', 'C', 'source', 'checkout', 'date', '2026-11-30'),
    'gross_commission', jsonb_build_object('value', 161.88, 'tag', 'C', 'source', 'reglas', 'date', '2026-11-30'),
    'net_commission', jsonb_build_object('value', 161.58, 'tag', 'E', 'source', 'cálculo', 'date', '2026-11-30'),
    'break_even', jsonb_build_object('value', 137.34, 'tag', 'E', 'source', 'cálculo', 'date', '2026-11-30'),
    'target_cpa', jsonb_build_object('value', 96.14, 'tag', 'E', 'source', 'cálculo', 'date', '2026-11-30'),
    'refund_rate', jsonb_build_object('value', 0.15, 'tag', 'C', 'source', 'productor', 'date', '2026-11-30'),
    'guarantee', jsonb_build_object('value', '7 días', 'tag', 'C', 'source', 'reglas', 'date', '2026-11-30'),
    'payout_terms', jsonb_build_object('value', '15 días, cobro completo', 'tag', 'C', 'source', 'reglas', 'date', '2026-11-30'),
    'upsells', jsonb_build_object('value', null, 'tag', 'NO_DISPONIBLE'),
    'traffic_restrictions', jsonb_build_object('value', 'Meta permitido', 'tag', 'C', 'source', 'reglas', 'date', '2026-11-30')))));
select is(tests.get('p'), 'R91-02', 'Segundo producto: R91-02 (nunca se reutiliza)');
select is((select (economics_calc ->> 'target_cpa')::numeric from products where id = 'R91-02'), 96.14,
  'El sistema calcula el CPA objetivo desde settings');
select ok((agent_product_gate(tests.get('run')::uuid, 'R91-01') -> 'missing_confirmed') ? 'payout_terms',
  'La puerta le dice al Cazador qué campos [C] faltan');
select ok(jsonb_array_length(agent_task_context(tests.get('run')::uuid, tests.get('round_task')::uuid) -> 'open_products') = 2,
  'El Cazador recibe sus productos pendientes en el contexto');

select throws_like($$select agent_upsert_product(tests.get('run')::uuid,
  '{"round_id":"R91","name":"X","economics":{"price":{"value":1,"tag":"C"}}}')$$,
  '%necesita fuente%', 'Un dato [C] sin fuente se rechaza');
select throws_like($$select agent_upsert_product(tests.get('run')::uuid,
  '{"id":"R91-02","status":"aprobado_analisis_publicitario"}')$$,
  '%no puede fijar el estado%', 'El agente no se autoaprueba un producto');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_task')::uuid,
  'brief', 'Brief incompleto', '{}', null, '[]', null, 'R91-01')$$,
  '%ECONOMÍA DEL PRODUCTO completa%', 'Sin economía completa no hay brief');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_task')::uuid,
  'mapa_nicho', 'X', '{}')$$, '%no entrega mapa_nicho%', 'Cada agente entrega solo sus tipos');

select tests.put('brief', agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_task')::uuid,
  'brief', 'Brief R91-02', '{"angle":"x"}', '# Brief', '[]', null, 'R91-02')::text);
select tests.put('informe', agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_task')::uuid,
  'informe_ronda', 'Informe R91', '{}', '# R91')::text);
select is((select status::text from tasks where id = tests.get('round_task')::uuid), 'esperando_aprobacion',
  'La ronda queda esperando aprobación');
select ok((select count(*) from notifications_outbox where kind = 'entrega_pendiente') = 2,
  'Cada entrega encola un aviso');

-- ---------------------------------------------------------------- el agente NO aprueba
select tests.as_agent();
select throws_like($$insert into approvals (deliverable_id, decision, approved_by)
  values (tests.get('brief')::uuid, 'aprobada', (select user_id from profiles where email = 'socio1@test.local'))$$,
  '%se requiere un socio%', 'Un agente (administrador sin sesión) no puede aprobar');
select throws_like($$select set_config('app.actor', 'agente:cazador', true);
  insert into approvals (deliverable_id, decision, approved_by)
  values (tests.get('brief')::uuid, 'aprobada', (select user_id from profiles where email = 'socio1@test.local'))$$,
  '%Un agente no puede aprobar%', 'Un agente identificado no puede aprobar');
select throws_like($$update tasks set status = 'aprobada' where id = tests.get('round_task')::uuid$$,
  '%aprobación de socio%', 'Un agente no marca su tarea como aprobada');
select throws_like($$update deliverables set status = 'aprobada' where id = tests.get('brief')::uuid$$,
  '%solo cambia mediante una aprobación%', 'Un agente no marca su entrega como aprobada');
select throws_like($$update deliverables set content = '{"hack":1}' where id = tests.get('brief')::uuid$$,
  '%no se edita%', 'Un entregable no se edita: se versiona');
select lives_ok($$select agent_finish_run(tests.get('run')::uuid, 'completada')$$, 'El despachador cierra la ejecución');
select throws_like($$select agent_log_step(tests.get('run')::uuid, 'x', 'y')$$, '%ya está cerrada%',
  'Una ejecución cerrada no acepta pasos');

-- ---------------------------------------------------------------- socio aprueba el brief
select tests.as_user('socio1@test.local');
select lives_ok($$insert into approvals (deliverable_id, decision) values (tests.get('brief')::uuid, 'aprobada')$$,
  'El socio aprueba el brief desde el panel');
select is((select status::text from products where id = 'R91-02'), 'aprobado_analisis_publicitario',
  'El producto pasa a APROBADO PARA ANÁLISIS PUBLICITARIO');
select is((select string_agg(agent::text || ':' || status::text, ',' order by priority desc, agent)
           from tasks where product_id = 'R91-02' and agent <> 'cazador'),
  'inteligencia_ads:lista,landing:pendiente,creativos:pendiente,pauta_meta:pendiente',
  'Se crea la cadena: Ads lista, el resto bloqueado');
select throws_like($$insert into approvals (deliverable_id, decision) values (tests.get('informe')::uuid, 'rechazada')$$,
  '%approvals_reject_needs_comment%', 'Rechazar exige comentario');
select lives_ok($$insert into approvals (deliverable_id, decision) values (tests.get('informe')::uuid, 'aprobada')$$,
  'El socio aprueba el informe de ronda');
select is((select status::text from tasks where id = tests.get('round_task')::uuid), 'aprobada', 'La ronda queda aprobada');

-- ================================================================ ADS (con rechazo)
select tests.as_agent();
select tests.put('run', agent_start_run());
select tests.put('ads', (select id::text from tasks where product_id = 'R91-02' and agent = 'inteligencia_ads'));
select agent_claim_task(tests.get('run')::uuid, tests.get('ads')::uuid, 'hash-inteligencia_ads');
select tests.put('mapa1', agent_submit_deliverable(tests.get('run')::uuid, tests.get('ads')::uuid, 'mapa_nicho', 'Mapa v1', '{"verdict":{"decision":"avanzar","reasons":["x"]},"ads_analyzed":15,"recommendation":[{"priority":1,"angle":"a"}],"handoff":{"lola":{},"coco":{},"max":{}}}')::text);

select tests.as_user('socio2@test.local');
insert into approvals (deliverable_id, decision, comment) values (tests.get('mapa1')::uuid, 'rechazada', 'Faltan los ganchos de la competencia');
select is((select status::text from tasks where id = tests.get('ads')::uuid), 'lista', 'Rechazada vuelve a lista');
select ok((select extra_instructions like '%Faltan los ganchos%' and attempt = 2 from tasks where id = tests.get('ads')::uuid),
  'El comentario vuelve al agente como instrucción extra (intento 2)');

select tests.as_agent();
select agent_claim_task(tests.get('run')::uuid, tests.get('ads')::uuid, 'hash-inteligencia_ads');
select ok((agent_task_context(tests.get('run')::uuid, tests.get('ads')::uuid) -> 'previous_rejections') @> '[{"version":1}]',
  'El contexto del agente incluye el rechazo anterior');
select tests.put('mapa2', agent_submit_deliverable(tests.get('run')::uuid, tests.get('ads')::uuid, 'mapa_nicho', 'Mapa v2', '{"verdict":{"decision":"avanzar","reasons":["x"]},"ads_analyzed":15,"recommendation":[{"priority":1,"angle":"a"}],"handoff":{"lola":{},"coco":{},"max":{}}}')::text);
select is((select version from deliverables where id = tests.get('mapa2')::uuid), 2, 'La nueva entrega es la v2');

select tests.as_user('socio2@test.local');
insert into approvals (deliverable_id, decision) values (tests.get('mapa2')::uuid, 'aprobada');
select is((select string_agg(agent::text || ':' || status::text, ',' order by agent)
           from tasks where product_id = 'R91-02' and agent in ('landing', 'creativos')),
  'landing:lista,creativos:lista', 'Landing y Creativos se desbloquean en paralelo');

-- ================================================================ LANDING ∥ CREATIVOS
select tests.as_agent();
select tests.put('run', agent_start_run());
select tests.put('landing', (select id::text from tasks where product_id = 'R91-02' and agent = 'landing'));
select tests.put('creativos', (select id::text from tasks where product_id = 'R91-02' and agent = 'creativos'));
select agent_claim_task(tests.get('run')::uuid, tests.get('landing')::uuid, 'hash-landing');
select agent_claim_task(tests.get('run')::uuid, tests.get('creativos')::uuid, 'hash-creativos');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('landing')::uuid, 'landing', 'L',
  '{"slug":"buttercream","html":"<h1>x</h1>"}')$$, '%checklist de políticas%', 'Landing sin checklist de políticas se rechaza');
select tests.put('land', agent_submit_deliverable(tests.get('run')::uuid, tests.get('landing')::uuid, 'landing', 'Landing',
  '{"slug":"prueba-r91","html":"<h1>Hola</h1>","title":"Prueba"}', null, '[]',
  '[{"rule":"Sin promesas de ingresos","status":"ok"}]')::text);
select tests.put('crea', agent_submit_deliverable(tests.get('run')::uuid, tests.get('creativos')::uuid, 'creativo', 'Creativos',
  '{}', null, '[]', '[{"rule":"Sin promesas de ingresos","status":"ok"}]')::text);

-- Telegram: un socio vinculado aprueba bajo riesgo
select tests.as_service();
select lives_ok($$insert into approvals (deliverable_id, decision, channel, approved_by)
  values (tests.get('crea')::uuid, 'aprobada', 'telegram', (select user_id from profiles where email = 'socio1@test.local'))$$,
  'Telegram aprueba creativos (bajo riesgo) de un socio vinculado');
select throws_like($$insert into approvals (deliverable_id, decision, channel, approved_by)
  values (tests.get('land')::uuid, 'aprobada', 'telegram', (select user_id from profiles where email = 'socio2@test.local'))$$,
  '%no corresponde a un socio%', 'Telegram rechaza a un socio sin Telegram vinculado');
select tests.as_user('socio1@test.local');
select is((select count(*)::int from public_landings where slug = 'prueba-r91'), 0, 'Una landing sin aprobar no es pública');
insert into approvals (deliverable_id, decision) values (tests.get('land')::uuid, 'aprobada');
select tests.as_agent();
set local role anon;
select is((select title from public_landings where slug = 'prueba-r91'), 'Prueba', 'La landing aprobada ya es pública');
reset role;
select is((select status::text from tasks where product_id = 'R91-02' and agent = 'pauta_meta'), 'lista',
  'Pauta se desbloquea cuando Landing y Creativos están aprobados');

-- ================================================================ PAUTA y DINERO
select tests.as_service();
update settings set value = jsonb_set(value, '{double_approval_budget_usd}', '100') where key = 'approvals';
select tests.as_agent();
select tests.put('run', agent_start_run());
select tests.put('pauta', (select id::text from tasks where product_id = 'R91-02' and agent = 'pauta_meta'));
select agent_claim_task(tests.get('run')::uuid, tests.get('pauta')::uuid, 'hash-pauta_meta');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('pauta')::uuid, 'spec_campana', 'Spec',
  '{"total_budget_usd":600,"ad_sets":[{"name":"A","budget_usd":300}]}')$$,
  '%Micro-test%', 'Un conjunto por encima de 1,5 × break-even se rechaza');
select tests.put('spec', agent_submit_deliverable(tests.get('run')::uuid, tests.get('pauta')::uuid, 'spec_campana', 'Spec',
  '{"campaign_name":"R91-02 micro-test","total_budget_usd":400,"status":"ACTIVE","ad_sets":[{"name":"A","budget_usd":200},{"name":"B","budget_usd":200}]}')::text);
select is((select content ->> 'status' from deliverables where id = tests.get('spec')::uuid), 'PAUSED',
  'Toda campaña se especifica en estado PAUSED (forzado en servidor)');

select tests.as_service();
select throws_like($$insert into approvals (deliverable_id, decision, channel, approved_by)
  values (tests.get('spec')::uuid, 'aprobada', 'telegram', (select user_id from profiles where email = 'socio1@test.local'))$$,
  '%solo se decide en el panel%', 'Las campañas no se aprueban por Telegram');

select tests.as_user('socio1@test.local');
insert into approvals (deliverable_id, decision) values (tests.get('spec')::uuid, 'aprobada');
select is((select status::text from deliverables where id = tests.get('spec')::uuid), 'esperando_aprobacion',
  'Con presupuesto ≥ umbral, una aprobación no basta');
select throws_like($$insert into approvals (deliverable_id, decision) values (tests.get('spec')::uuid, 'aprobada')$$,
  '%ya aprobó%', 'El mismo socio no cuenta dos veces');
select tests.as_user('socio2@test.local');
insert into approvals (deliverable_id, decision) values (tests.get('spec')::uuid, 'aprobada');
select is((select status::text || ':' || approved_budget_usd from campaigns where product_id = 'R91-02'), 'borrador:400',
  'Con dos aprobaciones nace la campaña en borrador con el presupuesto aprobado');

-- Nadie salvo el servidor (Edge Function con JWT verificado) cambia estado o presupuesto
select throws_like($$update campaigns set status = 'activa' where product_id = 'R91-02'$$,
  '%solo cambian desde el servidor%', 'Un socio no activa la campaña saltándose el servidor');
select tests.as_agent();
select throws_like($$update campaigns set status = 'activa' where product_id = 'R91-02'$$,
  '%solo cambian desde el servidor%', 'Un agente no activa una campaña');
select throws_like($$update campaigns set approved_budget_usd = 9999 where product_id = 'R91-02'$$,
  '%solo cambian desde el servidor%', 'Un agente no cambia el presupuesto aprobado');
select throws_like($$insert into metrics (date, level, campaign_id, spend_usd, purchases)
  select current_date, 'campaign', id, 10, 5 from campaigns where product_id = 'R91-02'$$,
  '%solo el servidor%', 'Un agente no inventa métricas');
select throws_like($$update products set status = 'en_pruebas' where id = 'R91-02'$$,
  '%EN PRUEBAS solo lo marca el sistema%', 'Un agente no pasa un producto a EN PRUEBAS');

select tests.as_service();
update campaigns set status = 'creada_en_pausa', meta_campaign_id = 'demo-123' where product_id = 'R91-02';
update products set status = 'en_pruebas' where id = 'R91-02';
select throws_like($$update products set status = 'rentable_validado' where id = 'R91-02'$$,
  '%métricas reales con ventas%', 'RENTABLE VALIDADO exige métricas reales');

-- ================================================================ FALLOS y límites
select tests.as_user('socio1@test.local');
insert into tasks (agent, title, round_id, status) values ('cazador', 'Ronda que falla', 'R91', 'lista');
select tests.as_agent();
select tests.put('run', agent_start_run());
select tests.put('ft', (select id::text from tasks where title = 'Ronda que falla'));
select agent_claim_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'hash-cazador');
select agent_fail_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'Hotmart no carga');
select agent_claim_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'hash-cazador');
select agent_fail_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'Hotmart no carga');
select agent_claim_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'hash-cazador');
select is(agent_fail_task(tests.get('run')::uuid, tests.get('ft')::uuid, 'Hotmart no carga')::text, 'fallida',
  'Al tercer fallo la tarea queda fallida (requiere a un socio)');
select throws_like($$select agent_fail_task(tests.get('run')::uuid, tests.get('ft')::uuid, '')$$,
  '%no está reclamada%', 'Una tarea fallida no se puede volver a fallar');
select ok((select count(*) from notifications_outbox where kind = 'tarea_fallida') = 1, 'La tarea fallida avisa');

select ok((select count(*) from events where actor_label = 'agente:cazador' and table_name = 'products') >= 2,
  'La auditoría registra al agente como actor');
select ok((select count(*) from events where actor_type = 'socio' and table_name = 'approvals') >= 6,
  'La auditoría registra cada aprobación con su socio');

select * from finish();
rollback;
