-- =============================================================================
-- 2300 · Iris en el flujo: Chrome, mapas completos y el equipo en el chat
-- 1. Iris necesita el Chrome de agentes: la Biblioteca de anuncios y las páginas
--    de los productores solo se ven bien en un navegador real.
-- 2. Un mapa del nicho incompleto no llega a la Bandeja: veredicto con motivos,
--    ángulos y lo que necesitan Lola, Coco y Max para seguir.
-- 3. El veredicto aprobado se le cuenta a Hugo en el chat del equipo (firmado
--    por Iris, no por el socio que aprobó).
-- 4. La memoria de Iris suma lo que sabe el equipo: los nichos que Hugo ve
--    moverse y los aprendizajes de todos.
-- =============================================================================

-- 1. Chrome obligatorio para Iris
insert into public.agent_tools (agent, tool, required) values ('inteligencia_ads', 'chrome_agentes', true)
on conflict (agent, tool) do update set required = true;

-- 2. Mapa del nicho completo
create or replace function public.validate_niche_map() returns trigger
language plpgsql set search_path = '' as $$
declare
  c jsonb := new.content;
  v_decision text := c -> 'verdict' ->> 'decision';
  v_min int := coalesce((public.setting('agent_params') -> 'inteligencia_ads' ->> 'anuncios')::int, 15);
  v_ads int;
begin
  if new.type <> 'mapa_nicho' then return new; end if;
  if coalesce(v_decision, '') not in ('avanzar', 'avanzar_con_condiciones', 'devolver_a_hugo', 'descartar') then
    raise exception 'El mapa del nicho necesita un veredicto: avanzar, avanzar_con_condiciones, devolver_a_hugo o descartar';
  end if;
  if jsonb_array_length(coalesce(c -> 'verdict' -> 'reasons', '[]')) = 0 then
    raise exception 'El veredicto necesita sus motivos (verdict.reasons)';
  end if;
  if v_decision = 'devolver_a_hugo' and jsonb_array_length(coalesce(c -> 'verdict' -> 'questions_for_hugo', '[]')) = 0 then
    raise exception 'Para devolver a Hugo hacen falta las preguntas concretas (verdict.questions_for_hugo)';
  end if;
  if jsonb_typeof(c -> 'ads_analyzed') <> 'number' then
    raise exception 'El mapa del nicho necesita ads_analyzed (número de anuncios analizados)';
  end if;
  v_ads := (c ->> 'ads_analyzed')::int;
  if v_ads < v_min and jsonb_array_length(coalesce(c -> 'limitations', '[]')) = 0 then
    raise exception 'Solo % anuncios analizados (mínimo %): explica por qué en limitations', v_ads, v_min;
  end if;
  if v_decision in ('avanzar', 'avanzar_con_condiciones') then
    if jsonb_array_length(coalesce(c -> 'recommendation', '[]')) = 0 then
      raise exception 'Para avanzar hacen falta los ángulos priorizados (recommendation)';
    end if;
    if not coalesce(c -> 'handoff' ? 'lola' and c -> 'handoff' ? 'coco' and c -> 'handoff' ? 'max', false) then
      raise exception 'Para avanzar hace falta lo que necesitan Lola, Coco y Max (handoff.lola, handoff.coco, handoff.max)';
    end if;
  end if;
  return new;
exception when invalid_parameter_value then
  raise exception 'verdict.reasons, questions_for_hugo, recommendation y limitations deben ser listas';
end;
$$;
create trigger deliverables_niche_map_check before insert on public.deliverables
  for each row execute function public.validate_niche_map();

-- 3. Los mensajes que genera una aprobación salen del agente, no del socio que aprobó
create or replace function public.stamp_team_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and coalesce(current_setting('app.via_approval', true), '') <> 'on' then
    new.created_by := auth.uid();
    new.from_agent := null;
    new.kind := 'mensaje';
  end if;
  return new;
end;
$$;

create or replace function public.apply_iris_verdict() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_decision text := new.content -> 'verdict' ->> 'decision';
  v_reasons text;
  v_questions text;
  p public.products;
