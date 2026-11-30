-- =============================================================================
-- 0200 · Identidad, actor, auditoría y máquinas de estado
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Ayudantes de identidad
-- ---------------------------------------------------------------------------
create or replace function public.is_socio() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'socio'
  );
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid());
$$;

create or replace function public.is_service_role() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.role(), '') = 'service_role';
$$;

-- ¿Quién está actuando? socio (JWT) · agente (funciones agent_*) · sistema.
create or replace function public.current_actor()
returns table (actor_type public.actor_type, actor_id uuid, actor_label text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_agent text := nullif(current_setting('app.actor', true), '');
  v_email text;
begin
  if v_agent like 'agente:%' then
    return query select 'agente'::public.actor_type, null::uuid, v_agent;
  elsif v_uid is not null then
    select p.email into v_email from public.profiles p where p.user_id = v_uid;
    return query select 'socio'::public.actor_type, v_uid, coalesce(v_email, v_uid::text);
  elsif v_agent is not null then
    return query select 'sistema'::public.actor_type, null::uuid, v_agent;
  else
    -- Sin sesión ni marca de agente: conexión directa (conector, editor SQL…). Se señala en la auditoría.
    return query select 'sistema'::public.actor_type, null::uuid,
      case when nullif(auth.role(), '') is not null then 'sistema:' || auth.role()
           else 'conexion-directa:' || current_user end;
  end if;
end;
$$;

create or replace function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.settings where key = p_key;
$$;

-- ---------------------------------------------------------------------------
-- Perfiles: alta automática y protección del rol
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_partners jsonb := coalesce(public.setting('partner_emails'), '[]'::jsonb);
  v_role public.user_role := 'observador';
begin
  if exists (
    select 1 from jsonb_array_elements_text(v_partners) e where lower(e) = lower(new.email)
  ) then
    v_role := 'socio';
  end if;
  insert into public.profiles (user_id, email, role) values (new.id, lower(new.email), v_role)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.protect_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.email is distinct from old.email
      or new.user_id is distinct from old.user_id)
     and not public.is_service_role() and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Solo el sistema puede cambiar el rol o el correo de un perfil';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------------------------------------------------------------------------
-- updated_at genérico
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger rounds_touch before update on public.rounds for each row execute function public.touch_updated_at();
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_updated_at();
create trigger campaigns_touch before update on public.campaigns for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auditoría automática (tabla events inmutable)
-- TG_ARGV[0]: columnas que no se copian (contenido pesado), separadas por coma
-- ---------------------------------------------------------------------------
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  v_skip text[] := case when tg_nargs > 0 then string_to_array(tg_argv[0], ',') else '{}' end;
  v_before jsonb;
  v_after jsonb;
  v_rec jsonb;
  v_product text;
begin
  select * into a from public.current_actor();
  if tg_op in ('UPDATE', 'DELETE') then v_before := to_jsonb(old) - v_skip; end if;
  if tg_op in ('INSERT', 'UPDATE') then v_after := to_jsonb(new) - v_skip; end if;
  if tg_op = 'UPDATE' and v_before = v_after then return new; end if;
  v_rec := coalesce(v_after, v_before);
  v_product := case
    when tg_table_name = 'products' then v_rec ->> 'id'
    else v_rec ->> 'product_id' end;
  insert into public.events (actor_type, actor_id, actor_label, action, table_name, record_id, product_id, before, after)
  values (a.actor_type, a.actor_id, a.actor_label, lower(tg_op), tg_table_name,
          coalesce(v_rec ->> 'id', v_rec ->> 'key', v_rec ->> 'agent', v_rec ->> 'user_id'),
          v_product, v_before, v_after);
  return coalesce(new, old);
end;
$$;

create trigger audit_profiles after insert or update on public.profiles for each row execute function public.audit_row();
create trigger audit_settings after insert or update or delete on public.settings for each row execute function public.audit_row();
create trigger audit_rounds after insert or update on public.rounds for each row execute function public.audit_row();
create trigger audit_products after insert or update on public.products for each row execute function public.audit_row();
create trigger audit_tasks after insert or update on public.tasks for each row execute function public.audit_row();
create trigger audit_deliverables after insert or update on public.deliverables for each row execute function public.audit_row('content,content_md,files');
create trigger audit_approvals after insert on public.approvals for each row execute function public.audit_row();
create trigger audit_campaigns after insert or update on public.campaigns for each row execute function public.audit_row('spec');
create trigger audit_ad_sets after insert or update on public.ad_sets for each row execute function public.audit_row();
create trigger audit_ads after insert or update on public.ads for each row execute function public.audit_row();
create trigger audit_learnings after insert or update on public.learnings for each row execute function public.audit_row();
create trigger audit_decisions after insert or update on public.decisions for each row execute function public.audit_row();
create trigger audit_agent_configs after insert or update on public.agent_configs for each row execute function public.audit_row('content');

-- Historial de versiones de los manuales de agentes
create or replace function public.agent_config_to_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.content_hash is distinct from old.content_hash then
    insert into public.agent_config_history (agent, content_hash, commit_sha, author)
    values (new.agent, new.content_hash, new.commit_sha, new.author);
  end if;
  return new;
