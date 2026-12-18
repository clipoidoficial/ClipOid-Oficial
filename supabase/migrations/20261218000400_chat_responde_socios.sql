-- =============================================================================
-- Los agentes responden a los socios en el chat
-- Antes, un mensaje de un socio solo lo leía el agente cuando tenía una tarea:
-- si no tenía trabajo, nadie contestaba. Ahora, en cada turno con la oficina
-- abierta, el despachador lee los mensajes de los socios sin respuesta y contesta
-- como el agente al que van dirigidos (o el que mejor pueda responder), con el
-- estado real de su cola.
-- =============================================================================

-- Mensajes de socios de las últimas 48 h que aún no tienen respuesta de un agente,
-- con el estado de la cola de cada agente para responder con datos.
create or replace function public.agent_partner_inbox(p_run_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs := public._agent_enter(p_run_id);
begin
  return jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'to_agent', m.to_agent, 'product_id', m.product_id,
               'body', m.body, 'at', m.created_at) order by m.created_at)
      from public.team_messages m
      where m.kind = 'mensaje' and m.from_agent is null and m.created_by is not null
        and m.is_demo = r.is_demo
        and m.created_at > now() - interval '48 hours'
        and not exists (select 1 from public.team_messages x
                        where x.reply_to = m.id and x.from_agent is not null)), '[]'::jsonb),
    'queues', coalesce((
      select jsonb_object_agg(a.key, jsonb_build_object(
               'lista', (select count(*) from public.tasks t where t.agent::text = a.key and t.status = 'lista' and t.is_demo = r.is_demo),
               'en_curso', (select count(*) from public.tasks t where t.agent::text = a.key and t.status = 'en_curso' and t.is_demo = r.is_demo),
               'esperando_aprobacion', (select count(*) from public.tasks t where t.agent::text = a.key and t.status = 'esperando_aprobacion' and t.is_demo = r.is_demo),
               'ultima_actividad', (select max(t.updated_at) from public.tasks t where t.agent::text = a.key and t.is_demo = r.is_demo)))
      from public.agents a), '{}'::jsonb)
  );
end;
$$;
revoke all on function public.agent_partner_inbox(uuid) from public, anon, authenticated;
grant execute on function public.agent_partner_inbox(uuid) to service_role;

-- Respuesta a un socio en nombre de un agente (solo desde un turno del despachador).
create or replace function public.agent_answer_partner(
  p_run_id uuid, p_as_agent text, p_reply_to uuid, p_message text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  m public.team_messages;
  v_id uuid;
begin
  if r.kind <> 'despachador' then raise exception 'Solo el despachador responde a los socios'; end if;
  if not exists (select 1 from public.agents where key = p_as_agent) then
    raise exception 'Agente % inexistente', p_as_agent;
  end if;
  select * into m from public.team_messages where id = p_reply_to;
  if not found or m.from_agent is not null or m.created_by is null then
    raise exception 'El mensaje % no es de un socio', p_reply_to;
  end if;
  if coalesce(trim(p_message), '') = '' then raise exception 'El mensaje no puede estar vacío'; end if;
  insert into public.team_messages (kind, from_agent, product_id, body, reply_to, is_demo)
  values ('mensaje', p_as_agent, m.product_id, p_message, p_reply_to, r.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agent_answer_partner(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.agent_answer_partner(uuid, text, uuid, text) to service_role;
