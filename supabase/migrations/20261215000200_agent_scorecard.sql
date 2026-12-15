-- =============================================================================
-- 1600 · Marcador de rendimiento de los agentes
-- Un experto se mide: cuántas rondas hizo, cuánto revisó, cuánto de lo que
-- entregó aprobaron los socios, qué plataformas rinden y por qué le rechazan.
-- Lo lee el agente antes de cada ronda y lo ven los socios en la Oficina.
-- Solo cuenta trabajo real (nunca DEMO).
-- =============================================================================

create or replace function public.agent_scorecard(p_agent text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (
    select * from public.tasks where agent::text = p_agent and not is_demo
  ), d as (
    select d.* from public.deliverables d join t on t.id = d.task_id where not d.is_demo
  )
  select jsonb_build_object(
    'agent', p_agent,
    'tasks_done', (select count(*) from t where status in ('aprobada', 'rechazada', 'esperando_aprobacion')),
    'tasks_failed', (select count(*) from t where status = 'fallida'),
    'deliverables', jsonb_build_object(
      'total', (select count(*) from d),
      'approved', (select count(*) from d where status = 'aprobada'),
      'rejected', (select count(*) from d where status = 'rechazada'),
      'waiting', (select count(*) from d where status = 'esperando_aprobacion')),
    'briefs', jsonb_build_object(
      'total', (select count(*) from d where type = 'brief'),
      'approved', (select count(*) from d where type = 'brief' and status = 'aprobada')),
    'reviewed_items', (select coalesce(sum((content ->> 'reviewed')::int), 0) from d
                       where type = 'informe_ronda' and (content ->> 'reviewed') ~ '^\d+$'),
    -- Rendimiento por plataforma (solo tiene sentido para el Cazador)
    'by_platform', case when p_agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'platform', platform, 'products', n, 'advanced', advanced, 'discarded', discarded)
             order by advanced desc, n desc)
      from (select coalesce(platform, 'sin plataforma') as platform, count(*) as n,
                   count(*) filter (where status in ('en_investigacion', 'aprobado_analisis_publicitario',
                                                     'en_pruebas', 'rentable_validado')) as advanced,
                   count(*) filter (where status = 'descartado') as discarded
            from public.products where not is_demo group by 1) x), '[]') end,
    -- Lo que pidieron cambiar los socios (lo más reciente primero)
    'recent_rejections', coalesce((
      select jsonb_agg(jsonb_build_object('type', type, 'title', title, 'comment', comment, 'at', at) order by at desc)
      from (select d.type, d.title, a.comment, a.created_at as at
            from d join public.approvals a on a.deliverable_id = d.id
            where a.decision = 'rechazada' order by a.created_at desc limit 5) r), '[]'),
    'last_task_at', (select max(created_at) from t)
  );
$$;
revoke all on function public.agent_scorecard(text) from public, anon;
grant execute on function public.agent_scorecard(text) to authenticated, service_role;

-- Ganancia mínima por venta: el filtro común a todas las plataformas
-- (35 US$ ≈ lo mínimo para que el CPA objetivo supere el CPA realista más bajo, 20 US$,
--  con el 15 % de reembolso prudente y el 70 % de margen de seguridad)
update public.settings
set value = jsonb_set(value, '{cazador,ganancia_minima_usd}', '35'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'ganancia_minima_usd');

update public.settings
set value = jsonb_set(value, '{model_criteria,min_profit_per_sale_usd}', '35'::jsonb)
where key = 'gate' and not (value -> 'model_criteria' ? 'min_profit_per_sale_usd');
