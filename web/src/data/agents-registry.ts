/**
 * Agentes de la empresa: los 5 de la cadena más los que se creen desde la Oficina.
 * Producción: tabla `agents` en tiempo real. Vista previa: los 5 de la cadena.
 */
import { useCallback, useEffect, useState } from 'react';
import { isPreview, supabase } from '@/lib/supabase';
import { AGENT_PROFILES } from './agents';

export interface AgentInfo {
  key: string;
  slug: string;
  name: string;
  role: string;
  tagline: string;
  isCore: boolean;
  status: 'probado' | 'escrito';
  approval: 'panel_o_telegram' | 'solo_panel';
  look: Record<string, string> | null;
}

const CORE: AgentInfo[] = AGENT_PROFILES.map((a) => ({
  key: a.key,
  slug: a.slug,
  name: a.name,
  role: a.role,
  tagline: a.tagline,
  isCore: true,
  status: a.manual,
  approval: a.key === 'pauta_meta' ? 'solo_panel' : 'panel_o_telegram',
  look: null,
}));

const slugOf = (key: string) => CORE.find((c) => c.key === key)?.slug ?? key.replace(/_/g, '-');

interface Row {
  key: string;
  name: string;
  role: string;
  tagline: string | null;
  is_core: boolean;
  status: 'probado' | 'escrito';
  approval_channel: AgentInfo['approval'];
  look: Record<string, string> | null;
  created_at: string;
}

export function useAgents() {
  const [agents, setAgents] = useState<AgentInfo[]>(CORE);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('agents')
      .select('*')
      .order('is_core', { ascending: false })
      .order('created_at');
    if (!data?.length) return;
    const order = CORE.map((c) => c.key);
    setAgents(
      (data as Row[])
        .map((r) => ({
          key: r.key,
          slug: slugOf(r.key),
          name: r.name,
          role: r.role,
          tagline: r.tagline ?? '',
          isCore: r.is_core,
          status: r.status,
          approval: r.approval_channel,
          look: r.look,
        }))
        .sort((a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99)),
    );
  }, []);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel('agentes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agents' }, () => void load())
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);
  return { agents, reload: load, add: (a: AgentInfo) => setAgents((xs) => [...xs, a]) };
}

/** Nombre interno a partir del nombre del personaje: «Sofía» → «sofia». */
export function keyFromName(name: string, taken: string[]): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, 'a_$1')
      .slice(0, 24) || 'agente';
  let k = base.length < 2 ? `${base}_agente` : base;
  let i = 2;
  while (taken.includes(k)) k = `${base}_${i++}`;
  return k;
}
