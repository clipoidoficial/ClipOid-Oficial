-- =============================================================================
-- 2600 · Oficina autónoma
-- Decisión de los socios (2026-12-15):
-- 1. Un interruptor «Oficina abierta / cerrada». Abierta: los agentes trabajan
--    solos en cada turno del despachador. Cerrada: nadie trabaja.
-- 2. Sin Chrome, el turno no reclama nada y la oficina queda «en pausa».
-- 3. Hugo busca sin encargos mientras la oficina está abierta, con topes:
--    rondas por día y productos pendientes en la cola de Iris.
-- 4. El brief de Hugo pasa directo a Iris (sin aprobación de un socio): Iris
--    es el filtro. Su veredicto, la producción y el dinero siguen pasando por
--    un socio. El informe de ronda queda como lectura, sin decisión pendiente.
-- =============================================================================

insert into public.settings (key, value, description) values
('office', '{"open": false, "paused_reason": null, "changed_at": null, "changed_by": null, "last_seen_at": null}',
 'Interruptor de la oficina. open = true: los agentes trabajan en cada turno del despachador.'),
('autonomy', '{"brief_to_iris": true, "round_report_auto": true}',
 'brief_to_iris: el brief de Hugo pasa directo a Iris. round_report_auto: el informe de ronda no espera decisión.')
on conflict (key) do nothing;

update public.settings set description = 'Cadena que se crea cuando el brief de un producto pasa a Iris.'
where key = 'pipeline';

-- ---------------------------------------------------------------------------
-- Estado para el panel
create or replace function public.office_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(public.setting('office'), '{}') || jsonb_build_object(
    'changed_by_name', (select coalesce(p.full_name, split_part(p.email, '@', 1)) from public.profiles p
                        where p.user_id::text = public.setting('office') ->> 'changed_by'),
    'turn_running', exists (select 1 from public.agent_runs r
                            where r.kind = 'despachador' and r.status = 'en_curso' and not r.is_demo
                              and r.started_at > now() - interval '2 hours'),
    'last_turn_at', (select max(r.started_at) from public.agent_runs r
                     where r.kind = 'despachador' and not r.is_demo));
$$;
revoke all on function public.office_status() from public, anon;
grant execute on function public.office_status() to authenticated, service_role;

