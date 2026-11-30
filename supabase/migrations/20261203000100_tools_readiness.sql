-- =============================================================================
-- 1200 · Herramientas, cuentas publicitarias y preparación de cada agente
-- Un agente solo recibe trabajo cuando está «listo»: manual y parámetros
-- revisados por un socio y sus herramientas obligatorias conectadas.
-- Nunca se guardan contraseñas ni tokens aquí: solo el estado y la cuenta usada.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Catálogo de herramientas (compartidas entre agentes)
create table public.tools (
  key           text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  name          text not null,
  purpose       text not null,
  kind          text not null check (kind in ('integrada', 'publica', 'sesion', 'conector', 'secreto', 'interna')),
  how_to        text not null default '',
  account_hint  text,
  status        text not null default 'falta'
                check (status in ('conectada', 'falta', 'no_aplica', 'en_construccion')),
  account_label text check (account_label is null or length(account_label) <= 120),
  note          text,
  checked_by    uuid references public.profiles (user_id),
  checked_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.agent_tools (
  agent    text not null references public.agents (key) on delete cascade,
  tool     text not null references public.tools (key) on delete cascade,
  required boolean not null default true,
  primary key (agent, tool)
);

-- Cuentas publicitarias de Meta: varias, un solo agente (Max) elige según la campaña
create table public.ad_accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) >= 2),
  meta_account_id text unique check (meta_account_id is null or meta_account_id ~ '^act_[0-9]{5,20}$'),
  business_name   text,
  currency        text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  timezone        text not null default 'America/Bogota',
  -- Nombre del secreto en Supabase que guarda el token (el valor NUNCA va aquí)
  token_secret    text not null default 'META_TOKEN' check (token_secret ~ '^META_TOKEN(_[A-Z0-9]{1,20})?$'),
  pixel_id        text check (pixel_id is null or pixel_id ~ '^[0-9]{5,25}$'),
  page_id         text check (page_id is null or page_id ~ '^[0-9]{5,25}$'),
  daily_cap_usd   numeric check (daily_cap_usd is null or daily_cap_usd >= 0),
  status          text not null default 'activa' check (status in ('activa', 'pausada', 'archivada')),
  notes           text,
  created_by      uuid references public.profiles (user_id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.campaigns add column ad_account_id uuid references public.ad_accounts (id);

-- Confirmaciones de los socios: {"manual": {"by": uuid, "at": ts}, "params": {...}}
alter table public.agents add column readiness jsonb not null default '{}';

-- ---------------------------------------------------------------------------
-- Seguridad
alter table public.tools enable row level security;
alter table public.agent_tools enable row level security;
alter table public.ad_accounts enable row level security;

create policy "miembros leen" on public.tools for select to authenticated using (public.is_member());
create policy "socios editan" on public.tools for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios añaden" on public.tools for insert to authenticated with check (public.is_socio());

create policy "miembros leen" on public.agent_tools for select to authenticated using (public.is_member());
create policy "socios añaden" on public.agent_tools for insert to authenticated with check (public.is_socio());
create policy "socios editan" on public.agent_tools for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios quitan" on public.agent_tools for delete to authenticated using (public.is_socio());

create policy "miembros leen" on public.ad_accounts for select to authenticated using (public.is_member());
create policy "socios añaden" on public.ad_accounts for insert to authenticated with check (public.is_socio());
create policy "socios editan" on public.ad_accounts for update to authenticated using (public.is_socio()) with check (public.is_socio());

grant select, insert, update on public.tools to authenticated;
grant select, insert, update, delete on public.agent_tools to authenticated;
grant select, insert, update on public.ad_accounts to authenticated;
grant select, insert, update, delete on public.tools, public.agent_tools, public.ad_accounts to service_role;

create trigger audit_tools after insert or update on public.tools for each row execute function public.audit_row();
create trigger audit_agent_tools after insert or update or delete on public.agent_tools for each row execute function public.audit_row();
create trigger audit_ad_accounts after insert or update on public.ad_accounts for each row execute function public.audit_row();

create or replace function public.stamp_tool() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.account_label is distinct from old.account_label then
    new.checked_by := auth.uid();
    new.checked_at := now();
  end if;
  return new;
end;
$$;
create trigger tools_stamp before insert or update on public.tools for each row execute function public.stamp_tool();

create or replace function public.stamp_ad_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end;
$$;
create trigger ad_accounts_stamp before insert or update on public.ad_accounts
  for each row execute function public.stamp_ad_account();

-- La cuenta de la campaña: la que indique la especificación o, si solo hay una activa, esa
create or replace function public.campaign_ad_account() returns trigger
language plpgsql set search_path = '' as $$
declare v uuid;
begin
  if new.ad_account_id is null then
    select id into v from public.ad_accounts
    where status = 'activa' and id::text = new.spec ->> 'ad_account_id';
    if v is null and (select count(*) from public.ad_accounts where status = 'activa') = 1 then
      select id into v from public.ad_accounts where status = 'activa';
    end if;
    new.ad_account_id := v;
  end if;
  return new;
end;
$$;
create trigger campaigns_ad_account before insert on public.campaigns
  for each row execute function public.campaign_ad_account();

-- ---------------------------------------------------------------------------
-- Preparación
create or replace function public.agent_readiness(p_agent text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.agents;
  checks jsonb := '[]';
  t record;
  n int;
begin
  select * into a from public.agents where key = p_agent;
  if not found then raise exception 'Agente % inexistente', p_agent; end if;

  checks := checks || jsonb_build_object('id', 'manual_sync', 'label', 'Manual cargado en el sistema',
    'ok', exists (select 1 from public.agent_configs where agent = p_agent), 'required', true);
  checks := checks || jsonb_build_object('id', 'manual', 'label', 'Manual revisado por un socio',
    'ok', a.readiness ? 'manual', 'required', true, 'detail', a.readiness -> 'manual');
  checks := checks || jsonb_build_object('id', 'params', 'label', 'Parámetros revisados por un socio',
    'ok', a.readiness ? 'params', 'required', true, 'detail', a.readiness -> 'params');

  for t in select tl.key, tl.name, tl.status, at.required
           from public.agent_tools at join public.tools tl on tl.key = at.tool
           where at.agent = p_agent order by at.required desc, tl.name loop
    checks := checks || jsonb_build_object('id', 'tool:' || t.key, 'label', t.name,
      'ok', t.status in ('conectada', 'no_aplica'), 'required', t.required, 'detail', t.status);
  end loop;

  if p_agent = 'pauta_meta' then
    select count(*) into n from public.ad_accounts where status = 'activa' and meta_account_id is not null;
    checks := checks || jsonb_build_object('id', 'ad_accounts', 'label', 'Al menos una cuenta publicitaria activa',
      'ok', n > 0, 'required', true, 'detail', n);
  end if;

  select count(*) into n from public.agent_knowledge where agent = p_agent and active;
  checks := checks || jsonb_build_object('id', 'knowledge', 'label', 'Conocimiento cargado (referentes o plantillas)',
    'ok', n > 0, 'required', false, 'detail', n);

  return jsonb_build_object(
    'agent', p_agent,
    'ready', not exists (select 1 from jsonb_array_elements(checks) c
                         where (c ->> 'required')::boolean and not (c ->> 'ok')::boolean),
    'checks', checks);
end;
$$;
revoke all on function public.agent_readiness(text) from public, anon;
grant execute on function public.agent_readiness(text) to authenticated, service_role;

create or replace function public.confirm_agent_check(p_agent text, p_item text, p_ok boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_socio() then raise exception 'Solo un socio confirma la preparación de un agente'; end if;
  if p_item not in ('manual', 'params') then raise exception 'Elemento % no confirmable', p_item; end if;
  perform set_config('app.via_agent_change', 'on', true);
  update public.agents
  set readiness = case when p_ok
                    then readiness || jsonb_build_object(p_item, jsonb_build_object('by', auth.uid(), 'at', now()))
                    else readiness - p_item end
  where key = p_agent;
  if not found then raise exception 'Agente % inexistente', p_agent; end if;
  return public.agent_readiness(p_agent);
end;
$$;
revoke all on function public.confirm_agent_check(text, text, boolean) from public, anon;
grant execute on function public.confirm_agent_check(text, text, boolean) to authenticated;

-- Si el manual cambia, la revisión del socio deja de valer
create or replace function public.reset_manual_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.content_hash is distinct from old.content_hash then
    perform set_config('app.via_agent_change', 'on', true);
    update public.agents set readiness = readiness - 'manual' where key = new.agent;
  end if;
  return new;
end;
$$;
create trigger agent_configs_reset_review after update on public.agent_configs
  for each row execute function public.reset_manual_review();

-- Si cambian los parámetros de un agente, su revisión deja de valer
create or replace function public.reset_params_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if new.key <> 'agent_params' then return new; end if;
  perform set_config('app.via_agent_change', 'on', true);
  for k in select key from public.agents loop
    if (new.value -> k) is distinct from (old.value -> k) then
      update public.agents set readiness = readiness - 'params' where key = k;
    end if;
  end loop;
  return new;
end;
$$;
create trigger settings_reset_params_review after update on public.settings
  for each row execute function public.reset_params_review();

-- ---------------------------------------------------------------------------
-- El despachador solo ve y reclama tareas de agentes listos
create or replace function public.agent_next_tasks(p_run_id uuid, p_limit int default null)
returns setof public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  v_cfg jsonb := public.setting('dispatcher');
  v_limit int := coalesce(p_limit, (v_cfg ->> 'max_tasks_per_run')::int, 3);
  v_ready boolean := coalesce((v_cfg ->> 'require_ready')::boolean, true);
begin
  return query
  select t.* from public.tasks t
  where t.status = 'lista' and t.is_demo = r.is_demo
    and not exists (select 1 from unnest(t.depends_on) dep
                    join public.tasks t2 on t2.id = dep where t2.status <> 'aprobada')
    and (not v_ready or (public.agent_readiness(t.agent::text) ->> 'ready')::boolean)
  order by t.priority desc, t.created_at
  limit least(v_limit, coalesce((v_cfg ->> 'max_tasks_per_run')::int, 3));
end;
$$;

create or replace function public.guard_task_ready() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'en_curso' and old.status = 'lista'
     and coalesce((public.setting('dispatcher') ->> 'require_ready')::boolean, true)
     and not (public.agent_readiness(new.agent::text) ->> 'ready')::boolean then
    raise exception 'El agente % no está listo: revisa su preparación en la Oficina', new.agent;
  end if;
  return new;
end;
$$;
create trigger zz_tasks_require_ready before update on public.tasks
  for each row execute function public.guard_task_ready();

-- Cuentas activas para Max (sin tokens: solo el nombre del secreto)
create or replace function public.agent_ad_accounts(p_run_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public._agent_enter(p_run_id);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'meta_account_id', meta_account_id,
      'business_name', business_name, 'currency', currency, 'timezone', timezone, 'pixel_id', pixel_id,
      'page_id', page_id, 'daily_cap_usd', daily_cap_usd) order by name)
    from public.ad_accounts where status = 'activa'), '[]');
