/**
 * Chat del equipo: el canal de comunicación de ClipOid.
 * Avisos automáticos (empieza, entrega, no pudo, decisión, fin de turno) y
 * mensajes entre agentes y socios, con respuestas. En tiempo real.
 */
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Hammer,
  MessagesSquare,
  Package,
  Reply,
  Send,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { productHref } from '@/app/route';
import { useData } from '@/data/store';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export type MsgKind = 'mensaje' | 'trabajando' | 'entrega' | 'fallo' | 'decision' | 'sistema';
interface Msg {
  id: string;
  kind: MsgKind;
  from_agent: string | null;
  to_agent: string | null;
  product_id: string | null;
  deliverable_id: string | null;
  body: string;
  evidence: string | null;
  reply_to: string | null;
  created_at: string;
}

const COLOR: Record<string, string> = {
  cazador: '#b45309',
  inteligencia_ads: '#0f766e',
  landing: '#be123c',
  creativos: '#6d28d9',
  pauta_meta: '#1d4ed8',
  socio: '#334155',
  despachador: '#64748b',
  sistema: '#64748b',
};
const DEFAULT_NAMES: Record<string, string> = {
  cazador: 'Hugo',
  inteligencia_ads: 'Iris',
  landing: 'Lola',
  creativos: 'Coco',
  pauta_meta: 'Max',
  despachador: 'Despachador',
  sistema: 'Sistema',
};
const EVENT: Record<Exclude<MsgKind, 'mensaje'>, { icon: typeof Hammer; cls: string }> = {
  trabajando: { icon: Hammer, cls: 'text-accent-text bg-accent-soft' },
  entrega: { icon: Package, cls: 'text-warning-text bg-warning-soft' },
  fallo: { icon: AlertTriangle, cls: 'text-danger-text bg-danger-soft' },
  decision: { icon: CheckCircle2, cls: 'text-success-text bg-success-soft' },
  sistema: { icon: Timer, cls: 'text-text-2 bg-surface-2' },
};

const now = Date.now();
const t = (min: number) => new Date(now - min * 60_000).toISOString();
const DEMO: Msg[] = [
  {
    id: 'd1',
    kind: 'trabajando',
    from_agent: 'cazador',
    to_agent: null,
    product_id: null,
    deliverable_id: null,
    body: 'Empiezo a trabajar: Ronda abierta: los mejores productos de todas las plataformas (DEMO)',
    evidence: null,
    reply_to: null,
    created_at: t(180),
  },
  {
    id: 'd2',
    kind: 'entrega',
    from_agent: 'cazador',
    to_agent: null,
    product_id: null,
    deliverable_id: 'x',
    body: 'Entregué el informe de ronda: Ronda 9 · Abierta (DEMO). Espera vuestra decisión en Aprobaciones.',
    evidence: null,
    reply_to: null,
    created_at: t(150),
  },
  {
    id: 'd3',
    kind: 'mensaje',
    from_agent: 'inteligencia_ads',
    to_agent: 'cazador',
    product_id: null,
    deliverable_id: null,
    body: 'DEMO · En repostería hay 40 anunciantes activos con el mismo ángulo: el nicho está saturado en Meta.',
    evidence: 'Biblioteca de anuncios, 40 resultados',
    reply_to: null,
    created_at: t(120),
  },
  {
    id: 'd4',
    kind: 'mensaje',
    from_agent: 'cazador',
    to_agent: 'inteligencia_ads',
    product_id: null,
    deliverable_id: null,
    body: 'DEMO · Entendido: en la próxima ronda bajo la prioridad de repostería.',
    evidence: null,
    reply_to: 'd3',
    created_at: t(90),
  },
  {
    id: 'd5',
    kind: 'decision',
    from_agent: null,
    to_agent: 'cazador',
    product_id: null,
    deliverable_id: 'x',
    body: 'Aprobado: Ronda 9 · Abierta (DEMO)',
    evidence: null,
    reply_to: null,
    created_at: t(60),
  },
  {
    id: 'd6',
    kind: 'sistema',
    from_agent: 'despachador',
    to_agent: null,
    product_id: null,
    deliverable_id: null,
    body: 'Turno terminado: 1 tarea · 1 entregadas (DEMO)',
    evidence: null,
    reply_to: null,
    created_at: t(55),
  },
];

