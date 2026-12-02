-- =============================================================================
-- 1400 · Firma correcta del agente en el despachador
-- Una ejecución del despachador no tiene agente propio: lo que registra mientras
-- trabaja en una tarea (aprendizajes, decisiones, conocimiento) se firma con el
-- agente de esa tarea, no como «despachador».
-- =============================================================================

create or replace function public._agent_enter(p_run_id uuid, p_agent text default null)
returns public.agent_runs
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs;
begin
  select * into r from public.agent_runs where id = p_run_id;
  if not found then raise exception 'Ejecución % inexistente', p_run_id; end if;
  if r.status <> 'en_curso' then raise exception 'La ejecución % ya está cerrada', p_run_id; end if;
  perform set_config('app.actor', 'agente:' || coalesce(
    p_agent,
    r.agent::text,
    -- La última tarea que reclamó esta ejecución
    (select t.agent::text from public.tasks t where t.claimed_by_run = p_run_id
     order by t.claimed_at desc nulls last limit 1),
    'despachador'), true);
  return r;
end;
$$;
