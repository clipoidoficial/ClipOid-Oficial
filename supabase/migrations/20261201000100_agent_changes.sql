-- =============================================================================
-- 0700 · Cambios de manuales propuestos desde el panel
-- Un socio propone · el OTRO socio aprueba · GitHub publica, valida y sincroniza.
-- =============================================================================

-- Archivo del repositorio para cada manual
create or replace function public.agent_file(p_agent text) returns text
language sql immutable as $$
  select case p_agent
    when 'cazador' then 'cazador.md'
    when 'inteligencia_ads' then 'inteligencia-ads.md'
    when 'landing' then 'landing.md'
    when 'creativos' then 'creativos.md'
    when 'pauta_meta' then 'pauta-meta.md'
    when '_protocolo' then '_protocolo.md'
    when 'despachador' then 'despachador.md'
  end;
$$;

-- Reglas críticas literales (las mismas que valida scripts/validar-agentes.ts)
create or replace function public.agent_critical_phrases(p_agent text) returns text[]
language sql immutable as $$
  select case p_agent
    when '_protocolo' then array['NUNCA inventar precios, comisiones, reembolsos ni métricas', 'Sin aprobación de un socio no se avanza']
    when 'pauta_meta' then array['NUNCA activar campañas ni gastar presupuesto', 'Toda campaña se especifica en estado PAUSED']
    when 'creativos' then array['Sin promesas de ingresos', 'Respetar las restricciones de tráfico del productor']
    when 'landing' then array['Sin promesas de ingresos', 'Respetar las restricciones de tráfico del productor']
    else array[]::text[]
  end;
$$;

create table public.agent_change_requests (
  id               uuid primary key default gen_random_uuid(),
  agent            text not null check (public.agent_file(agent) is not null),
  base_hash        text not null,           -- hash del manual sobre el que se editó
  proposed_content text not null,
  changes          jsonb not null default '[]',  -- resumen legible (+ − ~) para el revisor
  reason           text not null check (length(trim(reason)) >= 5),
  status           text not null default 'pendiente'
                   check (status in ('pendiente', 'aprobada', 'rechazada', 'publicada', 'fallida', 'retirada')),
  proposed_by      uuid not null references public.profiles (user_id),
  reviewed_by      uuid references public.profiles (user_id),
  review_comment   text,
  commit_sha       text,
  error            text,
  created_at       timestamptz not null default now(),
  reviewed_at      timestamptz,
  published_at     timestamptz
);
create index on public.agent_change_requests (status, created_at);

alter table public.agent_change_requests enable row level security;
revoke all on public.agent_change_requests from anon;
create policy "miembros leen" on public.agent_change_requests for select to authenticated using (public.is_member());

create trigger audit_agent_change_requests after insert or update on public.agent_change_requests
  for each row execute function public.audit_row('proposed_content');

