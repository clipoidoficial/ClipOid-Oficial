import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Inbox,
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
import { Markdown } from '@/components/markdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAgents } from '@/data/agents-registry';
import { DELIVERABLE_LABEL, PANEL_ONLY, useInbox, type InboxItem } from '@/data/inbox';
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

export function AprobacionesPage() {
  const { items, loading, decide } = useInbox();
  const { agents } = useAgents();
  const [selected, setSelected] = useState<string | null>(null);
  const current = useMemo(
    () => items.find((i) => i.id === selected) ?? items[0] ?? null,
    [items, selected],
  );
  const nameOf = (k: string) => agents.find((a) => a.key === k)?.name ?? k;

  return (
    <>
      <PageHeader
        title="Aprobaciones"
        purpose="Las entregas de los agentes que esperan tu decisión. Nada avanza sin tu sí; si rechazas, el agente recibe tu comentario."
      />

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
            <a href="#guia-aprobaciones" className="mt-4 text-sm text-accent-text hover:underline">
              Qué tendrás que aprobar →
            </a>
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
                        {i.product_id ? `${i.product_id} · ${i.product_name ?? ''}` : i.task_title}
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
}: {
  item: InboxItem;
  agentName: string;
  onDecide: (d: 'aprobada' | 'rechazada', comment?: string) => Promise<void>;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [raw, setRaw] = useState(false);
  useEffect(() => setRejecting(false), [item.id]);
  const panelOnly = PANEL_ONLY.includes(item.type);
  const budget = item.type === 'spec_campana' ? Number(item.content.total_budget_usd ?? NaN) : NaN;
  const fails = (item.policy_checklist ?? []).filter((p) => p.status === 'falla').length;

  const run = async (d: 'aprobada' | 'rechazada') => {
    setBusy(true);
    await onDecide(d, d === 'rechazada' ? comment : undefined);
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
                {item.product_id} · {item.product_name}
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

        {/* Decisión */}
        <section className="sticky bottom-16 -mx-5 rounded-b-xl border-t border-border bg-surface px-5 pb-1 pt-4 lg:bottom-0">
          {Number.isFinite(budget) ? (
            <p className="mb-3 text-sm text-text-2">
              Al aprobar se crea la campaña <strong>en pausa</strong> con un presupuesto total de{' '}
              <strong className="tabular">{budget.toLocaleString('es-CO')} US$</strong>. Activar el
              gasto es un paso aparte en Campañas.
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
                Aprobar
              </Button>
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