-- Abrir o cerrar la oficina (solo un socio, desde el panel)
create or replace function public.set_office_open(p_open boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_socio() then raise exception 'Solo un socio abre o cierra la oficina'; end if;
  update public.settings
  set value = value || jsonb_build_object('open', p_open, 'paused_reason', null,
                                          'changed_at', now(), 'changed_by', auth.uid())
  where key = 'office';
  return public.office_status();
end;
$$;
revoke all on function public.set_office_open(boolean) from public, anon;
grant execute on function public.set_office_open(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Piloto automático de Hugo: busca mientras la oficina está abierta
create or replace function public.auto_hugo_round() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := coalesce(public.setting('agent_params') -> 'cazador', '{}');
  v_max int := coalesce((v_params ->> 'max_rondas_dia')::int, 4);
  v_queue int := coalesce((v_params ->> 'cola_iris')::int, 5);
  v_today timestamptz := date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';
  v_id uuid;
begin
  if v_max <= 0 then return null; end if;
  if not coalesce((public.setting('office') ->> 'open')::boolean, false) then return null; end if;
  -- Hugo ya tiene una ronda por hacer o haciéndose
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo and status in ('lista', 'en_curso')) then
    return null;
  end if;
  -- Iris ya tiene bastante: productos por analizar o esperando la decisión de un socio
  if (select count(*) from public.tasks
      where agent = 'inteligencia_ads' and not is_demo
        and status in ('lista', 'en_curso', 'esperando_aprobacion')) >= v_queue then
    return null;
  end if;
  -- Tope diario de rondas (cuida la cuota de Claude)
  if (select count(*) from public.tasks
      where agent = 'cazador' and not is_demo and product_id is null and parent_task_id is null
        and created_at >= v_today) >= v_max then
    return null;
  end if;
  perform set_config('app.actor', 'sistema:piloto-automatico', true);
  insert into public.tasks (agent, title, extra_instructions, priority, status)
  values ('cazador', 'Ronda abierta automática: los mejores productos de todas las plataformas',
          E'Encargo: ronda_abierta\nAutomática: la creó el piloto automático. Usa los idiomas y exclusiones de tus parámetros.',
          50, 'lista')
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.auto_hugo_round() from public, anon, authenticated;
grant execute on function public.auto_hugo_round() to service_role;

-- ---------------------------------------------------------------------------
-- Primer paso de cada turno: ¿se trabaja?
create or replace function public.agent_office_check(p_run_id uuid, p_chrome boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  v_round uuid;
begin
  if r.is_demo then return jsonb_build_object('work', true, 'reason', 'demo'); end if;
  update public.settings set value = value || jsonb_build_object('last_seen_at', now()) where key = 'office';

  if not coalesce((public.setting('office') ->> 'open')::boolean, false) then
    return jsonb_build_object('work', false, 'reason', 'oficina_cerrada');
  end if;
  if exists (select 1 from public.agent_runs x
             where x.kind = 'despachador' and x.status = 'en_curso' and not x.is_demo
               and x.id <> p_run_id and x.started_at > now() - interval '2 hours') then
    return jsonb_build_object('work', false, 'reason', 'otro_turno_en_curso');
  end if;
  if not coalesce(p_chrome, false) then
    update public.settings set value = value || '{"paused_reason": "sin_chrome"}' where key = 'office';
    return jsonb_build_object('work', false, 'reason', 'sin_chrome');
  end if;

  update public.settings set value = value || '{"paused_reason": null}' where key = 'office';
  v_round := public.auto_hugo_round();
  return jsonb_build_object('work', true, 'reason', 'oficina_abierta', 'new_hugo_round', v_round);
end;
$$;
revoke all on function public.agent_office_check(uuid, boolean) from public, anon, authenticated;
grant execute on function public.agent_office_check(uuid, boolean) to service_role;

-- Con la oficina cerrada el despachador no ve trabajo (DEMO aparte)
create or replace function public.agent_next_tasks(p_run_id uuid, p_limit int default null)
returns setof public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  v_cfg jsonb := public.setting('dispatcher');
  v_limit int := coalesce(p_limit, (v_cfg ->> 'max_tasks_per_run')::int, 3);
  v_ready boolean := coalesce((v_cfg ->> 'require_ready')::boolean, true);
begin
  if not r.is_demo and not coalesce((public.setting('office') ->> 'open')::boolean, false) then
    return;
  end if;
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

-- ---------------------------------------------------------------------------
-- El brief de Hugo pasa directo a Iris; el informe de ronda no espera decisión
create or replace function public.auto_pass_hugo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cfg jsonb := coalesce(public.setting('autonomy'), '{}');
  d public.deliverables;
begin
  if new.agent <> 'cazador' or new.status <> 'esperando_aprobacion'
     or old.status = 'esperando_aprobacion' then
    return new;
  end if;
  select * into d from public.deliverables
  where task_id = new.id and status = 'esperando_aprobacion' order by version desc limit 1;
  if not found then return new; end if;
  if not ((d.type = 'brief' and coalesce((v_cfg ->> 'brief_to_iris')::boolean, false))
          or (d.type = 'informe_ronda' and coalesce((v_cfg ->> 'round_report_auto')::boolean, false))) then
    return new;
  end if;

  perform set_config('app.via_approval', 'on', true);
  update public.deliverables set status = 'aprobada', decided_at = now() where id = d.id;
  update public.tasks set status = 'aprobada' where id = new.id;
  if d.type = 'brief' and d.product_id is not null then
    update public.products set status = 'aprobado_analisis_publicitario'
      where id = d.product_id and status in ('en_investigacion', 'pendiente_informacion');
    perform public.create_product_chain(d.product_id);
    insert into public.decisions (who_label, decision, reason, product_ids, is_demo)
    values ('sistema:autonomia', 'El brief ' || d.product_id || ' pasó directo a Iris',
            'Autonomía: Iris es el filtro; un socio decide sobre su veredicto.', array[d.product_id], d.is_demo);
  end if;
  perform public.unblock_dependents(new.id);
  perform set_config('app.via_approval', '', true);
  return new;
end;
$$;
create trigger tasks_auto_pass_hugo after update of status on public.tasks
  for each row execute function public.auto_pass_hugo();

-- ---------------------------------------------------------------------------
-- Marcador: el éxito de Hugo ahora lo mide el veredicto de Iris
create or replace function public.agent_scorecard(p_agent text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (
    select * from public.tasks where agent::text = p_agent and not is_demo
  ), d as (
    select d.* from public.deliverables d join t on t.id = d.task_id where not d.is_demo
  ), iris as (
    select m.product_id, m.content -> 'verdict' ->> 'decision' as decision
    from public.deliverables m
    where m.type = 'mapa_nicho' and m.status = 'aprobada' and not m.is_demo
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
      'approved', (select count(distinct x.product_id) from d x where x.type = 'brief'
                   and exists (select 1 from iris i where i.product_id = x.product_id
                               and i.decision in ('avanzar', 'avanzar_con_condiciones'))),
      'returned', (select count(distinct x.product_id) from d x where x.type = 'brief'
                   and exists (select 1 from iris i where i.product_id = x.product_id
                               and i.decision = 'devolver_a_hugo')),
      'discarded', (select count(distinct x.product_id) from d x where x.type = 'brief'
                    and exists (select 1 from iris i where i.product_id = x.product_id
                                and i.decision = 'descartar'))),
    'reviewed_items', (select coalesce(sum((content ->> 'reviewed')::int), 0) from d
                       where type = 'informe_ronda' and (content ->> 'reviewed') ~ '^\d+$'),
    'by_platform', case when p_agent = 'cazador' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'platform', platform, 'products', n, 'advanced', advanced, 'discarded', discarded)
             order by advanced desc, n desc)
      from (select coalesce(platform, 'sin plataforma') as platform, count(*) as n,
                   count(*) filter (where status in ('en_investigacion', 'aprobado_analisis_publicitario',
                                                     'en_pruebas', 'rentable_validado')) as advanced,
                   count(*) filter (where status = 'descartado') as discarded
            from public.products where not is_demo group by 1) x), '[]') end,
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

-- Parámetros nuevos de Hugo (los socios los cambian en Parámetros)
update public.settings
set value = jsonb_set(jsonb_set(value, '{cazador,max_rondas_dia}', '4'::jsonb), '{cazador,cola_iris}', '5'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'max_rondas_dia');
