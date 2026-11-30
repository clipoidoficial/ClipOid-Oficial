/**
 * Actividad de la oficina.
 *  · Real: tareas en curso, pasos registrados por los agentes (agent_log_step) y
 *    entregas, en tiempo real desde Supabase.
 *  · Demostración: una cadena completa simulada (marcada como tal en pantalla).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentName } from '@/lib/labels';
import { isPreview, supabase } from '@/lib/supabase';
import {
  AGENT_ORDER,
  DEFAULT_LOOKS,
  classifyStep,
  type AgentStatus,
  type Look,
  type OfficeEvent,
} from './model';

export interface OfficeState {
  events: OfficeEvent[];
  working: Set<AgentName>;
  bubbles: Partial<Record<AgentName, string>>;
  /** Contador de entregas por agente: cuando sube, el agente camina al despacho. */
  deliveries: Record<AgentName, number>;
}

const empty = (): OfficeState => ({
  events: [],
  working: new Set(),
  bubbles: {},
  deliveries: Object.fromEntries(AGENT_ORDER.map((a) => [a, 0])) as Record<AgentName, number>,
});

// ------------------------------------------------------------- real
interface StepRow {
  id: number;
  step: string;
  message: string;
  created_at: string;
  task: { agent: AgentName } | null;
}

export function useLiveOffice(enabled: boolean): OfficeState {
  const [state, setState] = useState<OfficeState>(empty);
  const seen = useRef<Set<string>>(new Set());
  const first = useRef(true);

  const load = useCallback(async () => {
    if (!supabase) return;
    const since = new Date(Date.now() - 2 * 3600_000).toISOString();
    const [tasks, steps, dels] = await Promise.all([
      supabase.from('tasks').select('agent').eq('status', 'en_curso').eq('is_demo', false),
      supabase
        .from('agent_run_steps')
        .select('id, step, message, created_at, task:tasks(agent)')
        .gte('created_at', since)
        .order('created_at'),
      supabase
        .from('deliverables')
        .select('id, created_at, task:tasks(agent)')
        .gte('created_at', since),
    ]);
    const events: OfficeEvent[] = ((steps.data ?? []) as unknown as StepRow[])
      .filter((r) => r.task?.agent)
      .map((r) => ({
        id: String(r.id),
        at: Date.parse(r.created_at),
        agent: r.task?.agent as AgentName,
        kind: classifyStep(r.step),
        message: r.message,
      }));
    const bubbles: Partial<Record<AgentName, string>> = {};
    events.forEach((e) => {
      bubbles[e.agent] = e.message;
    });
    setState((prev) => {
      const deliveries = { ...prev.deliveries };
      ((dels.data ?? []) as unknown as { id: string; task: { agent: AgentName } | null }[]).forEach(
        (d) => {
          if (!d.task?.agent || seen.current.has(d.id)) return;
          seen.current.add(d.id);
          if (!first.current) deliveries[d.task.agent] += 1; // solo las nuevas disparan el paseo
        },
      );
      first.current = false;
      return {
        events,
        working: new Set(((tasks.data ?? []) as { agent: AgentName }[]).map((t) => t.agent)),
        bubbles,
        deliveries,
      };
    });
  }, []);

  useEffect(() => {
    if (!enabled || isPreview || !supabase) return;
    void load();
    const client = supabase;
    const ch = client
      .channel('oficina')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'agent_run_steps' },
        () => void load(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => void load())
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'deliverables' },
        () => void load(),
      )
      .subscribe();
    const tick = setInterval(() => void load(), 60_000);
    return () => {
      clearInterval(tick);
      void client.removeChannel(ch);
    };
  }, [enabled, load]);

  return state;
}

