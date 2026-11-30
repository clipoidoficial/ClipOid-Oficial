-- =============================================================================
-- 1300 · Plataformas de búsqueda de Hugo y economía por plataforma
-- Hugo busca en todas las plataformas que le asignen los socios y compara los
-- productos en una sola tabla: gana el mejor, venga de donde venga.
-- Cada plataforma cobra distinto: sin tarifas verificadas o sin la comisión
-- por venta comprobada [C], la economía no se calcula (nunca se inventa).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Herramientas → también plataformas
alter table public.tools
  add column category text not null default 'herramienta' check (category in ('herramienta', 'plataforma')),
  add column url      text check (url is null or url ~* '^https://'),
  add column market   text;

-- Cualquier plataforma (no solo hotmart / whop / otra)
alter table public.products drop constraint if exists products_platform_check;
alter table public.products add constraint products_platform_check
  check (platform is null or platform ~ '^[a-z][a-z0-9_]{1,40}$');

-- ---------------------------------------------------------------------------
-- Economía: comisión por venta comprobada y tarifas por plataforma
create or replace function public.economics_fields() returns text[]
language sql immutable as $$
  select array[
    'price', 'gross_commission', 'net_commission', 'break_even', 'target_cpa',
    'refund_rate', 'guarantee', 'payout_terms', 'upsells', 'traffic_restrictions',
    'commission_per_sale'
  ];
$$;

create or replace function public.recompute_product_economics() returns trigger
language plpgsql set search_path = '' as $$
declare
  e jsonb := new.economics;
  s jsonb := public.setting('economics');
  fee jsonb := s -> 'platform_fees' -> coalesce(new.platform, '');
  v_price numeric;
  v_pct numeric;
  v_refund numeric;
  v_upsells numeric := 0;
  v_per_sale numeric;
  v_withdrawal numeric;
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
  -- Coste de retiro: el de la plataforma si se conoce; si no, el supuesto prudente general
  v_withdrawal := coalesce((fee ->> 'withdrawal_usd')::numeric, (s ->> 'withdrawal_cost_per_sale_usd')::numeric, 0);

  if e -> 'commission_per_sale' ->> 'tag' = 'C' then
    -- Lo que el panel de afiliado dice que se gana por venta (ya descontada la plataforma)
    v_per_sale := nullif(e -> 'commission_per_sale' ->> 'value', '')::numeric;
    new.economics_calc := public.compute_economics(v_per_sale, 1, v_refund, v_upsells, new.sale_model,
      s || jsonb_build_object('hotmart_fee_pct', 0, 'hotmart_fixed_fee_usd', 0,
                              'withdrawal_cost_per_sale_usd', v_withdrawal))
      || jsonb_build_object('method', 'comision_por_venta');
  elsif fee is not null and fee ? 'pct' then
    new.economics_calc := public.compute_economics(v_price, v_pct, v_refund, v_upsells, new.sale_model,
      s || jsonb_build_object('hotmart_fee_pct', (fee ->> 'pct')::numeric,
                              'hotmart_fixed_fee_usd', coalesce((fee ->> 'fixed_usd')::numeric, 0),
                              'withdrawal_cost_per_sale_usd', v_withdrawal))
      || jsonb_build_object('method', 'tarifas_plataforma');
  else
    new.economics_calc := jsonb_build_object('computable', false, 'reason',
      'Tarifas de ' || coalesce(new.platform, 'la plataforma') || ' sin verificar: falta la comisión por venta comprobada [C] '
      || 'del panel de afiliado o registrar sus tarifas en Ajustes');
  end if;
  return new;
exception when invalid_text_representation then
  raise exception 'economics: price.value, refund_rate.value, commission_per_sale.value y commission_pct deben ser números';
end;
$$;

