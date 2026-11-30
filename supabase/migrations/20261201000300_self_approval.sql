-- =============================================================================
-- 0900 · Cambios de manual: autoaprobación configurable y aplicación inmediata
-- Decisión de los socios (2026-12-01): quien propone puede aprobar su propio
-- cambio. Las reglas protegidas siguen bloqueadas y todo queda auditado.
-- Al aprobar, el manual se aplica al instante en Supabase; GitHub guarda la
-- copia en su siguiente sincronización.
-- =============================================================================

insert into public.settings (key, value, description) values
('manual_changes', '{"self_approval": true}',
 'self_approval = true: quien propone un cambio de manual puede aprobarlo. false: lo aprueba el otro socio.')
on conflict (key) do nothing;

-- agent_configs: la escribe el servidor o una aprobación de cambio
create or replace function public.guard_agent_configs() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_service_role() or coalesce(current_setting('app.via_agent_change', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  raise exception 'agent_configs: solo el servidor o una aprobación de cambio pueden escribir aquí';
end;
$$;
drop trigger if exists agent_configs_service_only on public.agent_configs;
create trigger agent_configs_guard before insert or update or delete on public.agent_configs
  for each row execute function public.guard_agent_configs();

create or replace function public.review_agent_change(p_id uuid, p_decision text, p_comment text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_change_requests;
  v_self boolean := coalesce((public.setting('manual_changes') ->> 'self_approval')::boolean, false);
  v_email text;
begin
  if not public.is_socio() then raise exception 'Solo un socio puede revisar cambios'; end if;
  select * into r from public.agent_change_requests where id = p_id for update;
  if not found then raise exception 'Solicitud inexistente'; end if;
  if r.status <> 'pendiente' then raise exception 'Esta solicitud ya no está pendiente (%)', r.status; end if;
  if p_decision = 'retirada' then
    if r.proposed_by <> auth.uid() then raise exception 'Solo quien propuso el cambio puede retirarlo'; end if;
  elsif p_decision in ('aprobada', 'rechazada') then
    if r.proposed_by = auth.uid() and p_decision = 'aprobada' and not v_self then
      raise exception 'Un cambio lo aprueba el otro socio, no quien lo propuso';
    end if;
    if p_decision = 'rechazada' and coalesce(length(trim(p_comment)), 0) = 0 then
      raise exception 'Rechazar exige un comentario';
    end if;
  else
    raise exception 'Decisión no válida: %', p_decision;
  end if;

  perform set_config('app.via_agent_change', 'on', true);
  update public.agent_change_requests
    set status = p_decision, reviewed_by = auth.uid(), review_comment = p_comment, reviewed_at = now()
    where id = p_id;

  -- Aprobado: el agente usa el manual nuevo desde ya
  if p_decision = 'aprobada' then
    if (select content_hash from public.agent_configs where agent = r.agent) <> r.base_hash then
      raise exception 'El manual cambió desde que se propuso este cambio. Vuelve a proponerlo sobre la versión actual.';
    end if;
    select email into v_email from public.profiles where user_id = r.proposed_by;
    update public.agent_configs set
      content = r.proposed_content,
      content_hash = encode(extensions.digest(convert_to(r.proposed_content, 'UTF8'), 'sha256'), 'hex'),
      commit_sha = 'panel',
      author = coalesce(v_email, 'panel'),
      synced_at = now()
    where agent = r.agent;
  end if;
  perform set_config('app.via_agent_change', '', true);

  perform public.enqueue_notification('cambio_manual_revisado',
    jsonb_build_object('request_id', p_id, 'agent', r.agent, 'decision', p_decision, 'by', auth.uid()));
end;
$$;
revoke all on function public.review_agent_change(uuid, text, text) from public, anon;
grant execute on function public.review_agent_change(uuid, text, text) to authenticated;

-- Con aplicación inmediata, solo bloquea otra propuesta mientras haya una PENDIENTE
create or replace function public.propose_agent_change(
  p_agent text, p_content text, p_base_hash text, p_reason text, p_changes jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_current text;
  v_missing text[];
  v_id uuid;
begin
  if not public.is_socio() then raise exception 'Solo un socio puede proponer cambios'; end if;
  if public.agent_file(p_agent) is null then raise exception 'Agente desconocido: %', p_agent; end if;
  select content_hash into v_current from public.agent_configs where agent = p_agent;
  if v_current is null then raise exception 'El manual de % aún no está sincronizado', p_agent; end if;
  if v_current <> p_base_hash then
    raise exception 'El manual cambió mientras editabas. Recarga la página y vuelve a aplicar tu cambio.';
  end if;
  if exists (select 1 from public.agent_change_requests where agent = p_agent and status = 'pendiente') then
    raise exception 'Ya hay un cambio pendiente para este agente. Revísalo o retíralo antes de proponer otro.';
  end if;
  select array_agg(x) into v_missing from unnest(public.agent_critical_phrases(p_agent)) x
    where position(x in p_content) = 0;
  if cardinality(v_missing) > 0 then
    raise exception 'El cambio quita reglas protegidas: %', array_to_string(v_missing, ' · ');
  end if;
  perform set_config('app.via_agent_change', 'on', true);
  insert into public.agent_change_requests (agent, base_hash, proposed_content, changes, reason, proposed_by)
  values (p_agent, p_base_hash, p_content, coalesce(p_changes, '[]'), trim(p_reason), auth.uid())
  returning id into v_id;
  perform set_config('app.via_agent_change', '', true);
  perform public.enqueue_notification('cambio_manual_propuesto',
    jsonb_build_object('request_id', v_id, 'agent', p_agent, 'by', auth.uid()));
  return v_id;
end;
$$;
revoke all on function public.propose_agent_change(text, text, text, text, jsonb) from public, anon;
grant execute on function public.propose_agent_change(text, text, text, text, jsonb) to authenticated;
