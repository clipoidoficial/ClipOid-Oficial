-- Iris: radar de anuncios, memoria, auditoría de Hugo y veredicto con efecto en la cadena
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
-- Hugo registra un producto completo, entrega su brief y un socio lo aprueba
create function tests.approved_product(p_name text) returns text language plpgsql as $$
declare v_run uuid; v_task uuid; v_id text; v_brief uuid;
begin
  perform tests.as_agent();
  v_run := agent_start_run();
  select id into v_task from tasks where round_id = 'R92' and agent = 'cazador' and status = 'lista' limit 1;
  perform agent_claim_task(v_run, v_task, 'hash-cazador');
  v_id := agent_upsert_product(v_run, jsonb_build_object(
    'round_id', 'R92', 'name', p_name, 'niche', 'Repostería profesional', 'status', 'en_investigacion',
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
  v_brief := agent_submit_deliverable(v_run, v_task, 'brief', 'Brief ' || v_id, '{}', '# Brief', '[]', null, v_id);
  perform agent_finish_run(v_run, 'completada');
  perform tests.as_user('socio1@test.local');
  insert into approvals (deliverable_id, decision) values (v_brief, 'aprobada');
  -- Siguiente ronda lista para el próximo producto
  insert into tasks (agent, title, round_id, status, priority) values ('cazador', 'Ronda 92', 'R92', 'lista', 80);
  return v_id;
end $$;
-- Iris entrega un mapa con un veredicto y un socio lo aprueba
create function tests.iris_map(p_product text, p_verdict jsonb, p_check jsonb default '{}') returns uuid
language plpgsql as $$
declare v_run uuid; v_task uuid; v_map uuid;
begin
  perform tests.as_agent();
  v_run := agent_start_run();
  select id into v_task from tasks where product_id = p_product and agent = 'inteligencia_ads' and status = 'lista';
  perform agent_claim_task(v_run, v_task, 'hash-inteligencia_ads');
  v_map := agent_submit_deliverable(v_run, v_task, 'mapa_nicho', 'Mapa ' || p_product,
    jsonb_build_object('product_id', p_product, 'verdict', p_verdict, 'ads_analyzed', 15,
      'recommendation', '[{"priority":1,"angle":"Identidad"}]'::jsonb,
      'handoff', '{"lola":{"promise":"x"},"coco":{"hooks":["x"]},"max":{"targeting":"amplio"}}'::jsonb) || p_check);
  perform agent_finish_run(v_run, 'completada');
  perform tests.as_user('socio2@test.local');
  insert into approvals (deliverable_id, decision) values (v_map, 'aprobada');
  return v_map;
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ---------------------------------------------------------------- datos
update settings set value = '["socio1@test.local", "socio2@test.local"]' where key = 'partner_emails';
update settings set value = value || '{"require_ready": false}' where key = 'dispatcher';
select tests.new_user('socio1@test.local');
select tests.new_user('socio2@test.local');

select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author)
select a, 'manual ' || a, 'hash-' || a, 'abc123', 'socio1'
from unnest(array['cazador', 'inteligencia_ads', 'landing', 'creativos', 'pauta_meta']) a
on conflict (agent) do update set content_hash = excluded.content_hash;

select tests.as_user('socio1@test.local');
insert into rounds (id, number, round_date, niche) values ('R92', 92, current_date, 'Prueba Iris');
insert into tasks (agent, title, round_id, status, priority) values ('cazador', 'Ronda 92', 'R92', 'lista', 80);

select plan(32);

-- ================================================================ RADAR DE ANUNCIOS
select tests.as_agent();
select tests.put('run', agent_start_run());
select is(agent_ad_watch(tests.get('run')::uuid, jsonb_build_array(
  jsonb_build_object('ad_id', 'A1', 'advertiser', 'Escuela Dulce', 'niche', 'Repostería profesional',
    'angle_type', 'identidad', 'format', 'reel', 'started_on', (current_date - 30)::text),
  jsonb_build_object('ad_id', 'A2', 'advertiser', 'Afiliado X', 'niche', 'Repostería profesional',
    'angle_type', 'deseo', 'started_on', (current_date - 10)::text, 'active', false, 'seen_on', (current_date - 6)::text),
  jsonb_build_object('ad_id', 'A3', 'advertiser', 'Otro', 'niche', 'Repostería profesional',
    'angle_type', 'dolor', 'started_on', (current_date - 3)::text))), 3, 'Iris guarda 3 anuncios en su radar');
select is((select longevity || '/' || verdict from ad_radar where ad_id = 'A1'), 'larga/sin_evaluar',
  '30 días activo es longevo, pero no ganador por sí solo');
select is((select longevity from ad_radar where ad_id = 'A2'), 'murio_rapido', 'Apagado a los 4 días = murió rápido');
select is((select longevity from ad_radar where ad_id = 'A3'), 'corta', '3 días = longevidad corta');

-- Ganador solo con señales que vayan más allá de los días
select throws_like($$select agent_ad_watch(tests.get('run')::uuid, '[{"ad_id":"A1","advertiser":"Escuela Dulce",
  "verdict":"ganador","winner_signals":["longevidad","variantes"],"verdict_why":"Lleva 30 días"}]')$$,
  '%no se puede llamar ganador%', 'Días y variantes no bastan para llamarlo ganador');
