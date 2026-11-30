import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  GitPullRequest,
  History,
  ListChecks,
  Lock,
  Package,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AgentAvatar } from '@/components/agent-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LiveTimeline } from '@/components/ui/timeline';
import { AGENT_PARAMS, PROTECTED_RULES, type Param } from '@/data/agent-params';
import { agentBySlug, type AgentProfile } from '@/data/agents';
import { cn } from '@/lib/utils';

interface Draft {
  mission: string;
  reads: string[];
  process: { title: string; detail: string }[];
  customRules: string[];
  liveSteps: string[];
  params: Param[];
}

const toDraft = (a: AgentProfile): Draft => ({
  mission: a.mission,
  reads: [...a.reads],
  process: a.process.map((p) => ({ ...p })),
  customRules: a.rules.filter((r) => !PROTECTED_RULES.has(r)),
  liveSteps: [...a.liveSteps],
  params: AGENT_PARAMS[a.key].map(
    (p) => ({ ...p, value: Array.isArray(p.value) ? [...p.value] : p.value }) as Param,
  ),
});

type Tab = 'instrucciones' | 'parametros' | 'historial';
const input =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none transition-colors placeholder:text-text-3 focus:border-accent focus:ring-2 focus:ring-accent/15';

export function AgentePage({ slug }: { slug: string }) {
  const a = agentBySlug(slug);
  if (!a)
    return (
      <Card>
        <EmptyState
          title="Agente no encontrado"
          description="Vuelve al equipo y elige uno."
          action={
            <a href="#agentes" className="text-sm text-accent-text">
              Ver agentes
            </a>
          }
        />
      </Card>
    );
  return <Profile key={a.slug} a={a} />;
}