-- Solo las funciones de abajo (o el servidor) escriben en la tabla
create or replace function public.guard_agent_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_service_role() or coalesce(current_setting('app.via_agent_change', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  raise exception 'Los cambios de manual se proponen y revisan desde el panel';
end;
$$;
create trigger agent_change_guard before insert or update or delete on public.agent_change_requests
  for each row execute function public.guard_agent_change();

-- ---------------------------------------------------------------------------
-- Proponer
-- ---------------------------------------------------------------------------
create or replace function public.propose_agent_change(
  p_agent text, p_content text, p_base_hash text, p_reason text, p_changes jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_current text;
  v_missing text[];
  v_id uuid;
begin
  if not public.is_socio() then raise exception 'Solo un socio puede proponer cambios'; end if;
  if public.agent_file(p_agent) is null then raise exception 'Agente desconocido: %', p_agent; end if;
  select content_hash into v_current from public.agent_configs where agent = p_agent;
  if v_current is null then raise exception 'El manual de % aún no está sincronizado', p_agent; end if;
  if v_current <> p_base_hash then
    raise exception 'El manual cambió mientras editabas. Recarga la página y vuelve a aplicar tu cambio.';
  end if;
  if exists (select 1 from public.agent_change_requests where agent = p_agent and status in ('pendiente', 'aprobada')) then
    raise exception 'Ya hay un cambio pendiente para este agente. Revísalo o retíralo antes de proponer otro.';
  end if;
  select array_agg(x) into v_missing from unnest(public.agent_critical_phrases(p_agent)) x
    where position(x in p_content) = 0;
  if cardinality(v_missing) > 0 then
    raise exception 'El cambio quita reglas protegidas: %', array_to_string(v_missing, ' · ');
  end if;
  perform set_config('app.via_agent_change', 'on', true);
  insert into public.agent_change_requests (agent, base_hash, proposed_content, changes, reason, proposed_by)
  values (p_agent, p_base_hash, p_content, coalesce(p_changes, '[]'), trim(p_reason), auth.uid())
  returning id into v_id;
  perform set_config('app.via_agent_change', '', true);
  perform public.enqueue_notification('cambio_manual_propuesto',
    jsonb_build_object('request_id', v_id, 'agent', p_agent, 'by', auth.uid()));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Revisar: el que propone no puede aprobar su propio cambio
-- ---------------------------------------------------------------------------
create or replace function public.review_agent_change(p_id uuid, p_decision text, p_comment text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare r public.agent_change_requests;
begin
  if not public.is_socio() then raise exception 'Solo un socio puede revisar cambios'; end if;
  select * into r from public.agent_change_requests where id = p_id for update;
  if not found then raise exception 'Solicitud inexistente'; end if;
  if r.status <> 'pendiente' then raise exception 'Esta solicitud ya no está pendiente (%)', r.status; end if;
  if p_decision = 'retirada' then
    if r.proposed_by <> auth.uid() then raise exception 'Solo quien propuso el cambio puede retirarlo'; end if;
  elsif p_decision in ('aprobada', 'rechazada') then
    if r.proposed_by = auth.uid() then raise exception 'Un cambio lo aprueba el otro socio, no quien lo propuso'; end if;
    if p_decision = 'rechazada' and coalesce(length(trim(p_comment)), 0) = 0 then
      raise exception 'Rechazar exige un comentario';
    end if;
  else
    raise exception 'Decisión no válida: %', p_decision;
  end if;
  perform set_config('app.via_agent_change', 'on', true);
  update public.agent_change_requests
    set status = p_decision, reviewed_by = auth.uid(), review_comment = p_comment, reviewed_at = now()
    where id = p_id;
  perform set_config('app.via_agent_change', '', true);
  perform public.enqueue_notification('cambio_manual_revisado',
    jsonb_build_object('request_id', p_id, 'agent', r.agent, 'decision', p_decision, 'by', auth.uid()));
end;
$$;

revoke all on function public.propose_agent_change(text, text, text, text, jsonb) from public, anon;
revoke all on function public.review_agent_change(uuid, text, text) from public, anon;
grant execute on function public.propose_agent_change(text, text, text, text, jsonb) to authenticated;
grant execute on function public.review_agent_change(uuid, text, text) to authenticated;

alter publication supabase_realtime add table public.agent_change_requests, public.agent_configs;

-- ---------------------------------------------------------------------------
-- Parámetros de los agentes: se aplican al momento (con auditoría)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description) values
('agent_params', '{
  "cazador": {"fichas": 15, "candidatos": 5, "hotmart": true, "whop": true,
              "nichos": ["Oficios con lanzamiento", "Repostería profesional"],
              "excluidos": ["Ganar dinero online", "Trading", "Apuestas", "Citas", "Salud o cuerpo con riesgo"]},
  "inteligencia_ads": {"anuncios": 15, "angulos": 3, "pais": ["Colombia", "México", "EE. UU. hispano"]},
  "landing": {"tipo": "Según el modelo de venta", "version": true},
  "creativos": {"piezas": 3, "formatos": ["Publicación", "Historia", "Reel"], "video": true},
  "pauta_meta": {"conjuntos": 2, "lectura": "Diaria", "escalar": true}
}', 'Parámetros de trabajo de cada agente. Se editan en Agentes → ficha → Parámetros y se aplican desde la siguiente ejecución.')
on conflict (key) do nothing;

-- El agente recibe sus parámetros en el contexto de cada tarea
create or replace function public.agent_task_context(p_run_id uuid, p_task_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
begin
  perform public._agent_enter(p_run_id);
  select * into t from public.tasks where id = p_task_id;
  return jsonb_build_object(
    'task', to_jsonb(t),
    'product', (select to_jsonb(p) from public.products p where p.id = t.product_id),
    'round', (select to_jsonb(rd) from public.rounds rd where rd.id = t.round_id),
    'approved_inputs', coalesce((
      select jsonb_agg(jsonb_build_object('type', d.type, 'version', d.version, 'title', d.title,
                                          'content', d.content, 'content_md', d.content_md, 'files', d.files)
                       order by d.created_at)
      from public.deliverables d
      where d.product_id = t.product_id and d.status = 'aprobada'), '[]'),
    'previous_rejections', coalesce((
      select jsonb_agg(jsonb_build_object('version', d.version, 'comment', a.comment, 'at', a.created_at)
                       order by a.created_at)
      from public.approvals a join public.deliverables d on d.id = a.deliverable_id
      where d.task_id = t.id and a.decision = 'rechazada'), '[]'),
    'settings', jsonb_build_object(
      'economics', public.setting('economics'),
      'gate', public.setting('gate'),
      'micro_test', public.setting('micro_test')),
    -- El Cazador necesita sus pendientes y lo aprendido
    'open_products', case when t.agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'status', p.status,
               'priority', p.priority, 'next_step', p.next_step, 'links', p.links,
               'economics', p.economics, 'economics_calc', p.economics_calc,
               'gate', public.product_gate(p.id))
             order by case p.priority when 'alta' then 1 when 'media' then 2 else 3 end, p.id)
      from public.products p
      where p.status in ('nuevo', 'en_investigacion', 'pendiente_informacion') and p.is_demo = t.is_demo), '[]') end,
    'params', coalesce(public.setting('agent_params') -> t.agent::text, '{}'),
    'recent_learnings', case when t.agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object('on', l.learned_on, 'topic', l.topic, 'learning', l.learning)
             order by l.learned_on desc)
      from (select * from public.learnings where is_demo = t.is_demo
            order by learned_on desc limit 20) l), '[]') end
  );
end;
$$;
