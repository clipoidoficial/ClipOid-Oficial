-- Registro de agentes: crear y editar desde la Oficina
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
create function tests.new_user(p_email text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email, '{}', '{}', now(), now());
  return v;
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

update settings set value = '["s1@test.local"]' where key = 'partner_emails';
select tests.new_user('s1@test.local');
select tests.new_user('obs@test.local');

select plan(14);

select is((select count(*)::int from agents where is_core), 5, 'Los 5 agentes de la cadena están en el registro');
select is(agent_allowed_types('pauta_meta')::text[], array['spec_campana', 'reporte'], 'Los tipos de entrega salen del registro');

select tests.as_user('obs@test.local');
select throws_like($$select create_agent('soporte', 'Sofía', 'Soporte', '', 'x')$$, '%Solo un socio%', 'Un observador no crea agentes');

select tests.as_user('s1@test.local');
select throws_like($$insert into agents (key, name, role) values ('x1', 'Equis', 'Rol')$$, '%permission denied%', 'Nadie escribe el registro directamente');
select throws_like($$select create_agent('soporte', 'Sofía', 'Soporte', '', '## Perfil\nAlgo')$$, '%le faltan secciones%', 'Un manual incompleto no crea agente');
select throws_like($$select create_agent('Soporte!', 'Sofía', 'Soporte', '', 'x')$$, '%no válido%', 'El nombre interno se valida');
select throws_like($$select create_agent('otro', 'Hugo', 'Duplicado', '', 'x')$$, '%Ya hay un agente llamado%', 'No se repiten nombres de personaje');
select lives_ok($$select create_agent('soporte', 'Sofía', 'Atención a compradores', 'Responde dudas',
  E'# Sofía\n## Perfil\nx\n## Misión\nx\n## Entradas\nx\n## Proceso\nx\n## Pasos de progreso\nx\n## Entregable\nx\n## Criterios de calidad\nx\n## Prohibiciones\nx',
  'documento', 'panel_o_telegram', '{"hair":"largo"}')$$, 'Un socio crea un agente con su manual completo');
select ok((select content like '# Sofía%' and commit_sha = 'panel' from agent_configs where agent = 'soporte'), 'Su manual queda activo al instante');
select ok((select status = 'aprobada' and base_hash = 'nuevo' from agent_change_requests where agent = 'soporte'), 'GitHub recibirá el archivo nuevo en la sincronización');
select lives_ok($$select update_agent_profile('soporte', p_tagline => 'Responde dudas de compradores')$$, 'Se edita su perfil');

select lives_ok($$insert into agent_knowledge (agent, kind, title, url, notes, evidence)
  values ('landing', 'referente', 'Captación de clase gratuita del competidor X', 'https://ejemplo.com/clase', 'Titular con transformación', '34 días activo')$$,
  'Un socio añade un referente al conocimiento de Lola');
select throws_like($$insert into agent_knowledge (agent, kind, title, url) values ('landing', 'referente', 'Sin protocolo', 'ejemplo.com')$$,
  '%violates check constraint%', 'Los enlaces deben ser completos (https://)');
select ok(jsonb_array_length(agent_knowledge_for('landing')) = 1, 'Lola recibe su conocimiento en cada tarea');

select * from finish();
rollback;