select throws_like($$select agent_ad_watch(tests.get('run')::uuid, '[{"ad_id":"A1","advertiser":"Escuela Dulce",
  "verdict":"ganador","winner_signals":["longevidad","variantes","creativo_replicado"]}]')$$,
  '%sin explicar por qué%', 'Un ganador explica por qué');
select lives_ok($$select agent_ad_watch(tests.get('run')::uuid, '[{"ad_id":"A1","advertiser":"Escuela Dulce",
  "verdict":"ganador","winner_score":82,"winner_signals":["longevidad","variantes","creativo_replicado"],
  "verdict_why":"3 versiones activas y 2 afiliados copian el creativo","landing_url":"https://escuela.example/clase",
  "landing_analysis":{"page_type":"captacion","media":["video"]}}]')$$, 'Ganador con señales, motivo y su landing');
select is((select verdict from ad_radar where ad_id = 'A1'), 'ganador', 'El veredicto es de Iris, no del calendario');

-- Lo vuelve a ver: A3 sigue activo y no se duplica
select agent_ad_watch(tests.get('run')::uuid, '[{"ad_id":"A3","advertiser":"Otro","variants":4}]');
select is((select times_seen from ad_watch where ad_id = 'A3'), 2, 'Volver a verlo suma, no duplica');
select is((select variants from ad_watch where ad_id = 'A3'), 4, 'Guarda las variantes activas');
select throws_like($$select agent_ad_watch(tests.get('run')::uuid, '[{"ad_id":"A9"}]')$$,
  '%ad_id y advertiser%', 'Un anuncio sin anunciante se rechaza');

select tests.as_user('socio1@test.local');
select throws_like($$select agent_ad_watch(tests.get('run')::uuid, '[]')$$, '%permission denied%',
  'Un usuario del panel no escribe en el radar');

-- ================================================================ AVANZAR (cadena normal)
select tests.put('p1', tests.approved_product('Producto que avanza'));
select tests.put('m1', tests.iris_map(tests.get('p1'),
  '{"decision":"avanzar_con_condiciones","confidence":"media","reasons":["Nicho con 3 ganadores"],"conditions":["Probar identidad primero"]}',
  '{"hugo_check":{"claims_checked":5,"confirmed":4,"contradicted":1,"unverifiable":0,"items":[{"claim":"Temperatura","hugo":"45°","iris":"38°","status":"contradicho","impact":"bajo"}]}}'));
select is((select string_agg(agent::text || ':' || status::text, ',' order by agent)
           from tasks where product_id = tests.get('p1') and agent in ('landing', 'creativos')),
  'landing:lista,creativos:lista', 'Avanzar con condiciones desbloquea Landing y Creativos');

-- ================================================================ DESCARTAR
select tests.put('p2', tests.approved_product('Producto saturado'));
select tests.iris_map(tests.get('p2'),
  '{"decision":"descartar","confidence":"alta","reasons":["40 anunciantes con el mismo ángulo","CPA estimado 3 veces el objetivo"]}');
select is((select status::text from products where id = tests.get('p2')), 'descartado',
  'Descartar aprobado por un socio descarta el producto');
select ok((select discard_reason like 'Iris%40 anunciantes%' from products where id = tests.get('p2')),
  'El motivo del descarte viene de Iris');
select is((select count(*)::int from tasks where product_id = tests.get('p2') and agent <> 'cazador' and agent <> 'inteligencia_ads'
           and status <> 'cancelada'), 0, 'La cadena del producto descartado queda cancelada');
select ok(exists (select 1 from team_messages where from_agent = 'inteligencia_ads' and to_agent = 'cazador'
                  and product_id = tests.get('p2')), 'El veredicto se le cuenta a Hugo en el chat del equipo');
select ok(exists (select 1 from agent_knowledge where agent = 'cazador' and kind = 'feedback'
                  and from_agent = 'inteligencia_ads' and product_id = tests.get('p2')),
  'Hugo recibe la retroalimentación de Iris (firmada por Iris, no por el socio)');

-- ================================================================ DEVOLVER A HUGO
select tests.put('p3', tests.approved_product('Producto dudoso'));
select tests.iris_map(tests.get('p3'),
  '{"decision":"devolver_a_hugo","confidence":"media","reasons":["El checkout muestra 197 US$, no 300"],"questions_for_hugo":["¿Cuál es el precio real del checkout?"]}');
select is((select status::text from products where id = tests.get('p3')), 'pendiente_informacion',
  'Devolver a Hugo deja el producto PENDIENTE DE INFORMACIÓN');
