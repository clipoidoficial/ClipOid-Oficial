import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Inbox,
  Search,
  MessageSquareWarning,
  Monitor,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { productHref } from '@/app/route';
import { AgentAvatar } from '@/components/agent-avatar';
import { IrisReport, VERDICT, decisionOf, type NicheMap } from '@/components/iris-report';
import { Markdown } from '@/components/markdown';
import { RoundReport } from '@/components/round-report';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAgents } from '@/data/agents-registry';
import {
  DELIVERABLE_LABEL,
  PANEL_ONLY,
  useHistory,
  useInbox,
  type DeliverableType,
  type HistoryItem,
  type InboxItem,
} from '@/data/inbox';
import { AGENTS, type AgentName } from '@/lib/labels';
import { cn } from '@/lib/utils';

const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
};

function Face({ agent, size }: { agent: string; size: number }) {
  if (agent in AGENTS) return <AgentAvatar agent={agent as AgentName} size={size} />;
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-surface-3 text-sm font-semibold text-text-2"
      style={{ width: size, height: size }}
    >
      {agent.slice(0, 1).toUpperCase()}
    </span>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export function AprobacionesPage() {
  const inbox = useInbox();
  const [tab, setTab] = useState<'pendientes' | 'historial'>(() =>
    window.location.hash === '#aprobaciones-historial' ? 'historial' : 'pendientes',
  );
  return (
    <>
      <PageHeader
        title="Aprobaciones"
        purpose="Lo que entregan los agentes: lo que espera tu decisión y todo lo que ya se decidió, con quién y cuándo."
      />
      <div
        role="tablist"
        aria-label="Aprobaciones"
        className="mb-6 flex gap-1 border-b border-border"
      >
        {(
          [
            ['pendientes', 'Pendientes', Inbox, inbox.items.length],
            ['historial', 'Historial', History, null],
          ] as const
        ).map(([k, l, I, n]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm text-text-2 hover:text-text',
              tab === k && 'border-accent font-medium text-text',
            )}
          >
            <I className="size-4" aria-hidden />
            {l}
            {n ? <Badge tone="warning">{n}</Badge> : null}
          </button>
        ))}
      </div>
      {tab === 'pendientes' ? (
        <PendingView {...inbox} onEmpty={() => setTab('historial')} />
      ) : (
        <HistoryView />
      )}
    </>
  );
}

