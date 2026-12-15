-- =============================================================================
-- 2100 · Iris: memoria de anuncios, auditoría de Hugo y veredicto con efecto
-- 1. Radar de anuncios: Iris (y cualquier agente) guarda cada anuncio que ve.
--    Al volver a verlo sabe cuánto lleva vivo: los que aguantan son ganadores
--    [E]; los que mueren en menos de 7 días, ángulos que no funcionaron.
-- 2. Memoria de Iris: lo que ya vio del nicho, qué ángulos ganan, sus mapas
--    anteriores, la fiabilidad de Hugo y si sus veredictos acertaron.
-- 3. Veredicto con efecto: al aprobar un socio el mapa del nicho, la cadena
--    obedece. «descartar» descarta el producto; «devolver_a_hugo» frena la
--    cadena, devuelve el producto a PENDIENTE DE INFORMACIÓN y le encarga a
--    Hugo una verificación con las objeciones de Iris.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Radar de anuncios
create table public.ad_watch (
  id             uuid primary key default gen_random_uuid(),
  source         text not null default 'meta' check (source ~ '^[a-z][a-z0-9_]{1,40}$'),
  ad_id          text not null,                -- id del anuncio en la biblioteca
  library_url    text check (library_url is null or library_url ~* '^https?://'),
  advertiser     text not null,
  is_producer    boolean,
  niche          text,
  market         text,
  language       text,
  product_id     text references public.products (id),
  format         text,
  hook           text,
  angle          text,
  angle_type     text check (angle_type is null or angle_type in
                   ('dolor', 'deseo', 'identidad', 'autoridad', 'curiosidad', 'prueba', 'oferta', 'otro')),
  promise        text,
  cta            text,
  destination    text,
  video_seconds  int check (video_seconds is null or video_seconds >= 0),
  variants       int check (variants is null or variants >= 1),  -- versiones del mismo anuncio activas
  started_on     date,
  last_active_on date,     -- último día en que se vio activo
  ended_on       date,     -- primer día en que se vio inactivo
  first_seen     timestamptz not null default now(),
  last_seen      timestamptz not null default now(),
  times_seen     int not null default 1,
  is_demo        boolean not null default false,
  unique (source, ad_id)
);
create index on public.ad_watch (niche);
create index on public.ad_watch (last_seen desc);

alter table public.ad_watch enable row level security;
create policy "miembros leen" on public.ad_watch for select to authenticated using (public.is_member());
grant select on public.ad_watch to authenticated;
grant select, insert, update, delete on public.ad_watch to service_role;

-- Días que el anuncio se considera ganador (parámetro de Iris, 21 por defecto)
create or replace function public.ad_winner_days() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((public.setting('agent_params') -> 'inteligencia_ads' ->> 'dias_ganador')::int, 21);
$$;
grant execute on function public.ad_winner_days() to authenticated, service_role;

create or replace view public.ad_radar with (security_invoker = true) as
select a.*,
       (coalesce(a.ended_on, a.last_active_on, current_date) - a.started_on) as days_active,
       case
         when a.started_on is null then 'sin_fecha'
         when (coalesce(a.ended_on, a.last_active_on, current_date) - a.started_on) >= public.ad_winner_days()
           then 'ganador'
         when a.ended_on is not null and (a.ended_on - a.started_on) < 7 then 'muerte_rapida'
         when a.ended_on is not null then 'apagado'
         else 'en_prueba'
       end as verdict
from public.ad_watch a;
grant select on public.ad_radar to authenticated, service_role;

