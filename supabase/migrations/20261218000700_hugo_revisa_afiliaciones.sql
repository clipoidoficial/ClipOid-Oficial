-- =============================================================================
-- Hugo comprueba las afiliaciones de los socios cada media hora
-- Antes solo lo hacía al empezar una ronda, y las rondas tienen tope diario y se
-- pausan con muchos pendientes: si un socio se afiliaba, podía pasar el día sin
-- que nadie lo viera. Ahora, con la oficina abierta y productos esperando a un
-- socio, el piloto automático le crea a Hugo una tarea corta «Comprobar
-- afiliaciones» cada `revisar_afiliaciones_min` minutos (30 por defecto; 0 la
-- apaga). No cuenta para el tope de rondas ni se pausa con los pendientes:
-- su trabajo es justamente desatascarlos.
-- =============================================================================
create or replace function public.auto_hugo_round() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := coalesce(public.setting('agent_params') -> 'cazador', '{}');
  v_max int := coalesce((v_params ->> 'max_rondas_dia')::int, 4);
  v_queue int := coalesce((v_params ->> 'cola_iris')::int, 5);
  v_waiting int := coalesce((v_params ->> 'pausa_pendientes')::int, 10);
  v_check int := coalesce((v_params ->> 'revisar_afiliaciones_min')::int, 30);
  v_today timestamptz := date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';
  v_id uuid;
begin
  if not coalesce((public.setting('office') ->> 'open')::boolean, false) then return null; end if;
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo and status in ('lista', 'en_curso')) then
    return null;
  end if;

  -- 1. Comprobar afiliaciones de los socios (corta, no cuenta como ronda)
  if v_check > 0 and public.products_waiting_partner() > 0
     and not exists (select 1 from public.tasks
                     where agent = 'cazador' and not is_demo
                       and extra_instructions like 'Encargo: comprobar_afiliaciones%'
                       and created_at > now() - make_interval(mins => v_check)) then
    perform set_config('app.actor', 'sistema:piloto-automatico', true);
    insert into public.tasks (agent, title, extra_instructions, priority, status)
    values ('cazador', 'Comprobar afiliaciones de los socios',
            E'Encargo: comprobar_afiliaciones\nAutomática: la creó el piloto automático.',
            70, 'lista')
    returning id into v_id;
    return v_id;
  end if;

  -- 2. Ronda de búsqueda
  if v_max <= 0 then return null; end if;
  if v_waiting > 0 and public.products_waiting_partner() >= v_waiting then return null; end if;
  if (select count(*) from public.tasks
      where agent = 'inteligencia_ads' and not is_demo
        and status in ('lista', 'en_curso', 'esperando_aprobacion')) >= v_queue then
    return null;
  end if;
  if (select count(*) from public.tasks
      where agent = 'cazador' and not is_demo and product_id is null and parent_task_id is null
        and coalesce(extra_instructions, '') not like 'Encargo: comprobar_afiliaciones%'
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
set value = jsonb_set(value, '{cazador,revisar_afiliaciones_min}', '30'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'revisar_afiliaciones_min');
