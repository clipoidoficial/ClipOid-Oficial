-- =============================================================================
-- 0800 · Permisos explícitos de la API de datos
-- Los proyectos nuevos de Supabase no exponen tablas por defecto. Se conceden
-- aquí de forma explícita; RLS, triggers y funciones siguen decidiendo qué
-- puede hacer cada uno (ningún DELETE tiene política, nada se borra por la API).
-- =============================================================================

-- Servidor (Edge Functions, GitHub Actions con la clave secreta)
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- Socios y observadores con sesión: lectura en todo, escritura donde RLS lo permite
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update on
  public.rounds, public.products, public.tasks, public.settings,
  public.learnings, public.decisions
  to authenticated;
grant insert on public.approvals to authenticated;
grant update on public.campaigns to authenticated;
grant update (full_name, notify_prefs) on public.profiles to authenticated;

-- Público sin sesión: solo la vista de landings aprobadas
grant usage on schema public to anon;
grant select on public.public_landings to anon;
