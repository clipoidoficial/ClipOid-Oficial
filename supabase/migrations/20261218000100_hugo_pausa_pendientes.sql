-- =============================================================================
-- 2700 · Hugo pausa si hay demasiados productos esperando a un socio
-- Decisión de los socios (2026-12-18): si 10 o más productos esperan una acción
-- de un socio (afiliarse, entrar a un grupo, dar un OK), Hugo no empieza rondas
-- nuevas: buscar más solo amontona candidatos y gasta cuota de Claude.
-- Los pendientes que Hugo puede completar solo no lo frenan.
-- =============================================================================

create or replace function public.products_waiting_partner() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.products
  where not is_demo and status in ('en_investigacion', 'pendiente_informacion')
    and (affiliation_status in ('pendiente_socio', 'requiere_grupo')
         or next_step_owner ilike '%socio%' or next_step_owner ilike '%gerente%');
$$;
revoke all on function public.products_waiting_partner() from public, anon;
grant execute on function public.products_waiting_partner() to authenticated, service_role;

create or replace function public.auto_hugo_round() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := coalesce(public.setting('agent_params') -> 'cazador', '{}');
  v_max int := coalesce((v_params ->> 'max_rondas_dia')::int, 4);
  v_queue int := coalesce((v_params ->> 'cola_iris')::int, 5);
  v_waiting int := coalesce((v_params ->> 'pausa_pendientes')::int, 10);
  v_today timestamptz := date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';
  v_id uuid;
begin
  if v_max <= 0 then return null; end if;
  if not coalesce((public.setting('office') ->> 'open')::boolean, false) then return null; end if;
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo and status in ('lista', 'en_curso')) then
    return null;
  end if;
  -- Demasiados candidatos esperando a un socio: buscar más no sirve
  if v_waiting > 0 and public.products_waiting_partner() >= v_waiting then return null; end if;
  if (select count(*) from public.tasks
      where agent = 'inteligencia_ads' and not is_demo
        and status in ('lista', 'en_curso', 'esperando_aprobacion')) >= v_queue then
    return null;
  end if;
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

update public.settings
set value = jsonb_set(value, '{cazador,pausa_pendientes}', '10'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'pausa_pendientes');