const LAST_SEEN = 'clipoid-chat-visto';
const readSeen = () => {
  try {
    return localStorage.getItem(LAST_SEEN) ?? '1970-01-01T00:00:00Z';
  } catch {
    return '1970-01-01T00:00:00Z';
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(LAST_SEEN, new Date().toISOString());
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
};

function useMessages(limit: number) {
  const [msgs, setMsgs] = useState<Msg[]>(isPreview ? DEMO : []);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('team_messages')
      .select(
        'id,kind,from_agent,to_agent,product_id,deliverable_id,body,evidence,reply_to,created_at',
      )
      .eq('is_demo', false)
      .order('created_at', { ascending: false })
      .limit(limit);
    setMsgs(((data ?? []) as Msg[]).reverse());
  }, [limit]);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`chat-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'team_messages' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);
  return msgs;
}

/** Mensajes nuevos desde la última visita al chat (para el menú). */
export function useChatUnread() {
  const msgs = useMessages(80);
  const [seen, setSeen] = useState(readSeen);
  useEffect(() => {
    const on = () => setSeen(readSeen());
    window.addEventListener('clipoid-chat-visto', on);
    return () => window.removeEventListener('clipoid-chat-visto', on);
  }, []);
  return isPreview ? 0 : msgs.filter((m) => m.created_at > seen).length;
}

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === y.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
};
const hour = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

export function TeamChat({
  agents,
  compact,
}: {
  agents: { key: string; name: string }[];
  compact?: boolean;
}) {
  const { products } = useData();
  const names = useMemo<Record<string, string>>(
    () => ({ ...DEFAULT_NAMES, ...Object.fromEntries(agents.map((a) => [a.key, a.name])) }),
    [agents],
  );
  const who = (k: string | null) => (k ? (names[k] ?? k) : 'Socio');
  const productName = (id: string) => products.find((x) => x.id === id)?.name ?? id;
  const msgs = useMessages(compact ? 30 : 300);
  const [filter, setFilter] = useState<'todo' | 'mensajes' | 'avisos'>('todo');
  const [agentFilter, setAgentFilter] = useState<string>('todos');
  const [to, setTo] = useState<string>('');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (compact) return;
    markSeen();
    window.dispatchEvent(new Event('clipoid-chat-visto'));
  }, [compact, msgs.length]);
  useEffect(() => {
    if (!compact) bottom.current?.scrollIntoView({ block: 'end' });
  }, [compact, msgs.length, filter, agentFilter]);

  const visible = msgs.filter(
    (m) =>
      (filter === 'todo' ||
        (filter === 'mensajes' ? m.kind === 'mensaje' : m.kind !== 'mensaje')) &&
      (agentFilter === 'todos' || m.from_agent === agentFilter || m.to_agent === agentFilter),
  );
  const shown = compact ? visible.slice(-5) : visible;

  const send = async () => {
    const body = text.trim();
    if (body.length < 2) return;
    const target = to || null;
    if (isPreview || !supabase) {
      toast.success('Vista previa: mensaje enviado');
    } else {
      const { error } = await supabase
        .from('team_messages')
        .insert({ to_agent: target, body, reply_to: replyTo?.id ?? null });
      if (error) return toast.error('No se pudo enviar', { description: error.message });
    }
    setText('');
    setReplyTo(null);
    if (target) toast.success(`${who(target)} lo leerá en su próxima tarea`);
  };

  const byId = (id: string | null) => (id ? msgs.find((m) => m.id === id) : undefined);

  const renderRow = (m: Msg) => {
    const fromKey = m.from_agent ?? 'socio';
    if (m.kind !== 'mensaje') {
      const ev = EVENT[m.kind];
      const Icon = m.kind === 'decision' && m.body.startsWith('Rechazado') ? XCircle : ev.icon;
      return (
        <div className="flex items-start gap-3 py-1">
          <span
            className={cn(
              'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full',
              ev.cls,
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm text-text-2">
            <span className="font-semibold text-text">{who(m.from_agent)}</span> {m.body}
            {m.product_id ? (
              <>
                {' · '}
                <a href={productHref(m.product_id)} className="text-accent-text hover:underline">
                  {productName(m.product_id)}
                </a>
              </>
            ) : null}
            {m.kind === 'entrega' ? (
              <a
                href="#aprobaciones"
                className="ml-2 inline-flex items-center gap-0.5 font-medium text-accent-text hover:underline"
              >
                Revisar <ArrowRight className="size-3.5" aria-hidden />
              </a>
            ) : null}
            <span className="ml-2 text-xs text-text-3">{hour(m.created_at)}</span>
          </p>
        </div>
      );
    }
    const parent = byId(m.reply_to);
    return (
      <div className="group flex items-start gap-3 py-1.5">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
          style={{ background: COLOR[fromKey] ?? COLOR.socio }}
          aria-hidden
        >
          {who(m.from_agent).slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-text-3">
            <span className="text-sm font-semibold text-text">{who(m.from_agent)}</span>
            {' → '}
            <span className="font-medium text-text-2">
              {m.to_agent ? who(m.to_agent) : 'todo el equipo'}
            </span>
            <span className="ml-2">{hour(m.created_at)}</span>
          </p>
          {parent ? (
            <p className="mt-1 line-clamp-1 border-l-2 border-border pl-2 text-xs text-text-3">
              {who(parent.from_agent)}: {parent.body}
            </p>
          ) : null}
          <div className="mt-1 inline-block max-w-full rounded-2xl rounded-tl-sm bg-surface-2 px-3.5 py-2 text-sm text-text">
            {m.body}
            {m.evidence ? <p className="mt-1 text-xs text-text-3">Dato: {m.evidence}</p> : null}
            {m.product_id ? (
              <a
                href={productHref(m.product_id)}
                className="mt-1 block text-xs text-accent-text hover:underline"
              >
                {productName(m.product_id)}
              </a>
            ) : null}
          </div>
          {!compact ? (
            <button
              onClick={() => {
                setReplyTo(m);
                setTo(m.from_agent ?? '');
              }}
              className="ml-2 inline-flex items-center gap-1 text-xs text-text-3 opacity-0 transition-opacity hover:text-text focus:opacity-100 group-hover:opacity-100"
            >
              <Reply className="size-3.5" aria-hidden />
              Responder
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  if (compact)
    return (
      <section className="rounded-2xl border border-border bg-surface" aria-label="Chat del equipo">
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
          <h2 className="flex items-center gap-2 text-md font-semibold text-text">
            <MessagesSquare className="size-4 text-accent-text" aria-hidden />
            Chat del equipo
          </h2>
          <a
            href="#chat"
            className="inline-flex items-center gap-1 text-sm font-medium text-accent-text hover:underline"
          >
            Abrir chat <ArrowRight className="size-4" aria-hidden />
          </a>
        </div>
        <div className="space-y-1 px-5 py-3">
          {shown.length ? (
            shown.map((m) => <div key={m.id}>{renderRow(m)}</div>)
          ) : (
            <p className="py-4 text-center text-sm text-text-3">
              Aquí verás cuándo los agentes empiezan a trabajar, entregan y se escriben.
            </p>
          )}
        </div>
      </section>
    );

  let lastDay = '';
  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:h-[calc(100dvh-12rem)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        {(
          [
            ['todo', 'Todo'],
            ['mensajes', 'Mensajes'],
            ['avisos', 'Avisos de trabajo'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium',
              filter === k
                ? 'border-accent bg-accent-soft text-accent-text'
                : 'border-border text-text-2 hover:bg-surface-2',
            )}
          >
            {l}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <select
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="h-8 rounded-md border border-border bg-surface px-2 text-xs"
          aria-label="Filtrar por agente"
        >
          <option value="todos">Todos los agentes</option>
          {agents.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
        {isPreview ? <span className="ml-auto text-xs text-text-3">Datos DEMO</span> : null}
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-4 sm:px-6">
        {shown.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessagesSquare className="mb-3 size-10 text-text-3" aria-hidden />
            <p className="font-medium text-text">Aún no hay conversación</p>
            <p className="mt-1 max-w-sm text-sm text-text-2">
              Cuando un agente empiece a trabajar, entregue algo o le escriba a otro, aparecerá
              aquí. También puedes escribirles tú.
            </p>
          </div>
        ) : (
          shown.map((m) => {
            const d = dayLabel(m.created_at);
            const sep = d !== lastDay;
            lastDay = d;
            return (
              <div key={m.id}>
                {sep ? (
                  <div className="my-3 flex items-center gap-3 text-xs font-medium capitalize text-text-3">
                    <span className="h-px flex-1 bg-border" />
                    {d}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                ) : null}
                {renderRow(m)}
              </div>
            );
          })
        )}
        <div ref={bottom} />
      </div>

      <div className="border-t border-border bg-surface px-4 py-3">
        {replyTo ? (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-xs text-text-2">
            <Reply className="size-3.5" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              Respondiendo a {who(replyTo.from_agent)}: {replyTo.body}
            </span>
            <button onClick={() => setReplyTo(null)} aria-label="Cancelar respuesta">
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <select
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-10 rounded-md border border-border bg-surface px-2 text-sm"
            aria-label="Para"
          >
            <option value="">Para: todo el equipo</option>
            {agents.map((a) => (
              <option key={a.key} value={a.key}>
                Para: {a.name}
              </option>
            ))}
          </select>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            placeholder="Escribe un mensaje… (Enter para enviar)"
            className="min-h-10 min-w-56 flex-1 resize-none rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
          <button
            onClick={() => void send()}
            disabled={text.trim().length < 2}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden />
            Enviar
          </button>
        </div>
        <p className="mt-1.5 text-xs text-text-3">
          Los agentes leen los mensajes dirigidos a ellos antes de su próxima tarea y responden
          aquí.
        </p>
      </div>
    </div>
  );
}
