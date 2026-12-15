/**
 * Encargar trabajo a un agente: eliges QUÉ quieres; el agente pone el CÓMO (su manual).
 * Debajo, la cola del agente en vivo: si la tomó, si la está haciendo, qué entregó o por qué falló.
 */
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  Link2,
  Loader2,
  PackageSearch,
  PenLine,
  Send,
  Target,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useReadinessMap } from '@/components/agent-readiness';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AGENT_PARAMS } from '@/data/agent-params';
import { useAgentParams } from '@/data/manuals';
import type { AgentName } from '@/lib/labels';
import { useData } from '@/data/store';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

const field =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/15';

interface Form {
  idiomas: string;
  nicho: string;
  product: string;
  url: string;
  title: string;
  notes: string;
}
interface Playbook {
  id: string;
  icon: typeof Compass;
  label: string;
  help: string;
  recommended?: boolean;
  does: string[];
  delivers: string;
  ready: (f: Form) => boolean;
  build: (f: Form) => { title: string; extra: string; product_id?: string };
}

// Encargos de Hugo: cada uno dice qué hará y qué recibirás. El método lo pone su manual.
const HUGO: Playbook[] = [
  {
    id: 'ronda_abierta',
    icon: Compass,
    label: 'Ronda abierta',
    help: 'Que busque los mejores productos en todas sus plataformas, sin nicho fijo.',
    recommended: true,
    does: [
      'Comprueba sus sesiones en Hotmart, Whop y ClickBank',
      'Revisa los rankings y todas las categorías, sin repetir nichos que ya dieron cero',
      'Descarta lo excluido y lo que no cumple ticket, temperatura o reseñas',
      'Calcula la economía de cada candidato y aplica la puerta',
    ],
    delivers:
      'Informe de ronda con ranking, descartes y recomendación; un brief por cada producto que pase la puerta.',
    ready: () => true,
    build: (f) => ({
      title: 'Ronda abierta: los mejores productos de todas las plataformas',
      extra: `Encargo: ronda_abierta\nIdiomas: ${f.idiomas}\nSin nicho fijo: usa la búsqueda abierta de tu manual.`,
    }),
  },
  {
    id: 'ronda_nicho',
    icon: Target,
    label: 'Ronda en un nicho',
    help: 'Tienes una intuición sobre un mercado y quieres que la pruebe.',
    does: [
      'Convierte tu idea en una tesis que se pueda comprobar o descartar',
      'Busca en ese nicho en todas sus plataformas e idiomas',
      'Calcula la economía y aplica la puerta a cada candidato',
    ],
    delivers:
      'Informe de ronda que confirma o descarta la tesis, con briefs de lo que pase la puerta.',
    ready: (f) => f.nicho.trim().length >= 3,
    build: (f) => ({
      title: `Ronda en el nicho: ${f.nicho.trim()}`,
      extra: `Encargo: ronda_nicho\nNicho: ${f.nicho.trim()}\nIdiomas: ${f.idiomas}`,
    }),
  },
  {
    id: 'verificar_producto',
    icon: PackageSearch,
    label: 'Completar un producto',
    help: 'Un producto ya registrado al que le faltan datos para pasar la puerta.',
    does: [
      'Busca en el panel de la plataforma los datos que faltan',
      'Verifica el precio real en el checkout',
      'Si un dato solo se consigue afiliándose, te lo pide como «Pendiente de OK de un socio»',
    ],
    delivers: 'La ficha del producto actualizada y, si pasa la puerta, su brief.',
    ready: (f) => Boolean(f.product),
    build: (f) => ({
      title: `Completar y verificar ${f.product}`,
      extra: `Encargo: verificar_producto\nProducto: ${f.product}\nSolo este producto: no abras búsqueda nueva.`,
      product_id: f.product,
    }),
  },
  {
    id: 'analizar_enlace',
    icon: Link2,
    label: 'Analizar un producto que viste',
    help: 'Encontraste un producto (en cualquier plataforma) y quieres saber si vale la pena.',
    does: [
      'Identifica la plataforma, el productor y la oferta real',
      'Verifica precio, comisión, reseñas y reglas de tráfico',
      'Calcula la economía y aplica la puerta',
    ],
    delivers: 'Veredicto con su economía: lo registra como producto si merece seguimiento.',
    ready: (f) => /^https?:\/\/\S+\.\S+/.test(f.url.trim()),
    build: (f) => ({
      title: `Analizar producto: ${
        f.url
          .trim()
          .replace(/^https?:\/\//, '')
          .split('/')[0]
      }`,
      extra: `Encargo: analizar_enlace\nEnlace: ${f.url.trim()}\nSolo este producto: no abras búsqueda nueva.`,
    }),
  },
  {
    id: 'libre',
    icon: PenLine,
    label: 'Otra cosa',
    help: 'Algo distinto, escrito con tus palabras.',
    does: ['Lo interpreta con las reglas de su manual'],
    delivers: 'Una entrega para Aprobaciones.',
    ready: (f) => f.title.trim().length >= 5,
    build: (f) => ({ title: f.title.trim(), extra: f.notes.trim() }),
  },
];

