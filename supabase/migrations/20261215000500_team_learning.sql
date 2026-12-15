-- =============================================================================
-- 1900 · Un equipo que aprende: CPA con memoria y retroalimentación entre agentes
-- 1. El CPA realista deja de ser un número fijo: se aprende por mercado y modelo
--    de venta. Fuentes, por confianza: campañas reales (Max) > estimación de un
--    socio > supuesto inicial (solo Latinoamérica). Un mercado sin datos queda
--    bloqueado hasta su primer micro-test. Cada dato nuevo recalcula los productos.
-- 2. Cualquier agente envía retroalimentación a otro (Iris → Hugo, Max → Hugo…).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Mercado de cada producto
alter table public.products
  add column market text not null default 'latam' check (market ~ '^[a-z][a-z0-9_]{1,30}$');

-- ---------------------------------------------------------------------------
-- Memoria del CPA
create table public.cpa_benchmarks (
  id           uuid primary key default gen_random_uuid(),
  market       text not null check (market ~ '^[a-z][a-z0-9_]{1,30}$'),
  sale_model   public.sale_model not null,
  product_id   text references public.products (id),
  cpa_usd      numeric not null check (cpa_usd > 0),
  sales        int check (sales is null or sales >= 0),
  spend_usd    numeric check (spend_usd is null or spend_usd >= 0),
  source       text not null check (source in ('campana', 'estimado_socio')),
  period_start date,
  period_end   date,
  note         text,
  created_by   text,
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index on public.cpa_benchmarks (market, sale_model, created_at desc);

alter table public.cpa_benchmarks enable row level security;
create policy "miembros leen" on public.cpa_benchmarks for select to authenticated using (public.is_member());
create policy "socios estiman" on public.cpa_benchmarks for insert to authenticated
  with check (public.is_socio() and source = 'estimado_socio');
grant select, insert on public.cpa_benchmarks to authenticated;
grant select, insert, update, delete on public.cpa_benchmarks to service_role;
create trigger audit_cpa_benchmarks after insert on public.cpa_benchmarks
  for each row execute function public.audit_row();

create or replace function public.stamp_cpa_benchmark() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select actor_label into new.created_by from public.current_actor();
  return new;
end;
$$;
create trigger cpa_benchmarks_stamp before insert on public.cpa_benchmarks
  for each row execute function public.stamp_cpa_benchmark();

-- CPA realista vigente para un mercado y modelo de venta
create or replace function public.effective_realistic_cpa(p_market text, p_model public.sale_model)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_real numeric; v_n int; v_sales int;
  v_est numeric;
  v_default numeric;
begin
  if p_model is null then return jsonb_build_object('value', null, 'source', 'sin_modelo'); end if;
  -- 1. Campañas reales de los últimos 180 días, ponderadas por ventas
  select sum(cpa_usd * greatest(coalesce(sales, 1), 1)) / nullif(sum(greatest(coalesce(sales, 1), 1)), 0),
         count(*), coalesce(sum(sales), 0)
    into v_real, v_n, v_sales
  from public.cpa_benchmarks
  where market = p_market and sale_model = p_model and source = 'campana' and not is_demo
    and created_at > now() - interval '180 days';
  if v_n > 0 then
    return jsonb_build_object('value', round(v_real, 2), 'source', 'campanas', 'measurements', v_n, 'sales', v_sales);
  end if;
  -- 2. La estimación más reciente de un socio
  select cpa_usd into v_est from public.cpa_benchmarks
  where market = p_market and sale_model = p_model and source = 'estimado_socio' and not is_demo
  order by created_at desc limit 1;
  if v_est is not null then
    return jsonb_build_object('value', v_est, 'source', 'estimado_socio');
  end if;
  -- 3. Supuesto inicial, solo para Latinoamérica
  if p_market = 'latam' then
    v_default := (public.setting('economics') -> 'realistic_cpa_usd' ->> p_model::text)::numeric;
    return jsonb_build_object('value', v_default, 'source', 'supuesto_inicial');
  end if;
  return jsonb_build_object('value', null, 'source', 'sin_datos',
    'reason', 'Sin CPA medido para el mercado ' || p_market || ': se desbloquea con el primer micro-test o una estimación de un socio');
end;
$$;
grant execute on function public.effective_realistic_cpa(text, public.sale_model) to authenticated, service_role;

-- Tabla del panel: el CPA vigente de cada mercado y modelo con datos o en uso
create or replace function public.cpa_memory() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('market', m.market, 'sale_model', m.sale_model)
                            || public.effective_realistic_cpa(m.market, m.sale_model)
                            order by m.market, m.sale_model), '[]')
  from (
    select distinct market, sale_model from public.cpa_benchmarks where not is_demo
    union
    select distinct market, sale_model from public.products where sale_model is not null and status <> 'descartado'
    union
    select 'latam', unnest(enum_range(null::public.sale_model))
  ) m;
$$;
grant execute on function public.cpa_memory() to authenticated, service_role;

-- La economía usa el CPA vigente del mercado del producto
create or replace function public.recompute_product_economics() returns trigger
language plpgsql set search_path = '' as $$
declare
  e jsonb := new.economics;
  s jsonb := public.setting('economics');
  fee jsonb := s -> 'platform_fees' -> coalesce(new.platform, '');
  cpa jsonb := public.effective_realistic_cpa(new.market, new.sale_model);
  v_price numeric;
  v_pct numeric;
  v_refund numeric;
  v_upsells numeric := 0;
  v_per_sale numeric;
  v_withdrawal numeric;
