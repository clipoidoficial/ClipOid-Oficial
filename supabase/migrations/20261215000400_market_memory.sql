-- =============================================================================
-- 1800 · Memoria del mercado y opinión de los socios
-- Hugo recuerda cada producto que revisa (no solo los candidatos) y guarda sus
-- señales en cada ronda: así detecta lo que sube, no repite lo ya descartado y
-- vigila el mercado en vez de empezar de cero. Los socios dan su opinión
-- (me gusta / no me convence) sobre cada producto y Hugo la lee antes de trabajar.
-- =============================================================================

create table public.market_watch (
  id             uuid primary key default gen_random_uuid(),
  platform       text not null check (platform ~ '^[a-z][a-z0-9_]{1,40}$'),
  external_id    text not null,                       -- id del producto en la plataforma
  name           text not null,
  url            text check (url is null or url ~* '^https?://'),
  niche          text,
  language       text,
  status         text not null default 'vigilando'
                 check (status in ('vigilando', 'candidato', 'registrado', 'descartado')),
  discard_reason text,
  product_id     text references public.products (id),
  last_signals   jsonb not null default '{}',
  first_seen     timestamptz not null default now(),
  last_seen      timestamptz not null default now(),
  times_seen     int not null default 1,
  is_demo        boolean not null default false,
  unique (platform, external_id)
);
create index on public.market_watch (last_seen desc);

create table public.market_snapshots (
  id        bigint generated always as identity primary key,
  watch_id  uuid not null references public.market_watch (id) on delete cascade,
  run_id    uuid references public.agent_runs (id),
  seen_at   timestamptz not null default now(),
  signals   jsonb not null   -- temperature, gravity, rating, reviews, price_usd, profit_per_sale_usd…
);
create index on public.market_snapshots (watch_id, seen_at desc);

create table public.product_feedback (
  id          uuid primary key default gen_random_uuid(),
  product_id  text not null references public.products (id),
  vote        text not null check (vote in ('up', 'down')),
  reason      text,
  created_by  uuid references public.profiles (user_id),
  created_at  timestamptz not null default now()
);
create index on public.product_feedback (product_id, created_at desc);

alter table public.market_watch enable row level security;
alter table public.market_snapshots enable row level security;
alter table public.product_feedback enable row level security;
create policy "miembros leen" on public.market_watch for select to authenticated using (public.is_member());
create policy "miembros leen" on public.market_snapshots for select to authenticated using (public.is_member());
create policy "miembros leen" on public.product_feedback for select to authenticated using (public.is_member());
create policy "socios opinan" on public.product_feedback for insert to authenticated with check (public.is_socio());
grant select on public.market_watch, public.market_snapshots to authenticated;
grant select, insert on public.product_feedback to authenticated;
grant select, insert, update, delete on public.market_watch, public.market_snapshots, public.product_feedback to service_role;

create or replace function public.stamp_feedback() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;
create trigger product_feedback_stamp before insert on public.product_feedback
  for each row execute function public.stamp_feedback();
create trigger audit_product_feedback after insert on public.product_feedback
  for each row execute function public.audit_row();

-- Señal principal de demanda de cada plataforma (para la tendencia)
create or replace function public.main_signal(p_platform text, p_signals jsonb) returns numeric
language sql immutable as $$
  select nullif(case p_platform
    when 'hotmart' then p_signals ->> 'temperature'
    when 'clickbank' then p_signals ->> 'gravity'
    else coalesce(p_signals ->> 'reviews', p_signals ->> 'rating') end, '')::numeric;
$$;

-- Hugo guarda lo que revisó (en lote): [{platform, external_id, name, url, niche, language, signals, status, discard_reason, product_id}]
create or replace function public.agent_watch(p_run_id uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.agent_runs := public._agent_enter(p_run_id, 'cazador');
  it jsonb;
  w public.market_watch;
  n int := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then raise exception 'p_items debe ser una lista'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if coalesce(it ->> 'platform', '') = '' or coalesce(it ->> 'external_id', '') = '' or coalesce(it ->> 'name', '') = '' then
      raise exception 'Cada producto necesita platform, external_id y name';
    end if;
    insert into public.market_watch (platform, external_id, name, url, niche, language, status, discard_reason,
                                     product_id, last_signals, is_demo)
    values (it ->> 'platform', it ->> 'external_id', it ->> 'name', it ->> 'url', it ->> 'niche', it ->> 'language',
            coalesce(it ->> 'status', 'vigilando'), it ->> 'discard_reason', it ->> 'product_id',
            coalesce(it -> 'signals', '{}'), r.is_demo)
    on conflict (platform, external_id) do update set
      name = excluded.name,
      url = coalesce(excluded.url, public.market_watch.url),
      niche = coalesce(excluded.niche, public.market_watch.niche),
      language = coalesce(excluded.language, public.market_watch.language),
      status = coalesce(it ->> 'status', public.market_watch.status),
      discard_reason = coalesce(excluded.discard_reason, public.market_watch.discard_reason),
      product_id = coalesce(excluded.product_id, public.market_watch.product_id),
      last_signals = public.market_watch.last_signals || excluded.last_signals,
      last_seen = now(),
      times_seen = public.market_watch.times_seen + 1
    returning * into w;
    insert into public.market_snapshots (watch_id, run_id, signals) values (w.id, p_run_id, coalesce(it -> 'signals', '{}'));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.agent_watch(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.agent_watch(uuid, jsonb) to service_role;

-- Radar: cada producto vigilado con su señal actual, la anterior y la tendencia
create or replace view public.market_radar with (security_invoker = true) as
select w.*,
       public.main_signal(w.platform, w.last_signals) as signal_now,
       prev.signal_prev,
       prev.prev_seen_at,
       case when prev.signal_prev is null or prev.signal_prev = 0 then null
            else round((public.main_signal(w.platform, w.last_signals) - prev.signal_prev) / prev.signal_prev * 100, 1)
       end as trend_pct
from public.market_watch w
left join lateral (
  select public.main_signal(w.platform, s.signals) as signal_prev, s.seen_at as prev_seen_at
  from public.market_snapshots s
  where s.watch_id = w.id and s.seen_at < w.last_seen - interval '1 hour'
  order by s.seen_at desc limit 1
) prev on true;
grant select on public.market_radar to authenticated, service_role;

-- Lo que Hugo lee al empezar: lo que sube, lo descartado hace poco y la opinión de los socios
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
                                  join public.products p on p.id = f.product_id), '[]')
  );
end;
$$;
revoke all on function public.agent_market_memory(uuid) from public, anon, authenticated;
grant execute on function public.agent_market_memory(uuid) to service_role;

alter publication supabase_realtime add table public.market_watch, public.product_feedback;
