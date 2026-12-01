-- Conexión de Hugo con Hotmart: la sesión se comprueba en cada prevuelo
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

reset role;
select plan(12);

-- Preparación: Hugo con manual, parámetros revisados, Chrome y Hotmart conectados
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into agent_configs (agent, content, content_hash, commit_sha, author)
values ('cazador', '# Hugo', 'hc', 'abc', 'test') on conflict (agent) do update set content_hash = 'hc';
select set_config('app.via_agent_change', 'on', true);
update agents set readiness = '{"manual": {"by": null}, "params": {"by": null}}' where key = 'cazador';
update tools set status = 'conectada' where key in ('chrome_agentes', 'hotmart');
update tools set status = 'falta' where key = 'whop';

select is((select required from agent_tools where agent = 'cazador' and tool = 'whop'), false,
  'Whop es opcional para Hugo');
select is((agent_readiness('cazador') ->> 'ready')::boolean, true,
  'Con Chrome y Hotmart conectados, Hugo está listo aunque falte Whop');

create temp table run as select agent_start_run('despachador', 'cazador') as id;
grant select on run to authenticated, service_role;

-- Solo el sistema de agentes informa sesiones
set local role authenticated;
select throws_like(format('select agent_report_session(%L, %L, true, %L)', (select id from run), 'hotmart', 'Panel visible'),
  '%permission denied%', 'Un usuario del panel no puede informar una sesión');
reset role;

set local role service_role;
select throws_like(format('select agent_report_session(%L, %L, true, %L)', (select id from run), 'hotmart', ''),
  '%Describe qué viste%', 'Hay que describir la evidencia');
select throws_like(format('select agent_report_session(%L, %L, true, %L)', (select id from run), 'busqueda_web', 'Funciona bien'),
  '%no usa sesión%', 'Solo herramientas con sesión de navegador');

-- Sesión activa: queda la fecha y no cambia el estado
select lives_ok(format('select agent_report_session(%L, %L, true, %L)', (select id from run), 'hotmart',
  'Panel de afiliado visible con la cuenta ClipOid'), 'Hugo informa la sesión activa');
select ok((select session_verified_at is not null from tools where key = 'hotmart'), 'Queda la fecha de la comprobación');
select is((select status from tools where key = 'hotmart'), 'conectada', 'Sigue conectada');
select ok((agent_platforms((select id from run)) -> 0) ? 'session_verified_at',
  'Las plataformas de Hugo muestran la última comprobación');

-- Sesión caducada: vuelve a «falta», avisa y Hugo deja de estar listo
select lives_ok(format('select agent_report_session(%L, %L, false, %L)', (select id from run), 'hotmart',
  'app.hotmart.com redirige a la pantalla de login'), 'Hugo informa que no hay sesión');
reset role;
select is((select status from tools where key = 'hotmart'), 'falta', 'Hotmart vuelve a «falta»');
select ok(exists (select 1 from notifications_outbox where kind = 'sesion_caducada' and payload ->> 'tool' = 'hotmart')
          and (agent_readiness('cazador') ->> 'ready')::boolean = false,
  'Se avisa a los socios y Hugo deja de recibir rondas');

select * from finish();
rollback;
