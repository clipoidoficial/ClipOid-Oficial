-- =============================================================================
-- 1400 · Conexión real de Hugo con Hotmart
-- «Conectada» lo marca un socio, pero las sesiones de Hotmart caducan. Ahora
-- Hugo comprueba la sesión en cada prevuelo y lo informa:
--   · sesión activa  → queda la fecha de la última comprobación;
--   · sin sesión     → la herramienta vuelve a «falta», se avisa a los socios y
--                      el despachador deja de darle rondas hasta que un socio
--                      vuelva a iniciar sesión y la marque como conectada.
-- Un agente nunca marca una herramienta como conectada: solo la degrada.
-- Además, Whop deja de ser obligatoria: con Hotmart basta para que Hugo trabaje
-- (el manual ya decía «sin Whop, sigue y anótalo»).
-- =============================================================================

alter table public.tools
  add column session_verified_at timestamptz,
  add column session_verified_run uuid references public.agent_runs (id) on delete set null;

-- Whop opcional, como dice el manual de Hugo
update public.agent_tools set required = false where agent = 'cazador' and tool = 'whop';

-- ---------------------------------------------------------------------------
create or replace function public.agent_report_session(
  p_run_id uuid,
  p_tool text,
  p_active boolean,
  p_evidence text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  t public.tools;
  v_agent text := coalesce(r.agent::text, 'despachador');
begin
  if length(trim(coalesce(p_evidence, ''))) < 5 then
    raise exception 'Describe qué viste al comprobar la sesión (p. ej. «Panel de afiliado visible con la cuenta ClipOid»)';
  end if;

  select * into t from public.tools where key = p_tool for update;
  if not found then raise exception 'Herramienta % inexistente', p_tool; end if;
  if t.kind <> 'sesion' then raise exception 'La herramienta % no usa sesión de navegador', p_tool; end if;

  if p_active then
    update public.tools
    set session_verified_at = now(), session_verified_run = p_run_id
    where key = p_tool;
    insert into public.agent_run_steps (run_id, step, message, progress)
    values (p_run_id, 'prevuelo', 'Sesión de ' || t.name || ' activa · ' || left(p_evidence, 200), null);
  else
    update public.tools
    set status = case when status = 'conectada' then 'falta' else status end,
        note = left('Sin sesión detectada por el agente el ' || to_char(now() at time zone 'America/Bogota', 'YYYY-MM-DD HH24:MI')
                    || ': ' || p_evidence, 500)
    where key = p_tool;
    insert into public.agent_run_steps (run_id, step, message, progress)
    values (p_run_id, 'prevuelo', 'Sin sesión de ' || t.name || ' · ' || left(p_evidence, 200), null);
    if t.status = 'conectada' then
      perform public.enqueue_notification('sesion_caducada', jsonb_build_object(
        'tool', p_tool, 'name', t.name, 'agent', v_agent, 'run_id', p_run_id, 'evidence', left(p_evidence, 500),
        'action', 'Iniciar sesión en ' || t.name || ' en el perfil de Chrome de los agentes y marcarla como conectada en la Oficina'));
    end if;
  end if;

  select * into t from public.tools where key = p_tool;
  return jsonb_build_object('tool', t.key, 'status', t.status, 'session_verified_at', t.session_verified_at);
end;
$$;
revoke all on function public.agent_report_session(uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.agent_report_session(uuid, text, boolean, text) to service_role;

-- Las plataformas de Hugo incluyen cuándo se comprobó la sesión por última vez
create or replace function public.agent_platforms(p_run_id uuid, p_agent text default 'cazador') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fees jsonb := public.setting('economics') -> 'platform_fees';
begin
  perform public._agent_enter(p_run_id);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', t.key, 'name', t.name, 'url', t.url, 'market', t.market, 'purpose', t.purpose,
      'session', t.status = 'conectada',
      'session_verified_at', t.session_verified_at,
      'fees_verified', fees ? t.key,
      'required', at.required) order by at.required desc, t.name)
    from public.agent_tools at join public.tools t on t.key = at.tool
    where at.agent = p_agent and t.category = 'plataforma'), '[]');
end;
$$;
revoke all on function public.agent_platforms(uuid, text) from public, anon, authenticated;
grant execute on function public.agent_platforms(uuid, text) to service_role;
