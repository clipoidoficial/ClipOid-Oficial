-- =============================================================================
-- 0600 · RLS, Realtime, vista pública de landings, salud y mantenimiento
-- =============================================================================

-- ---------------------------------------------------------------------------
-- RLS en todas las tablas. Sin políticas de DELETE: nada se borra desde la API.
-- ---------------------------------------------------------------------------
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'profiles', 'settings', 'rounds', 'products', 'tasks', 'agent_runs', 'agent_run_steps',
    'deliverables', 'approvals', 'campaigns', 'ad_sets', 'ads', 'metrics', 'learnings',
    'decisions', 'agent_configs', 'agent_config_history', 'events', 'notifications_outbox'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from anon', tbl);
    -- Lectura para cualquier miembro (socio u observador)
    execute format('create policy "miembros leen" on public.%I for select to authenticated using (public.is_member())', tbl);
  end loop;
end $$;

-- Escritura de socios (los triggers aplican las reglas finas)
create policy "socios crean rondas" on public.rounds for insert to authenticated with check (public.is_socio());
create policy "socios editan rondas" on public.rounds for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios crean productos" on public.products for insert to authenticated with check (public.is_socio());
create policy "socios editan productos" on public.products for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios crean tareas" on public.tasks for insert to authenticated with check (public.is_socio());
create policy "socios editan tareas" on public.tasks for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios aprueban" on public.approvals for insert to authenticated with check (public.is_socio());
create policy "socios editan ajustes" on public.settings for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios crean ajustes" on public.settings for insert to authenticated with check (public.is_socio());
create policy "socios registran aprendizajes" on public.learnings for insert to authenticated with check (public.is_socio());
create policy "socios editan aprendizajes" on public.learnings for update to authenticated using (public.is_socio()) with check (public.is_socio());
create policy "socios registran decisiones" on public.decisions for insert to authenticated with check (public.is_socio());
create policy "socios editan campañas (nombre)" on public.campaigns for update to authenticated using (public.is_socio()) with check (public.is_socio());
-- Cada persona edita su propio perfil (el rol está protegido por trigger)
create policy "cada uno edita su perfil" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Desde el navegador solo se editan nombre y preferencias; el resto, el servidor
revoke update on public.profiles from authenticated;
grant update (full_name, notify_prefs) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table
  public.tasks, public.deliverables, public.approvals, public.agent_runs, public.agent_run_steps,
  public.products, public.campaigns, public.metrics, public.events;

-- ---------------------------------------------------------------------------
-- Vista pública mínima: solo el HTML de las landings APROBADAS (última versión)
-- ---------------------------------------------------------------------------
create view public.public_landings
with (security_barrier = true) as
select distinct on (d.content ->> 'slug')
  d.content ->> 'slug' as slug,
  d.content ->> 'html' as html,
  d.content ->> 'title' as title,
  d.decided_at as published_at
from public.deliverables d
where d.type = 'landing' and d.status = 'aprobada' and not d.is_demo
order by d.content ->> 'slug', d.version desc;

revoke all on public.public_landings from public, authenticated;
grant select on public.public_landings to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Salud del sistema (para la tarjeta del Centro de mando)
-- ---------------------------------------------------------------------------
create or replace function public.system_health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limits jsonb := coalesce(public.setting('free_tier_limits'), '{}');
  v_storage bigint := 0;
  v_last record;
begin
  if not public.is_member() and not public.is_service_role() and current_user <> 'postgres' then
    raise exception 'No autorizado';
  end if;
  if to_regclass('storage.objects') is not null then
    execute 'select coalesce(sum((metadata ->> ''size'')::bigint), 0) from storage.objects' into v_storage;
  end if;
  select started_at, finished_at, status, error into v_last
    from public.agent_runs where kind = 'despachador' and not is_demo
    order by started_at desc limit 1;
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'db_limit_bytes', (v_limits ->> 'db_bytes')::bigint,
    'storage_bytes', v_storage,
    'storage_limit_bytes', (v_limits ->> 'storage_bytes')::bigint,
    'last_dispatch', case when v_last is null then null else to_jsonb(v_last) end,
    'failed_runs_7d', (select count(*) from public.agent_runs
                       where status = 'fallida' and started_at > now() - interval '7 days'),
    'failed_tasks', (select count(*) from public.tasks where status = 'fallida'),
    'pending_notifications', (select count(*) from public.notifications_outbox where status = 'pendiente'),
    'checked_at', now()
  );
end;
$$;
revoke all on function public.system_health() from public, anon;
grant execute on function public.system_health() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Mantenimiento diario (pg_cron)
-- ---------------------------------------------------------------------------
create or replace function public.daily_maintenance() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_timeout int := coalesce((public.setting('dispatcher') ->> 'claim_timeout_minutes')::int, 180);
  v_released int;
  v_steps int;
begin
  perform set_config('app.actor', 'sistema:mantenimiento', true);
  perform set_config('app.via_system', 'on', true);
  -- Tareas reclamadas y abandonadas vuelven a la cola
  update public.tasks set status = 'lista', claimed_at = null, claimed_by_run = null,
    failures = failures + 1, failure_reason = 'Reclamo caducado (ejecución interrumpida)'
  where status = 'en_curso' and claimed_at < now() - make_interval(mins => v_timeout);
  get diagnostics v_released = row_count;
  -- Ejecuciones colgadas se cierran
  update public.agent_runs set status = 'fallida', finished_at = now(), error = 'Sin cierre (caducada)'
  where status = 'en_curso' and started_at < now() - make_interval(mins => v_timeout);
  -- Los pasos en vivo pesan: se conservan 60 días
  delete from public.agent_run_steps where created_at < now() - interval '60 days';
  get diagnostics v_steps = row_count;
  -- Avisos ya enviados: 30 días
  delete from public.notifications_outbox where status = 'enviada' and sent_at < now() - interval '30 days';
  perform set_config('app.via_system', '', true);
  return jsonb_build_object('released_tasks', v_released, 'deleted_steps', v_steps, 'at', now());
end;
$$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;

select cron.schedule('mantenimiento-diario', '17 6 * * *', $$select public.daily_maintenance()$$);