-- Guarda anuncios en lote:
-- [{source, ad_id, library_url, advertiser, is_producer, niche, market, language, product_id, format, hook,
--   angle, angle_type, promise, cta, destination, video_seconds, variants, started_on, active, seen_on}]
create or replace function public.agent_ad_watch(p_run_id uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  it jsonb;
  v_seen date;
  v_active boolean;
  n int := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then raise exception 'p_items debe ser una lista'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if coalesce(it ->> 'ad_id', '') = '' or coalesce(it ->> 'advertiser', '') = '' then
      raise exception 'Cada anuncio necesita ad_id y advertiser';
    end if;
    v_seen := coalesce(nullif(it ->> 'seen_on', '')::date, current_date);
    v_active := coalesce((it ->> 'active')::boolean, true);
    insert into public.ad_watch (source, ad_id, library_url, advertiser, is_producer, niche, market, language,
      product_id, format, hook, angle, angle_type, promise, cta, destination, video_seconds, variants,
      started_on, last_active_on, ended_on, is_demo)
    values (coalesce(it ->> 'source', 'meta'), it ->> 'ad_id', it ->> 'library_url', it ->> 'advertiser',
      (it ->> 'is_producer')::boolean, it ->> 'niche', it ->> 'market', it ->> 'language', it ->> 'product_id',
      it ->> 'format', it ->> 'hook', it ->> 'angle', it ->> 'angle_type', it ->> 'promise', it ->> 'cta',
      it ->> 'destination', (it ->> 'video_seconds')::int, (it ->> 'variants')::int,
      nullif(it ->> 'started_on', '')::date,
      case when v_active then v_seen end, case when not v_active then v_seen end, r.is_demo)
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
      ended_on      = case when v_active then null
                           else coalesce(public.ad_watch.ended_on, v_seen) end,
      last_seen     = now(),
      times_seen    = public.ad_watch.times_seen + 1;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.agent_ad_watch(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.agent_ad_watch(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Memoria de Iris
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
    -- Lo que ya vio del nicho, con su veredicto por longevidad
    'niche_ads', coalesce((select jsonb_agg(jsonb_build_object('ad_id', ad_id, 'advertiser', advertiser,
        'url', library_url, 'format', format, 'hook', hook, 'angle', angle, 'angle_type', angle_type,
        'days_active', days_active, 'verdict', verdict, 'variants', variants, 'last_active_on', last_active_on,
        'ended_on', ended_on) order by days_active desc nulls last)
      from (select * from public.ad_radar where not is_demo and niche ilike v_pat
            order by days_active desc nulls last limit 40) x), '[]'),
    -- Qué tipo de ángulo gana en el nicho
    'angle_stats', coalesce((select jsonb_agg(jsonb_build_object('angle_type', angle_type, 'ads', n,
        'winners', winners, 'quick_deaths', quick, 'avg_days', avg_days) order by winners desc, n desc)
      from (select coalesce(angle_type, 'sin_clasificar') as angle_type, count(*) as n,
                   count(*) filter (where verdict = 'ganador') as winners,
                   count(*) filter (where verdict = 'muerte_rapida') as quick,
                   round(avg(days_active)) as avg_days
            from public.ad_radar where not is_demo and niche ilike v_pat group by 1) s), '[]'),
    -- Ganadores de cualquier nicho: inspiración para ángulos y formatos
    'winners_any_niche', coalesce((select jsonb_agg(jsonb_build_object('niche', niche, 'advertiser', advertiser,
        'url', library_url, 'angle', angle, 'angle_type', angle_type, 'format', format, 'days_active', days_active))
      from (select * from public.ad_radar where not is_demo and verdict = 'ganador' and last_active_on is not null
            order by last_seen desc limit 15) w), '[]'),
    -- Sus mapas anteriores del nicho o del producto, con lo que decidieron los socios
    'past_maps', coalesce((select jsonb_agg(jsonb_build_object('product_id', d.product_id, 'title', d.title,
        'status', d.status, 'verdict', d.content -> 'verdict' ->> 'decision',
        'top_angle', d.content -> 'recommendation' -> 0 ->> 'angle', 'at', d.created_at,
        'partner_comment', (select a.comment from public.approvals a where a.deliverable_id = d.id
                            order by a.created_at desc limit 1)) order by d.created_at desc)
      from (select d.* from public.deliverables d left join public.products p on p.id = d.product_id
            where d.type = 'mapa_nicho' and not d.is_demo
              and (d.product_id = p_product_id or p.niche ilike v_pat)
            order by d.created_at desc limit 10) d), '[]'),
    -- ¿Acertó Iris? Productos a los que dio paso y qué pasó después con dinero real
    'verdict_track', coalesce((select jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name,
        'verdict', d.content -> 'verdict' ->> 'decision', 'top_angle', d.content -> 'recommendation' -> 0 ->> 'angle',
        'status_now', p.status, 'target_cpa', p.economics_calc -> 'target_cpa',
        'real_cpa', (select b.cpa_usd from public.cpa_benchmarks b where b.product_id = p.id and b.source = 'campana'
                     and not b.is_demo order by b.created_at desc limit 1)) order by d.created_at desc)
      from (select * from public.deliverables where type = 'mapa_nicho' and status = 'aprobada' and not is_demo
            order by created_at desc limit 20) d join public.products p on p.id = d.product_id), '[]'),
    -- Fiabilidad de Hugo según las verificaciones de Iris
    'hugo_reliability', (select jsonb_build_object(
        'maps', count(*),
        'claims_checked', coalesce(sum((content -> 'hugo_check' ->> 'claims_checked')::int), 0),
        'contradicted', coalesce(sum((content -> 'hugo_check' ->> 'contradicted')::int), 0),
        'recent_contradictions', coalesce((select jsonb_agg(i) from (
            select jsonb_build_object('product_id', d2.product_id, 'claim', it ->> 'claim', 'hugo', it ->> 'hugo',
                                      'iris', it ->> 'iris', 'impact', it ->> 'impact') as i
            from public.deliverables d2, jsonb_array_elements(coalesce(d2.content -> 'hugo_check' -> 'items', '[]')) it
            where d2.type = 'mapa_nicho' and not d2.is_demo and it ->> 'status' = 'contradicho'
            order by d2.created_at desc limit 10) z), '[]'))
      from public.deliverables
      where type = 'mapa_nicho' and not is_demo and content ? 'hugo_check'
        and (content -> 'hugo_check' ->> 'claims_checked') ~ '^\d+$'
        and coalesce(content -> 'hugo_check' ->> 'contradicted', '0') ~ '^\d+$'),
    -- Lo que le enviaron Hugo, Lola, Coco, Max y los socios
    'team_feedback', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reply_to', reply_to,
        'from', coalesce(from_agent, 'socio'), 'product_id', product_id, 'message', notes, 'evidence', evidence,
        'at', created_at) order by created_at desc)
      from (select * from public.agent_knowledge where agent = 'inteligencia_ads' and kind = 'feedback' and active
            order by created_at desc limit 30) k), '[]'),
    'cpa_by_market', public.cpa_memory()
  );
