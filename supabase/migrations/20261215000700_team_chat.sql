-- =============================================================================
-- 2100 · Chat del equipo: el canal de comunicación de ClipOid
-- Todo lo que pasa en el equipo aparece aquí, en tiempo real:
--   · avisos automáticos (empieza a trabajar, entrega, no pudo, decisión de un socio,
--     fin de turno): los publica el sistema, no dependen de que el agente se acuerde;
--   · mensajes entre agentes y de los socios a los agentes, con respuestas.
-- Un mensaje dirigido a un agente también entra en su conocimiento (lo lee antes
-- de su próxima tarea).
-- =============================================================================

create table public.team_messages (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'mensaje'
                 check (kind in ('mensaje', 'trabajando', 'entrega', 'fallo', 'decision', 'sistema')),
  from_agent     text,          -- clave del agente; null = un socio; 'sistema' / 'despachador'
  to_agent       text references public.agents (key),   -- null = todo el equipo
  product_id     text references public.products (id),
  task_id        uuid references public.tasks (id),
  deliverable_id uuid references public.deliverables (id),
  body           text not null check (length(trim(body)) > 0),
  evidence       text,
  reply_to       uuid references public.team_messages (id),
  created_by     uuid references public.profiles (user_id),
  is_demo        boolean not null default false,
  created_at     timestamptz not null default now()
);
create index on public.team_messages (created_at desc);

alter table public.team_messages enable row level security;
create policy "miembros leen" on public.team_messages for select to authenticated using (public.is_member());
create policy "socios escriben" on public.team_messages for insert to authenticated
  with check (public.is_socio() and kind = 'mensaje' and from_agent is null);
grant select, insert on public.team_messages to authenticated;
grant select, insert, update, delete on public.team_messages to service_role;
alter publication supabase_realtime add table public.team_messages;

create or replace function public.stamp_team_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.from_agent := null;
    new.kind := 'mensaje';
  end if;
  return new;
end;
$$;
create trigger team_messages_stamp before insert on public.team_messages
  for each row execute function public.stamp_team_message();

-- Un mensaje dirigido a un agente entra en su conocimiento
alter table public.agent_knowledge add column message_id uuid references public.team_messages (id);

create or replace function public.message_to_knowledge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'mensaje' and new.to_agent is not null and new.from_agent is distinct from new.to_agent then
    insert into public.agent_knowledge (agent, kind, title, notes, evidence, source, from_agent, product_id, message_id)
    values (new.to_agent, 'feedback', left(new.body, 140), new.body, new.evidence,
            case when new.from_agent is null then 'socio' else 'agente' end,
            new.from_agent, new.product_id, new.id);
  end if;
  return null;
end;
$$;
create trigger team_messages_to_knowledge after insert on public.team_messages
  for each row execute function public.message_to_knowledge();

