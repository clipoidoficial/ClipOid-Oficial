-- =============================================================================
-- CPA por validar: un CPA estimado no descarta productos
-- Somos media buyers: el CPA real de un nicho solo se conoce pautando. Mientras el
-- CPA realista de un mercado sea una estimación (de un socio o el supuesto inicial),
-- la puerta no le aplica además el colchón de seguridad (target_cpa_ratio): basta
-- con que el break-even supere ese CPA estimado. El producto pasa a Iris marcado
-- «CPA por validar»; Iris lo contrasta con la publicidad real del nicho y el
-- micro-test de Max mide el CPA real, que desde entonces manda.
-- Con CPA medido en campañas, la regla estricta de siempre.
-- =============================================================================
create or replace function public.product_gate(p_product_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.products;
  v_required text[];
  v_missing text[] := '{}';
  k text;
  c jsonb;
  v_strict boolean;
  v_estimate boolean;
  v_por_validar boolean;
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
  c := coalesce(p.economics_calc, '{}'::jsonb);
  v_strict := coalesce((c ->> 'passes_economics')::boolean, false);
  v_estimate := coalesce(c ->> 'realistic_cpa_source', '') in ('estimado_socio', 'supuesto_inicial');
  v_por_validar := not v_strict and v_estimate
    and (c ->> 'break_even')::numeric is not null and (c ->> 'realistic_cpa')::numeric is not null
    and (c ->> 'break_even')::numeric >= (c ->> 'realistic_cpa')::numeric;
  return jsonb_build_object(
    'economics', p.economics_calc,
    'missing_confirmed', to_jsonb(v_missing),
    'cpa_por_validar', v_por_validar or (v_strict and v_estimate),
    'passes', (v_strict or v_por_validar) and cardinality(v_missing) = 0
  );
end;
$$;