end;
$$;
revoke all on function public.agent_ad_accounts(uuid) from public, anon, authenticated;
grant execute on function public.agent_ad_accounts(uuid) to service_role;

alter publication supabase_realtime add table public.tools, public.agent_tools, public.ad_accounts;

-- ---------------------------------------------------------------------------
-- Catálogo inicial
insert into public.tools (key, name, purpose, kind, how_to, account_hint, status) values
('busqueda_web', 'Búsqueda web', 'Buscar productos, competidores, reseñas y tendencias.', 'integrada',
 'Viene incluida con Claude. No hay que conectar nada.', null, 'conectada'),
('hotmart', 'Hotmart (cuenta de afiliado)', 'Ver comisiones, temperatura, reglas de afiliación y checkout de cada producto.', 'sesion',
 E'1. Crea la cuenta en hotmart.com con el correo de ClipOid.\n2. Completa el perfil de afiliado.\n3. Inicia sesión en el perfil de Chrome de los agentes.\nLos agentes nunca se afilian solos: eso lo hace un socio.', 'clipoid.oficial@gmail.com', 'falta'),
('whop', 'Whop', 'Buscar programas de afiliados de software y comunidades.', 'sesion',
 E'1. Crea la cuenta en whop.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.', 'clipoid.oficial@gmail.com', 'falta'),