end;
$$;
revoke all on function public.agent_iris_memory(uuid, text, text) from public, anon, authenticated;
grant execute on function public.agent_iris_memory(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Veredicto con efecto
alter table public.products add column chain_reopened_at timestamptz;

-- Un producto aprobado vuelve a PENDIENTE DE INFORMACIÓN solo por el veredicto de Iris aprobado por un socio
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
    ('aprobado_analisis_publicitario', 'pendiente_informacion'),
    ('en_pruebas', 'rentable_validado'), ('en_pruebas', 'aprobado_analisis_publicitario'),
    ('en_pruebas', 'descartado'),
    ('rentable_validado', 'en_pruebas'), ('rentable_validado', 'descartado'),
    ('descartado', 'en_investigacion')
  );
$$;

create or replace function public.guard_product_return() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'aprobado_analisis_publicitario' and new.status = 'pendiente_informacion'
     and coalesce(current_setting('app.via_approval', true), '') <> 'on' then
    raise exception 'Un producto aprobado solo vuelve a PENDIENTE DE INFORMACIÓN por un veredicto de Iris aprobado por un socio';
  end if;
  return new;
end;
$$;
create trigger products_return_guard before update of status on public.products
  for each row execute function public.guard_product_return();

-- La cadena se crea de nuevo si se reabrió (las tareas anteriores a la reapertura no cuentan)
create or replace function public.create_product_chain(p_product_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  st jsonb;
  v_ids jsonb := '{}';
  v_deps uuid[];
  v_new uuid;
  d text;
  p public.products;
begin
  select * into p from public.products where id = p_product_id;
  if exists (select 1 from public.tasks t where t.product_id = p_product_id
             and t.agent <> 'cazador' and t.status <> 'cancelada'
             and (p.chain_reopened_at is null or t.created_at > p.chain_reopened_at)) then
    return;  -- la cadena ya existe
  end if;
  for st in select * from jsonb_array_elements(public.setting('pipeline') -> 'steps') loop
    v_deps := '{}';
    for d in select jsonb_array_elements_text(coalesce(st -> 'depends_on', '[]')) loop
      v_deps := v_deps || (v_ids ->> d)::uuid;
    end loop;
    insert into public.tasks (product_id, business_line, agent, title, status, depends_on, priority, is_demo)
    values (p_product_id, p.business_line, (st ->> 'agent')::public.agent_name,
            (st ->> 'title') || ' · ' || p.name,
            case when cardinality(v_deps) = 0 then 'lista' else 'pendiente' end::public.work_status,
            v_deps, coalesce((st ->> 'priority')::int, 50), p.is_demo)
    returning id into v_new;
    v_ids := v_ids || jsonb_build_object(st ->> 'agent', v_new);
  end loop;
end;
$$;

-- La retroalimentación que genera una aprobación sale del agente, no del socio que aprobó
create or replace function public.stamp_knowledge() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and coalesce(current_setting('app.via_approval', true), '') <> 'on' then
    new.created_by := auth.uid();
    new.source := 'socio';
    new.from_agent := null;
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
    -- Frena la cadena: lo que espera a Iris se cancela y se reabre cuando Hugo verifique
    update public.tasks set status = 'cancelada'
      where product_id = p.id and agent <> 'cazador' and id <> new.task_id
        and status in ('pendiente', 'lista', 'fallida');
    update public.products
      set status = 'pendiente_informacion', chain_reopened_at = now(),
          next_step = 'Hugo verifica las objeciones de Iris', next_step_owner = 'Cazador'
      where id = p.id;
    insert into public.tasks (product_id, round_id, business_line, agent, title, status, priority,
                              extra_instructions, is_demo)
    values (p.id, p.round_id, p.business_line, 'cazador', 'Verificar objeciones de Iris · ' || p.name, 'lista', 70,
            concat_ws(E'\n', 'Encargo: verificar_producto', 'Producto: ' || p.id,
                      'Iris no pudo confirmar tu brief. Motivos:', v_reasons,
                      'Responde con datos comprobados:', v_questions),
            p.is_demo);
  end if;

  insert into public.agent_knowledge (agent, kind, title, notes, evidence, source, from_agent, product_id)
  values ('cazador', 'feedback',
          left(case v_decision when 'descartar' then 'Iris descartó ' else 'Iris te devuelve ' end || p.id || ' · ' || p.name, 140),
          concat_ws(E'\n', case v_decision when 'descartar'
                             then 'Un socio confirmó mi veredicto: descartar ' || p.id || '.'
                             else 'Un socio confirmó mi veredicto: necesito que verifiques ' || p.id || '.' end,
                    v_reasons),
          'Mapa del nicho v' || new.version, 'agente', 'inteligencia_ads', p.id);
  return new;
end;
$$;
create trigger deliverables_iris_verdict after update of status on public.deliverables
  for each row when (new.status = 'aprobada' and old.status is distinct from 'aprobada')
  execute function public.apply_iris_verdict();

-- ---------------------------------------------------------------------------
-- Parámetro nuevo de Iris: días para considerar ganador un anuncio
update public.settings
set value = jsonb_set(value, '{inteligencia_ads,dias_ganador}', '21'::jsonb)
where key = 'agent_params' and value ? 'inteligencia_ads'
  and not (value -> 'inteligencia_ads' ? 'dias_ganador');

alter publication supabase_realtime add table public.ad_watch;
