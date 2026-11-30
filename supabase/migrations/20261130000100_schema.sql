-- =============================================================================
-- 0100 · Esquema base del Módulo de Agentes
-- Código, tablas y columnas en inglés; valores de negocio en español.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('socio', 'observador');

create type public.agent_name as enum (
  'cazador', 'inteligencia_ads', 'landing', 'creativos', 'pauta_meta'
);

-- 'fallida' y 'cancelada' amplían la máquina pedida: hacen falta para el
-- límite de reintentos y para productos descartados con tareas abiertas.
create type public.work_status as enum (
  'pendiente', 'lista', 'en_curso', 'esperando_aprobacion',
  'aprobada', 'rechazada', 'fallida', 'cancelada'
);

create type public.product_status as enum (
  'nuevo', 'en_investigacion', 'pendiente_informacion',
  'aprobado_analisis_publicitario', 'en_pruebas', 'rentable_validado', 'descartado'
);

create type public.deliverable_type as enum (
  'brief', 'mapa_nicho', 'landing', 'creativo', 'spec_campana', 'reporte', 'informe_ronda'
);

create type public.approval_decision as enum ('aprobada', 'rechazada');
create type public.approval_channel as enum ('panel', 'telegram');
create type public.campaign_status as enum ('borrador', 'creada_en_pausa', 'activa', 'pausada');
create type public.run_status as enum ('en_curso', 'completada', 'fallida');
create type public.actor_type as enum ('socio', 'agente', 'sistema');
create type public.sale_model as enum ('directa_ticket_bajo', 'directa_ticket_alto', 'lanzamiento');
create type public.evidence_tag as enum ('C', 'E', 'NO_DISPONIBLE');

-- ---------------------------------------------------------------------------
-- Personas y configuración
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  email            text not null unique,
  full_name        text,
  role             public.user_role not null default 'observador',
  telegram_user_id bigint unique,
  notify_prefs     jsonb not null default '{"email": true, "telegram": true, "daily_digest": true}',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id)
);

-- ---------------------------------------------------------------------------
-- Cazador: rondas y productos
-- ---------------------------------------------------------------------------
create table public.rounds (
  id            text primary key check (id ~ '^R[0-9]+$'),
  number        int not null unique check (number > 0),
  business_line text not null default 'afiliacion',
  round_date    date,
  niche         text,
  thesis        text,
  sources       jsonb not null default '[]',
  limitations   text,
  discarded     jsonb not null default '[]',  -- descartes sin ID propio
  report_url    text,
  summary       text,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint rounds_id_matches_number check (id = 'R' || number::text)
);

create table public.products (
  id               text primary key check (id ~ '^R[0-9]+-[0-9]{2,}$'),
  round_id         text not null references public.rounds (id),
  business_line    text not null default 'afiliacion',
  name             text not null,
  platform         text check (platform in ('hotmart', 'whop', 'otra')),  -- null = no registrado
  producer         text,
  niche            text,
  links            jsonb not null default '[]',
  status           public.product_status not null default 'nuevo',
  sale_model       public.sale_model,
  priority         text check (priority in ('alta', 'media', 'baja')),
  next_step        text,
  next_step_owner  text,
  economics        jsonb not null default '{}',  -- 10 campos con etiqueta, fuente y fecha
  economics_calc   jsonb,                        -- cálculo del sistema (no del agente)
  market_signals   jsonb not null default '{}',  -- temperatura, reseñas…
  scores           jsonb not null default '{}',  -- puntuación por criterio
  discard_reason   text,
  notes            text,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint products_discard_reason check (status <> 'descartado' or discard_reason is not null)
);
create index on public.products (status);
create index on public.products (round_id);

-- ---------------------------------------------------------------------------
-- Trabajo de agentes
-- ---------------------------------------------------------------------------
create table public.agent_runs (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('despachador', 'agente')),
  agent           public.agent_name,
  parent_run_id   uuid references public.agent_runs (id),
  status          public.run_status not null default 'en_curso',
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  tasks_processed int not null default 0,
  summary         jsonb,
  error           text,
  is_demo         boolean not null default false
);
create index on public.agent_runs (started_at desc);

create table public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  product_id         text references public.products (id),
  round_id           text references public.rounds (id),
  parent_task_id     uuid references public.tasks (id),
  business_line      text not null default 'afiliacion',
  agent              public.agent_name not null,
  title              text not null,
  status             public.work_status not null default 'pendiente',
  depends_on         uuid[] not null default '{}',
  priority           int not null default 50 check (priority between 0 and 100),
  extra_instructions text,
  attempt            int not null default 1,
  failures           int not null default 0,
  failure_reason     text,
  claimed_at         timestamptz,
  claimed_by_run     uuid references public.agent_runs (id),
  is_demo            boolean not null default false,
  created_by         uuid references auth.users (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  completed_at       timestamptz
);
create index on public.tasks (status, priority desc);
create index on public.tasks (product_id);
create index on public.tasks using gin (depends_on);

create table public.agent_run_steps (
  id         bigint generated always as identity primary key,
  run_id     uuid not null references public.agent_runs (id),
  task_id    uuid references public.tasks (id),
  step       text not null,
  message    text not null,
  progress   numeric check (progress between 0 and 100),
  created_at timestamptz not null default now()
);
create index on public.agent_run_steps (run_id, created_at);

