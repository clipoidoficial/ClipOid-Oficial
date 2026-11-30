-- =============================================================================
-- 0400 · Aprobaciones, desbloqueo de la cadena y avisos (outbox)
-- =============================================================================

-- Encola un aviso; la Edge Function `notify` lo envía (fase 5)
create or replace function public.enqueue_notification(p_kind text, p_payload jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications_outbox (kind, payload) values (p_kind, p_payload);
$$;

-- Crea la cadena Ads → [Landing ∥ Creativos] → Pauta según settings.pipeline
create or replace function public.create_product_chain(p_product_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  st jsonb;
  v_ids jsonb := '{}';
  v_deps uuid[];
  v_new uuid;
  d text;
  p public.products;
begin
  select * into p from public.products where id = p_product_id;
  if exists (select 1 from public.tasks t where t.product_id = p_product_id
             and t.agent <> 'cazador' and t.status <> 'cancelada') then
    return;  -- la cadena ya existe
  end if;
  for st in select * from jsonb_array_elements(public.setting('pipeline') -> 'steps') loop
    v_deps := '{}';
    for d in select jsonb_array_elements_text(coalesce(st -> 'depends_on', '[]')) loop
      v_deps := v_deps || (v_ids ->> d)::uuid;
    end loop;
    insert into public.tasks (product_id, business_line, agent, title, status, depends_on, priority, is_demo)
    values (p_product_id, p.business_line, (st ->> 'agent')::public.agent_name,
            (st ->> 'title') || ' · ' || p.name,
            case when cardinality(v_deps) = 0 then 'lista' else 'pendiente' end::public.work_status,
            v_deps, coalesce((st ->> 'priority')::int, 50), p.is_demo)
    returning id into v_new;
    v_ids := v_ids || jsonb_build_object(st ->> 'agent', v_new);
  end loop;
end;
$$;

-- Pasa a 'lista' las tareas cuyas dependencias están todas aprobadas
create or replace function public.unblock_dependents(p_task_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform set_config('app.via_system', 'on', true);
  update public.tasks t set status = 'lista'
  where t.status = 'pendiente' and p_task_id = any (t.depends_on)
    and not exists (
      select 1 from unnest(t.depends_on) dep
      join public.tasks t2 on t2.id = dep where t2.status <> 'aprobada'
    );
  get diagnostics v_count = row_count;
  perform set_config('app.via_system', '', true);
  return v_count;
end;
$$;

-- Presupuesto total declarado en una especificación de campaña
create or replace function public.spec_total_budget(p_content jsonb) returns numeric
language sql immutable as $$
  select nullif(p_content ->> 'total_budget_usd', '')::numeric;
$$;

-- ¿Cuántas aprobaciones necesita este entregable?
create or replace function public.required_approvals(p_deliverable public.deliverables) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  v_threshold numeric := nullif(public.setting('approvals') ->> 'double_approval_budget_usd', '')::numeric;
begin
  if p_deliverable.type = 'spec_campana' and v_threshold is not null
     and coalesce(public.spec_total_budget(p_deliverable.content), 0) >= v_threshold then
    return 2;
  end if;
  return 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- Antes de insertar una aprobación: quién puede y por qué canal
-- ---------------------------------------------------------------------------
create or replace function public.guard_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d public.deliverables;
  v_low_risk text[];
begin
  if current_setting('app.actor', true) like 'agente:%' then
    raise exception 'Un agente no puede aprobar ni rechazar';
  end if;

  if auth.uid() is not null then
    -- Panel: socio con sesión iniciada
    if not public.is_socio() then
      raise exception 'Solo un socio puede aprobar o rechazar';
    end if;
    if new.channel <> 'panel' then
      raise exception 'Con sesión de usuario el canal es el panel';
    end if;
    new.approved_by := auth.uid();
  elsif public.is_service_role() and new.channel = 'telegram' then
    -- Telegram: la Edge Function telegram-webhook ya verificó el telegram_user_id
    if not exists (select 1 from public.profiles p
                   where p.user_id = new.approved_by and p.role = 'socio'
                     and p.telegram_user_id is not null) then
      raise exception 'El usuario de Telegram no corresponde a un socio';
    end if;
  else
    raise exception 'Aprobación rechazada: se requiere un socio (panel) o el webhook de Telegram';
  end if;

  select * into d from public.deliverables where id = new.deliverable_id for update;
  if not found then raise exception 'Entregable inexistente'; end if;
  if d.status <> 'esperando_aprobacion' then
    raise exception 'Este entregable ya no espera aprobación (estado %)', d.status;
  end if;

  if new.channel = 'telegram' then
    select array(select jsonb_array_elements_text(public.setting('approvals') -> 'telegram_low_risk_types'))
      into v_low_risk;
    if not (d.type::text = any (coalesce(v_low_risk, '{}'))) then
      raise exception 'Este tipo de entrega (%) solo se decide en el panel', d.type;
    end if;
  end if;

  if exists (select 1 from public.approvals a where a.deliverable_id = d.id
             and a.approved_by = new.approved_by and a.decision = 'aprobada') then
    raise exception 'Este socio ya aprobó esta entrega';
  end if;

  if d.type = 'spec_campana' then
    new.budget_usd := public.spec_total_budget(d.content);
  end if;
  new.created_at := now();
  return new;
end;
$$;
create trigger approvals_guard before insert on public.approvals
  for each row execute function public.guard_approval();

-- ---------------------------------------------------------------------------
-- Después de insertar: aplicar la decisión y mover la cadena
-- ---------------------------------------------------------------------------
create or replace function public.apply_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d public.deliverables;
  t public.tasks;
  v_count int;
begin
  select * into d from public.deliverables where id = new.deliverable_id;
  select * into t from public.tasks where id = d.task_id;
  perform set_config('app.via_approval', 'on', true);

  if new.decision = 'rechazada' then
    update public.deliverables set status = 'rechazada', decided_at = now() where id = d.id;
    update public.tasks set status = 'rechazada' where id = t.id;
    -- Vuelve a la cola con el comentario como instrucción extra
    update public.tasks set
      status = 'lista',
      attempt = attempt + 1,
      claimed_at = null, claimed_by_run = null,
      extra_instructions = concat_ws(E'\n\n', extra_instructions,
        format('Rechazo de la v%s (%s): %s', d.version, to_char(now(), 'YYYY-MM-DD'), new.comment))
    where id = t.id;
    perform public.enqueue_notification('decision', jsonb_build_object(
      'deliverable_id', d.id, 'task_id', t.id, 'product_id', d.product_id,
      'decision', 'rechazada', 'comment', new.comment, 'by', new.approved_by));
    perform set_config('app.via_approval', '', true);
    return new;
  end if;

  select count(distinct approved_by) into v_count
  from public.approvals where deliverable_id = d.id and decision = 'aprobada';

  if v_count < public.required_approvals(d) then
    perform public.enqueue_notification('segunda_aprobacion_pendiente', jsonb_build_object(
      'deliverable_id', d.id, 'product_id', d.product_id, 'by', new.approved_by));
    perform set_config('app.via_approval', '', true);
    return new;
  end if;

  update public.deliverables set status = 'aprobada', decided_at = now() where id = d.id;

  if not exists (select 1 from public.deliverables x where x.task_id = t.id
                 and x.status = 'esperando_aprobacion') then
    update public.tasks set status = 'aprobada' where id = t.id and status = 'esperando_aprobacion';
  end if;

  if d.type = 'brief' and d.product_id is not null then
    update public.products set status = 'aprobado_analisis_publicitario'
      where id = d.product_id and status in ('en_investigacion', 'pendiente_informacion');
    perform public.create_product_chain(d.product_id);
  elsif d.type = 'spec_campana' then
    insert into public.campaigns (product_id, deliverable_id, name, objective, approved_budget_usd, spec, is_demo)
    values (d.product_id, d.id, coalesce(d.content ->> 'campaign_name', d.title, 'Campaña ' || d.product_id),
            d.content ->> 'objective', coalesce(public.spec_total_budget(d.content), 0), d.content, d.is_demo);
  end if;

  perform public.unblock_dependents(t.id);
  perform public.enqueue_notification('decision', jsonb_build_object(
    'deliverable_id', d.id, 'task_id', t.id, 'product_id', d.product_id,
    'decision', 'aprobada', 'by', new.approved_by));
  perform set_config('app.via_approval', '', true);
  return new;
end;
$$;
create trigger approvals_apply after insert on public.approvals
  for each row execute function public.apply_approval();

-- Recalcula la economía de todos los productos si cambian los parámetros
create or replace function public.on_economics_settings_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.key = 'economics' then
    -- Reasignar la columna dispara recompute_product_economics con los nuevos parámetros
    update public.products set economics = economics;
  end if;
  return new;
end;
$$;
create trigger settings_economics_recalc after update on public.settings
  for each row execute function public.on_economics_settings_change();

-- Aviso cuando llega una entrega nueva
create or replace function public.notify_new_deliverable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.enqueue_notification('entrega_pendiente', jsonb_build_object(
    'deliverable_id', new.id, 'task_id', new.task_id, 'product_id', new.product_id,
    'type', new.type, 'version', new.version, 'title', new.title));
  return new;
end;
$$;
create trigger deliverables_notify after insert on public.deliverables
  for each row execute function public.notify_new_deliverable();
