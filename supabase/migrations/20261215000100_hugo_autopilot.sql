-- =============================================================================
-- 1500 · Piloto automático de Hugo
-- Buscar los mejores productos es el trabajo permanente de Hugo, no un encargo:
-- cada N días (Parámetros → «Ronda automática cada») el sistema le crea una
-- ronda abierta. Nunca duplica: si Hugo ya tiene algo en cola, en curso o
-- esperando decisión, espera. 0 días = desactivado.
-- =============================================================================

create or replace function public.auto_hugo_round() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_days int := coalesce((public.setting('agent_params') -> 'cazador' ->> 'auto_rondas_dias')::int, 0);
  v_id uuid;
begin
  if v_days <= 0 then return null; end if;
  -- Ya tiene trabajo abierto: no se acumulan rondas
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo
               and status in ('pendiente', 'lista', 'en_curso', 'esperando_aprobacion')) then
    return null;
  end if;
  -- La última ronda (manual o automática) es reciente
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo
               and created_at > now() - make_interval(days => v_days)) then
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

-- Se revisa cada día a las 7:07 (hora Colombia = 12:07 UTC)
select cron.schedule('hugo-ronda-automatica', '7 12 * * *', $$select public.auto_hugo_round()$$);

-- Valor inicial: una ronda cada 3 días (los socios lo cambian en Parámetros)
update public.settings
set value = jsonb_set(value, '{cazador,auto_rondas_dias}', '3'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'auto_rondas_dias');
