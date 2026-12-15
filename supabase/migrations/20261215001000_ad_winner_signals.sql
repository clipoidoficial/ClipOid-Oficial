-- =============================================================================
-- 2400 · Qué hace ganador a un anuncio: señales, no solo días
-- Los días activo son una señal, no un veredicto: un anuncio puede seguir vivo
-- porque nadie lo apagó, porque es de marca o porque gasta poco. Iris juzga
-- cada anuncio con varias señales y deja escrito por qué:
--   · el sistema solo calcula la longevidad (larga, media, corta, murió rápido);
--   · el veredicto (ganador, prometedor, neutral, perdedor) lo pone Iris;
--   · un «ganador» necesita al menos 3 señales y 2 que no sean la longevidad.
-- Iris va a fondo: de los anuncios que le interesan abre la landing y analiza
-- qué dice, cómo lo dice y con qué formatos (imagen, video, carrusel).
-- =============================================================================

alter table public.ad_watch
  add column platforms             text[],       -- facebook, instagram, messenger, audience_network, threads
  add column eu_reach              int check (eu_reach is null or eu_reach >= 0),   -- alcance en la UE [C]
  add column advertiser_active_ads int check (advertiser_active_ads is null or advertiser_active_ads >= 0),
  add column same_creative_count   int check (same_creative_count is null or same_creative_count >= 0),
  add column engagement            jsonb,        -- {likes, comments, shares, comment_quality}
  add column iris_verdict          text check (iris_verdict is null or iris_verdict in
                                     ('ganador', 'prometedor', 'neutral', 'perdedor')),
  add column winner_score          int check (winner_score is null or winner_score between 0 and 100),
  add column winner_signals        text[],
  add column verdict_why           text,
  add column landing_url           text check (landing_url is null or landing_url ~* '^https?://'),
  add column landing_analysis      jsonb;        -- {page_type, headline, key_words, media, proof, cta, price_shown, why_it_works}

-- Señales con las que Iris justifica un veredicto
create or replace function public.ad_winner_signal_keys() returns text[]
language sql immutable as $$
  select array['longevidad', 'variantes', 'iteracion', 'escala_anunciante', 'creativo_replicado',
               'convergencia', 'multiplataforma', 'alcance_ue', 'interaccion', 'embudo_vivo', 'ventas_visibles'];
$$;

create or replace function public.check_winner_signals(p_signals jsonb, p_why text, p_label text) returns void
language plpgsql immutable set search_path = '' as $$
declare
  v_bad text;
  v_n int;
  v_other int;
begin
  if jsonb_typeof(p_signals) is distinct from 'array' then
    raise exception 'El anuncio «%» es ganador sin señales (winner_signals): los días activo solos no bastan', p_label;
  end if;
  select s into v_bad from jsonb_array_elements_text(p_signals) s
    where s <> all (public.ad_winner_signal_keys()) limit 1;
  if v_bad is not null then
    raise exception 'Señal desconocida «%» en «%». Usa: %', v_bad, p_label, array_to_string(public.ad_winner_signal_keys(), ', ');
  end if;
  select count(distinct s), count(distinct s) filter (where s <> 'longevidad') into v_n, v_other
    from jsonb_array_elements_text(p_signals) s;
  if v_n < 3 or v_other < 2 then
    raise exception 'El anuncio «%» no se puede llamar ganador con % señales: hacen falta 3 o más y al menos 2 distintas de la longevidad', p_label, v_n;
  end if;
  if coalesce(trim(p_why), '') = '' then
    raise exception 'El anuncio «%» es ganador sin explicar por qué (verdict_why)', p_label;
  end if;
end;
$$;

-- El radar: la longevidad la calcula el sistema; el veredicto es de Iris
drop view public.ad_radar;
create view public.ad_radar with (security_invoker = true) as
select a.*,
       (coalesce(a.ended_on, a.last_active_on, current_date) - a.started_on) as days_active,
       case
         when a.started_on is null then 'sin_fecha'
         when a.ended_on is not null and (a.ended_on - a.started_on) < 7 then 'murio_rapido'
         when (coalesce(a.ended_on, a.last_active_on, current_date) - a.started_on) >= public.ad_winner_days()
           then 'larga'
         when (coalesce(a.ended_on, a.last_active_on, current_date) - a.started_on) >= 7 then 'media'
         else 'corta'
       end as longevity,
       coalesce(a.iris_verdict, 'sin_evaluar') as verdict
from public.ad_watch a;
grant select on public.ad_radar to authenticated, service_role;

