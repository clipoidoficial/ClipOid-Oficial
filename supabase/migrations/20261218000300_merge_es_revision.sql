-- =============================================================================
-- 2900 · El merge es la revisión
-- Decisión de los socios (2026-12-18): un cambio de manual llega por un merge
-- en GitHub que ya revisó un socio, y los parámetros solo los cambia un socio.
-- Ya no se borra la revisión del agente: queda registrada con el commit (o con
-- quién cambió los parámetros). Solo en agentes ya activados una vez: un agente
-- nuevo (Lola, Coco, Max) sigue necesitando que un socio lo active la primera vez.
-- Un socio puede quitar la revisión a mano si quiere.
-- =============================================================================

create or replace function public.reset_manual_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.content_hash is distinct from old.content_hash then
    perform set_config('app.via_agent_change', 'on', true);
    update public.agents
    set readiness = readiness || jsonb_build_object('manual', jsonb_build_object(
          'by', null, 'at', now(), 'via', 'merge', 'commit', new.commit_sha, 'author', new.author))
    where key = new.agent and readiness ? 'manual';
  end if;
  return new;
end;
$$;
drop trigger if exists agent_configs_reset_review on public.agent_configs;
create trigger agent_configs_reset_review after insert or update on public.agent_configs
  for each row execute function public.reset_manual_review();

create or replace function public.reset_params_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if new.key <> 'agent_params' then return new; end if;
  perform set_config('app.via_agent_change', 'on', true);
  for k in select key from public.agents loop
    if (new.value -> k) is distinct from (old.value -> k) then
      update public.agents
      set readiness = readiness || jsonb_build_object('params', jsonb_build_object(
            'by', auth.uid(), 'at', now(), 'via', 'cambio'))
      where key = k and readiness ? 'params';
    end if;
  end loop;
  return new;
end;
$$;
