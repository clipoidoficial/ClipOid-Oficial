-- Pruebas de RLS y permisos por rol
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
create function tests.as_anon() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('app.actor', '', true);
  set local role anon;
end $$;
create function tests.as_postgres() returns void language plpgsql as $$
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

update settings set value = value || '["socio2@test.local"]' where key = 'partner_emails';
select tests.new_user('juanp31.inversiones@gmail.com');
select tests.new_user('socio2@test.local');
select tests.new_user('observador@test.local');
insert into rounds (id, number, round_date) values ('R90', 90, current_date);

select plan(20);

-- ---------------------------------------------------------------- perfiles
select is((select role::text from profiles where email = 'juanp31.inversiones@gmail.com'), 'socio',
  'Un correo de la lista de socios entra como socio');
select is((select role::text from profiles where email = 'observador@test.local'), 'observador',
  'Un correo fuera de la lista entra como observador');

-- ---------------------------------------------------------------- anónimo
select tests.as_anon();
select throws_like($$select count(*) from products$$, '%permission denied%',
  'Anónimo no lee productos');
select throws_like($$select count(*) from settings$$, '%permission denied%',
  'Anónimo no lee ajustes');
select lives_ok($$select count(*) from public_landings$$,
  'Anónimo sí lee la vista pública de landings aprobadas');

-- ---------------------------------------------------------------- observador
select tests.as_user('observador@test.local');
select ok((select count(*) from settings) > 0, 'El observador lee ajustes');
select throws_like(
  $$insert into products (id, round_id, name, platform) values ('R90-01', 'R90', 'X', 'hotmart')$$,
  '%row-level security%', 'El observador no crea productos');
select throws_like($$update profiles set role = 'socio' where user_id = auth.uid()$$,
  '%permission denied%', 'El observador no se asciende a socio');
select throws_like(
  $$insert into tasks (agent, title, status) values ('cazador', 'Ronda', 'lista')$$,
  '%row-level security%', 'El observador no crea tareas');
update settings set value = '1' where key = 'dispatcher';
select isnt((select value from settings where key = 'dispatcher'), '1'::jsonb,
  'El observador no edita ajustes');

-- ---------------------------------------------------------------- socio
select tests.as_user('juanp31.inversiones@gmail.com');
select lives_ok(
  $$insert into products (id, round_id, name, platform) values ('R90-01', 'R90', 'Producto de prueba', 'hotmart')$$,
  'El socio crea productos');
select lives_ok($$insert into tasks (agent, title, round_id, status) values ('cazador', 'Ronda 90', 'R90', 'lista')$$,
  'El socio crea tareas en lista');
select throws_like($$insert into tasks (agent, title, status) values ('cazador', 'X', 'en_curso')$$,
  '%empieza en pendiente o lista%', 'Una tarea no nace en curso');
select throws_like($$update tasks set status = 'en_curso' where round_id = 'R90'$$,
  '%solo lo fija un agente%', 'El socio no marca en curso a mano');
delete from products where id = 'R90-01';
select ok(exists (select 1 from products where id = 'R90-01'), 'Por la API no se borra ningún producto');
delete from events;
select ok((select count(*) from events) > 0, 'Por la API no se borra la auditoría');
select throws_like(
  $$insert into agent_configs (agent, content, content_hash, commit_sha, author) values ('cazador', 'x', 'h', 'c', 'a')$$,
  '%solo el servidor%', 'Ni un socio escribe los manuales: solo la sincronización');

-- ---------------------------------------------------------------- dueño de la BD
select tests.as_postgres();
select throws_like($$delete from products where id = 'R90-01'$$, '%nunca se borran%',
  'Ni con permisos de administrador se borra un producto');
select throws_like($$update events set action = 'x'$$, '%inmutable%',
  'La auditoría es inmutable');
select ok((select count(*) from events where table_name = 'products' and record_id = 'R90-01'
           and actor_type = 'socio') = 1, 'La creación del producto quedó auditada a nombre del socio');

select * from finish();
rollback;
