-- =============================================================================
-- 1000 · Registro de agentes: crear agentes nuevos desde la Oficina
-- Los 5 agentes de la cadena son «núcleo»; los socios pueden añadir agentes de
-- apoyo con su manual, sus entregables y su personaje.
-- =============================================================================

-- Tipo de entrega genérico para agentes de apoyo
alter type public.deliverable_type add value if not exists 'documento';

create table public.agents (
  key               text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name              text not null check (length(trim(name)) between 2 and 30),
  role              text not null,
  tagline           text,
  is_core           boolean not null default false,
  status            text not null default 'escrito' check (status in ('probado', 'escrito')),
  deliverable_types text[] not null default array['documento'],
  approval_channel  text not null default 'panel_o_telegram' check (approval_channel in ('panel_o_telegram', 'solo_panel')),
  look              jsonb,
  created_by        uuid references public.profiles (user_id),
  created_at        timestamptz not null default now()
);

insert into public.agents (key, name, role, tagline, is_core, status, deliverable_types, approval_channel) values
  ('cazador', 'Hugo', 'Cazador de Oportunidades', 'Sale a buscar productos y solo trae los que dan dinero.', true, 'probado', array['informe_ronda', 'brief'], 'panel_o_telegram'),
  ('inteligencia_ads', 'Iris', 'Inteligencia de Ads', 'Observa a la competencia antes de gastar un dólar.', true, 'escrito', array['mapa_nicho'], 'panel_o_telegram'),
  ('landing', 'Lola', 'Landing', 'Construye la página que convierte la visita en registro.', true, 'escrito', array['landing'], 'panel_o_telegram'),
  ('creativos', 'Coco', 'Creativos', 'Convierte el ángulo ganador en anuncios que se detienen a mirar.', true, 'escrito', array['creativo'], 'panel_o_telegram'),
  ('pauta_meta', 'Max', 'Pauta Meta', 'Arma la campaña y vigila cada dólar, pero nunca pulsa "activar".', true, 'escrito', array['spec_campana', 'reporte'], 'solo_panel')
on conflict (key) do nothing;

alter table public.agents enable row level security;
create policy "miembros leen" on public.agents for select to authenticated using (public.is_member());
grant select on public.agents to authenticated;
grant select, insert, update, delete on public.agents to service_role;
create trigger audit_agents after insert or update on public.agents for each row execute function public.audit_row();
alter publication supabase_realtime add table public.agents;

-- Escritura solo por las funciones de abajo o el servidor
create or replace function public.guard_agents() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_service_role() or coalesce(current_setting('app.via_agent_change', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  raise exception 'Los agentes se crean y editan desde la Oficina';
end;
$$;
create trigger agents_guard before insert or update or delete on public.agents
  for each row execute function public.guard_agents();

-- Archivo del manual: núcleo con su nombre histórico; el resto, clave con guiones
create or replace function public.agent_file(p_agent text) returns text
language sql stable as $$
  select case
    when p_agent = '_protocolo' then '_protocolo.md'
    when p_agent = 'despachador' then 'despachador.md'
    when exists (select 1 from public.agents where key = p_agent) then replace(p_agent, '_', '-') || '.md'
  end;
$$;

-- Tipos de entrega permitidos: los del registro
create or replace function public.agent_allowed_types(p_agent public.agent_name)
returns public.deliverable_type[] language sql stable set search_path = '' as $$
  select coalesce(array(select unnest(a.deliverable_types)::public.deliverable_type), '{}')
  from public.agents a where a.key = p_agent::text;
$$;

-- ---------------------------------------------------------------------------
-- Crear un agente (socios). Su manual se aplica al instante y GitHub guarda la copia.
-- ---------------------------------------------------------------------------
create or replace function public.create_agent(
  p_key text, p_name text, p_role text, p_tagline text, p_manual text,
  p_deliverable text default 'documento', p_approval_channel text default 'panel_o_telegram',
  p_look jsonb default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_missing text[];
  v_sections text[] := array['Perfil', 'Misión', 'Entradas', 'Proceso', 'Pasos de progreso', 'Entregable', 'Criterios de calidad', 'Prohibiciones'];
  v_email text;
begin
  if not public.is_socio() then raise exception 'Solo un socio puede crear agentes'; end if;
  if p_key !~ '^[a-z][a-z0-9_]{1,30}$' then raise exception 'Nombre interno no válido: usa minúsculas, números y guiones bajos'; end if;
  if p_key in ('_protocolo', 'despachador') or exists (select 1 from public.agents where key = p_key) then
    raise exception 'Ya existe un agente con ese nombre';
  end if;
  if exists (select 1 from public.agents where lower(name) = lower(trim(p_name))) then
    raise exception 'Ya hay un agente llamado %', p_name;
  end if;
  if p_deliverable not in ('documento', 'reporte') then raise exception 'Entregable no válido'; end if;
  select array_agg(s) into v_missing from unnest(v_sections) s where position('## ' || s in p_manual) = 0;
  if cardinality(v_missing) > 0 then
    raise exception 'Al manual le faltan secciones: %', array_to_string(v_missing, ', ');
  end if;

  -- El nuevo valor del tipo queda disponible en cuanto termina esta operación
  execute format('alter type public.agent_name add value if not exists %L', p_key);

  perform set_config('app.via_agent_change', 'on', true);
  insert into public.agents (key, name, role, tagline, deliverable_types, approval_channel, look, created_by)
  values (p_key, trim(p_name), trim(p_role), nullif(trim(p_tagline), ''), array[p_deliverable], p_approval_channel, p_look, auth.uid());
  select email into v_email from public.profiles where user_id = auth.uid();
  insert into public.agent_configs (agent, content, content_hash, commit_sha, author)
  values (p_key, p_manual, encode(extensions.digest(convert_to(p_manual, 'UTF8'), 'sha256'), 'hex'), 'panel', coalesce(v_email, 'panel'));
  -- Solicitud ya aprobada: la sincronización de GitHub crea el archivo
  insert into public.agent_change_requests (agent, base_hash, proposed_content, reason, status, proposed_by, reviewed_by, reviewed_at)
  values (p_key, 'nuevo', p_manual, 'Agente nuevo: ' || trim(p_name), 'aprobada', auth.uid(), auth.uid(), now());
  perform set_config('app.via_agent_change', '', true);

  perform public.enqueue_notification('agente_creado', jsonb_build_object('agent', p_key, 'name', p_name, 'by', auth.uid()));
  return p_key;
end;
$$;

-- Editar nombre, puesto, frase o aspecto de cualquier agente
create or replace function public.update_agent_profile(
  p_key text, p_name text default null, p_role text default null, p_tagline text default null, p_look jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_socio() then raise exception 'Solo un socio puede editar agentes'; end if;
  perform set_config('app.via_agent_change', 'on', true);
  update public.agents set
    name = coalesce(nullif(trim(p_name), ''), name),
    role = coalesce(nullif(trim(p_role), ''), role),
    tagline = coalesce(p_tagline, tagline),
    look = coalesce(p_look, look)
  where key = p_key;
  if not found then raise exception 'Agente inexistente'; end if;
  perform set_config('app.via_agent_change', '', true);
end;
$$;

revoke all on function public.create_agent(text, text, text, text, text, text, text, jsonb) from public, anon;
revoke all on function public.update_agent_profile(text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_agent(text, text, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.update_agent_profile(text, text, text, text, jsonb) to authenticated;
