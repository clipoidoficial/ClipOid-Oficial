-- Herramientas, cuentas publicitarias y preparación de los agentes
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Oficina abierta y aprobación manual del brief: aquí se prueba el camino con socio
update settings set value = value || '{"open": true}' where key = 'office';
update settings set value = '{"brief_to_iris": false, "round_report_auto": false}' where key = 'autonomy';

create schema tests;
grant usage on schema tests to anon, authenticated, service_role;
create function tests.as_user(p_email text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select id from auth.users where email = p_email), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create function tests.new_user(p_email text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email, '{}', '{}', now(), now());
  return v;
end $$;
create function tests.as_service() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('app.actor', '', true);
  set local role service_role;
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

update settings set value = '["s1@test.local"]' where key = 'partner_emails';
select tests.new_user('s1@test.local');
select tests.new_user('obs@test.local');
select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author)
values ('inteligencia_ads', '# Iris', 'h1', 'abc', 'test') on conflict (agent) do update set content_hash = 'h1';

reset role;
select plan(49);

select ok((select count(*) from tools) >= 10, 'El catálogo de herramientas viene cargado');
select is((agent_readiness('inteligencia_ads') ->> 'ready')::boolean, false, 'Iris no está lista sin revisión de un socio');

select tests.as_user('obs@test.local');
select throws_like($$select confirm_agent_check('inteligencia_ads', 'manual', true)$$, '%Solo un socio%', 'Un observador no confirma');
update tools set status = 'conectada' where key = 'hotmart';
select is((select status from tools where key = 'hotmart'), 'falta', 'Un observador no cambia el estado de una herramienta');

select tests.as_user('s1@test.local');
select lives_ok($$select confirm_agent_check('inteligencia_ads', 'manual', true)$$, 'Un socio confirma el manual');
select lives_ok($$select confirm_agent_check('inteligencia_ads', 'params', true)$$, 'Un socio confirma los parámetros');
select is((agent_readiness('inteligencia_ads') ->> 'ready')::boolean, false, 'Sin el Chrome de agentes, Iris no está lista');
update tools set status = 'conectada' where key = 'chrome_agentes';
select is((agent_readiness('inteligencia_ads') ->> 'ready')::boolean, true, 'Con manual, parámetros y Chrome, Iris está lista');
select is((agent_readiness('cazador') ->> 'ready')::boolean, false, 'Hugo no está listo sin Hotmart conectado');
select lives_ok($$update tools set status = 'conectada', account_label = 'clipoid' where key = 'hotmart'$$, 'Un socio marca Hotmart como conectada');
select ok((select checked_by is not null from tools where key = 'hotmart'), 'Queda quién la marcó');

select throws_like($$insert into ad_accounts (name, meta_account_id) values ('Cuenta 1', '123456')$$, '%violates check%',
  'El identificador de la cuenta se valida (act_…)');
select throws_like($$insert into ad_accounts (name, token_secret) values ('Cuenta 1', 'EAAB-token-real')$$, '%violates check%',
  'Nunca se guarda un token: solo el nombre del secreto');
select lives_ok($$insert into ad_accounts (name, meta_account_id) values ('Cuenta principal', 'act_1234567')$$, 'Un socio añade una cuenta publicitaria');

-- Un manual nuevo llega por un merge ya revisado: la revisión se mantiene con el commit
select tests.as_service();
update agent_configs set content_hash = 'h2', commit_sha = 'def456' where agent = 'inteligencia_ads';
select is((agent_readiness('inteligencia_ads') ->> 'ready')::boolean, true, 'Un merge del manual cuenta como revisión');
select is((select readiness -> 'manual' ->> 'commit' from agents where key = 'inteligencia_ads'), 'def456',
  'La revisión queda con el commit del merge');
select tests.as_user('s1@test.local');
select confirm_agent_check('inteligencia_ads', 'manual', false);

-- El despachador no ve ni reclama tareas de agentes sin preparar
select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author)
values ('cazador', '# Hugo', 'hc', 'abc', 'test') on conflict (agent) do update set content_hash = 'hc';
update tools set status = 'falta' where key = 'hotmart';
insert into tasks (agent, title, status) values ('cazador', 'Ronda', 'lista');
create temp table run as select agent_start_run() as id;
select is((select count(*)::int from agent_next_tasks((select id from run))), 0, 'El despachador no ve tareas de un agente sin preparar');
select throws_like(format('select agent_claim_task(%L, %L, %L)', (select id from run),
  (select id from tasks where title = 'Ronda'), 'hc'), '%no está listo%', 'Ni puede reclamarlas');

