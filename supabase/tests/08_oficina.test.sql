-- Oficina autónoma: interruptor, pausa sin Chrome, piloto de Hugo y brief directo a Iris
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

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
create function tests.as_agent() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('app.actor', '', true);
end $$;
create function tests.new_user(p_email text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email, '{}', '{}', now(), now());
  return v;
end $$;
create function tests.put(k text, v anyelement) returns void language sql as $$ select set_config('t.' || k, v::text, false) $$;
create function tests.get(k text) returns text language sql as $$ select current_setting('t.' || k) $$;
-- Hugo registra un producto completo en su ronda y entrega el brief
create function tests.hugo_brief(p_run uuid, p_task uuid, p_name text) returns text language plpgsql as $$
declare v_id text;
begin
  v_id := agent_upsert_product(p_run, jsonb_build_object(
    'round_id', 'R93', 'name', p_name, 'niche', 'Repostería profesional', 'status', 'en_investigacion',
    'sale_model', 'lanzamiento',
    'economics', jsonb_build_object('commission_pct', 0.6,
      'price', jsonb_build_object('value', 300, 'tag', 'C', 'source', 'checkout', 'date', '2026-12-15'),
      'gross_commission', jsonb_build_object('value', 161.88, 'tag', 'C', 'source', 'reglas', 'date', '2026-12-15'),
      'net_commission', jsonb_build_object('value', 161.58, 'tag', 'E', 'source', 'cálculo', 'date', '2026-12-15'),
      'break_even', jsonb_build_object('value', 137.34, 'tag', 'E', 'source', 'cálculo', 'date', '2026-12-15'),
      'target_cpa', jsonb_build_object('value', 96.14, 'tag', 'E', 'source', 'cálculo', 'date', '2026-12-15'),
      'refund_rate', jsonb_build_object('value', 0.15, 'tag', 'C', 'source', 'productor', 'date', '2026-12-15'),
      'guarantee', jsonb_build_object('value', '7 días', 'tag', 'C', 'source', 'reglas', 'date', '2026-12-15'),
      'payout_terms', jsonb_build_object('value', '15 días', 'tag', 'C', 'source', 'reglas', 'date', '2026-12-15'),
      'upsells', jsonb_build_object('value', null, 'tag', 'NO_DISPONIBLE'),
      'traffic_restrictions', jsonb_build_object('value', 'Meta permitido', 'tag', 'C', 'source', 'reglas', 'date', '2026-12-15'))));
  perform agent_submit_deliverable(p_run, p_task, 'brief', 'Brief ' || v_id, '{}', '# Brief', '[]', null, v_id);
  return v_id;
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ---------------------------------------------------------------- datos
update settings set value = '["socio1@test.local"]' where key = 'partner_emails';
update settings set value = value || '{"require_ready": false}' where key = 'dispatcher';
select tests.new_user('socio1@test.local');

select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author)
select a, 'manual ' || a, 'hash-' || a, 'abc123', 'socio1'
from unnest(array['cazador', 'inteligencia_ads', 'landing', 'creativos', 'pauta_meta']) a
on conflict (agent) do update set content_hash = excluded.content_hash;

select tests.as_user('socio1@test.local');
insert into rounds (id, number, round_date, niche) values ('R93', 93, current_date, 'Prueba oficina');
insert into tasks (agent, title, round_id, status, priority) values ('cazador', 'Ronda 93', 'R93', 'lista', 80);

select plan(37);

-- ================================================================ OFICINA CERRADA
select tests.as_agent();
select is((office_status() ->> 'open')::boolean, false, 'La oficina empieza cerrada');
select tests.put('run', agent_start_run());
select is((select count(*)::int from agent_next_tasks(tests.get('run')::uuid)), 0,
  'Con la oficina cerrada el despachador no ve trabajo');
select is(agent_office_check(tests.get('run')::uuid, true) ->> 'reason', 'oficina_cerrada',
  'El turno se detiene: oficina cerrada');
select agent_finish_run(tests.get('run')::uuid, 'completada');

select throws_like($$select set_office_open(true)$$, '%Solo un socio%', 'Un agente no abre la oficina');

-- ================================================================ ABRIR
select tests.as_user('socio1@test.local');
select is((set_office_open(true) ->> 'open')::boolean, true, 'Un socio abre la oficina');
select is(office_status() ->> 'changed_by_name', 'socio1', 'Queda quién la abrió');

