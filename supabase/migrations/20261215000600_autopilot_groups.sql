-- =============================================================================
-- 2000 · Hugo no se queda quieto y la afiliación con grupos se ve aparte
-- 1. El piloto automático solo espera si Hugo tiene una ronda en cola o en
--    curso; lo que espera la decisión de un socio ya no lo frena.
-- 2. Nuevo estado de afiliación «requiere_grupo»: el productor exige unirse a
--    un grupo de Telegram o WhatsApp; lo decide un socio.
-- =============================================================================

create or replace function public.auto_hugo_round() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_days int := coalesce((public.setting('agent_params') -> 'cazador' ->> 'auto_rondas_dias')::int, 0);
  v_id uuid;
begin
  if v_days <= 0 then return null; end if;
  -- Solo espera si Hugo tiene trabajo por hacer o haciéndose (no lo que espera a los socios)
  if exists (select 1 from public.tasks
             where agent = 'cazador' and not is_demo and status in ('lista', 'en_curso')) then
    return null;
  end if;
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

alter table public.products drop constraint if exists products_affiliation_status_check;
alter table public.products add constraint products_affiliation_status_check
  check (affiliation_status in ('sin_afiliar', 'pendiente_socio', 'requiere_grupo', 'solicitada', 'afiliado',
                                'rechazada', 'no_requiere'));

create or replace function public.agent_set_affiliation(
  p_run_id uuid, p_product_id text, p_status text, p_link text default null, p_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  p public.products;
begin
  if p_status not in ('afiliado', 'pendiente_socio', 'requiere_grupo', 'no_requiere') then
    raise exception 'Un agente solo marca afiliado (1 clic), pendiente_socio, requiere_grupo o no_requiere';
  end if;
  if p_status = 'afiliado'
     and not coalesce((public.setting('agent_params') -> 'cazador' ->> 'afiliacion_1_clic')::boolean, false) then
    raise exception 'La afiliación de 1 clic está desactivada en Parámetros: márcalo pendiente_socio';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Explica en la nota qué viste (por ejemplo: «exige unirse al grupo de Telegram de afiliados»)';
  end if;
  select * into p from public.products where id = p_product_id for update;
  if not found then raise exception 'Producto % inexistente', p_product_id; end if;
  if p.status = 'descartado' then raise exception 'El producto % está descartado', p_product_id; end if;

  update public.products
  set affiliation_status = p_status,
      affiliate_link = coalesce(p_link, affiliate_link),
      affiliation_note = p_note
  where id = p_product_id;

  if p_status = 'afiliado' then
    insert into public.decisions (who_label, decision, reason, product_ids, is_demo)
    values ('agente:cazador', 'Afiliación de 1 clic a ' || p_product_id || ' · ' || p.name, p_note,
            array[p_product_id], r.is_demo);
  end if;
end;
$$;

-- Los que hoy piden grupo de Telegram o WhatsApp
update public.products
set affiliation_status = 'requiere_grupo',
    affiliation_note = coalesce(affiliation_note,
      case when next_step ilike '%telegram%' then 'El productor exige unirse a un grupo de Telegram de afiliados'
           else 'El productor exige unirse a un grupo de WhatsApp de afiliados' end)
where status <> 'descartado' and (next_step ilike '%telegram%' or next_step ilike '%whatsapp%');