-- Economía por plataforma
reset role;
insert into rounds (id, number) values ('R90', 90) on conflict do nothing;
insert into products (id, round_id, name, platform, sale_model, economics) values
  ('R90-01', 'R90', 'Curso Hotmart', 'hotmart', 'directa_ticket_alto',
   '{"price": {"value": 197, "tag": "C", "source": "checkout"}, "commission_pct": 0.5}'),
  ('R90-02', 'R90', 'Curso ClickBank', 'clickbank', 'directa_ticket_alto',
   '{"price": {"value": 197, "tag": "C", "source": "checkout"}, "commission_pct": 0.5}'),
  ('R90-03', 'R90', 'Curso ClickBank con dato del panel', 'clickbank', 'directa_ticket_alto',
   '{"commission_per_sale": {"value": 120, "tag": "C", "source": "panel ClickBank"}}');
select is((select economics_calc ->> 'computable' from products where id = 'R90-01'), 'true', 'Hotmart usa sus tarifas verificadas');
select is((select economics_calc ->> 'computable' from products where id = 'R90-02'), 'false',
  'Otra plataforma sin tarifas verificadas no se calcula con las de Hotmart');
select is((select (economics_calc ->> 'net_commission')::numeric from products where id = 'R90-03'), 119.70,
  'Con la comisión por venta comprobada del panel, sí se calcula');
select is((select count(*)::int from agent_tools at join tools t on t.key = at.tool
  where at.agent = 'cazador' and t.category = 'plataforma'), 6, 'Hugo tiene 6 plataformas asignadas');

-- Lo que registra el despachador mientras trabaja una tarea se firma con el agente de la tarea
reset role;
update settings set value = value || '{"require_ready": false}' where key = 'dispatcher';
select tests.as_service();
create temp table run2 as select agent_start_run() as id;
select agent_claim_task((select id from run2), (select id from tasks where title = 'Ronda'), 'hc');
select agent_add_learning((select id from run2), 'Nicho', 'Aprendizaje de prueba', 'Fuente de prueba');
select is((select source_label from learnings where learning = 'Aprendizaje de prueba'), 'agente:cazador',
  'El aprendizaje queda firmado por Hugo, no por el despachador');

-- Piloto automático de Hugo
reset role;
update settings set value = jsonb_set(value, '{cazador,auto_rondas_dias}', '0') where key = 'agent_params';
select is(auto_hugo_round(), null, 'Con 0 días el piloto automático está apagado');
update settings set value = jsonb_set(value, '{cazador,auto_rondas_dias}', '3') where key = 'agent_params';
select is(auto_hugo_round(), null, 'No crea otra ronda si Hugo ya tiene trabajo abierto');
alter table tasks disable trigger tasks_status_guard;
update tasks set status = 'cancelada' where agent = 'cazador';
alter table tasks enable trigger tasks_status_guard;
update tasks set created_at = now() - interval '5 days' where agent = 'cazador';
select isnt(auto_hugo_round(), null, 'Pasados 3 días sin trabajo abierto, crea una ronda abierta');

-- Marcador de rendimiento
select ok((agent_scorecard('cazador') ->> 'tasks_failed') is not null, 'El marcador de Hugo se calcula');
select ok(jsonb_typeof(agent_scorecard('cazador') -> 'by_platform') = 'array', 'Incluye el rendimiento por plataforma');

-- Afiliación
select tests.as_service();
create temp table run3 as select agent_start_run() as id;
select agent_claim_task((select id from run3), (select id from tasks where agent = 'cazador' and status = 'lista' order by created_at desc limit 1), 'hc');
select agent_upsert_product((select id from run3), '{"round_id": "R90", "name": "Afiliable", "platform": "hotmart"}');
select lives_ok($$select agent_set_affiliation((select id from run3), 'R90-04', 'afiliado', 'https://go.hotmart.com/x', 'Aprobación inmediata, 1 clic')$$,
  'Con el parámetro activo, Hugo se afilia con 1 clic');
select ok((select affiliation_status = 'afiliado' and affiliated_at is not null from products where id = 'R90-04'), 'Queda afiliado con fecha');
reset role;
update settings set value = jsonb_set(value, '{cazador,afiliacion_1_clic}', 'false') where key = 'agent_params';
select tests.as_service();
select throws_like($$select agent_set_affiliation((select id from run3), 'R90-04', 'afiliado', null, 'x')$$, '%desactivada%',
  'Con el parámetro apagado, no puede afiliarse');
