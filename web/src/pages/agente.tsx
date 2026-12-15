import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Check,
  ExternalLink,
  GitPullRequest,
  History,
  ListChecks,
  Lock,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { Markdown } from '@/components/markdown';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AgentAvatar } from '@/components/agent-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { AGENT_PARAMS, type Param } from '@/data/agent-params';
import { guideFor, isTechnicalSection } from '@/data/manual-guide';
import { agentBySlug } from '@/data/agents';
import type { AgentName } from '@/lib/labels';
import {
  CRITICAL,
  joinSections,
  lineDiff,
  splitSections,
  useAgentManual,
  useAgentParams,
  type ChangeRequest,
  type ParamValues,
  type Section,
} from '@/data/manuals';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

const REPO = 'https://github.com/clipoidoficial/ClipOid-Oficial';
type Tab = string;

/** Lo mínimo que necesita el espacio de trabajo de un agente. */
export interface WorkspaceAgent {
  key: string;
  name: string;
  role: string;
  tagline: string;
  status: 'probado' | 'escrito';
  step?: number;
}
type AgentProfile = WorkspaceAgent;
export interface ExtraTab {
  id: string;
  label: string;
  icon: typeof History;
  render: (goTo: (tab: string) => void) => React.ReactNode;
}
const field =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/15';
const fmtDate = (s: string) =>
  new Date(s).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export function AgentePage({ slug }: { slug: string }) {
  const a = agentBySlug(slug);
  if (!a)
    return (
      <Card>
        <EmptyState
          title="Agente no encontrado"
          description="Vuelve al equipo y elige uno."
          action={
            <a href="#oficina" className="text-sm text-accent-text">
              Ver agentes
            </a>
          }
        />
      </Card>
    );
  return <Profile key={a.slug} a={{ ...a, status: a.manual }} />;
}

export function AgentWorkspace({
  a,
  extraTabs = [],
  leadingTabs = [],
  embedded = false,
}: {
  a: WorkspaceAgent;
  extraTabs?: ExtraTab[];
  leadingTabs?: ExtraTab[];
  embedded?: boolean;
}) {
  return <Profile a={a} extraTabs={extraTabs} leadingTabs={leadingTabs} embedded={embedded} />;
}

function Profile({
  a,
  extraTabs = [],
  leadingTabs = [],
  embedded = false,
}: {
  a: AgentProfile;
  extraTabs?: ExtraTab[];
  leadingTabs?: ExtraTab[];
  embedded?: boolean;
}) {
  const m = useAgentManual(a.key);
  const [tab, setTab] = useState<Tab>(leadingTabs[0]?.id ?? 'manual');
  const custom = [...leadingTabs, ...extraTabs];
  const name = (id: string | null) => (id ? (m.people[id] ?? 'un socio') : '—');
  return (
    <>
      {embedded ? null : (
        <>
          <a
            href="#oficina"
            className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Agentes
          </a>
          <div className="mb-6 flex flex-wrap items-center gap-5">
            {a.step ? <AgentAvatar agent={a.key as AgentName} size={88} /> : null}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{a.name}</h1>
                <Badge tone={a.status === 'probado' ? 'success' : 'warning'}>
                  {a.status === 'probado' ? 'Probado en 6 rondas' : 'Escrito · falta probar'}
                </Badge>
              </div>
              <p className="text-text-2">
                {a.role}
                {a.step ? ` · paso ${a.step} de la cadena` : ' · agente de apoyo'}
              </p>
              <p className="mt-1 text-sm text-text-3">{a.tagline}</p>
            </div>
          </div>
        </>
      )}

      {m.pending ? (
        <PendingBanner
          selfApproval={m.selfApproval}
          req={m.pending}
          me={m.me}
          name={name}
          current={m.config?.content ?? ''}
          onDone={m.reload}
        />
      ) : null}

      <div
        role="tablist"
        aria-label="Secciones del agente"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {(
          [
            ...leadingTabs.map((t) => [t.id, t.label, t.icon] as const),
            ['manual', 'Manual', ListChecks],
            ['parametros', 'Parámetros', SlidersHorizontal],
            ...extraTabs.map((t) => [t.id, t.label, t.icon] as const),
            ['historial', 'Historial', History],
          ] as const
        ).map(([k, l, I]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              '-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm text-text-2 hover:text-text',
              tab === k && 'border-accent font-medium text-text',
            )}
          >
            <I className="size-4" aria-hidden />
            {l}
          </button>
        ))}
      </div>

      {m.loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : tab === 'manual' ? (
        m.config ? (
          <Manual
            a={a}
            content={m.config.content}
            baseHash={m.config.content_hash}
            locked={Boolean(m.pending)}
            selfApproval={m.selfApproval}
            onSent={m.reload}
          />
        ) : (
          <Card>
            <EmptyState
              title="Manual aún no sincronizado"
              description="Se copiará desde GitHub en cuanto la sincronización de agentes esté configurada (docs/agentes-setup.md)."
            />
          </Card>
        )
      ) : tab === 'parametros' ? (
        <Params a={a} />
      ) : custom.find((t) => t.id === tab) ? (
        custom.find((t) => t.id === tab)?.render((t) => setTab(t as Tab))
      ) : (
        <HistoryTab requests={m.requests} history={m.history} name={name} />
      )}
    </>
  );
}

