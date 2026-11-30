-- =============================================================================
-- 0500 · Funciones de agente
-- Son la ÚNICA interfaz de los agentes con el sistema. Validan la máquina de
-- estados y marcan al actor para la auditoría. No pueden aprobar ni gastar.
-- =============================================================================

-- Valida la ejecución y marca al actor ("agente:<nombre>")
create or replace function public._agent_enter(p_run_id uuid, p_agent text default null)
returns public.agent_runs
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs;
begin
  select * into r from public.agent_runs where id = p_run_id;
  if not found then raise exception 'Ejecución % inexistente', p_run_id; end if;
  if r.status <> 'en_curso' then raise exception 'La ejecución % ya está cerrada', p_run_id; end if;
  perform set_config('app.actor', 'agente:' || coalesce(p_agent, r.agent::text, 'despachador'), true);
  return r;
end;
$$;

create or replace function public._agent_task(p_run_id uuid, p_task_id uuid)
returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found then raise exception 'Tarea % inexistente', p_task_id; end if;
  if t.status <> 'en_curso' or t.claimed_by_run is distinct from p_run_id then
    raise exception 'La tarea % no está reclamada por esta ejecución (estado %)', p_task_id, t.status;
  end if;
  perform public._agent_enter(p_run_id, t.agent::text);
  return t;
end;
$$;

-- ---------------------------------------------------------------------------
create or replace function public.agent_start_run(
  p_kind text default 'despachador',
  p_agent public.agent_name default null,
  p_parent_run_id uuid default null,
  p_is_demo boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform set_config('app.actor', 'agente:' || coalesce(p_agent::text, 'despachador'), true);
  insert into public.agent_runs (kind, agent, parent_run_id, is_demo)
  values (p_kind, p_agent, p_parent_run_id, p_is_demo) returning id into v_id;
  insert into public.agent_run_steps (run_id, step, message, progress)
  values (v_id, 'inicio', 'Ejecución iniciada', 0);
  return v_id;
end;
$$;

create or replace function public.agent_log_step(
  p_run_id uuid, p_step text, p_message text,
  p_progress numeric default null, p_task_id uuid default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform public._agent_enter(p_run_id);
  if coalesce(trim(p_message), '') = '' then raise exception 'El paso necesita un mensaje legible'; end if;
  insert into public.agent_run_steps (run_id, task_id, step, message, progress)
  values (p_run_id, p_task_id, left(p_step, 80), left(p_message, 500), p_progress)
  returning id into v_id;
  return v_id;
end;
$$;

-- Tareas listas, con dependencias aprobadas, por prioridad y con límite
create or replace function public.agent_next_tasks(p_run_id uuid, p_limit int default null)
returns setof public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  v_limit int := coalesce(p_limit, (public.setting('dispatcher') ->> 'max_tasks_per_run')::int, 3);
begin
  return query
  select t.* from public.tasks t
  where t.status = 'lista' and t.is_demo = r.is_demo
    and not exists (select 1 from unnest(t.depends_on) dep
                    join public.tasks t2 on t2.id = dep where t2.status <> 'aprobada')
  order by t.priority desc, t.created_at
  limit least(v_limit, coalesce((public.setting('dispatcher') ->> 'max_tasks_per_run')::int, 3));
end;
$$;

-- Manual vigente del agente (contenido + hash) para que el despachador lo verifique
create or replace function public.agent_get_config(p_agent text)
returns table (agent text, content text, content_hash text, commit_sha text, synced_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.agent, c.content, c.content_hash, c.commit_sha, c.synced_at
  from public.agent_configs c where c.agent = p_agent;
$$;

-- Reclama una tarea. Exige el hash del manual cargado (evita trabajar con uno viejo).
create or replace function public.agent_claim_task(p_run_id uuid, p_task_id uuid, p_config_hash text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  t public.tasks;
  c public.agent_configs;
begin
  select * into t from public.tasks where id = p_task_id for update skip locked;
  if not found then raise exception 'Tarea % inexistente o ya reclamada', p_task_id; end if;
  perform set_config('app.actor', 'agente:' || t.agent::text, true);
  if t.status <> 'lista' then raise exception 'La tarea no está lista (estado %)', t.status; end if;
  if t.is_demo <> r.is_demo then raise exception 'Entorno DEMO y real no se mezclan'; end if;
  if exists (select 1 from unnest(t.depends_on) dep join public.tasks t2 on t2.id = dep
             where t2.status <> 'aprobada') then
    raise exception 'Sin aprobación de un socio no se avanza: hay dependencias sin aprobar';
  end if;
  select * into c from public.agent_configs where agent = t.agent::text;
  if not found then raise exception 'El manual del agente % no está sincronizado', t.agent; end if;
  if c.content_hash <> p_config_hash then
    raise exception 'El manual cargado no coincide con el vigente (hash distinto): recárgalo';
  end if;

  update public.tasks set status = 'en_curso', claimed_at = now(), claimed_by_run = p_run_id
  where id = t.id;
  update public.agent_runs set tasks_processed = tasks_processed + 1 where id = p_run_id;
  insert into public.agent_run_steps (run_id, task_id, step, message, progress)
  values (p_run_id, t.id, 'reclamar', 'Tarea reclamada: ' || t.title, 0);
  return public.agent_task_context(p_run_id, t.id);
end;
$$;

-- Contexto de trabajo: tarea, producto, entregas aprobadas previas y configuración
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
    'recent_learnings', case when t.agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object('on', l.learned_on, 'topic', l.topic, 'learning', l.learning)
             order by l.learned_on desc)
      from (select * from public.learnings where is_demo = t.is_demo
            order by learned_on desc limit 20) l), '[]') end
  );
