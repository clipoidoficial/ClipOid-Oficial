-- =============================================================================
-- 0300 · Economía del producto
-- Los parámetros viven en settings.economics; aquí solo está el método.
-- Espejo exacto en packages/economics (TypeScript), probado contra los mismos casos.
-- =============================================================================

-- Los 10 campos de la ECONOMÍA DEL PRODUCTO (orden del Cazador)
create or replace function public.economics_fields() returns text[]
language sql immutable as $$
  select array[
    'price', 'gross_commission', 'net_commission', 'break_even', 'target_cpa',
    'refund_rate', 'guarantee', 'payout_terms', 'upsells', 'traffic_restrictions'
  ];
$$;

-- Valida la estructura: cada campo presente lleva etiqueta C | E | NO_DISPONIBLE,
-- y C/E llevan fuente. No exige que estén los 10 (faltar = NO DISPONIBLE).
create or replace function public.validate_economics(p jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare
  k text;
  f jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'economics debe ser un objeto';
  end if;
  for k, f in select * from jsonb_each(p) loop
    if k = any (public.economics_fields()) then
      if jsonb_typeof(f) <> 'object' or not (f ? 'tag') then
        raise exception 'economics.%: falta la etiqueta (C, E o NO_DISPONIBLE)', k;
      end if;
      if f ->> 'tag' not in ('C', 'E', 'NO_DISPONIBLE') then
        raise exception 'economics.%: etiqueta no válida %', k, f ->> 'tag';
      end if;
      if f ->> 'tag' in ('C', 'E') and coalesce(f ->> 'source', '') = '' then
        raise exception 'economics.%: un dato [%] necesita fuente', k, f ->> 'tag';
      end if;
    elsif k not in ('commission_pct', 'notes') then
      raise exception 'economics: campo desconocido %', k;
    end if;
  end loop;
end;
$$;

-- Cálculo central. Devuelve null en lo que no se puede calcular (nunca inventa).
create or replace function public.compute_economics(
  p_price numeric,
  p_commission_pct numeric,          -- 0..1
  p_refund_rate numeric default null, -- 0..1; null → reembolso prudente de settings
  p_upsells_usd numeric default 0,    -- solo upsells [C]
  p_sale_model public.sale_model default null,
  p_settings jsonb default null
) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  s jsonb := coalesce(p_settings, public.setting('economics'));
  v_fee_pct numeric := (s ->> 'hotmart_fee_pct')::numeric;
  v_fee_fixed numeric := (s ->> 'hotmart_fixed_fee_usd')::numeric;
  v_withdrawal numeric := coalesce((s ->> 'withdrawal_cost_per_sale_usd')::numeric, 0);
  v_ratio numeric := (s ->> 'target_cpa_ratio')::numeric;
  v_refund numeric := coalesce(p_refund_rate, (s ->> 'default_refund_rate')::numeric);
  v_gross numeric; v_net numeric; v_be numeric; v_target numeric; v_realistic numeric;
begin
  if p_price is null or p_commission_pct is null then
    return jsonb_build_object('computable', false, 'reason', 'Falta precio real o % de comisión');
  end if;
  v_gross := p_commission_pct * (p_price * (1 - v_fee_pct) - v_fee_fixed);
  v_net := v_gross - v_withdrawal;
  v_be := v_net * (1 - v_refund) + coalesce(p_upsells_usd, 0);
  v_target := v_be * v_ratio;
  if p_sale_model is not null then
    v_realistic := (s -> 'realistic_cpa_usd' ->> p_sale_model::text)::numeric;
  end if;
  return jsonb_build_object(
    'computable', true,
    'gross_commission', round(v_gross, 2),
    'net_commission', round(v_net, 2),
    'refund_rate_used', v_refund,
    'refund_is_default', p_refund_rate is null,
    'break_even', round(v_be, 2),
    'target_cpa', round(v_target, 2),
    'realistic_cpa', v_realistic,
    'margin_usd', case when v_realistic is not null then round(v_target - v_realistic, 2) end,
    'passes_economics', case when v_realistic is not null then v_target >= v_realistic end
  );
end;
$$;

-- Puerta completa: economía + campos que deben estar comprobados [C]
create or replace function public.product_gate(p_product_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.products;
  v_required text[];
  v_missing text[] := '{}';
  k text;
begin
  select * into p from public.products where id = p_product_id;
  if not found then raise exception 'Producto % no existe', p_product_id; end if;
  select array(select jsonb_array_elements_text(public.setting('gate') -> 'required_confirmed_fields'))
    into v_required;
  foreach k in array coalesce(v_required, '{}') loop
    if coalesce(p.economics -> k ->> 'tag', 'NO_DISPONIBLE') <> 'C' then
      v_missing := v_missing || k;
    end if;
  end loop;
  return jsonb_build_object(
    'economics', p.economics_calc,
    'missing_confirmed', to_jsonb(v_missing),
    'passes', coalesce((p.economics_calc ->> 'passes_economics')::boolean, false)
              and cardinality(v_missing) = 0
  );
end;
$$;

-- Recalcula economics_calc a partir de los datos etiquetados del producto
create or replace function public.recompute_product_economics() returns trigger
language plpgsql set search_path = '' as $$
declare
  e jsonb := new.economics;
  v_price numeric;
  v_pct numeric;
  v_refund numeric;
  v_upsells numeric := 0;
begin
  perform public.validate_economics(e);
  if e -> 'price' ->> 'tag' in ('C', 'E') then
    v_price := nullif(e -> 'price' ->> 'value', '')::numeric;
  end if;
  v_pct := nullif(e ->> 'commission_pct', '')::numeric;
  if e -> 'refund_rate' ->> 'tag' in ('C', 'E') then
    v_refund := nullif(e -> 'refund_rate' ->> 'value', '')::numeric;
  end if;
  if e -> 'upsells' ->> 'tag' = 'C' and jsonb_typeof(e -> 'upsells' -> 'value_usd') = 'number' then
    v_upsells := (e -> 'upsells' ->> 'value_usd')::numeric;
  end if;
  new.economics_calc := public.compute_economics(v_price, v_pct, v_refund, v_upsells, new.sale_model);
  return new;
exception when invalid_text_representation then
  raise exception 'economics: price.value, refund_rate.value y commission_pct deben ser números';
end;
$$;
create trigger products_economics before insert or update of economics, sale_model on public.products
  for each row execute function public.recompute_product_economics();