create table public.deliverables (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid not null references public.tasks (id),
  product_id       text references public.products (id),
  type             public.deliverable_type not null,
  version          int not null,
  title            text,
  content          jsonb not null default '{}',
  content_md       text,
  files            jsonb not null default '[]',
  policy_checklist jsonb,
  status           public.work_status not null default 'esperando_aprobacion'
                   check (status in ('esperando_aprobacion', 'aprobada', 'rechazada', 'cancelada')),
  created_by_run   uuid references public.agent_runs (id),
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  decided_at       timestamptz,
  unique (task_id, version)
);
create index on public.deliverables (status);
create index on public.deliverables (product_id);

create table public.approvals (
  id             uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null references public.deliverables (id),
  decision       public.approval_decision not null,
  comment        text,
  channel        public.approval_channel not null default 'panel',
  approved_by    uuid not null references public.profiles (user_id),
  budget_usd     numeric,  -- copia del presupuesto aprobado (spec_campana)
  created_at     timestamptz not null default now(),
  constraint approvals_reject_needs_comment
    check (decision = 'aprobada' or coalesce(length(trim(comment)), 0) > 0)
);
create index on public.approvals (deliverable_id);

-- ---------------------------------------------------------------------------
-- Meta
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id                  uuid primary key default gen_random_uuid(),
  product_id          text not null references public.products (id),
  deliverable_id      uuid not null references public.deliverables (id),
  name                text not null,
  objective           text,
  status              public.campaign_status not null default 'borrador',
  approved_budget_usd numeric not null check (approved_budget_usd >= 0),
  spec                jsonb not null,
  meta_campaign_id    text unique,
  created_in_meta_at  timestamptz,
  activated_at        timestamptz,
  activated_by        uuid references public.profiles (user_id),
  paused_at           timestamptz,
  paused_by           uuid references public.profiles (user_id),
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.ad_sets (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid not null references public.campaigns (id),
  name             text not null,
  daily_budget_usd numeric check (daily_budget_usd >= 0),
  targeting        jsonb not null default '{}',
  meta_adset_id    text unique,
  status           public.campaign_status not null default 'borrador',
  created_at       timestamptz not null default now()
);

create table public.ads (
  id             uuid primary key default gen_random_uuid(),
  ad_set_id      uuid not null references public.ad_sets (id),
  deliverable_id uuid references public.deliverables (id),
  name           text not null,
  creative       jsonb not null default '{}',
  meta_ad_id     text unique,
  status         public.campaign_status not null default 'borrador',
  created_at     timestamptz not null default now()
);

create table public.metrics (
  id          bigint generated always as identity primary key,
  date        date not null,
  level       text not null check (level in ('campaign', 'ad_set', 'ad')),
  campaign_id uuid not null references public.campaigns (id),
  ad_set_id   uuid references public.ad_sets (id),
  ad_id       uuid references public.ads (id),
  spend_usd   numeric not null default 0,
  impressions bigint not null default 0,
  clicks      bigint not null default 0,
  leads       int not null default 0,
  purchases   int not null default 0,
  revenue_usd numeric not null default 0,
  ctr         numeric generated always as (case when impressions > 0 then clicks::numeric / impressions end) stored,
  cpm_usd     numeric generated always as (case when impressions > 0 then spend_usd * 1000 / impressions end) stored,
  cpl_usd     numeric generated always as (case when leads > 0 then spend_usd / leads end) stored,
  cpa_usd     numeric generated always as (case when purchases > 0 then spend_usd / purchases end) stored,
  synced_at   timestamptz not null default now()
);
create unique index metrics_unique_entity_day
  on public.metrics (date, level, campaign_id, coalesce(ad_set_id, '00000000-0000-0000-0000-000000000000'), coalesce(ad_id, '00000000-0000-0000-0000-000000000000'));

-- ---------------------------------------------------------------------------
-- Conocimiento
-- ---------------------------------------------------------------------------
create table public.learnings (
  id                uuid primary key default gen_random_uuid(),
  learned_on        date not null default current_date,
  topic             text not null,
  learning          text not null,
  evidence          text,
  product_ids       text[] not null default '{}',
  sale_model        public.sale_model,
  assumed_cpa_usd   numeric,
  actual_cpa_usd    numeric,
  source_label      text,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now()
);

create table public.decisions (
  id          uuid primary key default gen_random_uuid(),
  decided_on  date not null default current_date,
  who_label   text not null,
  decision    text not null,
  reason      text,
  product_ids text[] not null default '{}',
  created_by  uuid references auth.users (id),
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Cerebro de los agentes (lo escribe solo la Action de sincronización)
-- ---------------------------------------------------------------------------
create table public.agent_configs (
  agent        text primary key,  -- cazador, …, _protocolo, despachador
  content      text not null,
  content_hash text not null,
  commit_sha   text not null,
  author       text not null,
  synced_at    timestamptz not null default now()
);

create table public.agent_config_history (
  id           bigint generated always as identity primary key,
  agent        text not null,
  content_hash text not null,
  commit_sha   text not null,
  author       text not null,
  synced_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Auditoría y avisos
-- ---------------------------------------------------------------------------
create table public.events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  actor_type  public.actor_type not null,
  actor_id    uuid,
  actor_label text not null,
  action      text not null,
  table_name  text,
  record_id   text,
  product_id  text,
  before      jsonb,
  after       jsonb
);
create index on public.events (created_at desc);
create index on public.events (product_id);

create table public.notifications_outbox (
  id         bigint generated always as identity primary key,
  kind       text not null,
  payload    jsonb not null,
  status     text not null default 'pendiente' check (status in ('pendiente', 'enviada', 'fallida')),
  attempts   int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index on public.notifications_outbox (status, created_at);