end;
$$;
create trigger agent_configs_history after insert or update on public.agent_configs
  for each row execute function public.agent_config_to_history();

-- ---------------------------------------------------------------------------
-- Inmutabilidad: nada se borra; la auditoría no se edita
-- ---------------------------------------------------------------------------
create or replace function public.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '%: %', tg_table_name, coalesce(tg_argv[0], 'operación no permitida');
end;
$$;

create trigger products_no_delete before delete on public.products
  for each row execute function public.forbid_change('Los productos nunca se borran (usa DESCARTADO)');
create trigger rounds_no_delete before delete on public.rounds
  for each row execute function public.forbid_change('Las rondas nunca se borran');
create trigger events_immutable before update or delete on public.events
  for each row execute function public.forbid_change('La auditoría es inmutable');
create trigger approvals_immutable before update or delete on public.approvals
  for each row execute function public.forbid_change('Las aprobaciones son inmutables');
create trigger decisions_no_delete before delete on public.decisions
  for each row execute function public.forbid_change('Las decisiones nunca se borran');
create trigger products_id_immutable before update of id on public.products
  for each row execute function public.forbid_change('El ID de un producto no cambia nunca');

-- ---------------------------------------------------------------------------
-- Máquina de estados de productos
-- ---------------------------------------------------------------------------
create or replace function public.product_transition_allowed(
  p_from public.product_status, p_to public.product_status
) returns boolean language sql immutable as $$
  select p_from = p_to or (p_from, p_to) in (
    ('nuevo', 'en_investigacion'), ('nuevo', 'pendiente_informacion'), ('nuevo', 'descartado'),
    ('en_investigacion', 'pendiente_informacion'), ('en_investigacion', 'aprobado_analisis_publicitario'),
    ('en_investigacion', 'descartado'),
    ('pendiente_informacion', 'en_investigacion'), ('pendiente_informacion', 'aprobado_analisis_publicitario'),
    ('pendiente_informacion', 'descartado'),
    ('aprobado_analisis_publicitario', 'en_pruebas'), ('aprobado_analisis_publicitario', 'descartado'),
    ('en_pruebas', 'rentable_validado'), ('en_pruebas', 'aprobado_analisis_publicitario'),
    ('en_pruebas', 'descartado'),
    ('rentable_validado', 'en_pruebas'), ('rentable_validado', 'descartado'),
    ('descartado', 'en_investigacion')
  );
$$;

create or replace function public.guard_product_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_is_agent boolean := current_setting('app.actor', true) like 'agente:%';
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not public.product_transition_allowed(old.status, new.status) then
      raise exception 'Transición de producto no válida: % → %', old.status, new.status;
    end if;
    -- Estados que solo se alcanzan por aprobación de un socio o por datos reales
    if new.status = 'aprobado_analisis_publicitario'
       and coalesce(current_setting('app.via_approval', true), '') <> 'on'
       and not public.is_socio() then
      raise exception 'APROBADO PARA ANÁLISIS PUBLICITARIO requiere la aprobación de un socio';
    end if;
    if new.status = 'descartado' and old.status = 'descartado' then
      null;
    elsif old.status = 'descartado' and not public.is_socio() then
      raise exception 'Solo un socio puede reabrir un producto descartado';
    end if;
    -- EN PRUEBAS = campaña activa: solo lo marca el servidor al activar en Meta
    if new.status = 'en_pruebas' and not public.is_service_role() then
      raise exception 'EN PRUEBAS solo lo marca el sistema al activar una campaña (no puede marcarlo un agente ni a mano)';
    end if;
    -- RENTABLE VALIDADO = decisión de un socio (o del servidor) con datos reales
    if new.status = 'rentable_validado' and (v_is_agent or not (public.is_socio() or public.is_service_role())) then
      raise exception 'RENTABLE VALIDADO lo decide un socio (no puede marcarlo un agente)';
    end if;
    -- Cancela las tareas abiertas de un producto descartado
    if new.status = 'descartado' then
      perform set_config('app.via_system', 'on', true);
      update public.tasks set status = 'cancelada'
        where product_id = new.id and status in ('pendiente', 'lista', 'fallida');
      perform set_config('app.via_system', '', true);
    end if;
  end if;
  -- RENTABLE VALIDADO solo con métricas reales (no DEMO) con ventas
  if new.status = 'rentable_validado' and not exists (
    select 1 from public.metrics m join public.campaigns c on c.id = m.campaign_id
    where c.product_id = new.id and not c.is_demo and m.purchases > 0
  ) then
    raise exception 'RENTABLE VALIDADO exige métricas reales con ventas';
  end if;
  if tg_op = 'INSERT' and new.status in ('aprobado_analisis_publicitario', 'en_pruebas')
     and coalesce(current_setting('app.via_import', true), '') <> 'on' then
    raise exception 'Un producto nuevo no puede nacer en estado %', new.status;
  end if;
  return new;