select is((select string_agg(status::text, ',' order by agent) from tasks
           where product_id = tests.get('p3') and agent in ('landing', 'creativos', 'pauta_meta')),
  'cancelada,cancelada,cancelada', 'La cadena se frena: nada avanza sin verificar');
select ok((select extra_instructions like 'Encargo: verificar_producto%precio real%' from tasks
           where product_id = tests.get('p3') and agent = 'cazador' and status = 'lista'),
  'Hugo recibe un encargo de verificación con las preguntas de Iris');

select tests.as_agent();
select throws_like(format($$update products set status = 'pendiente_informacion' where id = %L$$, tests.get('p1')),
  '%veredicto de Iris%', 'Nadie devuelve un producto aprobado sin el veredicto de Iris');

-- Hugo verifica, entrega un brief nuevo y el socio lo aprueba: la cadena renace
select tests.put('run', agent_start_run());
select tests.put('vt', (select id::text from tasks where product_id = tests.get('p3') and agent = 'cazador' and status = 'lista'));
select agent_claim_task(tests.get('run')::uuid, tests.get('vt')::uuid, 'hash-cazador');
select agent_upsert_product(tests.get('run')::uuid, jsonb_build_object('id', tests.get('p3'), 'status', 'en_investigacion'));
select tests.put('b3', agent_submit_deliverable(tests.get('run')::uuid, tests.get('vt')::uuid, 'brief', 'Brief verificado',
  '{}', '# Brief', '[]', null, tests.get('p3'))::text);
select tests.as_user('socio1@test.local');
insert into approvals (deliverable_id, decision) values (tests.get('b3')::uuid, 'aprobada');
select is((select string_agg(agent::text || ':' || status::text, ',' order by agent) from tasks
           where product_id = tests.get('p3') and agent in ('inteligencia_ads', 'landing') and status <> 'cancelada'
             and status <> 'aprobada'),
  'inteligencia_ads:lista,landing:pendiente', 'Tras la verificación de Hugo, Iris vuelve a revisar');

-- ================================================================ MAPAS INCOMPLETOS
select tests.put('p4', tests.approved_product('Producto para validar'));
select tests.as_agent();
select tests.put('run', agent_start_run());
select tests.put('t4', (select id::text from tasks where product_id = tests.get('p4') and agent = 'inteligencia_ads'));
select agent_claim_task(tests.get('run')::uuid, tests.get('t4')::uuid, 'hash-inteligencia_ads');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M', '{}')$$,
  '%necesita un veredicto%', 'Un mapa sin veredicto no llega a la Bandeja');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M',
  '{"verdict":{"decision":"devolver_a_hugo","reasons":["x"]},"ads_analyzed":15}')$$,
  '%preguntas concretas%', 'Devolver a Hugo exige preguntas concretas');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M',
  '{"verdict":{"decision":"avanzar","reasons":["x"]},"ads_analyzed":4,"recommendation":[{"angle":"a"}]}')$$,
  '%explica por qué en limitations%', 'Pocos anuncios exige explicar la limitación');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M',
  '{"verdict":{"decision":"avanzar","reasons":["x"]},"ads_analyzed":15,"recommendation":[{"angle":"a"}]}')$$,
  '%Lola, Coco y Max%', 'Avanzar exige lo que necesitan Lola, Coco y Max');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M',
  '{"verdict":{"decision":"descartar","reasons":["x"]},"ads_analyzed":15,
    "ads":[{"advertiser":"X","days_active":60,"verdict":"ganador","winner_signals":["longevidad"]}]}')$$,
  '%no se puede llamar ganador%', 'El mapa no acepta ganadores solo por días');
select throws_like($$select agent_submit_deliverable(tests.get('run')::uuid, tests.get('t4')::uuid, 'mapa_nicho', 'M',
  '{"verdict":{"decision":"descartar","reasons":["x"]},"ads_analyzed":15,
    "ads":[{"advertiser":"X","verdict":"ganador","winner_signals":["longevidad","variantes","interaccion"],"verdict_why":"y"}]}')$$,
  '%sin análisis a fondo%', 'Si hay ganadores, Iris tiene que analizar sus landings');

-- ================================================================ MEMORIA
select tests.as_agent();
select tests.put('run', agent_start_run());
select is((agent_iris_memory(tests.get('run')::uuid, tests.get('p1')) -> 'angle_stats' -> 0 ->> 'angle_type'),
  'identidad', 'La memoria dice qué tipo de ángulo gana en el nicho');
select is((agent_iris_memory(tests.get('run')::uuid, tests.get('p1')) -> 'hugo_reliability' ->> 'contradicted')::int,
  1, 'La memoria lleva la cuenta de lo que Iris contradijo a Hugo');
select is(jsonb_array_length(agent_iris_memory(tests.get('run')::uuid, tests.get('p1')) -> 'landing_patterns'), 1,
  'La memoria guarda lo que funciona en las landings de los ganadores');

select * from finish();
rollback;