begin
  perform public.validate_economics(e);
  -- CPA realista del mercado: el aprendido sustituye al supuesto (null = mercado sin datos)
  if new.sale_model is not null then
    s := s || jsonb_build_object('realistic_cpa_usd',
           coalesce(s -> 'realistic_cpa_usd', '{}') || jsonb_build_object(new.sale_model::text, cpa -> 'value'));
  end if;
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
  v_withdrawal := coalesce((fee ->> 'withdrawal_usd')::numeric, (s ->> 'withdrawal_cost_per_sale_usd')::numeric, 0);

  if e -> 'commission_per_sale' ->> 'tag' = 'C' then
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
  new.economics_calc := new.economics_calc || jsonb_build_object('market', new.market, 'realistic_cpa_source', cpa ->> 'source')
    || case when cpa ? 'reason' then jsonb_build_object('realistic_cpa_reason', cpa ->> 'reason') else '{}' end;
  return new;
exception when invalid_text_representation then
  raise exception 'economics: price.value, refund_rate.value, commission_per_sale.value y commission_pct deben ser números';
end;
$$;
drop trigger if exists products_economics on public.products;
create trigger products_economics before insert or update of economics, sale_model, market on public.products
  for each row execute function public.recompute_product_economics();

-- Cada dato nuevo de CPA recalcula los productos activos de ese mercado y modelo
create or replace function public.recalc_after_cpa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.products set economics = economics
  where market = new.market and sale_model = new.sale_model and status <> 'descartado';
  return null;
end;
$$;
create trigger cpa_benchmarks_recalc after insert on public.cpa_benchmarks
  for each row execute function public.recalc_after_cpa();

-- Max registra el CPA real de una campaña
create or replace function public.agent_record_cpa(
  p_run_id uuid, p_product_id text, p_cpa_usd numeric, p_sales int, p_spend_usd numeric,
  p_period_start date default null, p_period_end date default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id);
  p public.products;
  v_id uuid;
begin
  select * into p from public.products where id = p_product_id;
  if not found then raise exception 'Producto % inexistente', p_product_id; end if;
  if p.sale_model is null then raise exception 'El producto % no tiene modelo de venta', p_product_id; end if;
  insert into public.cpa_benchmarks (market, sale_model, product_id, cpa_usd, sales, spend_usd, source,
                                     period_start, period_end, note, is_demo)
  values (p.market, p.sale_model, p_product_id, p_cpa_usd, p_sales, p_spend_usd, 'campana',
          p_period_start, p_period_end, p_note, r.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agent_record_cpa(uuid, text, numeric, int, numeric, date, date, text) from public, anon, authenticated;
grant execute on function public.agent_record_cpa(uuid, text, numeric, int, numeric, date, date, text) to service_role;

-- Hugo fija el mercado de un producto (latam, us, br…)
create or replace function public.agent_set_product_market(p_run_id uuid, p_product_id text, p_market text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._agent_enter(p_run_id, 'cazador');
  update public.products set market = lower(p_market) where id = p_product_id and status <> 'descartado';
  if not found then raise exception 'Producto % inexistente o descartado', p_product_id; end if;
end;
$$;
revoke all on function public.agent_set_product_market(uuid, text, text) from public, anon, authenticated;
grant execute on function public.agent_set_product_market(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Retroalimentación entre agentes (en la base de conocimiento del destinatario)
alter table public.agent_knowledge drop constraint if exists agent_knowledge_kind_check;
alter table public.agent_knowledge add constraint agent_knowledge_kind_check
  check (kind in ('referente', 'plantilla', 'aprendizaje', 'feedback'));
alter table public.agent_knowledge
  add column from_agent text,
  add column product_id text references public.products (id),
  add column reply_to uuid references public.agent_knowledge (id);

create or replace function public.agent_feedback(
  p_run_id uuid, p_to_agent text, p_message text, p_product_id text default null, p_evidence text default null,
  p_reply_to uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_from text;
  v_id uuid;
begin
  perform public._agent_enter(p_run_id);
  v_from := replace(current_setting('app.actor', true), 'agente:', '');
  if coalesce(trim(p_message), '') = '' then raise exception 'La retroalimentación necesita un mensaje'; end if;
  if not exists (select 1 from public.agents where key = p_to_agent) then
    raise exception 'Agente destinatario % inexistente', p_to_agent;
  end if;
  insert into public.agent_knowledge (agent, kind, title, notes, evidence, source, from_agent, product_id, reply_to)
  values (p_to_agent, 'feedback', left(p_message, 140), p_message, p_evidence, 'agente', v_from, p_product_id, p_reply_to)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.agent_feedback(uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.agent_feedback(uuid, text, text, text, text, uuid) to service_role;

create or replace function public.agent_knowledge_for(p_agent text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'reply_to', k.reply_to, 'kind', k.kind, 'title', k.title, 'url', k.url, 'notes', k.notes,
           'evidence', k.evidence, 'tags', k.tags, 'from_agent', k.from_agent, 'product_id', k.product_id,
           'at', k.created_at) order by k.created_at desc), '[]')
  from (select * from public.agent_knowledge where agent = p_agent and active order by created_at desc limit 60) k;
$$;

-- La memoria de Hugo suma la retroalimentación del equipo y el CPA por mercado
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
    'team_feedback', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reply_to', reply_to, 'from', coalesce(from_agent, 'socio'), 'product_id', product_id,
                                'message', notes, 'evidence', evidence, 'at', created_at) order by created_at desc)
                               from (select * from public.agent_knowledge where agent = 'cazador' and kind = 'feedback'
                                     and active order by created_at desc limit 30) k), '[]'),
    'cpa_by_market', public.cpa_memory()
  );
end;
$$;

-- Los socios también escriben en el chat del equipo (mensaje a un agente)
create or replace function public.stamp_knowledge() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.source := 'socio';
    new.from_agent := null;
  end if;
  return new;
end;
$$;
