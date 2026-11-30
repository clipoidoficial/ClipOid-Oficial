-- Cambios de manual: proponer, revisar en cruz y proteger las reglas críticas
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

create schema tests;
grant usage on schema tests to anon, authenticated, service_role;
create function tests.as_user(p_email text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select id from auth.users where email = p_email), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create function tests.as_service() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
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
grant execute on all functions in schema tests to anon, authenticated, service_role;

update settings set value = '["s1@test.local", "s2@test.local"]' where key = 'partner_emails';
select tests.new_user('s1@test.local');
select tests.new_user('s2@test.local');
select tests.new_user('obs@test.local');

select tests.as_service();
insert into agent_configs (agent, content, content_hash, commit_sha, author) values
  ('pauta_meta', '# Max' || E'\nNUNCA activar campañas ni gastar presupuesto\nToda campaña se especifica en estado PAUSED', 'h1', 'c1', 'a');

select plan(16);

select ok((select value ? 'cazador' from settings where key = 'agent_params'), 'Los parámetros de agentes están en Supabase');

select tests.as_user('obs@test.local');
select throws_like($$select propose_agent_change('pauta_meta', 'x', 'h1', 'motivo largo')$$, '%Solo un socio%',
  'Un observador no propone cambios');

select tests.as_user('s1@test.local');
select throws_like($$insert into agent_change_requests (agent, base_hash, proposed_content, reason, proposed_by)
  values ('pauta_meta', 'h1', 'x', 'motivo largo', auth.uid())$$, '%permission denied%',
  'No se escribe la tabla directamente');
select throws_like($$select propose_agent_change('pauta_meta', '# Max sin reglas', 'h1', 'quitar reglas')$$,
  '%quita reglas protegidas%', 'No se pueden quitar las reglas protegidas');
select throws_like($$select propose_agent_change('pauta_meta', '# Max NUNCA activar campañas ni gastar presupuesto Toda campaña se especifica en estado PAUSED', 'viejo', 'cambio con base vieja')$$,
  '%cambió mientras editabas%', 'Se detecta un manual desactualizado');
select tests.put('req', propose_agent_change('pauta_meta',
  E'# Max v2\nNUNCA activar campañas ni gastar presupuesto\nToda campaña se especifica en estado PAUSED', 'h1',
  'Ajuste del proceso de lectura', '[{"kind":"mod","text":"Proceso"}]'));
select is((select status from agent_change_requests where id = tests.get('req')::uuid), 'pendiente', 'La propuesta queda pendiente');
select throws_like($$select propose_agent_change('pauta_meta', E'NUNCA activar campañas ni gastar presupuesto Toda campaña se especifica en estado PAUSED', 'h1', 'segundo cambio')$$,
  '%Ya hay un cambio pendiente%', 'Un solo cambio pendiente por agente');
-- Modo «lo aprueba el otro socio»
select tests.as_service();
update settings set value = '{"self_approval": false}' where key = 'manual_changes';
select tests.as_user('s1@test.local');
select throws_like($$select review_agent_change(tests.get('req')::uuid, 'aprobada')$$,
  '%lo aprueba el otro socio%', 'Con autoaprobación desactivada, nadie aprueba su propio cambio');

select tests.as_user('s2@test.local');
select throws_like($$select review_agent_change(tests.get('req')::uuid, 'rechazada')$$, '%exige un comentario%',
  'Rechazar exige comentario');
select lives_ok($$select review_agent_change(tests.get('req')::uuid, 'aprobada', 'Bien')$$, 'El otro socio aprueba');
select is((select status from agent_change_requests where id = tests.get('req')::uuid), 'aprobada', 'Queda aprobada');
select ok((select content like '# Max v2%' and commit_sha = 'panel' from agent_configs where agent = 'pauta_meta'),
  'Al aprobar, el agente usa el manual nuevo al instante');

-- Modo «autoaprobación» (decisión de los socios)
select tests.as_service();
update settings set value = '{"self_approval": true}' where key = 'manual_changes';
select tests.as_user('s1@test.local');
select tests.put('req2', propose_agent_change('pauta_meta',
  E'# Max v3\nNUNCA activar campañas ni gastar presupuesto\nToda campaña se especifica en estado PAUSED',
  (select content_hash from agent_configs where agent = 'pauta_meta'), 'Segundo ajuste del manual'));
select lives_ok($$select review_agent_change(tests.get('req2')::uuid, 'aprobada')$$, 'Con autoaprobación, quien propone puede aprobar');
select ok((select content like '# Max v3%' from agent_configs where agent = 'pauta_meta'), 'Y se aplica al instante');
select ok((select count(*) from agent_config_history where agent = 'pauta_meta') >= 3, 'Cada versión queda en el historial');

reset role;
select ok((select count(*) from events where table_name = 'agent_change_requests') >= 3, 'Todo queda en la auditoría');

select * from finish();
rollback;
