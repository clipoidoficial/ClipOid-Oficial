-- =============================================================================
-- 1700 · Afiliación a productos
-- Cada producto tiene un estado de afiliación visible en el panel. Hugo puede
-- afiliarse él mismo SOLO con 1 clic (aprobación inmediata, sin formularios,
-- grupos ni datos personales) si el parámetro «afiliacion_1_clic» está activo.
-- Todo lo demás queda «pendiente de un socio». Cada afiliación queda en Decisiones.
-- =============================================================================

alter table public.products
  add column affiliation_status text not null default 'sin_afiliar'
    check (affiliation_status in ('sin_afiliar', 'pendiente_socio', 'solicitada', 'afiliado', 'rechazada', 'no_requiere')),
  add column affiliate_link   text check (affiliate_link is null or affiliate_link ~* '^https?://'),
  add column affiliated_at    timestamptz,
  add column affiliation_note text;

create or replace function public.stamp_affiliation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.affiliation_status = 'afiliado' and old.affiliation_status is distinct from 'afiliado' then
    new.affiliated_at := coalesce(new.affiliated_at, now());
  end if;
  return new;
end;
$$;
create trigger products_affiliation_stamp before update of affiliation_status on public.products
  for each row execute function public.stamp_affiliation();

-- Hugo informa la afiliación de un producto
create or replace function public.agent_set_affiliation(
  p_run_id uuid, p_product_id text, p_status text, p_link text default null, p_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  p public.products;
begin
  if p_status not in ('afiliado', 'pendiente_socio', 'no_requiere') then
    raise exception 'Un agente solo marca afiliado (1 clic), pendiente_socio o no_requiere';
  end if;
  if p_status = 'afiliado'
     and not coalesce((public.setting('agent_params') -> 'cazador' ->> 'afiliacion_1_clic')::boolean, false) then
    raise exception 'La afiliación de 1 clic está desactivada en Parámetros: márcalo pendiente_socio';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Explica en la nota qué viste (por ejemplo: «aprobación inmediata, 1 clic, sin formulario»)';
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
revoke all on function public.agent_set_affiliation(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.agent_set_affiliation(uuid, text, text, text, text) to service_role;

-- Activada por decisión de los socios (2026-12-15); se apaga en Parámetros
update public.settings
set value = jsonb_set(value, '{cazador,afiliacion_1_clic}', 'true'::jsonb)
where key = 'agent_params' and value ? 'cazador' and not (value -> 'cazador' ? 'afiliacion_1_clic');

-- Estado inicial: lo que hoy espera una afiliación queda «pendiente de un socio»
update public.products
set affiliation_status = 'pendiente_socio'
where status <> 'descartado' and next_step ilike '%afiliar%';