// ------------------------------------------------------------- manual

function Manual({
  a,
  content,
  baseHash,
  locked,
  selfApproval,
  onSent,
}: {
  a: AgentProfile;
  content: string;
  baseHash: string;
  locked: boolean;
  selfApproval: boolean;
  onSent: () => void;
}) {
  const original = useMemo(() => splitSections(content), [content]);
  const [sections, setSections] = useState<Section[]>(original.sections);
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState(false);
  useEffect(() => setSections(original.sections), [original]);
  const critical = CRITICAL[a.key] ?? [];
  const draft = joinSections(original.preamble, sections);
  const changed = sections.map((s, i) => s.body !== original.sections[i]?.body);
  const nChanged = changed.filter(Boolean).length;
  const missing = critical.filter((c) => !draft.includes(c));
  // Lista de calidad: una comprobación por sección que tenga guía
  const quality = sections
    .filter((s) => !isTechnicalSection(s.title))
    .map((s) => ({ s, g: guideFor(s.title) }))
    .filter((x) => x.g?.check)
    .map(({ s, g }) => ({ label: g?.check?.label ?? '', ok: g?.check?.test(s.body) ?? true }));
  const qualityOk = quality.filter((q) => q.ok).length;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[220px_1fr]">
      <nav aria-label="Índice del manual" className="hidden xl:block">
        <ol className="sticky top-20 space-y-0.5 text-sm">
          {sections.map((s, i) => (
            <li key={s.title}>
              <a
                href={`#sec-${i}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(`sec-${i}`)?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={cn(
                  'block truncate rounded-md px-2 py-1.5 text-text-2 hover:bg-surface-2 hover:text-text',
                  changed[i] && 'font-medium text-accent-text',
                )}
              >
                {isTechnicalSection(s.title) ? '⚙ Técnico (sistema)' : s.title.replace(/[`*]/g, '')}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="min-w-0 space-y-4">
        {!editing ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-sm">
            <span className="text-text-2">
              Este es el manual que usa {a.name}.{' '}
              {selfApproval
                ? 'Al guardar un cambio, el agente lo usa desde su siguiente ejecución.'
                : 'Los cambios los aprueba el otro socio antes de aplicarse.'}
            </span>
            <Button
              size="sm"
              disabled={locked}
              onClick={() => setEditing(true)}
              title={locked ? 'Hay un cambio pendiente de revisión' : undefined}
            >
              <Pencil aria-hidden />
              Editar manual
            </Button>
          </div>
        ) : (
          <Card className="border-accent/40">
            <CardContent>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-md font-semibold">Calidad del manual</h2>
                <Badge tone={qualityOk === quality.length ? 'success' : 'warning'}>
                  {qualityOk} de {quality.length} en orden
                </Badge>
              </div>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {quality.map((q) => (
                  <li key={q.label} className="flex items-start gap-2 text-sm">
                    {q.ok ? (
                      <CheckCircle2
                        className="mt-0.5 size-4 shrink-0 text-success-text"
                        aria-label="Bien"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 size-4 shrink-0 text-warning-text"
                        aria-label="Revisar"
                      />
                    )}
                    <span className={q.ok ? 'text-text-2' : 'text-text'}>{q.label}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2 text-sm">
                  {missing.length ? (
                    <AlertTriangle
                      className="mt-0.5 size-4 shrink-0 text-danger-text"
                      aria-label="Falta"
                    />
                  ) : (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-success-text"
                      aria-label="Bien"
                    />
                  )}
                  <span className={missing.length ? 'text-danger-text' : 'text-text-2'}>
                    Las reglas protegidas siguen intactas
                  </span>
                </li>
              </ul>
              <p className="mt-3 text-xs text-text-3">
                Cada sección explica qué poner y trae un ejemplo. Escribe en frases cortas: el
                agente sigue el manual al pie de la letra.
              </p>
            </CardContent>
          </Card>
        )}
        {sections.map((s, i) => {
          if (isTechnicalSection(s.title))
            return (
              <Card
                key={s.title}
                id={`sec-${i}`}
                className="scroll-mt-20 border-dashed bg-surface-2/40"
              >
                <CardContent>
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                      <Lock className="size-4 text-text-3" aria-hidden />
                      <span className="text-md font-semibold">Funcionamiento técnico</span>
                      <Badge>Lo mantiene el sistema</Badge>
                      <span className="ml-auto text-xs text-accent-text">Ver detalles</span>
                    </summary>
                    <p className="mt-3 text-sm text-text-2">
                      Traduce lo de arriba a las funciones de la base de datos y a los formatos de
                      entrega. No necesitas editarlo: cuando cambias cómo piensa {a.name}, el
                      sistema se ocupa de esta parte.
                    </p>
                    <div className="mt-3 border-t border-border pt-3 opacity-80">
                      <Markdown text={s.body} />
                    </div>
                  </details>
                </CardContent>
              </Card>
            );
          const guide = guideFor(s.title);
          const protectedHere = critical.filter((c) => original.sections[i]?.body.includes(c));
          return (
            <Card
              key={s.title}
              id={`sec-${i}`}
              className={cn('scroll-mt-20', changed[i] && 'border-accent/60 ring-2 ring-accent/10')}
            >
              <CardContent>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="text-md font-semibold">{s.title.replace(/[`*]/g, '')}</h2>
                  {protectedHere.length ? (
                    <Badge tone="danger">
                      <Lock className="size-3" aria-hidden />
                      Reglas protegidas
                    </Badge>
                  ) : null}
                  {changed[i] ? <Badge tone="accent">Modificada</Badge> : null}
                </div>
                {editing && guide ? (
                  <div className="mb-3 rounded-lg bg-info-soft px-3 py-2.5 text-sm text-info-text">
                    <p>{guide.what}</p>
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-xs font-medium">
                        Ver un ejemplo
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap rounded-md bg-surface p-2.5 font-mono text-[12px] text-text-2">
                        {guide.example}
                      </pre>
                    </details>
                  </div>
                ) : null}
                {editing ? (
                  <textarea
                    aria-label={`Contenido de ${s.title}`}
                    value={s.body}
                    spellCheck
                    onChange={(e) =>
                      setSections((xs) =>
                        xs.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)),
                      )
                    }
                    rows={Math.min(28, Math.max(5, s.body.split('\n').length + 1))}
                    className={cn(field, 'py-3 text-sm leading-relaxed')}
                  />
                ) : (
                  <Markdown text={s.body} />
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {editing ? (
        <div className="fixed inset-x-0 bottom-16 z-40 px-4 lg:bottom-4 lg:left-[232px]">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3 pl-5 shadow-lg">
            <span className="flex-1 text-sm">
              <span className="font-medium">Editando el manual de {a.name}</span>
              <span
                className={cn('block text-xs', missing.length ? 'text-danger-text' : 'text-text-3')}
              >
                {missing.length
                  ? `Falta una regla protegida: «${missing[0]}»`
                  : nChanged
                    ? `${nChanged} ${nChanged === 1 ? 'sección modificada' : 'secciones modificadas'}`
                    : 'Sin cambios todavía'}
              </span>
            </span>
            <Button
              variant="ghost"
              onClick={() => {
                setSections(original.sections);
                setEditing(false);
              }}
            >
              <RotateCcw aria-hidden />
              Descartar
            </Button>
            <Button disabled={!nChanged || missing.length > 0} onClick={() => setReview(true)}>
              <GitPullRequest aria-hidden />
              {selfApproval ? 'Revisar y guardar' : 'Revisar y enviar'}
            </Button>
          </div>
        </div>
      ) : null}

      <ProposeDialog
        open={review}
        onOpenChange={setReview}
        a={a}
        before={content}
        after={draft}
        baseHash={baseHash}
        changedTitles={sections.filter((_, i) => changed[i]).map((s) => s.title)}
        selfApproval={selfApproval}
        onSent={() => {
          setReview(false);
          setEditing(false);
          onSent();
        }}
      />
    </div>
  );
}

function DiffView({ before, after }: { before: string; after: string }) {
  const lines = lineDiff(before, after);
  // Solo lo que cambia, con una línea de contexto
  const keep = lines.map(
    (l, i) =>
      l.kind !== 'same' ||
      (lines[i - 1]?.kind !== undefined && lines[i - 1]?.kind !== 'same') ||
      (lines[i + 1]?.kind !== undefined && lines[i + 1]?.kind !== 'same'),
  );
  return (
    <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-surface-2 p-3 text-[12px] leading-relaxed">
      {lines.map((l, i) =>
        keep[i] ? (
          <div
            key={i}
            className={cn(
              'whitespace-pre-wrap px-1',
              l.kind === 'add' && 'bg-success-soft text-success-text',
              l.kind === 'del' && 'bg-danger-soft text-danger-text line-through decoration-1',
            )}
          >
            {l.kind === 'add' ? '+ ' : l.kind === 'del' ? '− ' : '  '}
            {l.text || ' '}
          </div>
        ) : null,
      )}
    </pre>
  );
}

function ProposeDialog({
  open,
  onOpenChange,
  a,
  before,
  after,
  baseHash,
  changedTitles,
  selfApproval,
  onSent,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  a: AgentProfile;
  before: string;
  after: string;
  baseHash: string;
  changedTitles: string[];
  selfApproval: boolean;
  onSent: () => void;
}) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (apply: boolean) => {
    if (isPreview || !supabase) {
      toast(
        apply
          ? 'Vista previa: en el panel real se aplicaría al instante.'
          : 'Vista previa: en el panel real se enviaría a revisión.',
      );
      return onSent();
    }
    setBusy(true);
    const { data: id, error } = await supabase.rpc('propose_agent_change', {
      p_agent: a.key,
      p_content: after,
      p_base_hash: baseHash,
      p_reason: why.trim(),
      p_changes: changedTitles.map((t) => ({
        kind: 'mod',
        text: `Sección: ${t.replace(/[`*]/g, '')}`,
      })),
    });
    if (error) {
      setBusy(false);
      return toast.error('No se pudo guardar', { description: error.message });
    }
    if (apply) {
      const r = await supabase.rpc('review_agent_change', {
        p_id: id as string,
        p_decision: 'aprobada',
        p_comment: null,
      });
      if (r.error) {
        setBusy(false);
        return toast.error('Se guardó como propuesta pero no se pudo aplicar', {
          description: r.error.message,
        });
      }
    }
    setBusy(false);
    setWhy('');
    toast.success(apply ? 'Cambio aplicado' : 'Cambio enviado a tu socio', {
      description: apply
        ? `${a.name} lo usa desde su siguiente ejecución. GitHub guardará la copia.`
        : 'Lo verá en la ficha del agente para aprobarlo.',
    });
    onSent();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Cambios en el manual de ${a.name}`}
      description={`Secciones: ${changedTitles.map((t) => t.replace(/[`*]/g, '')).join(' · ')}. En rojo lo que quitas; en verde lo que añades.`}
    >
      <DiffView before={before} after={after} />
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium">¿Por qué el cambio?</span>
        <input
          id="propose-why"
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder="Ej.: después de R6, priorizar oficios con lanzamiento"
          className={cn(field, 'h-10')}
        />
      </label>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Seguir editando
        </Button>
        <Button
          variant={selfApproval ? 'secondary' : 'primary'}
          loading={busy}
          disabled={why.trim().length < 5}
          onClick={() => void send(false)}
        >
          <GitPullRequest aria-hidden />
          Enviar a mi socio
        </Button>
        {selfApproval ? (
          <Button loading={busy} disabled={why.trim().length < 5} onClick={() => void send(true)}>
            <Check aria-hidden />
            Guardar y aplicar
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------- revisión
function PendingBanner({
  req,
  me,
  name,
  current,
  selfApproval,
  onDone,
}: {
  selfApproval: boolean;
  req: ChangeRequest;
  me: string | null;
  name: (id: string | null) => string;
  current: string;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = req.proposed_by === me;
  const decide = async (decision: 'aprobada' | 'rechazada' | 'retirada') => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.rpc('review_agent_change', {
      p_id: req.id,
      p_decision: decision,
      p_comment: comment.trim() || null,
    });
    setBusy(false);
    if (error) return toast.error('No se pudo guardar', { description: error.message });
    setOpen(false);
    toast.success(
      decision === 'aprobada'
        ? 'Cambio aplicado: el agente lo usa desde su siguiente ejecución'
        : decision === 'rechazada'
          ? 'Cambio rechazado'
          : 'Cambio retirado',
    );
    onDone();
  };
  const approved = req.status === 'aprobada';
  return (
    <div
      className={cn(
        'mb-6 flex flex-wrap items-center gap-3 rounded-xl border p-4',
        approved ? 'border-success/40 bg-success-soft' : 'border-warning/50 bg-warning-soft',
      )}
    >
      <GitPullRequest
        className={cn('size-5', approved ? 'text-success-text' : 'text-warning-text')}
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-text">
          {approved
            ? 'Cambio aprobado · se publica en la próxima sincronización (máx. 2 h)'
            : `Cambio pendiente de revisión · propuesto por ${name(req.proposed_by)}`}
        </p>
        <p className="text-text-2">
          «{req.reason}» · {fmtDate(req.created_at)}
        </p>
      </div>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Ver cambios
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Cambio propuesto"
        description={`${name(req.proposed_by)}: «${req.reason}»`}
      >
        <DiffView before={current} after={req.proposed_content} />
        {!approved && !mine ? (
          <>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">
                Comentario{' '}
                <span className="font-normal text-text-3">(obligatorio si rechazas)</span>
              </span>
              <input
                id="review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className={cn(field, 'h-10')}
              />
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button
                variant="reject"
                size="lg"
                loading={busy}
                disabled={!comment.trim()}
                onClick={() => void decide('rechazada')}
              >
                <X aria-hidden />
                Rechazar
              </Button>
              <Button
                variant="approve"
                size="lg"
                loading={busy}
                onClick={() => void decide('aprobada')}
              >
                <Check aria-hidden />
                Aprobar
              </Button>
            </div>
          </>
        ) : !approved && mine ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-2">
              {selfApproval
                ? 'Puedes aplicarlo tú mismo o esperar a que lo revise tu socio.'
                : 'Lo aprueba tu socio. Puedes retirarlo si ya no lo necesitas.'}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" loading={busy} onClick={() => void decide('retirada')}>
                <Undo2 aria-hidden />
                Retirar
              </Button>
              {selfApproval ? (
                <Button loading={busy} onClick={() => void decide('aprobada')}>
                  <Check aria-hidden />
                  Aplicar
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------- parámetros
function Params({ a }: { a: AgentProfile }) {
  const defs = (AGENT_PARAMS as Record<string, Param[]>)[a.key] ?? [];
  const { values, save } = useAgentParams(a.key);
  const initial = useMemo<ParamValues>(
    () => Object.fromEntries(defs.map((d) => [d.id, (values ?? {})[d.id] ?? d.value])),
    [defs, values],
  );
  const [draft, setDraft] = useState<ParamValues>(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(initial), [initial]);
  const dirty = defs
    .filter((d) => JSON.stringify(draft[d.id]) !== JSON.stringify(initial[d.id]))
    .map((d) => d.id);
  if (values === undefined) return <Skeleton className="h-64 w-full" />;
  const set = (id: string, v: ParamValues[string]) => setDraft((x) => ({ ...x, [id]: v }));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Parámetros</CardTitle>
          <CardDescription>
            Ajustes de trabajo. Se aplican desde la siguiente ejecución y quedan en la actividad con
            tu nombre.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="p-0 pt-3">
        <ul className="divide-y divide-border">
          {defs.map((d) => (
            <ParamRow
              key={d.id}
              d={d}
              value={draft[d.id]}
              dirty={dirty.includes(d.id)}
              onChange={(v) => set(d.id, v)}
            />
          ))}
        </ul>
        <div className="flex items-center justify-end gap-3 border-t border-border px-5 py-4">
          {dirty.length ? (
            <span className="mr-auto text-sm text-text-2">
              {dirty.length} {dirty.length === 1 ? 'cambio' : 'cambios'} sin guardar
            </span>
          ) : null}
          <Button variant="ghost" disabled={!dirty.length} onClick={() => setDraft(initial)}>
            Descartar
          </Button>
          <Button
            loading={busy}
            disabled={!dirty.length}
            onClick={async () => {
              setBusy(true);
              const err = await save(draft);
              setBusy(false);
              if (err) toast.error(err);
              else
                toast.success(
                  isPreview
                    ? 'Vista previa: en el panel real se guardaría'
                    : 'Parámetros guardados',
                );
            }}
          >
            Guardar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ParamRow({
  d,
  value,
  dirty,
  onChange,
}: {
  d: Param;
  value: ParamValues[string] | undefined;
  dirty: boolean;
  onChange: (v: ParamValues[string]) => void;
}) {
  const [chip, setChip] = useState('');
  return (
    <li
      className={cn(
        d.kind === 'chips'
          ? 'grid gap-3 px-5 py-4'
          : 'grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center',
        dirty && 'bg-accent-soft/50',
      )}
    >
      <div>
        <p className="text-sm font-medium">{d.label}</p>
        <p className="text-xs text-text-3">{d.help}</p>
      </div>
      <div className={d.kind === 'chips' ? '' : 'sm:justify-self-end'}>
        {d.kind === 'number' ? (
          <input
            type="number"
            aria-label={d.label}
            value={Number(value)}
            min={d.min}
            max={d.max}
            onChange={(e) => onChange(Number(e.target.value))}
            className={cn(field, 'h-9 w-24 text-right tabular')}
          />
        ) : d.kind === 'toggle' ? (
          <button
            role="switch"
            aria-checked={Boolean(value)}
            aria-label={d.label}
            onClick={() => onChange(!value)}
            className={cn(
              'relative h-6 w-11 rounded-full transition-colors duration-fast',
              value ? 'bg-accent' : 'bg-surface-3',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-fast',
                value ? 'translate-x-[22px]' : 'translate-x-0.5',
              )}
            />
          </button>
        ) : d.kind === 'select' ? (
          <select
            aria-label={d.label}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            className={cn(field, 'h-9 w-auto')}
          >
            {d.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {(value as string[]).map((c) => (
              <Badge key={c} className="h-7 px-3 text-sm">
                {c}
                <button
                  onClick={() => onChange((value as string[]).filter((x) => x !== c))}
                  aria-label={`Quitar ${c}`}
                  className="-mr-1 rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
            <input
              value={chip}
              onChange={(e) => setChip(e.target.value)}
              placeholder="Añadir y Enter"
              aria-label={`Añadir a ${d.label}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && chip.trim()) {
                  e.preventDefault();
                  onChange([...(value as string[]), chip.trim()]);
                  setChip('');
                }
              }}
              className={cn(field, 'h-7 w-36 rounded-full')}
            />
          </div>
        )}
      </div>
    </li>
  );
}

// ------------------------------------------------------------- historial
const STATUS: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info' }
> = {
  pendiente: { label: 'Pendiente', tone: 'warning' },
  aprobada: { label: 'Aprobado', tone: 'info' },
  publicada: { label: 'Publicado', tone: 'success' },
  rechazada: { label: 'Rechazado', tone: 'danger' },
  fallida: { label: 'No se pudo publicar', tone: 'danger' },
  retirada: { label: 'Retirado', tone: 'neutral' },
};

function HistoryTab({
  requests,
  history,
  name,
}: {
  requests: ChangeRequest[];
  history: { commit_sha: string; author: string; synced_at: string }[];
  name: (id: string | null) => string;
}) {
  if (!requests.length && !history.length)
    return (
      <Card>
        <EmptyState
          title="Sin historial todavía"
          description="Aquí verás cada cambio del manual: quién lo propuso, quién lo aprobó y cuándo se aplicó."
        />
      </Card>
    );
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Cambios propuestos</CardTitle>
        </CardHeader>
        <CardContent className="p-0 pt-3">
          {requests.length ? (
            <ul className="divide-y divide-border">
              {requests.map((r) => (
                <li key={r.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS[r.status]?.tone ?? 'neutral'}>
                      {STATUS[r.status]?.label ?? r.status}
                    </Badge>
                    <span className="text-sm font-medium">«{r.reason}»</span>
                  </div>
                  <p className="mt-1 text-xs text-text-3">
                    Propuso {name(r.proposed_by)} · {fmtDate(r.created_at)}
                    {r.reviewed_by ? ` · revisó ${name(r.reviewed_by)}` : ''}
                  </p>
                  {r.review_comment ? (
                    <p className="mt-1 text-sm text-text-2">Comentario: {r.review_comment}</p>
                  ) : null}
                  {r.error ? <p className="mt-1 text-sm text-danger-text">{r.error}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-5 text-sm text-text-3">Ninguno todavía.</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Versiones aplicadas</CardTitle>
        </CardHeader>
        <CardContent className="p-0 pt-3">
          <ul className="divide-y divide-border">
            {history.map((h) => (
              <li
                key={h.commit_sha + h.synced_at}
                className="flex items-center gap-3 px-5 py-3 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block">{h.author}</span>
                  <span className="tabular text-xs text-text-3">{fmtDate(h.synced_at)}</span>
                </span>
                <a
                  href={`${REPO}/commit/${h.commit_sha}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-accent-text hover:underline"
                >
                  {h.commit_sha.slice(0, 7)}
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