-- Iris guarda los anuncios con sus señales y su veredicto
create or replace function public.agent_ad_watch(p_run_id uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  it jsonb;
  v_seen date;
  v_active boolean;
  v_signals text[];
  n int := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then raise exception 'p_items debe ser una lista'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if coalesce(it ->> 'ad_id', '') = '' or coalesce(it ->> 'advertiser', '') = '' then
      raise exception 'Cada anuncio necesita ad_id y advertiser';
    end if;
    if it ->> 'verdict' = 'ganador' then
      perform public.check_winner_signals(it -> 'winner_signals', it ->> 'verdict_why', it ->> 'advertiser');
    end if;
    v_seen := coalesce(nullif(it ->> 'seen_on', '')::date, current_date);
    v_active := coalesce((it ->> 'active')::boolean, true);
    v_signals := case when jsonb_typeof(it -> 'winner_signals') = 'array'
                      then array(select jsonb_array_elements_text(it -> 'winner_signals')) end;
    insert into public.ad_watch (source, ad_id, library_url, advertiser, is_producer, niche, market, language,
      product_id, format, hook, angle, angle_type, promise, cta, destination, video_seconds, variants,
      started_on, last_active_on, ended_on, platforms, eu_reach, advertiser_active_ads, same_creative_count,
      engagement, iris_verdict, winner_score, winner_signals, verdict_why, landing_url, landing_analysis, is_demo)
    values (coalesce(it ->> 'source', 'meta'), it ->> 'ad_id', it ->> 'library_url', it ->> 'advertiser',
      (it ->> 'is_producer')::boolean, it ->> 'niche', it ->> 'market', it ->> 'language', it ->> 'product_id',
      it ->> 'format', it ->> 'hook', it ->> 'angle', it ->> 'angle_type', it ->> 'promise', it ->> 'cta',
      it ->> 'destination', (it ->> 'video_seconds')::int, (it ->> 'variants')::int,
      nullif(it ->> 'started_on', '')::date,
      case when v_active then v_seen end, case when not v_active then v_seen end,
      case when jsonb_typeof(it -> 'platforms') = 'array' then array(select jsonb_array_elements_text(it -> 'platforms')) end,
      (it ->> 'eu_reach')::int, (it ->> 'advertiser_active_ads')::int, (it ->> 'same_creative_count')::int,
      it -> 'engagement', it ->> 'verdict', (it ->> 'winner_score')::int, v_signals, it ->> 'verdict_why',
      it ->> 'landing_url', it -> 'landing_analysis', r.is_demo)
    on conflict (source, ad_id) do update set
      library_url   = coalesce(excluded.library_url, public.ad_watch.library_url),
      advertiser    = excluded.advertiser,
      is_producer   = coalesce(excluded.is_producer, public.ad_watch.is_producer),
      niche         = coalesce(excluded.niche, public.ad_watch.niche),
      market        = coalesce(excluded.market, public.ad_watch.market),
      language      = coalesce(excluded.language, public.ad_watch.language),
      product_id    = coalesce(excluded.product_id, public.ad_watch.product_id),
      format        = coalesce(excluded.format, public.ad_watch.format),
      hook          = coalesce(excluded.hook, public.ad_watch.hook),
      angle         = coalesce(excluded.angle, public.ad_watch.angle),
      angle_type    = coalesce(excluded.angle_type, public.ad_watch.angle_type),
      promise       = coalesce(excluded.promise, public.ad_watch.promise),
      cta           = coalesce(excluded.cta, public.ad_watch.cta),
      destination   = coalesce(excluded.destination, public.ad_watch.destination),
      video_seconds = coalesce(excluded.video_seconds, public.ad_watch.video_seconds),
      variants      = coalesce(excluded.variants, public.ad_watch.variants),
      started_on    = coalesce(public.ad_watch.started_on, excluded.started_on),
      last_active_on = case when v_active then greatest(public.ad_watch.last_active_on, v_seen)
                            else public.ad_watch.last_active_on end,
      ended_on      = case when v_active then null else coalesce(public.ad_watch.ended_on, v_seen) end,
      platforms     = coalesce(excluded.platforms, public.ad_watch.platforms),
      eu_reach      = coalesce(excluded.eu_reach, public.ad_watch.eu_reach),
      advertiser_active_ads = coalesce(excluded.advertiser_active_ads, public.ad_watch.advertiser_active_ads),
      same_creative_count   = coalesce(excluded.same_creative_count, public.ad_watch.same_creative_count),
      engagement    = coalesce(excluded.engagement, public.ad_watch.engagement),
      -- El veredicto se revisa cada vez que Iris vuelve a mirar el anuncio
      iris_verdict  = coalesce(excluded.iris_verdict, public.ad_watch.iris_verdict),
      winner_score  = coalesce(excluded.winner_score, public.ad_watch.winner_score),
      winner_signals = coalesce(excluded.winner_signals, public.ad_watch.winner_signals),
      verdict_why   = coalesce(excluded.verdict_why, public.ad_watch.verdict_why),
      landing_url   = coalesce(excluded.landing_url, public.ad_watch.landing_url),
      landing_analysis = coalesce(excluded.landing_analysis, public.ad_watch.landing_analysis),
      last_seen     = now(),
      times_seen    = public.ad_watch.times_seen + 1;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.agent_ad_watch(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.agent_ad_watch(uuid, jsonb) to service_role;

-- El mapa del nicho tampoco acepta ganadores sin señales
create or replace function public.validate_niche_map() returns trigger
language plpgsql set search_path = '' as $$
declare
  c jsonb := new.content;
  v_decision text := c -> 'verdict' ->> 'decision';
  v_min int := coalesce((public.setting('agent_params') -> 'inteligencia_ads' ->> 'anuncios')::int, 15);
  v_ads int;
  ad jsonb;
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
  -- Un anuncio ganador necesita más que días activo
  for ad in select * from jsonb_array_elements(coalesce(c -> 'ads', '[]')) loop
    if ad ->> 'verdict' = 'ganador' then
      perform public.check_winner_signals(ad -> 'winner_signals', ad ->> 'verdict_why',
                                          coalesce(ad ->> 'advertiser', ad ->> 'ad_id', 'sin nombre'));
    end if;
  end loop;
  -- Si hay ganadores, Iris tuvo que ir a fondo: abrir sus landings y analizarlas
  if exists (select 1 from jsonb_array_elements(coalesce(c -> 'ads', '[]')) a where a ->> 'verdict' = 'ganador')
     and jsonb_array_length(coalesce(c -> 'deep_dives', '[]')) = 0 then
    raise exception 'Hay anuncios ganadores sin análisis a fondo: abre su landing y analízala (deep_dives)';
  end if;
  return new;
exception when invalid_parameter_value then
  raise exception 'verdict.reasons, questions_for_hugo, recommendation y limitations deben ser listas';
end;
$$;

-- La memoria de Iris separa longevidad de veredicto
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
    'long_days', public.ad_winner_days(),
    'ads_watched', (select count(*) from public.ad_watch where not is_demo),
    'niche_ads', coalesce((select jsonb_agg(jsonb_build_object('ad_id', ad_id, 'advertiser', advertiser,
        'url', library_url, 'format', format, 'hook', hook, 'angle', angle, 'angle_type', angle_type,
        'days_active', days_active, 'longevity', longevity, 'verdict', verdict, 'winner_score', winner_score,
        'winner_signals', winner_signals, 'why', verdict_why, 'variants', variants,
        'last_active_on', last_active_on, 'ended_on', ended_on) order by winner_score desc nulls last, days_active desc nulls last)
      from (select * from public.ad_radar where not is_demo and niche ilike v_pat
            order by winner_score desc nulls last, days_active desc nulls last limit 40) x), '[]'),
    'angle_stats', coalesce((select jsonb_agg(jsonb_build_object('angle_type', angle_type, 'ads', n,
        'winners', winners, 'losers', losers, 'long_not_winner', long_not_winner, 'quick_deaths', quick,
        'avg_days', avg_days) order by winners desc, n desc)
      from (select coalesce(angle_type, 'sin_clasificar') as angle_type, count(*) as n,
                   count(*) filter (where verdict = 'ganador') as winners,
                   count(*) filter (where verdict = 'perdedor') as losers,
                   count(*) filter (where longevity = 'larga' and verdict in ('neutral', 'perdedor')) as long_not_winner,
                   count(*) filter (where longevity = 'murio_rapido') as quick,
                   round(avg(days_active)) as avg_days
            from public.ad_radar where not is_demo and niche ilike v_pat group by 1) s), '[]'),
    'winners_any_niche', coalesce((select jsonb_agg(jsonb_build_object('niche', niche, 'advertiser', advertiser,
        'url', library_url, 'angle', angle, 'angle_type', angle_type, 'format', format, 'days_active', days_active,
        'winner_signals', winner_signals, 'why', verdict_why))
      from (select * from public.ad_radar where not is_demo and verdict = 'ganador' and last_active_on is not null
            order by last_seen desc limit 15) w), '[]'),
    -- Qué formato funciona en el nicho (imagen, video, carrusel…)
    'format_stats', coalesce((select jsonb_agg(jsonb_build_object('format', format, 'ads', n, 'winners', winners,
        'promising', promising, 'losers', losers, 'avg_video_seconds', avg_sec) order by winners desc, n desc)
      from (select coalesce(format, 'sin_dato') as format, count(*) as n,
                   count(*) filter (where verdict = 'ganador') as winners,
                   count(*) filter (where verdict = 'prometedor') as promising,
                   count(*) filter (where verdict = 'perdedor') as losers,
                   round(avg(video_seconds)) as avg_sec
            from public.ad_radar where not is_demo and niche ilike v_pat group by 1) f), '[]'),
    -- Lo que encontró al ir a fondo en las landings de los anuncios que funcionan
    'landing_patterns', coalesce((select jsonb_agg(jsonb_build_object('advertiser', advertiser, 'verdict', verdict,
        'landing_url', landing_url, 'analysis', landing_analysis) order by winner_score desc nulls last)
      from (select * from public.ad_radar where not is_demo and niche ilike v_pat and landing_analysis is not null
              and verdict in ('ganador', 'prometedor') order by winner_score desc nulls last limit 10) lp), '[]'),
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
