/**
 * Chat del equipo: lo que los agentes se dicen entre ellos (y lo que los socios les
 * escriben), en hilos con sus respuestas. En tiempo real.
 */
import { CornerDownRight, MessagesSquare, Send } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { productHref } from '@/app/route';
import { useData } from '@/data/store';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface Msg {
  id: string;
  agent: string; // destinatario
  from_agent: string | null; // null = un socio
  product_id: string | null;
  notes: string | null;
  title: string;
  evidence: string | null;
  reply_to: string | null;
  created_at: string;
}

const NAME: Record<string, string> = {
  cazador: 'Hugo',
  inteligencia_ads: 'Iris',
  landing: 'Lola',
  creativos: 'Coco',
  pauta_meta: 'Max',
};
const COLOR: Record<string, string> = {
  cazador: '#b45309',
  inteligencia_ads: '#0f766e',
  landing: '#be123c',
  creativos: '#6d28d9',
  pauta_meta: '#1d4ed8',
  socio: '#475569',
};
const who = (k: string | null, names: Record<string, string>) =>
  k ? (names[k] ?? NAME[k] ?? k) : 'Socio';
const time = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

const now = Date.now();
const DEMO: Msg[] = [
  {
    id: 'd1',
    agent: 'cazador',
    from_agent: 'inteligencia_ads',
    product_id: 'R0-01',
    title: '',
    notes:
      'DEMO · En repostería hay 40 anunciantes activos con el mismo ángulo de «emprende desde casa»: el nicho está saturado en Meta.',
    evidence: 'Biblioteca de anuncios, 40 resultados',
    reply_to: null,
    created_at: new Date(now - 5 * 3600_000).toISOString(),
  },
  {
    id: 'd2',
    agent: 'cazador',
    from_agent: 'cazador',
    product_id: 'R0-01',
    title: '',
    notes:
      'DEMO · Entendido: en la próxima ronda bajo la prioridad de repostería y busco oficios con menos competencia.',
    evidence: null,
    reply_to: 'd1',
    created_at: new Date(now - 4 * 3600_000).toISOString(),
  },
  {
    id: 'd3',
    agent: 'cazador',
    from_agent: 'pauta_meta',
    product_id: null,
    title: '',
    notes: 'DEMO · El CPA real en Colombia salió 18 % por encima del supuesto en ticket alto.',
    evidence: '4 ventas, 280 US$',
    reply_to: null,
    created_at: new Date(now - 3600_000).toISOString(),
  },
];

export function TeamChat({ agents }: { agents: { key: string; name: string }[] }) {
  const { products } = useData();
  const productName = (id: string) => products.find((x) => x.id === id)?.name ?? id;
  const names = useMemo(() => Object.fromEntries(agents.map((a) => [a.key, a.name])), [agents]);
  const [msgs, setMsgs] = useState<Msg[]>(isPreview ? DEMO : []);
  const [to, setTo] = useState('cazador');
  const [text, setText] = useState('');
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('agent_knowledge')
      .select('id,agent,from_agent,product_id,title,notes,evidence,reply_to,created_at')
      .eq('kind', 'feedback')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(60);
    setMsgs(((data ?? []) as Msg[]).reverse());
  }, []);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`chat-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'agent_knowledge' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);

  const threads = useMemo(() => {
    const roots = msgs.filter((m) => !m.reply_to || !msgs.some((x) => x.id === m.reply_to));
    return roots
      .map((r) => ({ root: r, replies: msgs.filter((m) => m.reply_to === r.id) }))
      .sort((a, b) => {
        const la = a.replies.at(-1)?.created_at ?? a.root.created_at;
        const lb = b.replies.at(-1)?.created_at ?? b.root.created_at;
        return lb.localeCompare(la);
      });
  }, [msgs]);

  const send = async () => {
    const m = text.trim();
    if (m.length < 3) return;
    if (isPreview || !supabase) {
      setMsgs((xs) => [
        ...xs,
        {
          id: String(Date.now()),
          agent: to,
          from_agent: null,
          product_id: null,
          title: m,
          notes: m,
          evidence: null,
          reply_to: null,
          created_at: new Date().toISOString(),
        },
      ]);
    } else {
      const { error } = await supabase
        .from('agent_knowledge')
        .insert({ agent: to, kind: 'feedback', title: m.slice(0, 140), notes: m });
      if (error) return toast.error('No se pudo enviar', { description: error.message });
    }
    setText('');
    toast.success(`${who(to, names)} lo leerá en su próxima tarea`);
  };

  const Bubble = ({ m, reply }: { m: Msg; reply?: boolean }) => {
    const fromKey = m.from_agent ?? 'socio';
    const self = m.from_agent && m.from_agent === m.agent;
    return (
      <div className={cn('flex gap-2.5', reply && 'ml-8')}>
        {reply ? (
          <CornerDownRight className="mt-2 size-4 shrink-0 text-text-3" aria-hidden />
        ) : null}
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{ background: COLOR[fromKey] ?? COLOR.socio }}
          aria-hidden
        >
          {who(m.from_agent, names).slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-surface-2/80 px-3.5 py-2.5">
          <p className="text-xs text-text-3">
            <span className="font-semibold text-text">{who(m.from_agent, names)}</span>
            {self || reply ? (
              ' respondió'
            ) : (
              <>
                {' '}
                → <span className="font-medium text-text-2">{who(m.agent, names)}</span>
              </>
            )}
            {m.product_id ? (
              <>
                {' · '}
                <a href={productHref(m.product_id)} className="text-accent-text hover:underline">
                  {productName(m.product_id)}
                </a>
              </>
            ) : null}
            {' · '}
            {time(m.created_at)}
          </p>
          <p className="mt-0.5 text-sm text-text">{m.notes ?? m.title}</p>
          {m.evidence ? <p className="mt-1 text-xs text-text-3">Dato: {m.evidence}</p> : null}
        </div>
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-border bg-surface" aria-label="Chat del equipo">
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="flex items-center gap-2 text-md font-semibold text-text">
          <MessagesSquare className="size-4 text-accent-text" aria-hidden />
          Chat del equipo
        </h2>
        <span className="text-xs text-text-3">
          Lo que los agentes se cuentan para trabajar mejor{isPreview ? ' · DEMO' : ''}
        </span>
      </div>
      <div className="max-h-[28rem] space-y-4 overflow-y-auto px-5 py-4">
        {threads.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-3">
            Aún no hay conversaciones. Cuando un agente le cuente algo a otro (por ejemplo, Iris a
            Hugo sobre la publicidad de un nicho), aparecerá aquí.
          </p>
        ) : (
          threads.map(({ root, replies }) => (
            <div key={root.id} className="space-y-2">
              <Bubble m={root} />
              {replies.map((r) => (
                <Bubble key={r.id} m={r} reply />
              ))}
              {replies.length === 0 && root.from_agent !== root.agent ? (
                <p className="ml-11 text-[11px] text-text-3">
                  Sin respuesta todavía · la verá en su próxima tarea
                </p>
              ) : null}
            </div>
          ))
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
        <span className="text-xs text-text-3">Escribir a</span>
        <select
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="h-9 rounded-md border border-border bg-surface px-2 text-sm"
          aria-label="Destinatario"
        >
          {agents.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void send()}
          placeholder="Escribe una indicación para el agente…"
          className="h-9 min-w-56 flex-1 rounded-md border border-border bg-surface px-3 text-sm"
        />
        <button
          onClick={() => void send()}
          disabled={text.trim().length < 3}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          <Send className="size-4" aria-hidden />
          Enviar
        </button>
      </div>
    </section>
  );
}
