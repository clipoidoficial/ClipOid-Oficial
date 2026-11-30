-- =============================================================================
-- 1100 · Conocimiento de cada agente: referentes, plantillas y aprendizajes
-- Un manual dice CÓMO trabajar; el conocimiento dice QUÉ FUNCIONA en este
-- mercado. El agente lo recibe en el contexto de cada tarea.
-- =============================================================================

create table public.agent_knowledge (
  id          uuid primary key default gen_random_uuid(),
  agent       text not null references public.agents (key),
  kind        text not null check (kind in ('referente', 'plantilla', 'aprendizaje')),
  title       text not null check (length(trim(title)) >= 3),
  url         text check (url is null or url ~* '^https?://'),
  notes       text,             -- por qué funciona / qué copiar / qué evitar
  evidence    text,             -- dato que lo respalda (días activo, conversión…)
  tags        text[] not null default '{}',
  active      boolean not null default true,
  source      text not null default 'socio' check (source in ('socio', 'agente')),
  created_by  uuid references public.profiles (user_id),
  created_at  timestamptz not null default now()
);
create index on public.agent_knowledge (agent, active);

alter table public.agent_knowledge enable row level security;
create policy "miembros leen" on public.agent_knowledge for select to authenticated using (public.is_member());
create policy "socios añaden" on public.agent_knowledge for insert to authenticated with check (public.is_socio());
create policy "socios editan" on public.agent_knowledge for update to authenticated using (public.is_socio()) with check (public.is_socio());
grant select, insert, update on public.agent_knowledge to authenticated;
grant select, insert, update, delete on public.agent_knowledge to service_role;
create trigger audit_agent_knowledge after insert or update on public.agent_knowledge
  for each row execute function public.audit_row();

create or replace function public.stamp_knowledge() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then new.created_by := auth.uid(); new.source := 'socio'; end if;
  return new;
end;
$$;
create trigger agent_knowledge_stamp before insert on public.agent_knowledge
  for each row execute function public.stamp_knowledge();

-- Los agentes también aportan: Iris guarda los referentes que encuentra para Lola y Coco
create or replace function public.agent_add_knowledge(
  p_run_id uuid, p_for_agent text, p_kind text, p_title text, p_url text default null,
  p_notes text default null, p_evidence text default null, p_tags text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public._agent_enter(p_run_id);
  if p_kind = 'plantilla' then raise exception 'Las plantillas las aprueban los socios'; end if;
  insert into public.agent_knowledge (agent, kind, title, url, notes, evidence, tags, source)
  values (p_for_agent, p_kind, p_title, p_url, p_notes, p_evidence, coalesce(p_tags, '{}'), 'agente')
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agent_add_knowledge(uuid, text, text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.agent_add_knowledge(uuid, text, text, text, text, text, text, text[]) to service_role;

-- El contexto de cada tarea incluye el conocimiento activo del agente (máx. 40, lo más reciente)
create or replace function public.agent_knowledge_for(p_agent text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'title', k.title, 'url', k.url, 'notes', k.notes,
           'evidence', k.evidence, 'tags', k.tags) order by k.created_at desc), '[]')
  from (select * from public.agent_knowledge where agent = p_agent and active order by created_at desc limit 40) k;
$$;

alter publication supabase_realtime add table public.agent_knowledge;

-- Contexto de tarea con el conocimiento del agente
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
    'knowledge', public.agent_knowledge_for(t.agent::text),
    'recent_learnings', case when t.agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object('on', l.learned_on, 'topic', l.topic, 'learning', l.learning)
             order by l.learned_on desc)
      from (select * from public.learnings where is_demo = t.is_demo
            order by learned_on desc limit 20) l), '[]') end
  );
end;
$$;