function PendingView({
  items,
  loading,
  decide,
  onEmpty,
}: ReturnType<typeof useInbox> & { onEmpty: () => void }) {
  const { agents } = useAgents();
  const [selected, setSelected] = useState<string | null>(null);
  const current = useMemo(
    () => items.find((i) => i.id === selected) ?? items[0] ?? null,
    [items, selected],
  );
  const nameOf = (k: string) => agents.find((a) => a.key === k)?.name ?? k;

  return (
    <>
      {!loading && items.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-success-soft text-success-text">
              <CheckCircle2 className="size-6" aria-hidden />
            </span>
            <p className="font-medium text-text">Bandeja al día</p>
            <p className="mt-1 max-w-md text-sm text-text-2">
              No hay entregas esperando tu decisión. Cuando un agente entregue algo, aparecerá aquí
              al instante.
            </p>
            <div className="mt-4 flex gap-4 text-sm">
              <button onClick={onEmpty} className="text-accent-text hover:underline">
                Ver el historial
              </button>
              <a href="#guia-aprobaciones" className="text-accent-text hover:underline">
                Qué tendrás que aprobar
              </a>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
          {/* Lista */}
          <Card className="overflow-hidden lg:sticky lg:top-20">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-medium">
                <Inbox className="size-4 text-text-3" aria-hidden />
                Esperan tu decisión
              </span>
              <Badge tone="warning">{items.length}</Badge>
            </div>
            <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto">
              {items.map((i) => (
                <li key={i.id}>
                  <button
                    onClick={() => setSelected(i.id)}
                    aria-current={current?.id === i.id}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2',
                      current?.id === i.id && 'bg-accent-soft/60 hover:bg-accent-soft/60',
                    )}
                  >
                    <Face agent={i.agent} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-text">
                          {DELIVERABLE_LABEL[i.type]}
                        </span>
                        {i.version > 1 ? <Badge>v{i.version}</Badge> : null}
                        {i.is_demo ? <Badge tone="info">DEMO</Badge> : null}
                      </span>
                      <span className="block truncate text-xs text-text-2">
                        {i.product_name ?? i.task_title}
                      </span>
                      <span className="block text-xs text-text-3">
                        {nameOf(i.agent)} · {ago(i.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          {/* Detalle */}
          {current ? (
            <Detail
              key={current.id}
              item={current}
              agentName={nameOf(current.agent)}
              onDecide={async (d, c) => {
                const err = await decide(current.id, d, c);
                if (err) toast.error('No se pudo registrar', { description: err });
                else {
                  toast.success(
                    d === 'aprobada'
                      ? 'Aprobado: la cadena avanza'
                      : 'Rechazado: el agente recibe tu comentario',
                  );
                  setSelected(null);
                }
              }}
            />
          ) : null}
        </div>
      )}
    </>
  );
}

function Detail({
  item,
  agentName,
  onDecide,
  history,
}: {
  item: InboxItem;
  agentName: string;
  onDecide?: (d: 'aprobada' | 'rechazada', comment?: string) => Promise<void>;
  history?: HistoryItem;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [raw, setRaw] = useState(false);
  useEffect(() => setRejecting(false), [item.id]);
  const panelOnly = PANEL_ONLY.includes(item.type);
  const budget = item.type === 'spec_campana' ? Number(item.content.total_budget_usd ?? NaN) : NaN;
  const fails = (item.policy_checklist ?? []).filter((p) => p.status === 'falla').length;
  const verdict = item.type === 'mapa_nicho' ? decisionOf(item.content) : undefined;

  const run = async (d: 'aprobada' | 'rechazada') => {
    setBusy(true);
    await onDecide?.(d, d === 'rechazada' ? comment : undefined);
    setBusy(false);
  };

  return (
    <Card>
      <CardContent className="space-y-6">
        {/* Cabecera */}
        <div className="flex flex-wrap items-start gap-4">
          <Face agent={item.agent} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">
                {item.title ?? DELIVERABLE_LABEL[item.type]}
              </h2>
              {item.is_demo ? <Badge tone="info">DEMO</Badge> : null}
            </div>
            <p className="mt-0.5 text-sm text-text-2">
              {DELIVERABLE_LABEL[item.type]} · versión {item.version} · {agentName} ·{' '}
              {ago(item.created_at)}
            </p>
            {item.product_id ? (
              <a
                href={productHref(item.product_id)}
                className="mt-1 inline-flex items-center gap-1 text-sm text-accent-text hover:underline"
              >
                {item.product_name ?? item.product_id}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ) : null}
          </div>
          {panelOnly ? (
            <Badge tone="warning">
              <Monitor className="size-3.5" aria-hidden />
              Solo se decide en el panel
            </Badge>
          ) : null}
        </div>

        {/* Decisión ya tomada (historial) */}
        {history ? <DecisionBanner h={history} /> : null}

        {/* Lo que se pidió en rechazos anteriores */}
        {item.rejections.length ? (
          <div className="rounded-xl border border-warning/40 bg-warning-soft/50 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-warning-text">
              <MessageSquareWarning className="size-4" aria-hidden />
              Lo que pediste cambiar en la versión anterior
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-6 text-text-2">
              {item.rejections.map((r) => (
                <li key={r.created_at}>{r.comment}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Revisión de políticas */}
        {item.policy_checklist?.length ? (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-text">Revisión del agente</h3>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {item.policy_checklist.map((p) => (
                <li key={p.rule} className="flex items-start gap-2.5 px-4 py-2.5 text-sm">
                  {p.status === 'ok' ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-success-text"
                      aria-label="Cumple"
                    />
                  ) : p.status === 'revisar' ? (
                    <AlertTriangle
                      className="mt-0.5 size-4 shrink-0 text-warning-text"
                      aria-label="Revisar"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 size-4 shrink-0 text-danger-text"
                      aria-label="No cumple"
                    />
                  )}
                  <span>
                    <span className="text-text">{p.rule}</span>
                    {p.note ? <span className="block text-xs text-text-3">{p.note}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Contenido */}
        {item.type === 'informe_ronda' ? (
          <RoundReport content={item.content as never} markdown={item.content_md} />
        ) : item.type === 'mapa_nicho' && verdict ? (
          <IrisReport
            content={item.content as NicheMap}
            markdown={item.content_md}
            productId={item.product_id}
          />
        ) : (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-text">Entrega</h3>
            {item.content_md ? (
              <div className="rounded-xl border border-border px-5 py-4">
                <Markdown text={item.content_md} />
              </div>
            ) : (
              <p className="text-sm text-text-3">El agente no incluyó un resumen escrito.</p>
            )}
            {item.files.length ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {item.files.map((f, i) =>
                  f.url ? (
                    <li key={i}>
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-sm hover:bg-surface-2"
                      >
                        <FileText className="size-4" aria-hidden />
                        {f.name ?? `Archivo ${i + 1}`}
                      </a>
                    </li>
                  ) : null,
                )}
              </ul>
            ) : null}
            {Object.keys(item.content).length ? (
              <div className="mt-3">
                <button
                  onClick={() => setRaw((r) => !r)}
                  className="text-xs text-text-3 hover:text-text"
                >
                  {raw ? 'Ocultar datos completos' : 'Ver datos completos'}
                </button>
                {raw ? (
                  <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-surface-2 p-3 text-xs">
                    {JSON.stringify(item.content, null, 2)}
                  </pre>
                ) : null}
              </div>
            ) : null}
          </section>
        )}

        {/* Decisión */}
        {history ? null : (
          <section className="sticky bottom-16 -mx-5 rounded-b-xl border-t border-border bg-surface px-5 pb-1 pt-4 lg:bottom-0">
            {Number.isFinite(budget) ? (
              <p className="mb-3 text-sm text-text-2">
                Al aprobar se crea la campaña <strong>en pausa</strong> con un presupuesto total de{' '}
                <strong className="tabular">{budget.toLocaleString('es-CO')} US$</strong>. Activar
                el gasto es un paso aparte en Campañas.
              </p>
            ) : null}
            {verdict ? (
              <p
                className={cn(
                  'mb-3 text-sm',
                  verdict === 'descartar'
                    ? 'font-medium text-danger-text'
                    : verdict === 'devolver_a_hugo'
                      ? 'text-warning-text'
                      : 'text-text-2',
                )}
              >
                {VERDICT[verdict].effect}
              </p>
            ) : null}
            {fails ? (
              <p className="mb-3 text-sm text-danger-text">
                La revisión del agente marca {fails}{' '}
                {fails === 1 ? 'regla que no cumple' : 'reglas que no cumplen'}. Revísalas antes de
                aprobar.
              </p>
            ) : null}
            {rejecting ? (
              <div className="space-y-2">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">¿Qué debe cambiar {agentName}?</span>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={3}
                    autoFocus
                    placeholder="Sé concreto: el agente lo recibe como instrucción para la nueva versión."
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setRejecting(false)}>
                    Cancelar
                  </Button>
                  <Button
                    variant="reject"
                    loading={busy}
                    disabled={comment.trim().length < 5}
                    onClick={() => void run('rechazada')}
                  >
                    <X aria-hidden />
                    Rechazar con este comentario
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="reject" onClick={() => setRejecting(true)}>
                  <X aria-hidden />
                  Rechazar
                </Button>
                <Button variant="approve" loading={busy} onClick={() => void run('aprobada')}>
                  <Check aria-hidden />
                  {verdict ? VERDICT[verdict].approve : 'Aprobar'}
                </Button>
              </div>
            )}
          </section>
        )}
      </CardContent>
    </Card>
  );
}

function DecisionBanner({ h }: { h: HistoryItem }) {
  const d = h.decision;
  if (h.status === 'cancelada')
    return (
      <div className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-text-2">
        Cancelada sin decisión{h.decided_at ? ` · ${when(h.decided_at)}` : ''}.
      </div>
    );
  const ok = h.status === 'aprobada';
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        ok ? 'border-success/40 bg-success-soft/50' : 'border-danger/40 bg-danger-soft/50',
      )}
    >
      {ok ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-text" aria-hidden />
      ) : (
        <XCircle className="mt-0.5 size-5 shrink-0 text-danger-text" aria-hidden />
      )}
      <div>
        <p className={cn('font-medium', ok ? 'text-success-text' : 'text-danger-text')}>
          {ok ? 'Aprobada' : 'Rechazada'}
          {d ? ` por ${d.by}` : ''}
          {d ? ` · ${when(d.at)}` : h.decided_at ? ` · ${when(h.decided_at)}` : ''}
          {d?.channel === 'telegram' ? ' · desde Telegram' : ''}
        </p>
        {d?.comment ? <p className="mt-0.5 text-text-2">«{d.comment}»</p> : null}
      </div>
    </div>
  );
}

type Verdict = 'todas' | 'aprobada' | 'rechazada';
function HistoryView() {
  const { items, loading } = useHistory();
  const { agents } = useAgents();
  const [agent, setAgent] = useState('todos');
  const [type, setType] = useState<'todos' | DeliverableType>('todos');
  const [verdict, setVerdict] = useState<Verdict>('todas');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const nameOf = (k: string) => agents.find((a) => a.key === k)?.name ?? k;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter(
      (i) =>
        (agent === 'todos' || i.agent === agent) &&
        (type === 'todos' || i.type === type) &&
        (verdict === 'todas' || i.status === verdict) &&
        (!needle ||
          [i.title, i.product_id, i.product_name, i.task_title, i.content_md]
            .filter(Boolean)
            .some((t) => (t as string).toLowerCase().includes(needle))),
    );
  }, [items, agent, type, verdict, q]);
  const current = list.find((i) => i.id === selected) ?? list[0] ?? null;
  const types = [...new Set(items.map((i) => i.type))];
  const select = 'h-9 rounded-md border border-border bg-surface px-2 text-sm';

  if (!loading && items.length === 0)
    return (
      <Card>
        <div className="px-6 py-16 text-center">
          <p className="font-medium text-text">Aún no hay decisiones</p>
          <p className="mt-1 text-sm text-text-2">
            Aquí quedará todo lo que apruebes o rechaces, con su contenido completo.
          </p>
        </div>
      </Card>
    );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-3"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por producto, ronda o texto del informe"
            aria-label="Buscar en el historial"
            className="h-9 w-full rounded-md border border-border bg-surface pl-8 pr-3 text-sm"
          />
        </label>
        <select
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
          className={select}
          aria-label="Agente"
        >
          <option value="todos">Todos los agentes</option>
          {agents.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          className={select}
          aria-label="Tipo de entrega"
        >
          <option value="todos">Todos los tipos</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {DELIVERABLE_LABEL[t]}
            </option>
          ))}
        </select>
        <select
          value={verdict}
          onChange={(e) => setVerdict(e.target.value as Verdict)}
          className={select}
          aria-label="Decisión"
        >
          <option value="todas">Aprobadas y rechazadas</option>
          <option value="aprobada">Solo aprobadas</option>
          <option value="rechazada">Solo rechazadas</option>
        </select>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
        <Card className="overflow-hidden lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 text-sm">
            <span className="font-medium">Decisiones</span>
            <span className="text-text-3">{list.length}</span>
          </div>
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto">
            {list.map((i) => (
              <li key={i.id}>
                <button
                  onClick={() => setSelected(i.id)}
                  aria-current={current?.id === i.id}
                  className={cn(
                    'flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2',
                    current?.id === i.id && 'bg-accent-soft/60 hover:bg-accent-soft/60',
                  )}
                >
                  <Face agent={i.agent} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-text">
                        {i.title ?? DELIVERABLE_LABEL[i.type]}
                      </span>
                      {i.is_demo ? <Badge tone="info">DEMO</Badge> : null}
                    </span>
                    <span className="block truncate text-xs text-text-2">
                      {DELIVERABLE_LABEL[i.type]} · {nameOf(i.agent)}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                      <Badge
                        tone={
                          i.status === 'aprobada'
                            ? 'success'
                            : i.status === 'rechazada'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {i.status === 'aprobada'
                          ? 'Aprobada'
                          : i.status === 'rechazada'
                            ? 'Rechazada'
                            : 'Cancelada'}
                      </Badge>
                      <span className="text-text-3">{i.decided_at ? when(i.decided_at) : ''}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 ? (
              <li className="px-4 py-6 text-sm text-text-3">Nada coincide con los filtros.</li>
            ) : null}
          </ul>
        </Card>
        {current ? (
          <Detail
            key={current.id}
            item={current}
            agentName={nameOf(current.agent)}
            history={current}
          />
        ) : null}
      </div>
    </>
  );
}