function Profile({ a }: { a: AgentProfile }) {
  const original = useMemo(() => toDraft(a), [a]);
  const [draft, setDraft] = useState<Draft>(original);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<Tab>('instrucciones');
  const [review, setReview] = useState(false);
  const changes = useMemo(() => diff(original, draft), [original, draft]);
  const protectedRules = a.rules.filter((r) => PROTECTED_RULES.has(r));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const discard = () => {
    setDraft(original);
    setEditing(false);
  };

  return (
    <>
      <a
        href="#agentes"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Agentes
      </a>

      {/* Cabecera del agente */}
      <div className="mb-6 flex flex-wrap items-center gap-5">
        <AgentAvatar agent={a.key} size={88} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{a.name}</h1>
            <Badge tone={a.manual === 'probado' ? 'success' : 'warning'}>
              {a.manual === 'probado' ? 'Probado en 6 rondas' : 'Escrito · falta probar'}
            </Badge>
          </div>
          <p className="text-text-2">
            {a.role} · paso {a.step} de la cadena
          </p>
          <p className="mt-1 text-sm text-text-3">{a.tagline}</p>
        </div>
        {!editing ? (
          <Button onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            Editar
          </Button>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label="Secciones del agente"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {(
          [
            ['instrucciones', 'Instrucciones', ListChecks],
            ['parametros', 'Parámetros', SlidersHorizontal],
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

      {tab === 'instrucciones' ? (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-4">
            <Section
              icon={BookOpen}
              title="Misión"
              hint="Qué consigue este agente, en una o dos frases."
              changed={changes.mission}
            >
              {editing ? (
                <div>
                  <textarea
                    id="mission"
                    value={draft.mission}
                    onChange={(e) => set('mission', e.target.value)}
                    rows={3}
                    maxLength={400}
                    className={cn(input, 'py-2.5')}
                  />
                  <p className="mt-1 text-right text-xs text-text-3 tabular">
                    {draft.mission.length}/400
                  </p>
                </div>
              ) : (
                <p className="text-md leading-relaxed">{draft.mission}</p>
              )}
            </Section>

            <Section
              icon={Package}
              title="Fuentes que consulta"
              hint="De dónde saca la información."
              changed={changes.reads}
            >
              <ChipList
                items={draft.reads}
                editing={editing}
                onChange={(v) => set('reads', v)}
                placeholder="Añadir fuente (Enter)"
                tone="info"
              />
            </Section>

            <Section
              icon={Radio}
              title="Proceso"
              hint="Los pasos en orden. El agente los sigue uno por uno."
              changed={changes.process}
            >
              <StepsEditor
                steps={draft.process}
                editing={editing}
                onChange={(v) => set('process', v)}
              />
            </Section>

            <Section
              icon={Send}
              title="Entregables"
              hint="Lo que te entrega para aprobar. Lo fija el sistema."
            >
              <ul className="divide-y divide-border">
                {a.delivers.map((d) => (
                  <li
                    key={d.type}
                    className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{d.type}</span>
                      <span className="block text-sm text-text-2">{d.what}</span>
                    </span>
                    <Badge tone={d.approvedIn === 'Solo panel' ? 'warning' : 'neutral'}>
                      {d.approvedIn}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              icon={Lock}
              title="Reglas"
              hint="Las protegidas no se pueden quitar: GitHub bloquea cualquier cambio que las elimine."
              changed={changes.customRules}
            >
              <ul className="space-y-2">
                {protectedRules.map((r) => (
                  <li
                    key={r}
                    className="flex items-start gap-2.5 rounded-lg bg-danger-soft/60 px-3 py-2 text-sm"
                  >
                    <Lock
                      className="mt-0.5 size-4 shrink-0 text-danger-text"
                      aria-label="Protegida"
                    />
                    {r}
                  </li>
                ))}
              </ul>
              <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wide text-text-3">
                Reglas propias
              </p>
              <EditableList
                items={draft.customRules}
                editing={editing}
                onChange={(v) => set('customRules', v)}
                empty="Sin reglas propias."
                addLabel="Añadir regla"
              />
            </Section>

            <Section
              icon={ListChecks}
              title="Pasos que verás en vivo"
              hint="Los mensajes que escribe mientras trabaja."
              changed={changes.liveSteps}
            >
              <EditableList
                items={draft.liveSteps}
                editing={editing}
                onChange={(v) => set('liveSteps', v)}
                empty="Sin pasos definidos."
                addLabel="Añadir paso"
                ordered
              />
            </Section>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-20">
            <LiveExample steps={draft.liveSteps} />
            <Card>
              <CardContent className="space-y-2 text-sm text-text-2">
                <p className="font-medium text-text">Cómo se publica un cambio</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Editas y revisas los cambios.</li>
                  <li>Tu socio lo aprueba.</li>
                  <li>GitHub comprueba las reglas protegidas.</li>
                  <li>El agente lo usa desde su siguiente ejecución.</li>
                </ol>
              </CardContent>
            </Card>
          </aside>
        </div>
      ) : tab === 'parametros' ? (
        <ParamsPanel
          params={draft.params}
          editing={editing}
          onChange={(v) => set('params', v)}
          changedIds={changes.paramIds}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ol className="relative divide-y divide-border">
              {a.history.map((h) => (
                <li key={h.date + h.change} className="flex gap-4 px-5 py-4">
                  <span className="mt-1 size-2.5 shrink-0 rounded-full bg-accent" aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{h.change}</p>
                    <p className="tabular mt-0.5 text-xs text-text-3">
                      {h.date} · {h.who}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {/* Barra de edición fija */}
      {editing ? (
        <div className="fixed inset-x-0 bottom-16 z-40 px-4 lg:bottom-4 lg:left-[232px]">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3 pl-5 shadow-lg">
            <span className="flex-1 text-sm">
              <span className="font-medium">Editando a {a.name}</span>
              <span className="block text-xs text-text-3">
                {changes.count
                  ? `${changes.count} ${changes.count === 1 ? 'cambio' : 'cambios'} sin enviar`
                  : 'Sin cambios todavía'}
              </span>
            </span>
            <Button variant="ghost" onClick={discard}>
              <RotateCcw aria-hidden />
              Descartar
            </Button>
            <Button disabled={!changes.count} onClick={() => setReview(true)}>
              <GitPullRequest aria-hidden />
              Revisar y enviar
            </Button>
          </div>
        </div>
      ) : null}

      <ReviewDialog
        open={review}
        onOpenChange={setReview}
        agent={a}
        changes={changes}
        onSent={() => {
          setReview(false);
          setEditing(false);
          toast.success('Cambio enviado a revisión', {
            description: 'Tu socio recibirá un aviso para aprobarlo.',
          });
        }}
      />
    </>
  );
}

function Section({
  icon: Icon,
  title,
  hint,
  changed,
  children,
}: {
  icon: typeof Lock;
  title: string;
  hint: string;
  changed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(changed && 'border-accent/60 ring-2 ring-accent/10')}>
      <CardContent>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="size-4 text-text-3" aria-hidden />
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-text-3">{hint}</p>
          </div>
          {changed ? <Badge tone="accent">Modificado</Badge> : null}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function ChipList({
  items,
  editing,
  onChange,
  placeholder,
  tone,
}: {
  items: string[];
  editing: boolean;
  onChange: (v: string[]) => void;
  placeholder: string;
  tone: 'info' | 'neutral';
}) {
  const [v, setV] = useState('');
  const add = () => {
    const t = v.trim();
    if (t && !items.includes(t)) onChange([...items, t]);
    setV('');
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((it) => (
        <Badge key={it} tone={tone} className="h-7 px-3 text-sm">
          {it}
          {editing ? (
            <button
              onClick={() => onChange(items.filter((x) => x !== it))}
              aria-label={`Quitar ${it}`}
              className="-mr-1 rounded-full p-0.5 hover:bg-black/10"
            >
              <X className="size-3" />
            </button>
          ) : null}
        </Badge>
      ))}
      {editing ? (
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder={placeholder}
          className={cn(input, 'h-7 w-48 rounded-full')}
        />
      ) : null}
    </div>
  );
}

function StepsEditor({
  steps,
  editing,
  onChange,
}: {
  steps: { title: string; detail: string }[];
  editing: boolean;
  onChange: (v: { title: string; detail: string }[]) => void;
}) {
  const move = (i: number, d: -1 | 1) => {
    const n = [...steps];
    const [x] = n.splice(i, 1);
    if (x) n.splice(i + d, 0, x);
    onChange(n);
  };
  const upd = (i: number, k: 'title' | 'detail', val: string) =>
    onChange(steps.map((s, j) => (j === i ? { ...s, [k]: val } : s)));
  if (!editing) {
    return (
      <ol className="relative space-y-4 pl-9">
        <span className="absolute bottom-3 left-3 top-3 w-px bg-border" aria-hidden />
        {steps.map((s, i) => (
          <li key={i} className="relative">
            <span className="tabular absolute -left-9 flex size-6 items-center justify-center rounded-full border border-border bg-surface text-xs font-semibold">
              {i + 1}
            </span>
            <p className="font-medium leading-6">{s.title}</p>
            <p className="text-sm text-text-2">{s.detail}</p>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className="space-y-3">
      {steps.map((s, i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-border bg-surface-2/60 p-3">
          <span className="tabular mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg">
            {i + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <input
              aria-label={`Título del paso ${i + 1}`}
              value={s.title}
              onChange={(e) => upd(i, 'title', e.target.value)}
              className={cn(input, 'h-9 font-medium')}
            />
            <textarea
              aria-label={`Detalle del paso ${i + 1}`}
              value={s.detail}
              onChange={(e) => upd(i, 'detail', e.target.value)}
              rows={2}
              className={cn(input, 'py-2')}
            />
          </div>
          <div className="flex flex-col gap-1">
            <IconBtn label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp />
            </IconBtn>
            <IconBtn label="Bajar" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown />
            </IconBtn>
            <IconBtn
              label="Eliminar"
              onClick={() => onChange(steps.filter((_, j) => j !== i))}
              danger
            >
              <Trash2 />
            </IconBtn>
          </div>
        </div>
      ))}
      <Button
        variant="secondary"
        onClick={() => onChange([...steps, { title: 'Nuevo paso', detail: '' }])}
      >
        <Plus aria-hidden />
        Añadir paso
      </Button>
    </div>
  );
}

function EditableList({
  items,
  editing,
  onChange,
  empty,
  addLabel,
  ordered,
}: {
  items: string[];
  editing: boolean;
  onChange: (v: string[]) => void;
  empty: string;
  addLabel: string;
  ordered?: boolean;
}) {
  if (!editing) {
    if (!items.length) return <p className="text-sm text-text-3">{empty}</p>;
    return (
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2.5 text-sm">
            <span className="tabular w-5 shrink-0 text-text-3">{ordered ? `${i + 1}.` : '•'}</span>
            {it}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            aria-label={`Elemento ${i + 1}`}
            value={it}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            className={cn(input, 'h-9')}
          />
          <IconBtn
            label="Eliminar"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            danger
          >
            <Trash2 />
          </IconBtn>
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={() => onChange([...items, ''])}>
        <Plus aria-hidden />
        {addLabel}
      </Button>
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-md text-text-3 hover:bg-surface-3 hover:text-text disabled:opacity-30 [&_svg]:size-3.5',
        danger && 'hover:bg-danger-soft hover:text-danger-text',
      )}
    >
      {children}
    </button>
  );
}

function ParamsPanel({
  params,
  editing,
  onChange,
  changedIds,
}: {
  params: Param[];
  editing: boolean;
  onChange: (v: Param[]) => void;
  changedIds: Set<string>;
}) {
  const upd = (id: string, value: Param['value']) =>
    onChange(params.map((p) => (p.id === id ? ({ ...p, value } as Param) : p)));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Parámetros</CardTitle>
          <CardDescription>
            Ajustes rápidos del trabajo del agente, sin tocar su manual.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="p-0 pt-3">
        <ul className="divide-y divide-border">
          {params.map((p) => (
            <li
              key={p.id}
              className={cn(
                'grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center',
                changedIds.has(p.id) && 'bg-accent-soft/50',
              )}
            >
              <div>
                <p className="text-sm font-medium">
                  {p.label}
                  {changedIds.has(p.id) ? (
                    <Badge tone="accent" className="ml-2 h-5">
                      Modificado
                    </Badge>
                  ) : null}
                </p>
                <p className="text-xs text-text-3">{p.help}</p>
              </div>
              <div className="sm:justify-self-end">
                {p.kind === 'number' ? (
                  <input
                    type="number"
                    aria-label={p.label}
                    disabled={!editing}
                    value={p.value}
                    min={p.min}
                    max={p.max}
                    onChange={(e) => upd(p.id, Number(e.target.value))}
                    className={cn(
                      input,
                      'h-9 w-24 text-right tabular disabled:border-transparent disabled:bg-transparent disabled:font-semibold disabled:text-text',
                    )}
                  />
                ) : p.kind === 'toggle' ? (
                  <button
                    role="switch"
                    aria-checked={p.value}
                    aria-label={p.label}
                    disabled={!editing}
                    onClick={() => upd(p.id, !p.value)}
                    className={cn(
                      'relative h-6 w-11 rounded-full transition-colors duration-fast disabled:opacity-70',
                      p.value ? 'bg-accent' : 'bg-surface-3',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-fast',
                        p.value ? 'translate-x-[22px]' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                ) : p.kind === 'select' ? (
                  <select
                    aria-label={p.label}
                    disabled={!editing}
                    value={p.value}
                    onChange={(e) => upd(p.id, e.target.value)}
                    className={cn(input, 'h-9 w-auto disabled:opacity-80')}
                  >
                    {p.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <ChipList
                    items={p.value}
                    editing={editing}
                    onChange={(v) => upd(p.id, v)}
                    placeholder="Añadir"
                    tone="neutral"
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function LiveExample({ steps }: { steps: string[] }) {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= steps.length ? 1 : x + 1)), 1800);
    return () => clearInterval(t);
  }, [steps.length]);
  if (!steps.length) return null;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Así lo verás trabajar <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <LiveTimeline
          steps={steps.slice(0, n).map((m, i) => ({
            id: String(i),
            message: m || '…',
            at: `10:${String(14 + i * 3).padStart(2, '0')}`,
            done: i < n - 1 || n === steps.length,
          }))}
        />
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------- cambios
interface Changes {
  count: number;
  mission: boolean;
  reads: boolean;
  process: boolean;
  customRules: boolean;
  liveSteps: boolean;
  paramIds: Set<string>;
  lines: { kind: 'add' | 'del' | 'mod'; text: string }[];
}

function diff(o: Draft, d: Draft): Changes {
  const lines: Changes['lines'] = [];
  const list = (label: string, a: string[], b: string[]) => {
    b.filter((x) => !a.includes(x)).forEach((x) =>
      lines.push({ kind: 'add', text: `${label}: ${x}` }),
    );
    a.filter((x) => !b.includes(x)).forEach((x) =>
      lines.push({ kind: 'del', text: `${label}: ${x}` }),
    );
  };
  if (o.mission !== d.mission) lines.push({ kind: 'mod', text: `Misión: ${d.mission}` });
  list('Fuente', o.reads, d.reads);
  const ps = (s: Draft['process']) => s.map((x) => `${x.title} — ${x.detail}`);
  const processChanged = JSON.stringify(ps(o.process)) !== JSON.stringify(ps(d.process));
  if (processChanged) {
    list('Paso', ps(o.process), ps(d.process));
    if (!lines.some((l) => l.text.startsWith('Paso')))
      lines.push({ kind: 'mod', text: 'Proceso: nuevo orden de los pasos' });
  }
  list('Regla', o.customRules, d.customRules);
  const liveChanged = JSON.stringify(o.liveSteps) !== JSON.stringify(d.liveSteps);
  if (liveChanged) list('Paso en vivo', o.liveSteps, d.liveSteps);
  const paramIds = new Set<string>();
  d.params.forEach((p, i) => {
    const before = o.params[i];
    if (before && JSON.stringify(before.value) !== JSON.stringify(p.value)) {
      paramIds.add(p.id);
      lines.push({ kind: 'mod', text: `${p.label}: ${fmt(before.value)} → ${fmt(p.value)}` });
    }
  });
  return {
    count: lines.length || (processChanged || liveChanged ? 1 : 0),
    mission: o.mission !== d.mission,
    reads: JSON.stringify(o.reads) !== JSON.stringify(d.reads),
    process: processChanged,
    customRules: JSON.stringify(o.customRules) !== JSON.stringify(d.customRules),
    liveSteps: liveChanged,
    paramIds,
    lines,
  };
}
const fmt = (v: Param['value']) =>
  typeof v === 'boolean' ? (v ? 'sí' : 'no') : Array.isArray(v) ? v.join(', ') : String(v);

function ReviewDialog({
  open,
  onOpenChange,
  agent,
  changes,
  onSent,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  agent: AgentProfile;
  changes: Changes;
  onSent: () => void;
}) {
  const [why, setWhy] = useState('');
  const style = {
    add: 'bg-success-soft text-success-text',
    del: 'bg-danger-soft text-danger-text line-through decoration-1',
    mod: 'bg-info-soft text-info-text',
  };
  const sign = { add: '+', del: '−', mod: '~' };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Revisar cambios en ${agent.name}`}
      description="Así quedará el manual. Tu socio verá exactamente esta lista."
    >
      <ul className="max-h-64 space-y-1.5 overflow-y-auto">
        {changes.lines.map((l, i) => (
          <li key={i} className={cn('flex gap-2 rounded-md px-3 py-1.5 text-sm', style[l.kind])}>
            <span className="tabular font-semibold">{sign[l.kind]}</span>
            <span className="min-w-0">{l.text}</span>
          </li>
        ))}
      </ul>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium">¿Por qué el cambio?</span>
        <input
          id="review-why"
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder="Ej.: después de R6, priorizar oficios con lanzamiento"
          className={cn(input, 'h-10')}
        />
      </label>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)}>
          Seguir editando
        </Button>
        <Button
          size="lg"
          disabled={why.trim().length < 5}
          onClick={() => {
            onSent();
            setWhy('');
          }}
        >
          <GitPullRequest aria-hidden />
          Enviar a revisión
        </Button>
      </div>
    </Dialog>
  );
}