const GENERIC: Playbook[] = [
  {
    ...(HUGO[4] as Playbook),
    recommended: true,
  },
];

export function TaskAssign({ agentKey, agentName }: { agentKey: string; agentName: string }) {
  const { products } = useData();
  const isHugo = agentKey === 'cazador';
  const specials = isHugo ? HUGO.filter((x) => x.id !== 'ronda_abierta') : GENERIC;
  const [pick, setPick] = useState(specials[0]?.id ?? 'libre');
  const [showSpecial, setShowSpecial] = useState(!isHugo);
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { values } = useAgentParams(agentKey);
  const idiomas = (values?.idiomas as string[] | undefined)?.join(' e ') || 'Español e inglés';
  const def = (id: string) => AGENT_PARAMS[agentKey as AgentName]?.find((x) => x.id === id)?.value;
  const perDay = Number(values?.max_rondas_dia ?? def('max_rondas_dia') ?? 0);
  const irisQueue = Number(values?.cola_iris ?? def('cola_iris') ?? 5);
  const [f, setF] = useState<Form>({
    idiomas,
    nicho: '',
    product: '',
    url: '',
    title: '',
    notes: '',
  });
  const [sent, setSent] = useState(0);
  const ready = useReadinessMap([agentKey]);
  const notReady = agentKey in ready && !ready[agentKey];
  const p = specials.find((x) => x.id === pick) ?? specials[0];
  const open = HUGO[0] as Playbook;
  if (!p) return null;

  const send = async (pb: Playbook, priority: number) => {
    const b = pb.build({ ...f, idiomas });
    if (isPreview || !supabase) {
      toast.success(`Vista previa: ${agentName} recibiría «${b.title}»`);
      return;
    }
    setBusy(true);
    const { error } = await supabase.from('tasks').insert({
      agent: agentKey,
      title: b.title,
      extra_instructions: b.extra || null,
      product_id: b.product_id ?? null,
      priority,
      status: 'lista',
    });
    setBusy(false);
    if (error) return toast.error('No se pudo encargar', { description: error.message });
    toast.success(`Encargado a ${agentName}`, { description: 'Lo verás abajo, en su cola.' });
    setF((x) => ({ ...x, nicho: '', url: '', title: '', notes: '' }));
    setSent((n) => n + 1);
  };

  const active = products.filter((x) => x.status !== 'descartado');

  return (
    <div className="space-y-5">
      {notReady ? (
        <p className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft/60 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
          <span>
            <strong>{agentName} no está listo.</strong> Lo que encargues quedará en cola hasta que
            completes su Preparación.
          </span>
        </p>
      ) : null}

      {isHugo ? (
        <Card className="border-accent/40">
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <Compass className="mt-0.5 size-6 shrink-0 text-accent-text" aria-hidden />
              <div>
                <p className="font-semibold text-text">
                  {perDay > 0
                    ? `Hugo busca solo mientras la oficina está abierta (hasta ${perDay} ${perDay === 1 ? 'ronda' : 'rondas'} al día)`
                    : 'El piloto automático de Hugo está apagado'}
                </p>
                <p className="mt-1 text-sm text-text-2">
                  Busca los mejores productos en todas sus plataformas, en {idiomas.toLowerCase()},
                  sin los nichos excluidos. No tienes que pedírselo: lo que encuentra pasa directo a
                  Iris y tú decides sobre su veredicto. Se detiene si Iris acumula {irisQueue}{' '}
                  productos pendientes. Los topes se cambian en Parámetros.
                </p>
              </div>
            </div>
            <div className="grid gap-4 rounded-xl bg-surface-2/60 px-4 py-3 text-sm sm:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="font-medium text-text">Qué hace en cada ronda</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-text-2">
                  {open.does.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-medium text-text">Qué recibes</p>
                <p className="mt-1 text-text-2">{open.delivers}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-text-3">¿No quieres esperar a la próxima ronda?</p>
              <Button loading={busy} onClick={() => void send(open, 85)}>
                <Compass aria-hidden />
                Buscar ahora
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-sm text-text-2">
          El trabajo de {agentName} llega solo: cuando apruebas el paso anterior de la cadena, el
          sistema le crea la tarea. Aquí puedes pedirle algo adicional.
        </p>
      )}

      {isHugo ? (
        <button
          onClick={() => setShowSpecial((v) => !v)}
          aria-expanded={showSpecial}
          className="text-sm font-medium text-accent-text hover:underline"
        >
          {showSpecial
            ? 'Ocultar encargos especiales'
            : 'Encargos especiales: un nicho, un producto o un enlace'}
        </button>
      ) : null}

      {showSpecial ? (
        <>
          {specials.length > 1 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {specials.map((x) => (
                <button
                  key={x.id}
                  onClick={() => setPick(x.id)}
                  aria-pressed={pick === x.id}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
                    pick === x.id
                      ? 'border-accent bg-accent-soft/60'
                      : 'border-border bg-surface hover:bg-surface-2',
                  )}
                >
                  <x.icon
                    className={cn(
                      'mt-0.5 size-5 shrink-0',
                      pick === x.id ? 'text-accent-text' : 'text-text-3',
                    )}
                    aria-hidden
                  />
                  <span>
                    <span className="block text-sm font-medium text-text">{x.label}</span>
                    <span className="mt-0.5 block text-xs text-text-2">{x.help}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <Card>
            <CardContent className="space-y-4">
              {pick === 'ronda_nicho' ? (
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">¿Qué nicho quieres probar?</span>
                  <input
                    value={f.nicho}
                    onChange={(e) => setF({ ...f, nicho: e.target.value })}
                    placeholder="ej.: fotografía con el celular, idiomas para viajeros…"
                    className={cn(field, 'h-10')}
                  />
                </label>
              ) : pick === 'verificar_producto' ? (
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">¿Qué producto?</span>
                  <select
                    value={f.product}
                    onChange={(e) => setF({ ...f, product: e.target.value })}
                    className={cn(field, 'h-10')}
                  >
                    <option value="">Elige un producto…</option>
                    {active.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.id} · {x.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : pick === 'analizar_enlace' ? (
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">Enlace del producto</span>
                  <input
                    value={f.url}
                    onChange={(e) => setF({ ...f, url: e.target.value })}
                    placeholder="https://…"
                    className={cn(field, 'h-10')}
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  <input
                    value={f.title}
                    onChange={(e) => setF({ ...f, title: e.target.value })}
                    placeholder={`Qué quieres que haga ${agentName}`}
                    className={cn(field, 'h-10')}
                  />
                  <textarea
                    value={f.notes}
                    onChange={(e) => setF({ ...f, notes: e.target.value })}
                    rows={3}
                    placeholder="Contexto (opcional)"
                    className={cn(field, 'py-2.5')}
                  />
                </div>
              )}

              <div className="grid gap-4 rounded-xl bg-surface-2/60 px-4 py-3 text-sm sm:grid-cols-[1.4fr_1fr]">
                <div>
                  <p className="font-medium text-text">Qué hará {agentName}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-text-2">
                    {p.does.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-text">Qué recibirás</p>
                  <p className="mt-1 text-text-2">{p.delivers}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-sm text-text-2">
                  <input
                    type="checkbox"
                    checked={urgent}
                    onChange={(e) => setUrgent(e.target.checked)}
                  />
                  Que sea lo primero que haga
                </label>
                <Button
                  className="ml-auto"
                  variant="secondary"
                  loading={busy}
                  disabled={!p.ready(f)}
                  onClick={() => void send(p, urgent ? 85 : 50)}
                >
                  <Send aria-hidden />
                  Encargar a {agentName}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}

      <AgentQueue agentKey={agentKey} agentName={agentName} refresh={sent} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cola del agente: qué pasó con cada encargo
type TaskStatus =
  | 'pendiente'
  | 'lista'
  | 'en_curso'
  | 'esperando_aprobacion'
  | 'aprobada'
  | 'rechazada'
  | 'fallida'
  | 'cancelada';
interface TaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  failures: number;
  failure_reason: string | null;
  created_at: string;
  claimed_at: string | null;
}
const STATE: Record<
  TaskStatus,
  {
    label: string;
    tone: 'neutral' | 'info' | 'accent' | 'warning' | 'success' | 'danger';
    icon: typeof Clock;
  }
> = {
  pendiente: { label: 'Espera una aprobación previa', tone: 'neutral', icon: Clock },
  lista: { label: 'En cola', tone: 'neutral', icon: Clock },
  en_curso: { label: 'Trabajando', tone: 'accent', icon: Loader2 },
  esperando_aprobacion: {
    label: 'Entregada · revisa Aprobaciones',
    tone: 'warning',
    icon: CheckCircle2,
  },
  aprobada: { label: 'Aprobada', tone: 'success', icon: CheckCircle2 },
  rechazada: { label: 'Rechazada', tone: 'danger', icon: XCircle },
  fallida: { label: 'No pudo hacerla', tone: 'danger', icon: XCircle },
  cancelada: { label: 'Cancelada', tone: 'neutral', icon: XCircle },
};
const when = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

function AgentQueue({
  agentKey,
  agentName,
  refresh,
}: {
  agentKey: string;
  agentName: string;
  refresh: number;
}) {
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [lastRun, setLastRun] = useState<string | null | undefined>(undefined);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const [{ data: t }, { data: r }] = await Promise.all([
      supabase
        .from('tasks')
        .select('id,title,status,failures,failure_reason,created_at,claimed_at')
        .eq('agent', agentKey)
        .order('created_at', { ascending: false })
        .limit(8),
      supabase
        .from('agent_runs')
        .select('started_at')
        .order('started_at', { ascending: false })
        .limit(1),
    ]);
    setRows((t ?? []) as TaskRow[]);
    setLastRun((r?.[0] as { started_at: string } | undefined)?.started_at ?? null);
  }, [agentKey]);
  useEffect(() => {
    void load();
  }, [load, refresh]);
  useEffect(() => {
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`cola-${agentKey}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => void load())
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [agentKey, load]);

  const waiting = rows.some((r) => r.status === 'lista');
  const stale =
    lastRun === null || (lastRun && Date.now() - new Date(lastRun).getTime() > 24 * 3600_000);

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-md font-semibold text-text">Cola de {agentName}</h3>
        {lastRun !== undefined ? (
          <span className={cn('text-xs', stale ? 'text-warning-text' : 'text-text-3')}>
            Último turno del despachador: {lastRun ? when(lastRun) : 'nunca'}
          </span>
        ) : null}
      </div>
      {waiting && stale ? (
        <p className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft/60 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
          <span>
            Hay encargos en cola, pero el despachador no ha corrido en más de 24 horas. Los agentes
            solo trabajan cuando corre un turno: revisa que el computador del despachador esté
            encendido con la app de Claude abierta.
          </span>
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-text-3">
          {isPreview
            ? 'En la vista previa no hay cola real.'
            : `${agentName} no tiene encargos todavía.`}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {rows.map((r) => {
            const s = STATE[r.status];
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <s.icon
                  className={cn(
                    'mt-0.5 size-4 shrink-0 text-text-3',
                    r.status === 'en_curso' && 'animate-spin text-accent-text',
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text">{r.title}</p>
                  <p className="text-xs text-text-3">
                    Encargado {when(r.created_at)}
                    {r.claimed_at ? ` · tomado ${when(r.claimed_at)}` : ''}
                  </p>
                  {r.failure_reason && r.status !== 'aprobada' ? (
                    <p className="mt-1 text-xs text-danger-text">
                      {r.status === 'fallida' ? 'Motivo: ' : `Intento fallido (${r.failures}): `}
                      {r.failure_reason}
                    </p>
                  ) : null}
                </div>
                {r.status === 'esperando_aprobacion' ? (
                  <a href="#aprobaciones">
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </a>
                ) : (
                  <Badge tone={s.tone}>{s.label}</Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