('clickbank', 'ClickBank', 'Comparar ofertas en inglés (opcional).', 'sesion',
 E'1. Crea la cuenta en clickbank.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.', 'clipoid.oficial@gmail.com', 'falta'),
('chrome_agentes', 'Perfil de Chrome para agentes', 'Navegador con las sesiones de ClipOid iniciadas, separado de tus cuentas personales.', 'sesion',
 E'1. En Chrome: tu foto (arriba a la derecha) → Agregar perfil → «ClipOid Agentes».\n2. Inicia sesión con el correo de ClipOid.\n3. Instala la extensión Claude in Chrome en ese perfil.', 'clipoid.oficial@gmail.com', 'falta'),
('meta_ads_library', 'Biblioteca de anuncios de Meta', 'Ver qué anuncios lleva corriendo la competencia y cuánto tiempo.', 'publica',
 'Es pública: facebook.com/ads/library. No requiere cuenta.', null, 'conectada'),
('tiktok_creative_center', 'TikTok Creative Center', 'Tendencias y anuncios destacados en TikTok (opcional).', 'publica',
 'Es pública: ads.tiktok.com/business/creativecenter. No requiere cuenta.', null, 'conectada'),
('canva', 'Canva', 'Diseñar imágenes y vídeos de los anuncios y piezas de la landing.', 'conector',
 E'1. Crea la cuenta en canva.com con el correo de ClipOid (plan gratuito).\n2. En Claude: Configuración → Conectores → Canva → Desconectar la cuenta personal.\n3. Vuelve a conectar iniciando sesión con la cuenta de ClipOid.', 'clipoid.oficial@gmail.com', 'falta'),