begin
  if new.type <> 'mapa_nicho' or new.product_id is null
     or coalesce(v_decision, '') not in ('descartar', 'devolver_a_hugo') then
    return new;
  end if;
  select * into p from public.products where id = new.product_id;
  if not found or p.status <> 'aprobado_analisis_publicitario' then return new; end if;

  select string_agg('- ' || x, E'\n') into v_reasons
    from jsonb_array_elements_text(coalesce(new.content -> 'verdict' -> 'reasons', '[]')) x;
  select string_agg('- ' || x, E'\n') into v_questions
    from jsonb_array_elements_text(coalesce(new.content -> 'verdict' -> 'questions_for_hugo', '[]')) x;

  if v_decision = 'descartar' then
    update public.products
      set status = 'descartado',
          discard_reason = left('Iris (mapa del nicho v' || new.version || '): ' || coalesce(v_reasons, 'sin motivo'), 1000),
          next_step = null, next_step_owner = null
      where id = p.id;
  else
    update public.tasks set status = 'cancelada'
      where product_id = p.id and agent <> 'cazador' and id <> new.task_id
        and status in ('pendiente', 'lista', 'fallida');
    update public.products
      set status = 'pendiente_informacion', chain_reopened_at = now(),
          next_step = 'Hugo responde las dudas de Iris', next_step_owner = 'Cazador'
      where id = p.id;
    insert into public.tasks (product_id, round_id, business_line, agent, title, status, priority,
                              extra_instructions, is_demo)
    values (p.id, p.round_id, p.business_line, 'cazador', 'Responder dudas de Iris · ' || p.name, 'lista', 70,
            concat_ws(E'\n', 'Encargo: verificar_producto', 'Producto: ' || p.id,
                      'Iris necesita aclarar esto antes de pasarlo al equipo:', v_reasons,
                      'Responde con datos comprobados:', v_questions),
            p.is_demo);
  end if;

  -- En el chat del equipo: Hugo lo lee y también entra en su conocimiento
  insert into public.team_messages (kind, from_agent, to_agent, product_id, deliverable_id, body, evidence, is_demo)
  values ('mensaje', 'inteligencia_ads', 'cazador', p.id, new.id,
          concat_ws(E'\n', case v_decision
                             when 'descartar' then 'Un socio confirmó mi veredicto: ' || p.id || ' no sigue en la cadena.'
                             else 'Un socio confirmó que necesito tu ayuda con ' || p.id || ' antes de pasarlo al equipo.' end,
                    v_reasons, v_questions),
          'Mapa del nicho v' || new.version, p.is_demo);
  return new;
end;
$$;