end;
$$;

-- Puerta de un producto (economía + campos [C] que faltan), para el Cazador
create or replace function public.agent_product_gate(p_run_id uuid, p_product_id text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public._agent_enter(p_run_id, 'cazador');
  return public.product_gate(p_product_id);
end;
$$;

-- Tipos de entrega permitidos por agente
create or replace function public.agent_allowed_types(p_agent public.agent_name)
returns public.deliverable_type[] language sql immutable as $$
  select case p_agent
    when 'cazador' then array['informe_ronda', 'brief']::public.deliverable_type[]
    when 'inteligencia_ads' then array['mapa_nicho']::public.deliverable_type[]
    when 'landing' then array['landing']::public.deliverable_type[]
    when 'creativos' then array['creativo']::public.deliverable_type[]
    when 'pauta_meta' then array['spec_campana', 'reporte']::public.deliverable_type[]
  end;
$$;

-- Validaciones específicas por tipo de entrega
create or replace function public._validate_deliverable(
  p_type public.deliverable_type, p_content jsonb, p_policy jsonb, p_product_id text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_content jsonb := coalesce(p_content, '{}');
  v_be numeric;
  v_mult numeric := coalesce((public.setting('micro_test') ->> 'max_budget_per_adset_be_multiple')::numeric, 1.5);
  v_set jsonb;
begin
  if p_type in ('creativo', 'landing') and (p_policy is null or jsonb_typeof(p_policy) <> 'array'
                                             or jsonb_array_length(p_policy) = 0) then
    raise exception 'Una entrega de % necesita su checklist de políticas', p_type;
  end if;
  if p_type = 'landing' then
    if coalesce(v_content ->> 'slug', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
      raise exception 'La landing necesita un slug en minúsculas con guiones';
    end if;
    if coalesce(v_content ->> 'html', '') = '' then
      raise exception 'La landing necesita su HTML';
    end if;
  end if;
  if p_type = 'spec_campana' then
    if public.spec_total_budget(v_content) is null then
      raise exception 'La especificación necesita total_budget_usd';
    end if;
    -- Toda campaña se especifica en estado PAUSED (se fuerza en servidor)
    v_content := jsonb_set(v_content, '{status}', '"PAUSED"');
    select (economics_calc ->> 'break_even')::numeric into v_be from public.products where id = p_product_id;
    if v_be is null then
      raise exception 'Sin break-even calculado no hay especificación de campaña';
    end if;
    for v_set in select * from jsonb_array_elements(coalesce(v_content -> 'ad_sets', '[]')) loop
      if coalesce((v_set ->> 'budget_usd')::numeric, 0) > v_mult * v_be then
        raise exception 'Micro-test: el conjunto "%" supera % × break-even (% US$)',
          v_set ->> 'name', v_mult, round(v_mult * v_be, 2);
      end if;
    end loop;
  end if;
  return v_content;
end;
$$;

create or replace function public.agent_submit_deliverable(
  p_run_id uuid,
  p_task_id uuid,
  p_type public.deliverable_type,
  p_title text,
  p_content jsonb,
  p_content_md text default null,
  p_files jsonb default '[]',
  p_policy_checklist jsonb default null,
  p_product_id text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks := public._agent_task(p_run_id, p_task_id);
  v_target public.tasks;
  v_product text := coalesce(p_product_id, t.product_id);
  v_content jsonb;
  v_version int;
  v_id uuid;
  v_gate jsonb;
begin
  if not (p_type = any (public.agent_allowed_types(t.agent))) then
    raise exception 'El agente % no entrega %', t.agent, p_type;
  end if;
  v_content := public._validate_deliverable(p_type, p_content, p_policy_checklist, v_product);

  if t.agent = 'cazador' and p_type = 'brief' and t.product_id is null then
    -- Brief salido de una ronda: tarea propia por producto, para aprobarlo o rechazarlo aparte
    if v_product is null then raise exception 'El brief necesita product_id'; end if;
    v_gate := public.product_gate(v_product);
    if not (v_gate ->> 'passes')::boolean then
      raise exception 'Ningún brief sin la ECONOMÍA DEL PRODUCTO completa: %', v_gate;
    end if;
    insert into public.tasks (product_id, round_id, parent_task_id, agent, title, status, is_demo)
    values (v_product, t.round_id, t.id, 'cazador', 'Brief · ' || v_product, 'lista', t.is_demo)
    returning * into v_target;
    update public.tasks set status = 'en_curso', claimed_at = now(), claimed_by_run = p_run_id
      where id = v_target.id;
  else
    v_target := t;
    if p_type = 'brief' then
      v_gate := public.product_gate(v_product);
      if not (v_gate ->> 'passes')::boolean then
        raise exception 'Ningún brief sin la ECONOMÍA DEL PRODUCTO completa: %', v_gate;
      end if;
    end if;
  end if;

  select coalesce(max(version), 0) + 1 into v_version from public.deliverables where task_id = v_target.id;
  insert into public.deliverables (task_id, product_id, type, version, title, content, content_md,
                                   files, policy_checklist, created_by_run, is_demo)
  values (v_target.id, v_product, p_type, v_version, p_title, v_content, p_content_md,
          coalesce(p_files, '[]'), p_policy_checklist, p_run_id, t.is_demo)
  returning id into v_id;

  update public.tasks set status = 'esperando_aprobacion' where id = v_target.id;
  insert into public.agent_run_steps (run_id, task_id, step, message, progress)
  values (p_run_id, v_target.id, 'entregar', format('Entregado %s v%s: %s', p_type, v_version, coalesce(p_title, '')), 100);
  return v_id;
end;
$$;

create or replace function public.agent_fail_task(p_run_id uuid, p_task_id uuid, p_reason text)
returns public.work_status
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks := public._agent_task(p_run_id, p_task_id);
  v_max int := coalesce((public.setting('dispatcher') ->> 'max_failures_per_task')::int, 3);
  v_status public.work_status;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'Fallar exige un motivo'; end if;
  v_status := case when t.failures + 1 >= v_max then 'fallida' else 'lista' end;
  update public.tasks set status = v_status, failures = failures + 1, failure_reason = p_reason,
    claimed_at = null, claimed_by_run = null
  where id = t.id;
  insert into public.agent_run_steps (run_id, task_id, step, message)
  values (p_run_id, t.id, 'fallo', 'Tarea no completada: ' || left(p_reason, 400));
  if v_status = 'fallida' then
    perform public.enqueue_notification('tarea_fallida', jsonb_build_object(
      'task_id', t.id, 'product_id', t.product_id, 'agent', t.agent, 'reason', p_reason));
  end if;
  return v_status;
end;
$$;

-- Rondas del Cazador
create or replace function public.agent_upsert_round(p_run_id uuid, p_round jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  v_id text := p_round ->> 'id';
  v_num int;
begin
  if v_id is null then
    lock table public.rounds in share row exclusive mode;
    select coalesce(max(number), 0) + 1 into v_num from public.rounds;
    v_id := 'R' || v_num;
    insert into public.rounds (id, number, business_line, round_date, is_demo)
    values (v_id, v_num, coalesce(p_round ->> 'business_line', 'afiliacion'),
            coalesce((p_round ->> 'round_date')::date, current_date), r.is_demo);
  elsif not exists (select 1 from public.rounds where id = v_id) then
    raise exception 'Ronda % inexistente: omite id para crear la siguiente', v_id;
  end if;
  update public.rounds set
    niche = coalesce(p_round ->> 'niche', niche),
    thesis = coalesce(p_round ->> 'thesis', thesis),
    sources = coalesce(p_round -> 'sources', sources),
    limitations = coalesce(p_round ->> 'limitations', limitations),
    discarded = coalesce(p_round -> 'discarded', discarded),
    report_url = coalesce(p_round ->> 'report_url', report_url),
    summary = coalesce(p_round ->> 'summary', summary)
  where id = v_id;
  return v_id;
end;
$$;

-- Productos: crea (ID R#-## nuevo, nunca reutilizado) o actualiza
create or replace function public.agent_upsert_product(p_run_id uuid, p_product jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  v_id text := p_product ->> 'id';
  v_round text := p_product ->> 'round_id';
  v_status public.product_status := coalesce(p_product ->> 'status', 'nuevo')::public.product_status;
  v_seq int;
  cur public.products;
begin
  if v_status not in ('nuevo', 'en_investigacion', 'pendiente_informacion', 'descartado') then
    raise exception 'Un agente no puede fijar el estado %', v_status;
  end if;
  if v_id is null then
    if v_round is null then raise exception 'Producto nuevo: indica round_id'; end if;
    perform 1 from public.rounds where id = v_round for update;
    if not found then raise exception 'Ronda % inexistente', v_round; end if;
    select coalesce(max(split_part(id, '-', 2)::int), 0) + 1 into v_seq
      from public.products where round_id = v_round;
    v_id := v_round || '-' || lpad(v_seq::text, 2, '0');
    insert into public.products (id, round_id, name, platform, producer, niche, links, status, sale_model,
      priority, next_step, next_step_owner, economics, market_signals, scores, discard_reason, notes, is_demo)
    values (v_id, v_round, p_product ->> 'name', coalesce(p_product ->> 'platform', 'hotmart'),
      p_product ->> 'producer', p_product ->> 'niche', coalesce(p_product -> 'links', '[]'), v_status,
      (p_product ->> 'sale_model')::public.sale_model, p_product ->> 'priority', p_product ->> 'next_step',
      p_product ->> 'next_step_owner', coalesce(p_product -> 'economics', '{}'),
      coalesce(p_product -> 'market_signals', '{}'), coalesce(p_product -> 'scores', '{}'),
      p_product ->> 'discard_reason', p_product ->> 'notes', r.is_demo);
    return v_id;
  end if;

  select * into cur from public.products where id = v_id for update;
  if not found then raise exception 'Producto % inexistente (los ID no se inventan)', v_id; end if;
  if cur.status not in ('nuevo', 'en_investigacion', 'pendiente_informacion') then
    raise exception 'El producto % está en % y el agente ya no puede modificarlo', v_id, cur.status;
  end if;
  update public.products set
    name = coalesce(p_product ->> 'name', name),
    producer = coalesce(p_product ->> 'producer', producer),
    niche = coalesce(p_product ->> 'niche', niche),
    links = coalesce(p_product -> 'links', links),
    status = v_status,
    sale_model = coalesce((p_product ->> 'sale_model')::public.sale_model, sale_model),
    priority = coalesce(p_product ->> 'priority', priority),
    next_step = coalesce(p_product ->> 'next_step', next_step),
    next_step_owner = coalesce(p_product ->> 'next_step_owner', next_step_owner),
    economics = coalesce(economics || (p_product -> 'economics'), economics),
    market_signals = coalesce(market_signals || (p_product -> 'market_signals'), market_signals),
    scores = coalesce(scores || (p_product -> 'scores'), scores),
    discard_reason = coalesce(p_product ->> 'discard_reason', discard_reason),
    notes = coalesce(p_product ->> 'notes', notes)
  where id = v_id;
  return v_id;
end;
$$;

create or replace function public.agent_add_learning(
  p_run_id uuid, p_topic text, p_learning text, p_evidence text, p_product_ids text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs := public._agent_enter(p_run_id); v_id uuid;
begin
  insert into public.learnings (topic, learning, evidence, product_ids, source_label, is_demo)
  values (p_topic, p_learning, p_evidence, coalesce(p_product_ids, '{}'),
          current_setting('app.actor', true), r.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.agent_add_decision(
  p_run_id uuid, p_decision text, p_reason text, p_product_ids text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs := public._agent_enter(p_run_id); v_id uuid;
begin
  insert into public.decisions (who_label, decision, reason, product_ids, is_demo)
  values (current_setting('app.actor', true), p_decision, p_reason, coalesce(p_product_ids, '{}'), r.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.agent_finish_run(
  p_run_id uuid, p_status public.run_status default 'completada',
  p_summary jsonb default null, p_error text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  t record;
begin
  if p_status = 'en_curso' then raise exception 'Cierra con completada o fallida'; end if;
  -- Tareas que quedaron a medias vuelven a la cola como fallo
  for t in select id, agent from public.tasks where claimed_by_run = p_run_id and status = 'en_curso' loop
    perform public.agent_fail_task(p_run_id, t.id, 'La ejecución terminó sin entregar');
  end loop;
  perform public._agent_enter(p_run_id);
  update public.agent_runs set status = p_status, finished_at = now(), summary = p_summary, error = p_error
  where id = p_run_id;
  insert into public.agent_run_steps (run_id, step, message, progress)
  values (p_run_id, 'fin', case when p_status = 'completada' then 'Ejecución completada'
                               else 'Ejecución fallida: ' || coalesce(left(p_error, 400), 'sin detalle') end, 100);
  if p_status = 'fallida' then
    perform public.enqueue_notification('ejecucion_fallida',
      jsonb_build_object('run_id', p_run_id, 'error', p_error));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos: las funciones de agente no son accesibles desde el navegador
-- ---------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'agent\_%' or p.proname like '\_agent\_%'
      or p.proname in ('_validate_deliverable', 'create_product_chain', 'unblock_dependents',
                       'enqueue_notification', 'handle_new_user', 'audit_row'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