-- Los agentes escriben en el chat (a otro agente o, con p_to_agent null, a todo el equipo)
drop function if exists public.agent_feedback(uuid, text, text, text, text, uuid);
create or replace function public.agent_feedback(
  p_run_id uuid, p_to_agent text, p_message text, p_product_id text default null, p_evidence text default null,
  p_reply_to uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  v_from text;
  v_id uuid;
begin
  v_from := replace(current_setting('app.actor', true), 'agente:', '');
  if coalesce(trim(p_message), '') = '' then raise exception 'El mensaje no puede estar vacío'; end if;
  if p_to_agent is not null and not exists (select 1 from public.agents where key = p_to_agent) then
    raise exception 'Agente destinatario % inexistente', p_to_agent;
  end if;
  insert into public.team_messages (kind, from_agent, to_agent, product_id, body, evidence, reply_to, is_demo)
  values ('mensaje', v_from, p_to_agent, p_product_id, p_message, p_evidence, p_reply_to, r.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agent_feedback(uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.agent_feedback(uuid, text, text, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Avisos automáticos
create or replace function public.deliverable_label(p_type text) returns text
language sql immutable as $$
  select case p_type
    when 'informe_ronda' then 'el informe de ronda'
    when 'brief' then 'un brief de producto'
    when 'mapa_nicho' then 'el mapa del nicho'
    when 'landing' then 'una landing'
    when 'creativo' then 'los creativos'
    when 'spec_campana' then 'la especificación de campaña'
    when 'reporte' then 'el reporte de campaña'
    else 'un documento' end;
$$;

create or replace function public.chat_on_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'en_curso' and old.status is distinct from 'en_curso' then
    insert into public.team_messages (kind, from_agent, product_id, task_id, body, is_demo)
    values ('trabajando', new.agent::text, new.product_id, new.id, 'Empiezo a trabajar: ' || new.title, new.is_demo);
  elsif new.failures > old.failures then
    insert into public.team_messages (kind, from_agent, product_id, task_id, body, is_demo)
    values ('fallo', new.agent::text, new.product_id, new.id,
            case when new.status = 'fallida' then 'No pude terminar (sin más intentos): ' else 'No pude terminar, lo reintento en el próximo turno: ' end
              || new.title || coalesce(' · Motivo: ' || new.failure_reason, ''),
            new.is_demo);
  end if;
  return null;
end;
$$;
create trigger tasks_chat after update on public.tasks
  for each row execute function public.chat_on_task();

create or replace function public.chat_on_deliverable() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  insert into public.team_messages (kind, from_agent, product_id, task_id, deliverable_id, body, is_demo)
  values ('entrega', t.agent::text, new.product_id, new.task_id, new.id,
          'Entregué ' || public.deliverable_label(new.type::text) || ': ' || coalesce(new.title, t.title)
            || '. Espera vuestra decisión en Aprobaciones.', new.is_demo);
  return null;
end;
$$;
create trigger deliverables_chat after insert on public.deliverables
  for each row execute function public.chat_on_deliverable();

create or replace function public.chat_on_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.deliverables; t public.tasks;
begin
  select * into d from public.deliverables where id = new.deliverable_id;
  select * into t from public.tasks where id = d.task_id;
  insert into public.team_messages (kind, from_agent, to_agent, product_id, task_id, deliverable_id, body, created_by, is_demo)
  values ('decision', null, t.agent::text, d.product_id, d.task_id, d.id,
          case when new.decision = 'aprobada' then 'Aprobado: ' else 'Rechazado: ' end
            || coalesce(d.title, public.deliverable_label(d.type::text))
            || coalesce(' · «' || new.comment || '»', ''),
          new.approved_by, d.is_demo);
  return null;
end;
$$;
create trigger approvals_chat after insert on public.approvals
  for each row execute function public.chat_on_approval();

create or replace function public.chat_on_run() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'en_curso' and new.status <> 'en_curso' and new.tasks_processed > 0 then
    insert into public.team_messages (kind, from_agent, body, is_demo)
    values ('sistema', 'despachador',
            'Turno terminado: ' || new.tasks_processed || ' ' || case when new.tasks_processed = 1 then 'tarea' else 'tareas' end
              || coalesce(' · ' || (new.summary ->> 'entregadas') || ' entregadas', '')
              || coalesce(' · ' || nullif(new.summary ->> 'fallidas', '0') || ' sin terminar', ''),
            new.is_demo);
  end if;
  return null;
end;
$$;
create trigger agent_runs_chat after update on public.agent_runs
  for each row execute function public.chat_on_run();

-- ---------------------------------------------------------------------------
-- El agente recibe el id del mensaje para poder responder en el mismo hilo
create or replace function public.agent_knowledge_for(p_agent text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'message_id', k.message_id, 'kind', k.kind,
           'title', k.title, 'url', k.url, 'notes', k.notes, 'evidence', k.evidence, 'tags', k.tags,
           'from', coalesce(k.from_agent, case when k.source = 'socio' then 'socio' end),
           'product_id', k.product_id, 'at', k.created_at) order by k.created_at desc), '[]')
  from (select * from public.agent_knowledge where agent = p_agent and active order by created_at desc limit 60) k;
$$;

create or replace function public.agent_market_memory(p_run_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public._agent_enter(p_run_id, 'cazador');
  return jsonb_build_object(
    'watched', (select count(*) from public.market_watch where not is_demo),
    'rising', coalesce((select jsonb_agg(jsonb_build_object('platform', platform, 'external_id', external_id, 'name', name,
                         'url', url, 'signal_now', signal_now, 'signal_prev', signal_prev, 'trend_pct', trend_pct, 'status', status)
                         order by trend_pct desc)
                        from (select * from public.market_radar where not is_demo and trend_pct >= 15
                              and status <> 'registrado' order by trend_pct desc limit 20) x), '[]'),
    'recently_discarded', coalesce((select jsonb_agg(jsonb_build_object('platform', platform, 'external_id', external_id,
                                     'name', name, 'reason', discard_reason, 'last_seen', last_seen))
                                    from (select * from public.market_watch where not is_demo and status = 'descartado'
                                          and last_seen > now() - interval '30 days' order by last_seen desc limit 100) x), '[]'),
    'partner_feedback', coalesce((select jsonb_agg(jsonb_build_object('product_id', f.product_id, 'name', p.name,
                                   'platform', p.platform, 'vote', f.vote, 'reason', f.reason, 'at', f.created_at)
                                   order by f.created_at desc)
                                  from (select * from public.product_feedback order by created_at desc limit 30) f
                                  join public.products p on p.id = f.product_id), '[]'),
    'team_feedback', coalesce((select jsonb_agg(jsonb_build_object('message_id', message_id,
                                'from', coalesce(from_agent, 'socio'), 'product_id', product_id,
                                'message', notes, 'evidence', evidence, 'at', created_at) order by created_at desc)
                               from (select * from public.agent_knowledge where agent = 'cazador' and kind = 'feedback'
                                     and active order by created_at desc limit 30) k), '[]'),
    'cpa_by_market', public.cpa_memory()
  );
end;
$$;