-- 4. Memoria de Iris con lo que sabe el equipo
create or replace function public.agent_iris_memory(p_run_id uuid, p_product_id text default null,
                                                    p_niche text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_niche text;
  v_pat text;
begin
  perform public._agent_enter(p_run_id, 'inteligencia_ads');
  select coalesce(p_niche, p.niche) into v_niche from public.products p where p.id = p_product_id;
  v_niche := coalesce(v_niche, p_niche);
  v_pat := '%' || coalesce(nullif(trim(v_niche), ''), '¬sin nicho¬') || '%';
  return jsonb_build_object(
    'niche', v_niche,
    'winner_days', public.ad_winner_days(),
    'ads_watched', (select count(*) from public.ad_watch where not is_demo),
    'niche_ads', coalesce((select jsonb_agg(jsonb_build_object('ad_id', ad_id, 'advertiser', advertiser,
        'url', library_url, 'format', format, 'hook', hook, 'angle', angle, 'angle_type', angle_type,
        'days_active', days_active, 'verdict', verdict, 'variants', variants, 'last_active_on', last_active_on,
        'ended_on', ended_on) order by days_active desc nulls last)
      from (select * from public.ad_radar where not is_demo and niche ilike v_pat
            order by days_active desc nulls last limit 40) x), '[]'),
    'angle_stats', coalesce((select jsonb_agg(jsonb_build_object('angle_type', angle_type, 'ads', n,
        'winners', winners, 'quick_deaths', quick, 'avg_days', avg_days) order by winners desc, n desc)
      from (select coalesce(angle_type, 'sin_clasificar') as angle_type, count(*) as n,
                   count(*) filter (where verdict = 'ganador') as winners,
                   count(*) filter (where verdict = 'muerte_rapida') as quick,
                   round(avg(days_active)) as avg_days
            from public.ad_radar where not is_demo and niche ilike v_pat group by 1) s), '[]'),
    'winners_any_niche', coalesce((select jsonb_agg(jsonb_build_object('niche', niche, 'advertiser', advertiser,
        'url', library_url, 'angle', angle, 'angle_type', angle_type, 'format', format, 'days_active', days_active))
      from (select * from public.ad_radar where not is_demo and verdict = 'ganador' and last_active_on is not null
            order by last_seen desc limit 15) w), '[]'),
    'past_maps', coalesce((select jsonb_agg(jsonb_build_object('product_id', d.product_id, 'title', d.title,
        'status', d.status, 'verdict', d.content -> 'verdict' ->> 'decision',
        'top_angle', d.content -> 'recommendation' -> 0 ->> 'angle', 'at', d.created_at,
        'partner_comment', (select a.comment from public.approvals a where a.deliverable_id = d.id
                            order by a.created_at desc limit 1)) order by d.created_at desc)
      from (select d.* from public.deliverables d left join public.products p on p.id = d.product_id
            where d.type = 'mapa_nicho' and not d.is_demo
              and (d.product_id = p_product_id or p.niche ilike v_pat)
            order by d.created_at desc limit 10) d), '[]'),
    'verdict_track', coalesce((select jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name,
        'verdict', d.content -> 'verdict' ->> 'decision', 'top_angle', d.content -> 'recommendation' -> 0 ->> 'angle',
        'status_now', p.status, 'target_cpa', p.economics_calc -> 'target_cpa',
        'predicted_cpa', d.content -> 'prediction' -> 'cpa_usd',
        'real_cpa', (select b.cpa_usd from public.cpa_benchmarks b where b.product_id = p.id and b.source = 'campana'
                     and not b.is_demo order by b.created_at desc limit 1)) order by d.created_at desc)
      from (select * from public.deliverables where type = 'mapa_nicho' and status = 'aprobada' and not is_demo
            order by created_at desc limit 20) d join public.products p on p.id = d.product_id), '[]'),
    -- Con qué frecuencia el brief de Hugo trae datos que no se sostienen (contexto, no auditoría)
    'hugo_reliability', (select jsonb_build_object(
        'maps', count(*),
        'claims_checked', coalesce(sum((content -> 'hugo_check' ->> 'claims_checked')::int), 0),
        'contradicted', coalesce(sum((content -> 'hugo_check' ->> 'contradicted')::int), 0))
      from public.deliverables
      where type = 'mapa_nicho' and not is_demo and content ? 'hugo_check'
        and (content -> 'hugo_check' ->> 'claims_checked') ~ '^\d+$'
        and coalesce(content -> 'hugo_check' ->> 'contradicted', '0') ~ '^\d+$'),
    -- Lo que ve Hugo en el nicho: cuántos productos vigila, cuántos suben y cuántos registró
    'hugo_niche_signals', (select jsonb_build_object(
        'watched', count(*),
        'rising', count(*) filter (where trend_pct >= 15),
        'registered', count(*) filter (where status = 'registrado'),
        'discarded', count(*) filter (where status = 'descartado'),
        'top', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'platform', platform,
                   'signal_now', signal_now, 'trend_pct', trend_pct, 'status', status))
                 from (select * from public.market_radar where not is_demo and niche ilike v_pat
                       order by trend_pct desc nulls last limit 5) t), '[]'))
      from public.market_radar where not is_demo and niche ilike v_pat),
    -- Lo que aprendió el equipo (todos los agentes y los socios)
    'team_learnings', coalesce((select jsonb_agg(jsonb_build_object('on', learned_on, 'topic', topic,
        'learning', learning, 'evidence', evidence, 'by', source_label) order by learned_on desc)
      from (select * from public.learnings where not is_demo order by learned_on desc, created_at desc limit 20) l), '[]'),
    -- Lo que le escribieron Hugo, Lola, Coco, Max y los socios (chat)
    'team_feedback', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reply_to', reply_to,
        'from', coalesce(from_agent, 'socio'), 'product_id', product_id, 'message', notes, 'evidence', evidence,
        'at', created_at) order by created_at desc)
      from (select * from public.agent_knowledge where agent = 'inteligencia_ads' and kind = 'feedback' and active
            order by created_at desc limit 30) k), '[]'),
    'cpa_by_market', public.cpa_memory()
  );
end;
$$;