end;
$$;
create trigger products_status_guard before insert or update on public.products
  for each row execute function public.guard_product_status();

-- ---------------------------------------------------------------------------
-- Máquina de estados de tareas
-- ---------------------------------------------------------------------------
create or replace function public.task_transition_allowed(
  p_from public.work_status, p_to public.work_status
) returns boolean language sql immutable as $$
  select p_from = p_to or (p_from, p_to) in (
    ('pendiente', 'lista'), ('pendiente', 'cancelada'),
    ('lista', 'en_curso'), ('lista', 'cancelada'), ('lista', 'pendiente'),
    ('en_curso', 'esperando_aprobacion'), ('en_curso', 'lista'), ('en_curso', 'fallida'),
    ('esperando_aprobacion', 'aprobada'), ('esperando_aprobacion', 'rechazada'),
    ('esperando_aprobacion', 'cancelada'),
    ('rechazada', 'lista'),
    ('fallida', 'lista'), ('fallida', 'cancelada')
  );
$$;

create or replace function public.guard_task_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_via_approval boolean := coalesce(current_setting('app.via_approval', true), '') = 'on';
  v_via_agent    boolean := current_setting('app.actor', true) like 'agente:%';
  v_via_system   boolean := coalesce(current_setting('app.via_system', true), '') = 'on';
begin
  if new.status is not distinct from old.status then return new; end if;
  if not public.task_transition_allowed(old.status, new.status) then
    raise exception 'Transición de tarea no válida: % → %', old.status, new.status;
  end if;
  -- aprobada/rechazada: solo como efecto de una aprobación de socio
  if new.status in ('aprobada', 'rechazada') and not v_via_approval then
    raise exception 'Una tarea solo se aprueba o rechaza mediante una aprobación de socio';
  end if;
  -- en_curso / esperando_aprobacion / fallida: solo mediante funciones de agente
  if new.status in ('en_curso', 'esperando_aprobacion', 'fallida') and not (v_via_agent or v_via_system) then
    raise exception 'El estado % solo lo fija un agente mediante sus funciones', new.status;
  end if;
  if new.status in ('aprobada', 'cancelada') then new.completed_at := now(); end if;
  return new;
end;
$$;
create trigger tasks_status_guard before update on public.tasks
  for each row execute function public.guard_task_status();

-- Los socios solo crean tareas en 'pendiente' o 'lista'
create or replace function public.guard_task_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status not in ('pendiente', 'lista') then
    raise exception 'Una tarea nueva empieza en pendiente o lista';
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
create trigger tasks_insert_guard before insert on public.tasks
  for each row execute function public.guard_task_insert();

-- Entregables: el contenido es inmutable; el estado cambia solo por aprobación
create or replace function public.guard_deliverable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.content is distinct from old.content or new.content_md is distinct from old.content_md
     or new.files is distinct from old.files or new.version is distinct from old.version
     or new.task_id is distinct from old.task_id or new.type is distinct from old.type
     or new.policy_checklist is distinct from old.policy_checklist then
    raise exception 'Un entregable no se edita: se entrega una versión nueva';
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('app.via_approval', true), '') <> 'on'
     and coalesce(current_setting('app.via_system', true), '') <> 'on' then
    raise exception 'El estado de un entregable solo cambia mediante una aprobación';
  end if;
  return new;
end;
$$;
create trigger deliverables_guard before update on public.deliverables
  for each row execute function public.guard_deliverable();

-- ---------------------------------------------------------------------------
-- Campañas: estado e IDs de Meta solo los toca el servidor (Edge Functions)
-- ---------------------------------------------------------------------------
create or replace function public.guard_campaign() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_service_role() then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(current_setting('app.via_approval', true), '') <> 'on' then
      raise exception 'Las campañas nacen solo de una especificación aprobada';
    end if;
    if new.status <> 'borrador' or new.meta_campaign_id is not null then
      raise exception 'Una campaña nace en borrador y sin ID de Meta';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status
     or new.meta_campaign_id is distinct from old.meta_campaign_id
     or new.approved_budget_usd is distinct from old.approved_budget_usd
     or new.activated_at is distinct from old.activated_at
     or new.activated_by is distinct from old.activated_by
     or new.spec is distinct from old.spec then
    raise exception 'El estado, el presupuesto y los IDs de Meta solo cambian desde el servidor';
  end if;
  return new;
end;
$$;
create trigger campaigns_guard before insert or update on public.campaigns
  for each row execute function public.guard_campaign();

create or replace function public.guard_service_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_service_role() then return coalesce(new, old); end if;
  raise exception '%: solo el servidor puede escribir aquí', tg_table_name;
end;
$$;
create trigger ad_sets_service_only before insert or update or delete on public.ad_sets
  for each row execute function public.guard_service_only();
create trigger ads_service_only before insert or update or delete on public.ads
  for each row execute function public.guard_service_only();
create trigger metrics_service_only before insert or update or delete on public.metrics
  for each row execute function public.guard_service_only();
create trigger agent_configs_service_only before insert or update or delete on public.agent_configs
  for each row execute function public.guard_service_only();
