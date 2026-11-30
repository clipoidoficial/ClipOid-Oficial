/**
 * Manual vigente de un agente, su solicitud de cambio pendiente y su historial.
 * Producción: Supabase (agent_configs, agent_change_requests). Vista previa: archivos del repo.
 */
import { useCallback, useEffect, useState } from 'react';
import type { AgentName } from '@/lib/labels';
import { isPreview, supabase } from '@/lib/supabase';

export interface AgentConfig {
  agent: string;
  content: string;
  content_hash: string;
  commit_sha: string;
  author: string;
  synced_at: string;
}
export interface ChangeRequest {
  id: string;
  agent: string;
  base_hash: string;
  proposed_content: string;
  reason: string;
  status: string;
  changes: { kind: 'add' | 'del' | 'mod'; text: string }[];
  proposed_by: string;
  reviewed_by: string | null;
  review_comment: string | null;
  error: string | null;
  created_at: string;
  reviewed_at: string | null;
  published_at: string | null;
}
export interface HistoryEntry {
  content_hash: string;
  commit_sha: string;
  author: string;
  synced_at: string;
}

/** Frases protegidas por manual (las mismas que valida GitHub y la base de datos). */
export const CRITICAL: Partial<Record<AgentName | '_protocolo', string[]>> = {
  pauta_meta: [
    'NUNCA activar campañas ni gastar presupuesto',
    'Toda campaña se especifica en estado PAUSED',
  ],
  creativos: ['Sin promesas de ingresos', 'Respetar las restricciones de tráfico del productor'],
  landing: ['Sin promesas de ingresos', 'Respetar las restricciones de tráfico del productor'],
};

export function useAgentManual(agent: AgentName) {
  const [config, setConfig] = useState<AgentConfig | null>(null);
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [me, setMe] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selfApproval, setSelfApproval] = useState(true);

  const load = useCallback(async () => {
    if (isPreview) {
      const files = (await import('./registro')).MANUALS;
      const file = {
        cazador: 'cazador',
        inteligencia_ads: 'inteligencia-ads',
        landing: 'landing',
        creativos: 'creativos',
        pauta_meta: 'pauta-meta',
      }[agent];
      const content = Object.entries(files).find(([k]) => k.endsWith(`/${file}.md`))?.[1] ?? '';
      setConfig({
        agent,
        content,
        content_hash: 'vista-previa',
        commit_sha: '—',
        author: 'repositorio',
        synced_at: new Date().toISOString(),
      });
      setMe('yo');
      setLoading(false);
      return;
    }
    if (!supabase) return;
    const [c, r, h, p, u] = await Promise.all([
      supabase.from('agent_configs').select('*').eq('agent', agent).maybeSingle(),
      supabase
        .from('agent_change_requests')
        .select('*')
        .eq('agent', agent)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('agent_config_history')
        .select('content_hash, commit_sha, author, synced_at')
        .eq('agent', agent)
        .order('synced_at', { ascending: false })
        .limit(20),
      supabase.from('profiles').select('user_id, email'),
      supabase.auth.getUser(),
    ]);
    setConfig((c.data as AgentConfig | null) ?? null);
    setRequests((r.data ?? []) as ChangeRequest[]);
    setHistory((h.data ?? []) as HistoryEntry[]);
    setPeople(
      Object.fromEntries(
        (p.data ?? []).map((x: { user_id: string; email: string }) => [x.user_id, x.email]),
      ),
    );
    setMe(u.data.user?.id ?? null);
    const mc = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'manual_changes')
      .maybeSingle();
    setSelfApproval(
      Boolean((mc.data?.value as { self_approval?: boolean } | undefined)?.self_approval ?? true),
    );
    setLoading(false);
  }, [agent]);

  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`manual-${agent}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_change_requests' },
        () => void load(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_configs' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [agent, load]);

  const pending = requests.find((r) => r.status === 'pendiente') ?? null;
  return { config, requests, pending, history, people, me, loading, selfApproval, reload: load };
}

// ------------------------------------------------------------- secciones
export interface Section {
  title: string;
  body: string;
}

/** Divide el manual por títulos de nivel 2 (##). El preámbulo (título y nota) va aparte. */
export function splitSections(md: string): { preamble: string; sections: Section[] } {
  const parts = md.split(/^## /m);
  const preamble = parts.shift() ?? '';
  return {
    preamble,
    sections: parts.map((p) => {
      const nl = p.indexOf('\n');
      return {
        title: (nl === -1 ? p : p.slice(0, nl)).trim(),
        body: nl === -1 ? '' : p.slice(nl + 1).replace(/\n+$/, '\n'),
      };
    }),
  };
}

export function joinSections(preamble: string, sections: Section[]): string {
  return (
    preamble +
    sections
      .map((s) => `## ${s.title}\n${s.body.endsWith('\n') ? s.body : `${s.body}\n`}`)
      .join('\n')
  );
}

/** Diferencia por líneas (LCS) para mostrar al revisor qué cambia. */
export function lineDiff(a: string, b: string): { kind: 'same' | 'add' | 'del'; text: string }[] {
  const x = a.split('\n');
  const y = b.split('\n');
  const n = x.length;
  const m = y.length;
  const w = m + 1;
  const L = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i * w + j] =
        x[i] === y[j]
          ? (L[(i + 1) * w + j + 1] ?? 0) + 1
          : Math.max(L[(i + 1) * w + j] ?? 0, L[i * w + j + 1] ?? 0);
  const out: { kind: 'same' | 'add' | 'del'; text: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ kind: 'same', text: x[i] ?? '' });
      i++;
      j++;
    } else if ((L[(i + 1) * w + j] ?? 0) >= (L[i * w + j + 1] ?? 0))
      out.push({ kind: 'del', text: x[i++] ?? '' });
    else out.push({ kind: 'add', text: y[j++] ?? '' });
  }
  while (i < n) out.push({ kind: 'del', text: x[i++] ?? '' });
  while (j < m) out.push({ kind: 'add', text: y[j++] ?? '' });
  return out;
}

// ------------------------------------------------------------- parámetros
export type ParamValues = Record<string, number | boolean | string | string[]>;

/** Parámetros del agente guardados en settings.agent_params (se aplican desde la siguiente ejecución). */
export function useAgentParams(agent: AgentName) {
  const [all, setAll] = useState<Record<string, ParamValues> | null>(null);
  useEffect(() => {
    if (isPreview || !supabase) return setAll({});
    void supabase
      .from('settings')
      .select('value')
      .eq('key', 'agent_params')
      .maybeSingle()
      .then(({ data }) => setAll((data?.value as Record<string, ParamValues> | undefined) ?? {}));
  }, []);
  const save = async (values: ParamValues): Promise<string | null> => {
    if (isPreview || !supabase) return null;
    const next = { ...(all ?? {}), [agent]: values };
    const { error } = await supabase
      .from('settings')
      .update({ value: next })
      .eq('key', 'agent_params');
    if (error) return 'No se pudieron guardar los parámetros. Recarga e inténtalo de nuevo.';
    setAll(next);
    return null;
  };
  return { values: all ? (all[agent] ?? null) : undefined, save };
}
