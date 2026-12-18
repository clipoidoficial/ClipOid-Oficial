-- =============================================================================
-- 2800 · Hugo comprueba las afiliaciones que hizo un socio a mano
-- Un socio se afilia en Hotmart y no tiene que marcarlo en el panel: en su
-- siguiente ronda, Hugo ve en el panel de afiliado que ya está afiliado, lo
-- marca «afiliado» y completa los datos que faltaban.
-- =============================================================================

create or replace function public.agent_set_affiliation(
  p_run_id uuid, p_product_id text, p_status text, p_link text default null, p_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  p public.products;
  v_by_partner boolean;
begin
  if p_status not in ('afiliado', 'pendiente_socio', 'requiere_grupo', 'no_requiere') then
    raise exception 'Un agente solo marca afiliado (1 clic), pendiente_socio, requiere_grupo o no_requiere';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Explica en la nota qué viste (por ejemplo: «exige unirse al grupo de Telegram de afiliados»)';
  end if;
  select * into p from public.products where id = p_product_id for update;
  if not found then raise exception 'Producto % inexistente', p_product_id; end if;
  if p.status = 'descartado' then raise exception 'El producto % está descartado', p_product_id; end if;

  -- Esperaba a un socio: si ya aparece afiliado, la afiliación la hizo el socio
  v_by_partner := p.affiliation_status in ('pendiente_socio', 'requiere_grupo', 'solicitada');
  if p_status = 'afiliado' and not v_by_partner
     and not coalesce((public.setting('agent_params') -> 'cazador' ->> 'afiliacion_1_clic')::boolean, false) then
    raise exception 'La afiliación de 1 clic está desactivada en Parámetros: márcalo pendiente_socio';
  end if;

  update public.products
  set affiliation_status = p_status,
      affiliate_link = coalesce(p_link, affiliate_link),
      affiliation_note = p_note
  where id = p_product_id;

  if p_status = 'afiliado' then
    insert into public.decisions (who_label, decision, reason, product_ids, is_demo)
    values ('agente:cazador',
            case when v_by_partner
                 then 'Afiliación hecha por un socio, comprobada por Hugo: ' || p_product_id || ' · ' || p.name
                 else 'Afiliación de 1 clic a ' || p_product_id || ' · ' || p.name end,
            p_note, array[p_product_id], r.is_demo);
  end if;
end;
$$;