-- Tarifas comprobadas de Hotmart (las que ya se usaban); las demás se añaden al verificarlas
update public.settings
set value = value || jsonb_build_object('platform_fees', jsonb_build_object('hotmart', jsonb_build_object(
  'pct', coalesce((value ->> 'hotmart_fee_pct')::numeric, 0.099),
  'fixed_usd', coalesce((value ->> 'hotmart_fixed_fee_usd')::numeric, 0.50),
  'withdrawal_usd', coalesce((value ->> 'withdrawal_cost_per_sale_usd')::numeric, 0.30),
  'source', '[C] help.hotmart.com/es/article/208298448 · verificado con el panel')))
where key = 'economics' and not value ? 'platform_fees';

-- ---------------------------------------------------------------------------
-- Plataformas que Hugo tiene asignadas (para el contexto de su ronda)
create or replace function public.agent_platforms(p_run_id uuid, p_agent text default 'cazador') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fees jsonb := public.setting('economics') -> 'platform_fees';
begin
  perform public._agent_enter(p_run_id);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', t.key, 'name', t.name, 'url', t.url, 'market', t.market, 'purpose', t.purpose,
      'session', t.status = 'conectada',
      'fees_verified', fees ? t.key,
      'required', at.required) order by at.required desc, t.name)
    from public.agent_tools at join public.tools t on t.key = at.tool
    where at.agent = p_agent and t.category = 'plataforma'), '[]');
end;
$$;
revoke all on function public.agent_platforms(uuid, text) from public, anon, authenticated;
grant execute on function public.agent_platforms(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Catálogo de plataformas
update public.tools set category = 'plataforma', url = 'https://hotmart.com', market = 'LatAm · español y portugués'
where key = 'hotmart';
update public.tools set category = 'plataforma', url = 'https://whop.com', market = 'Global · inglés'
where key = 'whop';
update public.tools set category = 'plataforma', url = 'https://www.clickbank.com', market = 'EE. UU. · inglés',
  purpose = 'Catálogo grande de productos digitales en inglés.'
where key = 'clickbank';

insert into public.tools (key, name, purpose, kind, how_to, account_hint, status, category, url, market) values
('digistore24', 'Digistore24', 'Infoproductos y software; parte del catálogo en español.', 'sesion',
 E'1. Crea la cuenta de afiliado en digistore24.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://www.digistore24.com', 'Europa y global'),
('partnerstack', 'PartnerStack', 'Programas de afiliados de software (SaaS) con comisión recurrente.', 'sesion',
 E'1. Crea la cuenta de partner en partnerstack.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://partnerstack.com', 'Global · software'),
('impact', 'Impact.com', 'Programas de afiliados de marcas y software.', 'sesion',
 E'1. Crea la cuenta de partner en impact.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://impact.com', 'Global'),
('programas_saas', 'Programas propios de software', 'Programas de afiliados que publica cada software en su web (página «Afiliados» o «Partners»).', 'publica',
 'Son páginas públicas de cada empresa. Para afiliarse a uno, decide un socio.', null, 'conectada', 'plataforma', null, 'Global · software'),
('kiwify', 'Kiwify', 'Infoproductos del mercado brasileño.', 'sesion',
 E'1. Crea la cuenta en kiwify.com.br con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://kiwify.com.br', 'Brasil · portugués'),
('eduzz', 'Eduzz', 'Infoproductos del mercado brasileño.', 'sesion',
 E'1. Crea la cuenta en eduzz.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://www.eduzz.com', 'Brasil · portugués'),
('monetizze', 'Monetizze', 'Infoproductos del mercado brasileño.', 'sesion',
 E'1. Crea la cuenta en monetizze.com.br con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
 'clipoid.oficial@gmail.com', 'falta', 'plataforma', 'https://www.monetizze.com.br', 'Brasil · portugués');

-- Hugo arranca con Hotmart y Whop como obligatorias; las demás opcionales (se activan al conectarlas)
update public.agent_tools set required = true where agent = 'cazador' and tool = 'whop';
insert into public.agent_tools (agent, tool, required) values
('cazador', 'digistore24', false), ('cazador', 'partnerstack', false), ('cazador', 'programas_saas', false)
on conflict do nothing;