-- Sin Chrome: pausa
select tests.as_agent();
select tests.put('run', agent_start_run());
select is(agent_office_check(tests.get('run')::uuid, false) ->> 'reason', 'sin_chrome',
  'Sin Chrome el turno no trabaja');
select is(office_status() ->> 'paused_reason', 'sin_chrome', 'La oficina queda en pausa por Chrome');

-- Con Chrome: trabaja
select is((agent_office_check(tests.get('run')::uuid, true) ->> 'work')::boolean, true,
  'Con Chrome y la oficina abierta, se trabaja');
select is(office_status() ->> 'paused_reason', null, 'Se quita la pausa');
select is((agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round'), null,
  'No se crea otra ronda si Hugo ya tiene una en cola');

-- Un segundo turno a la vez no trabaja
select tests.put('run2', agent_start_run());
select is(agent_office_check(tests.get('run2')::uuid, true) ->> 'reason', 'otro_turno_en_curso',
  'Dos turnos a la vez no se pisan');
select agent_finish_run(tests.get('run2')::uuid, 'completada');

-- ================================================================ BRIEF DIRECTO A IRIS
select is((select count(*)::int from agent_next_tasks(tests.get('run')::uuid)), 1, 'El despachador ve la ronda');
select tests.put('round_task', (select id::text from tasks where round_id = 'R93' and agent = 'cazador'));
select agent_claim_task(tests.get('run')::uuid, tests.get('round_task')::uuid, 'hash-cazador');
select tests.put('p1', tests.hugo_brief(tests.get('run')::uuid, tests.get('round_task')::uuid, 'Curso de tortas'));

select is((select status::text from deliverables where product_id = tests.get('p1') and type = 'brief'), 'aprobada',
  'El brief no espera a un socio');
select is((select status::text from products where id = tests.get('p1')), 'aprobado_analisis_publicitario',
  'El producto pasa a análisis publicitario');
select is((select status::text from tasks where product_id = tests.get('p1') and agent = 'inteligencia_ads'), 'lista',
  'Iris recibe el producto en su cola');
select ok(exists (select 1 from decisions where who_label = 'sistema:autonomia' and tests.get('p1') = any (product_ids)),
  'El pase directo queda en Decisiones');

select agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_task')::uuid,
  'informe_ronda', 'Informe R93', '{"reviewed": 20}', '# R93');
select is((select status::text from tasks where id = tests.get('round_task')::uuid), 'aprobada',
  'El informe de ronda no deja nada pendiente');

-- ================================================================ PILOTO DE HUGO
select isnt(agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round', null,
  'Con la ronda terminada, Hugo vuelve a buscar solo');

-- Tope por cola de Iris
update tasks set status = 'cancelada' where agent = 'cazador' and status = 'lista';
update settings set value = jsonb_set(value, '{cazador,cola_iris}', '1') where key = 'agent_params';
select is(agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round', null,
  'Si Iris tiene la cola llena, Hugo espera');

-- Tope diario
update settings set value = jsonb_set(jsonb_set(value, '{cazador,cola_iris}', '5'), '{cazador,max_rondas_dia}', '2')
where key = 'agent_params';
select is(agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round', null,
  'Con el tope de rondas del día alcanzado, Hugo espera');

-- ================================================================ MARCADOR Y CAMINO MANUAL
select is((agent_scorecard('cazador') -> 'briefs' ->> 'total')::int, 1, 'El marcador cuenta el brief');
select is((agent_scorecard('cazador') -> 'briefs' ->> 'approved')::int, 0,
  'Aprobado solo cuenta cuando Iris dice avanzar');

-- Sin autonomía, el brief vuelve a esperar a un socio
update settings set value = '{"brief_to_iris": false, "round_report_auto": false}' where key = 'autonomy';
insert into tasks (agent, title, round_id, status, priority) values ('cazador', 'Ronda 93b', 'R93', 'lista', 80);
select tests.put('round_b', (select id::text from tasks where title = 'Ronda 93b'));
select agent_claim_task(tests.get('run')::uuid, tests.get('round_b')::uuid, 'hash-cazador');
select tests.put('p2', tests.hugo_brief(tests.get('run')::uuid, tests.get('round_b')::uuid, 'Curso de panes'));
select is((select status::text from deliverables where product_id = tests.get('p2') and type = 'brief'),
  'esperando_aprobacion', 'Con la autonomía apagada, el brief espera a un socio');
select agent_submit_deliverable(tests.get('run')::uuid, tests.get('round_b')::uuid,
  'informe_ronda', 'Informe R93b', '{"reviewed": 5}', '# R93b');