select agent_set_affiliation((select id from run3), 'R90-04', 'pendiente_socio', null, 'Pide formulario');
select lives_ok($$select agent_set_affiliation((select id from run3), 'R90-04', 'afiliado', 'https://go.hotmart.com/y', 'En Mis afiliaciones ya aparece aprobado')$$,
  'Aunque el 1 clic esté apagado, Hugo marca la afiliación que hizo un socio');
select ok(exists (select 1 from decisions where decision like 'Afiliación hecha por un socio%' and 'R90-04' = any (product_ids)),
  'Queda en Decisiones como afiliación del socio');

-- Memoria del mercado
select is(agent_watch((select id from run3), '[{"platform": "hotmart", "external_id": "111", "name": "Curso A", "signals": {"temperature": 20}}]'), 1,
  'Hugo guarda lo que revisó');
update market_snapshots set seen_at = now() - interval '3 days' where watch_id = (select id from market_watch where external_id = '111');
update market_watch set last_seen = now() - interval '3 days' where external_id = '111';
select agent_watch((select id from run3), '[{"platform": "hotmart", "external_id": "111", "name": "Curso A", "signals": {"temperature": 30}}]');
select is((select times_seen from market_watch where external_id = '111'), 2, 'Cuenta las veces que lo vio');
select is((select trend_pct from market_radar where external_id = '111'), 50.0::numeric, 'Detecta que la temperatura subió un 50 %');
select ok(jsonb_array_length(agent_market_memory((select id from run3)) -> 'rising') = 1, 'Lo que sube aparece en su memoria');
reset role;
insert into product_feedback (product_id, vote, reason) values ('R90-04', 'down', 'Nicho saturado');
select tests.as_service();
select ok(jsonb_array_length(agent_market_memory((select id from run3)) -> 'partner_feedback') = 1, 'Lee la opinión de los socios');

-- CPA con memoria
reset role;
select is((select economics_calc ->> 'realistic_cpa_source' from products where id = 'R90-03'), 'supuesto_inicial',
  'Latinoamérica sin campañas usa el supuesto inicial');
update products set market = 'us' where id = 'R90-03';
select is((select economics_calc ->> 'realistic_cpa' from products where id = 'R90-03'), null,
  'Un mercado sin datos queda sin CPA realista');
select is((select (economics_calc ->> 'passes_economics') from products where id = 'R90-03'), null,
  'Y no puede pasar la puerta');
insert into cpa_benchmarks (market, sale_model, cpa_usd, sales, spend_usd, source) values ('us', 'directa_ticket_alto', 80, 4, 320, 'campana');
select is((select (economics_calc ->> 'realistic_cpa')::numeric from products where id = 'R90-03'), 80::numeric,
  'Un CPA real de campaña desbloquea el mercado y recalcula el producto');
select is((select economics_calc ->> 'realistic_cpa_source' from products where id = 'R90-03'), 'campanas', 'Indica de dónde sale el dato');
-- Retroalimentación entre agentes
select tests.as_service();
select lives_ok($$select agent_feedback((select id from run3), 'cazador', 'En este nicho nadie anuncia en Meta', 'R90-04', 'Biblioteca de anuncios, 0 resultados')$$,
  'Un agente envía retroalimentación a Hugo');

-- El piloto no espera por lo que espera a los socios
reset role;
alter table tasks disable trigger tasks_status_guard;
update tasks set status = 'esperando_aprobacion', created_at = now() - interval '5 days' where agent = 'cazador';
alter table tasks enable trigger tasks_status_guard;
select isnt(auto_hugo_round(), null, 'Lo que espera la decisión de un socio no frena a Hugo');

-- Chat del equipo
select ok((select count(*) from team_messages where kind = 'trabajando') >= 1, 'Avisa cuando un agente empieza a trabajar');
select ok(exists (select 1 from team_messages where kind = 'mensaje' and from_agent = 'cazador' and to_agent = 'cazador'),
  'Los mensajes entre agentes llegan al chat');
select tests.as_user('s1@test.local');
select lives_ok($$insert into team_messages (to_agent, body) values ('cazador', 'Prioriza oficios en inglés')$$, 'Un socio escribe en el chat');
reset role;
select ok(exists (select 1 from agent_knowledge where agent = 'cazador' and source = 'socio' and notes = 'Prioriza oficios en inglés' and message_id is not null),
  'Y el agente lo recibe en su conocimiento para responder');

select * from finish();
rollback;