// ------------------------------------------------------------- demostración
const SCRIPT: { agent: AgentName; step: string; message: string; deliver?: boolean }[] = [
  { agent: 'cazador', step: 'prevuelo', message: 'Sesión de Hotmart activa' },
  { agent: 'cazador', step: 'busqueda', message: 'Panel Hotmart: 12 fichas revisadas' },
  { agent: 'cazador', step: 'checkout', message: 'Checkout verificado: 247 US$' },
  { agent: 'cazador', step: 'economia', message: 'CPA objetivo 79 US$ frente a 50' },
  { agent: 'cazador', step: 'entrega', message: 'Brief entregado', deliver: true },
  { agent: 'inteligencia_ads', step: 'brief', message: 'Leyendo el brief aprobado' },
  {
    agent: 'inteligencia_ads',
    step: 'biblioteca',
    message: 'Biblioteca de anuncios: 14 analizados',
  },
  { agent: 'inteligencia_ads', step: 'patrones', message: '5 ángulos, 2 saturados' },
  {
    agent: 'inteligencia_ads',
    step: 'entrega',
    message: 'Mapa del nicho entregado',
    deliver: true,
  },
  { agent: 'landing', step: 'texto', message: 'Titular con el ángulo n.º 1' },
  { agent: 'creativos', step: 'guiones', message: '3 guiones de 15–25 s' },
  { agent: 'landing', step: 'html', message: 'Página construida: 180 KB' },
  { agent: 'creativos', step: 'visuales', message: 'Imágenes 1:1 y 9:16: 3 de 3' },
  { agent: 'landing', step: 'politicas', message: 'Políticas: 6 de 6 en verde' },
  { agent: 'creativos', step: 'politicas', message: 'Políticas: 1 por revisar' },
  { agent: 'landing', step: 'entrega', message: 'Landing entregada', deliver: true },
  { agent: 'creativos', step: 'entrega', message: 'Creativos entregados', deliver: true },
  { agent: 'pauta_meta', step: 'economia', message: 'Máximo por conjunto: 169 US$' },
  { agent: 'pauta_meta', step: 'estructura', message: '2 conjuntos × 3 anuncios' },
  { agent: 'pauta_meta', step: 'entrega', message: 'Campaña especificada en pausa', deliver: true },
];

export function useDemoOffice(enabled: boolean): OfficeState {
  const [state, setState] = useState<OfficeState>(empty);
  useEffect(() => {
    if (!enabled) return setState(empty());
    let i = 0;
    const t = setInterval(() => {
      const s = SCRIPT[i % SCRIPT.length];
      i++;
      if (!s) return;
      setState((prev) => {
        const working = new Set(prev.working);
        const deliveries = { ...prev.deliveries };
        if (s.deliver) {
          working.delete(s.agent);
          deliveries[s.agent] += 1;
        } else working.add(s.agent);
        const ev: OfficeEvent = {
          id: `demo-${i}`,
          at: Date.now(),
          agent: s.agent,
          kind: classifyStep(s.step),
          message: s.message,
        };
        return {
          events: [...prev.events.slice(-80), ev],
          working,
          bubbles: { ...prev.bubbles, [s.agent]: s.message },
          deliveries,
        };
      });
    }, 2600);
    return () => clearInterval(t);
  }, [enabled]);
  return state;
}

export const statusOf = (a: AgentName, s: OfficeState): AgentStatus =>
  s.working.has(a) ? 'trabajando' : 'libre';

// ------------------------------------------------------------- aspecto
export function useLooks() {
  const [looks, setLooks] = useState<Record<AgentName, Look>>(DEFAULT_LOOKS);
  useEffect(() => {
    if (isPreview || !supabase) {
      try {
        const saved = localStorage.getItem('agent_looks');
        if (saved)
          setLooks({
            ...DEFAULT_LOOKS,
            ...(JSON.parse(saved) as Partial<Record<AgentName, Look>>),
          });
      } catch {
        /* sin almacenamiento */
      }
      return;
    }
    void supabase
      .from('settings')
      .select('value')
      .eq('key', 'agent_looks')
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value)
          setLooks({ ...DEFAULT_LOOKS, ...(data.value as Partial<Record<AgentName, Look>>) });
      });
  }, []);
  const save = async (next: Record<AgentName, Look>): Promise<string | null> => {
    setLooks(next);
    if (isPreview || !supabase) {
      try {
        localStorage.setItem('agent_looks', JSON.stringify(next));
      } catch {
        /* sin almacenamiento */
      }
      return null;
    }
    const { error } = await supabase.from('settings').upsert({
      key: 'agent_looks',
      value: next,
      description: 'Aspecto de los agentes en la Oficina',
    });
    return error ? 'No se pudo guardar el aspecto.' : null;
  };
  return { looks, setLooks, save };
}