('landings', 'Publicación de landings', 'Publicar las páginas aprobadas en clipoid-oficial.pages.dev/l/producto.', 'interna',
 'Se construye en la fase de landings. No requiere acción tuya.', null, 'en_construccion'),
('meta_api', 'API de Meta Ads', 'Crear campañas EN PAUSA en las cuentas publicitarias. Nunca las activa.', 'secreto',
 E'1. Business Manager de ClipOid → Configuración → Usuarios del sistema → crear uno.\n2. Asignarle las cuentas publicitarias.\n3. Generar el token y guardarlo en Supabase → Edge Functions → Secrets como META_TOKEN.\nNunca pegues el token en el chat.', 'Business Manager de ClipOid', 'falta');

insert into public.agent_tools (agent, tool, required) values
('cazador', 'busqueda_web', true), ('cazador', 'chrome_agentes', true), ('cazador', 'hotmart', true),
('cazador', 'whop', false), ('cazador', 'clickbank', false),
('inteligencia_ads', 'busqueda_web', true), ('inteligencia_ads', 'meta_ads_library', true),
('inteligencia_ads', 'tiktok_creative_center', false),
('landing', 'busqueda_web', false), ('landing', 'landings', true), ('landing', 'canva', false),
('creativos', 'canva', true), ('creativos', 'busqueda_web', false),
('pauta_meta', 'meta_api', true);