-- ================================================================ PAUSA POR PENDIENTES DE UN SOCIO
update settings set value = jsonb_set(value, '{cazador,max_rondas_dia}', '20') where key = 'agent_params';
update settings set value = jsonb_set(value, '{cazador,revisar_afiliaciones_min}', '0') where key = 'agent_params';
update tasks set status = 'cancelada' where agent = 'cazador' and status = 'lista';
update products set affiliation_status = 'pendiente_socio' where id = tests.get('p2');
select is(products_waiting_partner(), 1, 'Cuenta los productos que esperan a un socio');
update settings set value = jsonb_set(value, '{cazador,pausa_pendientes}', '1') where key = 'agent_params';
select is(agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round', null,
  'Con demasiados pendientes de un socio, Hugo no empieza otra ronda');
update settings set value = jsonb_set(value, '{cazador,pausa_pendientes}', '10') where key = 'agent_params';
select isnt(agent_office_check(tests.get('run')::uuid, true) ->> 'new_hugo_round', null,
  'Por debajo del tope, Hugo vuelve a buscar');

-- ================================================================ CHAT: LOS AGENTES RESPONDEN A LOS SOCIOS
select tests.as_user('socio1@test.local');
insert into team_messages (kind, body) values ('mensaje', 'iris, que estas haciendo?');
select tests.as_agent();
select tests.put('msg', (select id::text from team_messages where body = 'iris, que estas haciendo?'));
select is(jsonb_array_length(agent_partner_inbox(tests.get('run')::uuid) -> 'messages'), 1,
  'El despachador ve el mensaje del socio sin responder');
select ok(agent_partner_inbox(tests.get('run')::uuid) -> 'queues' ? 'inteligencia_ads',
  'Con el estado de la cola de cada agente');
select isnt(agent_answer_partner(tests.get('run')::uuid, 'inteligencia_ads', tests.get('msg')::uuid,
  'No tengo tareas: ningún producto ha pasado la puerta todavía'), null, 'Iris responde en el hilo');
select is(jsonb_array_length(agent_partner_inbox(tests.get('run')::uuid) -> 'messages'), 0,
  'Un mensaje respondido sale de la bandeja');

-- ================================================================ CPA POR VALIDAR
update products set economics_calc = '{"passes_economics": false, "realistic_cpa_source": "estimado_socio", "break_even": 48.66, "realistic_cpa": 40}'
where id = tests.get('p2');
select is((product_gate(tests.get('p2')) ->> 'cpa_por_validar')::boolean, true,
  'Con un CPA estimado, basta con que el break-even lo supere: CPA por validar');
update products set economics_calc = '{"passes_economics": false, "realistic_cpa_source": "estimado_socio", "break_even": 35, "realistic_cpa": 40}'
where id = tests.get('p2');
select is((product_gate(tests.get('p2')) ->> 'cpa_por_validar')::boolean, false,
  'Si pierde dinero incluso con el CPA estimado, no pasa');
update products set economics_calc = '{"passes_economics": false, "realistic_cpa_source": "campanas", "break_even": 48.66, "realistic_cpa": 40}'
where id = tests.get('p2');
select is((product_gate(tests.get('p2')) ->> 'passes')::boolean, false,
  'Con CPA medido en campañas, la regla estricta de siempre');

-- ================================================================ COMPROBAR AFILIACIONES
update tasks set status = 'cancelada' where agent = 'cazador' and status in ('lista', 'en_curso');
update settings set value = jsonb_set(value, '{cazador,revisar_afiliaciones_min}', '30') where key = 'agent_params';
select tests.put('chk', auto_hugo_round()::text);
select is((select extra_instructions from tasks where id = tests.get('chk')::uuid), E'Encargo: comprobar_afiliaciones\nAutomática: la creó el piloto automático.',
  'Con productos esperando a un socio, Hugo comprueba sus afiliaciones');
update tasks set status = 'cancelada' where agent = 'cazador' and status = 'lista';
select tests.put('chk2', auto_hugo_round()::text);
select isnt((select extra_instructions from tasks where id = tests.get('chk2')::uuid), E'Encargo: comprobar_afiliaciones\nAutomática: la creó el piloto automático.',
  'Como mucho una comprobación cada media hora');

-- ================================================================ CERRAR
select tests.as_user('socio1@test.local');
select set_office_open(false);
select tests.as_agent();
select is((select count(*)::int from agent_next_tasks(tests.get('run')::uuid)), 0,
  'Al cerrar la oficina, el despachador deja de ver trabajo');

select * from finish();
rollback;
