import {
  BookMarked,
  TrendingUp,
  Wrench,
  ListChecks,
  ClipboardList,
  Paintbrush,
  Pencil,
  Plus,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { AgentKnowledge } from '@/components/agent-knowledge';
import { TaskAssign } from '@/components/task-assign';
import { AgentReadiness, useReadinessMap } from '@/components/agent-readiness';
import { AgentScorecard } from '@/components/agent-scorecard';
import { TeamChat } from '@/components/team-chat';
import { NewAgentWizard } from '@/components/new-agent-wizard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAgents, type AgentInfo } from '@/data/agents-registry';
import { isPreview } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { useDemoOffice, useLiveOffice, useLooks, type OfficeState } from '@/office/data';
import { drawCharacter, drawPortrait, drawScreens, drawWorld } from '@/office/draw';
import { setStatus, syncSims, update, type Sim } from '@/office/engine';
import {
  ACCESSORIES,
  ACTIVITY_COLORS,
  ACTIVITY_LABELS,
  AGENT_ORDER,
  H,
  HAIR_COLORS,
  HAIR_STYLES,
  MONITORS,
  SHIRT_COLORS,
  SKIN_TONES,
  W,
  lookFor,
  type ActivityKind,
  type Look,
  type OfficeEvent,
} from '@/office/model';
import { AgentWorkspace } from './agente';

interface Pos {
  agent: string;
  x: number;
  y: number;
  status: string;
}

export function OficinaPage({ initialSlug }: { initialSlug?: string }) {
  const [demo, setDemo] = useState(isPreview);
  const live = useLiveOffice(!demo);
  const sim = useDemoOffice(demo);
  const state = demo ? sim : live;
  const { agents, add } = useAgents();
  const { looks, setLooks, save } = useLooks();
  const [selected, setSelected] = useState<string>(
    () => agents.find((a) => a.slug === initialSlug)?.key ?? 'cazador',
  );
  const [open, setOpen] = useState(Boolean(initialSlug));
  const [wizard, setWizard] = useState(false);
  const [mode, setMode] = useState<'ficha' | 'tarea' | 'aspecto'>('ficha');
  const [positions, setPositions] = useState<Pos[]>([]);
  const names = useMemo(() => Object.fromEntries(agents.map((a) => [a.key, a.name])), [agents]);
  const allLooks = useMemo(() => {
    const out: Record<string, Look> = {};
    agents.forEach((a) => {
      const fromRow = a.look ? { [a.key]: a.look as unknown as Look } : {};
      out[a.key] = lookFor(a.key, { ...fromRow, ...looks });
    });
    return out;
  }, [agents, looks]);
  const current = agents.find((a) => a.key === selected) ?? agents[0];
  const lookOf = (k: string): Look => allLooks[k] ?? lookFor(k, {});

  useEffect(() => {
    if (!initialSlug) return;
    const a = agents.find((x) => x.slug === initialSlug);
    if (a) {
      setSelected(a.key);
      setOpen(true);
    }
  }, [initialSlug, agents]);

  const openEditor = useCallback((key: string) => {
    setSelected(key);
    setMode('ficha');
    setOpen(true);
  }, []);
  const ready = useReadinessMap(agents.map((a) => a.key));
  const statusOf = (k: string) => (state.working.has(k) ? 'trabajando' : 'libre');

  return (
    <>
      <PageHeader
        title="Oficina"
        purpose="Tu equipo de agentes: quién trabaja, qué entrega y cómo está configurado. Toca a un agente para editarlo."
        actions={
          <div
            role="radiogroup"
            aria-label="Modo"
            className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5 text-sm"
          >
            {(
              [
                [false, 'En vivo', Radio],
                [true, 'Demostración', Sparkles],
              ] as const
            ).map(([v, l, I]) => (
              <button
                key={l}
                role="radio"
                aria-checked={demo === v}
                onClick={() => setDemo(v)}
                disabled={isPreview && !v}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-2 disabled:opacity-40',
                  demo === v && 'bg-surface font-medium text-text shadow-xs',
                )}
              >
                <I className="size-4" aria-hidden />
                {l}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_290px]">
        <div className="min-w-0 space-y-4">
          <div className="relative overflow-hidden rounded-xl border-2 border-[#2a2633] bg-[#1c1a24] shadow-md">
            <OfficeCanvas
              agents={agents}
              looks={allLooks}
              state={state}
              onPositions={setPositions}
              onPick={openEditor}
            />
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {positions.map((p) => {
                const bubble = p.status !== 'libre' ? state.bubbles[p.agent] : undefined;
                return (
                  <div
                    key={p.agent}
                    className="absolute -translate-x-1/2"
                    style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%` }}
                  >
                    {bubble ? (
                      <div className="absolute bottom-[calc(100%+4.6vw)] left-1/2 hidden w-max max-w-[11rem] -translate-x-1/2 rounded-md border border-[#2a2633] bg-white px-1.5 py-0.5 text-center font-mono text-[10px] leading-tight text-[#1c1a24] shadow sm:block xl:bottom-[calc(100%+48px)]">
                        {bubble}
                      </div>
                    ) : null}
                    <span
                      className={cn(
                        'mt-0.5 block whitespace-nowrap rounded px-1 font-mono text-[9px] font-bold sm:text-[10px]',
                        selected === p.agent
                          ? 'bg-[#facc15] text-[#1c1a24]'
                          : 'bg-black/55 text-white',
                      )}
                    >
                      {names[p.agent] ?? p.agent}
                    </span>
                  </div>
                );
              })}
            </div>
            {demo ? (
              <span className="absolute right-2 top-2 rounded bg-[#facc15] px-1.5 font-mono text-[10px] font-bold text-[#1c1a24]">
                DEMOSTRACIÓN
              </span>
            ) : null}
          </div>
          <Timeline events={state.events} agents={agents} />
          <TeamChat compact agents={agents.map((x) => ({ key: x.key, name: x.name }))} />
        </div>

        <aside>
          <Card className="overflow-hidden bg-[#1c1a24] text-white">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="font-mono text-xs font-bold tracking-wider">
                AGENTES · {agents.length}
              </span>
              <button
                onClick={() => setWizard(true)}
                className="inline-flex items-center gap-1 rounded border border-[#facc15]/60 px-2 py-0.5 font-mono text-[11px] text-[#facc15] hover:bg-[#facc15]/10"
              >
                <Plus className="size-3.5" aria-hidden />
                Nuevo
              </button>
            </div>
            <ul className="p-2">
              {agents.map((a) => {
                const st = statusOf(a.key);
                return (
                  <li key={a.key}>
                    <button
                      onClick={() => setSelected(a.key)}
                      onDoubleClick={() => openEditor(a.key)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left font-mono text-xs hover:bg-white/5',
                        selected === a.key && 'bg-white/10 ring-1 ring-white/20',
                      )}
                    >
                      <Portrait look={lookOf(a.key)} size={26} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{a.name}</span>
                        <span className="block truncate text-[10px] text-white/55">{a.role}</span>
                      </span>
                      <span className="flex flex-col items-end gap-0.5">
                        <span
                          className={cn(
                            'text-[10px]',
                            st === 'trabajando' ? 'text-[#4ade80]' : 'text-white/55',
                          )}
                        >
                          {st}
                        </span>
                        {a.key in ready ? (
                          <span
                            className={cn(
                              'text-[9px]',
                              ready[a.key] ? 'text-[#4ade80]' : 'text-[#fbbf24]',
                            )}
                          >
                            {ready[a.key] ? '● listo' : '○ preparando'}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {current ? (
              <div className="border-t border-white/10 px-4 py-3">
                <p className="font-mono text-[11px] font-bold">{current.name}</p>
                <ul className="mt-1.5 space-y-1 font-mono text-[10px] text-white/70">
                  {state.events
                    .filter((e) => e.agent === current.key)
                    .slice(-3)
                    .reverse()
                    .map((e) => (
                      <li key={e.id}>
                        {new Date(e.at).toLocaleTimeString('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {e.message}
                      </li>
                    ))}
                  {!state.events.some((e) => e.agent === current.key) ? (
                    <li>Sin actividad reciente.</li>
                  ) : null}
                </ul>
                <Button size="sm" className="mt-3 w-full" onClick={() => openEditor(current.key)}>
                  <Pencil aria-hidden />
                  Abrir ficha de {current.name}
                </Button>
              </div>
            ) : null}
          </Card>
          {!demo && !state.events.length ? (
            <p className="mt-3 px-1 text-xs text-text-3">
              Aún no hay actividad real: los agentes empezarán cuando se active su tarea programada.
              Pulsa «Demostración» para ver cómo se moverán.
            </p>
          ) : null}
        </aside>
      </div>

      {open && current ? (
        <AgentSheet onClose={() => setOpen(false)} label={`Ficha de ${current.name}`}>
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <div className="rounded-xl bg-[#1c1a24] p-2">
              <Portrait look={lookOf(current.key)} size={44} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight">{current.name}</h2>
                <Badge tone={current.status === 'probado' ? 'success' : 'warning'}>
                  {current.status === 'probado' ? 'Probado' : 'Escrito · falta probar'}
                </Badge>
                {!current.isCore ? <Badge>Agente de apoyo</Badge> : null}
              </div>
              <p className="text-sm text-text-2">
                {current.role}
                {current.tagline ? ` · ${current.tagline}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setMode(mode === 'tarea' ? 'ficha' : 'tarea')}
              >
                <ClipboardList aria-hidden />
                Encargar tarea
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Cambiar aspecto"
                onClick={() => setMode(mode === 'aspecto' ? 'ficha' : 'aspecto')}
              >
                <Paintbrush aria-hidden />
              </Button>
              <button
                onClick={() => setOpen(false)}
                aria-label="Cerrar ficha"
                className="rounded-md p-1.5 text-text-3 hover:bg-surface-2"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>
          {mode !== 'ficha' ? (
            <button
              onClick={() => setMode('ficha')}
              className="mb-4 text-sm text-text-2 hover:text-text"
            >
              ← Volver a la ficha
            </button>
          ) : null}
          {mode === 'tarea' ? (
            <TaskAssign agentKey={current.key} agentName={current.name} />
          ) : mode === 'aspecto' ? (
            <LookEditor
              name={current.name}
              look={lookOf(current.key)}
              onChange={(l) => setLooks({ ...looks, [current.key]: l })}
              onSave={async (l) => {
                const err = await save({ ...looks, [current.key]: l });
                if (err) toast.error(err);
                else toast.success(`Aspecto de ${current.name} guardado`);
              }}
            />
          ) : (
            <AgentWorkspace
              key={current.key}
              embedded
              a={{
                key: current.key,
                name: current.name,
                role: current.role,
                tagline: current.tagline,
                status: current.status,
                ...(current.isCore
                  ? { step: (AGENT_ORDER as readonly string[]).indexOf(current.key) + 1 }
                  : {}),
              }}
              leadingTabs={[
                {
                  id: 'preparacion',
                  label: 'Preparación',
                  icon: ListChecks,
                  render: (goTo) => (
                    <AgentReadiness agentKey={current.key} agentName={current.name} onGoTo={goTo} />
                  ),
                },
              ]}
              extraTabs={[
                {
                  id: 'herramientas',
                  label: 'Herramientas',
                  icon: Wrench,
                  render: (goTo) => (
                    <AgentReadiness
                      agentKey={current.key}
                      agentName={current.name}
                      onGoTo={goTo}
                      view="tools"
                    />
                  ),
                },
                {
                  id: 'rendimiento',
                  label: 'Rendimiento',
                  icon: TrendingUp,
                  render: () => <AgentScorecard agentKey={current.key} agentName={current.name} />,
                },
                {
                  id: 'conocimiento',
                  label: 'Conocimiento',
                  icon: BookMarked,
                  render: () => <AgentKnowledge agentKey={current.key} agentName={current.name} />,
                },
              ]}
            />
          )}
        </AgentSheet>
      ) : null}

      {wizard ? (
        <NewAgentWizard
          takenKeys={agents.map((a) => a.key)}
          takenNames={agents.map((a) => a.name)}
          onClose={() => setWizard(false)}
          onCreated={(key, d) => {
            setWizard(false);
            setLooks({ ...looks, [key]: d.look });
            add({
              key,
              slug: key.replace(/_/g, '-'),
              name: d.name,
              role: d.role,
              tagline: d.tagline,
              isCore: false,
              status: 'escrito',
              approval: d.approval,
              look: null,
            });
            openEditor(key);
          }}
        />
      ) : null}
    </>
  );
}

// ------------------------------------------------------------- lienzo
function OfficeCanvas({
  agents,
  looks,
  state,
  onPositions,
  onPick,
}: {
  agents: AgentInfo[];
  looks: Record<string, Look>;
  state: OfficeState;
  onPositions: (p: Pos[]) => void;
  onPick: (key: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const coreKeys = useMemo(() => agents.filter((a) => a.isCore).map((a) => a.key), [agents]);
  const sims = useRef<Sim[]>([]);
  const lastDeliveries = useRef<Record<string, number>>({ ...state.deliveries });
  const looksRef = useRef(looks);
  const stateRef = useRef(state);
  looksRef.current = looks;
  stateRef.current = state;

  useEffect(() => {
    sims.current = syncSims(
      sims.current,
      agents.map((a) => a.key),
      coreKeys,
    );
  }, [agents, coreKeys]);

  useEffect(() => {
    for (const s of sims.current) {
      const working = state.working.has(s.agent);
      if ((state.deliveries[s.agent] ?? 0) > (lastDeliveries.current[s.agent] ?? 0)) {
        s.status = 'trabajando';
        setStatus(s, 'entregando');
        s.resumeWork = working;
        continue;
      }
      if (s.status === 'entregando') {
        s.resumeWork = working;
        continue;
      }
      setStatus(s, working ? 'trabajando' : 'libre');
    }
    lastDeliveries.current = { ...state.deliveries };
  }, [state]);

  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext('2d');
    if (!canvas || !c) return;
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const bc = bg.getContext('2d');
    if (bc) drawWorld(bc);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(sims.current, dt, reduce);
      c.imageSmoothingEnabled = false;
      c.drawImage(bg, 0, 0);
      drawScreens(
        c,
        sims.current
          .filter(
            (s) =>
              stateRef.current.working.has(s.agent) &&
              s.desk &&
              s.goal === 'desk' &&
              !s.path.length,
          )
          .map((s) => ({
            x: s.desk?.x ?? 0,
            y: (s.desk?.y ?? 4) - 4,
            monitors: MONITORS[s.agent] ?? 1,
          })),
        now / 1000,
      );
      [...sims.current]
        .sort((a, b) => a.y - b.y)
        .forEach((s) => {
          const typing = s.goal === 'desk' && s.path.length === 0;
          c.save();
          c.translate(Math.round(s.x), Math.round(s.y));
          c.scale(1.7, 1.7);
          drawCharacter(c, 0, 0, lookFor(s.agent, looksRef.current), s.frame, s.facing, typing);
          c.restore();
        });
      acc += dt;
      if (acc > 0.08) {
        acc = 0;
        onPositions(
          sims.current.map((s) => ({ agent: s.agent, x: s.x, y: s.y, status: s.status })),
        );
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onPositions]);

  // Tocar a un personaje abre su ficha
  const pick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      const y = ((e.clientY - r.top) / r.height) * H;
      const hit = sims.current.find((s) => Math.abs(s.x - x) < 14 && y > s.y - 38 && y < s.y + 4);
      if (hit) onPick(hit.agent);
    },
    [onPick],
  );

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      role="img"
      onClick={pick}
      aria-label="Oficina virtual con los agentes y su actividad. Toca a un agente para abrir su ficha."
      className="block h-auto w-full cursor-pointer [image-rendering:pixelated]"
    />
  );
}

function Portrait({ look, size }: { look: Look; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, look);
  }, [look]);
  return (
    <canvas
      ref={ref}
      width={32}
      height={48}
      style={{ width: size, height: size * 1.5 }}
      className="[image-rendering:pixelated]"
      aria-hidden
    />
  );
}

// ------------------------------------------------------------- línea de tiempo
const RANGES = [
  [2, '2m'],
  [10, '10m'],
  [30, '30m'],
  [120, '2h'],
] as const;

function Timeline({ events, agents }: { events: OfficeEvent[]; agents: AgentInfo[] }) {
  const [mins, setMins] = useState<number>(10);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const from = now - mins * 60_000;
  const visible = useMemo(() => events.filter((e) => e.at >= from), [events, from]);
  return (
    <Card className="bg-[#1c1a24] text-white">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-bold tracking-wider">LÍNEA DE TIEMPO</h2>
          <div className="flex gap-1">
            {RANGES.map(([m, l]) => (
              <button
                key={l}
                onClick={() => setMins(m)}
                className={cn(
                  'rounded border px-2 py-0.5 font-mono text-[11px]',
                  mins === m ? 'border-[#facc15] text-[#facc15]' : 'border-white/20 text-white/70',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="relative">
          {agents.map((a) => (
            <div key={a.key} className="relative flex h-5 items-center border-b border-white/5">
              <span className="w-12 shrink-0 truncate font-mono text-[10px] text-white/55">
                {a.name}
              </span>
              <div className="relative h-full flex-1">
                {visible
                  .filter((e) => e.agent === a.key)
                  .map((e) => (
                    <span
                      key={e.id}
                      title={`${a.name} · ${e.message}`}
                      className="absolute top-1 h-3 w-1.5 rounded-sm"
                      style={{
                        left: `${((e.at - from) / (mins * 60_000)) * 100}%`,
                        background: ACTIVITY_COLORS[e.kind],
                      }}
                    />
                  ))}
              </div>
            </div>
          ))}
          {!visible.length ? (
            <p className="absolute inset-0 flex items-center justify-center font-mono text-[11px] text-white/45">
              Sin actividad en este intervalo.
            </p>
          ) : null}
          <div className="ml-12 mt-1 flex justify-between font-mono text-[10px] text-white/45">
            <span>−{mins >= 60 ? `${mins / 60}h` : `${mins}m`}</span>
            <span>−{mins >= 60 ? `${mins / 120}h` : `${mins / 2}m`}</span>
            <span>ahora</span>
          </div>
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-white/70">
          {(Object.keys(ACTIVITY_COLORS) as ActivityKind[]).map((k) => (
            <li key={k} className="flex items-center gap-1">
              <span className="size-2 rounded-sm" style={{ background: ACTIVITY_COLORS[k] }} />
              {ACTIVITY_LABELS[k]}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------- aspecto
function LookEditor({
  name,
  look,
  onChange,
  onSave,
}: {
  name: string;
  look: Look;
  onChange: (l: Look) => void;
  onSave: (l: Look) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, look);
  }, [look]);
  const set = <K extends keyof Look>(k: K, v: Look[K]) => onChange({ ...look, [k]: v });
  return (
    <Card className="bg-[#1c1a24] text-white">
      <CardContent>
        <div className="grid gap-6 sm:grid-cols-[140px_1fr]">
          <div className="flex items-center justify-center rounded-lg bg-white/5 p-3">
            <canvas
              ref={ref}
              width={96}
              height={144}
              className="h-36 w-24 [image-rendering:pixelated]"
              aria-label={`Aspecto de ${name}`}
            />
          </div>
          <div className="space-y-3 font-mono text-[11px]">
            <Choice
              label="PEINADO"
              options={HAIR_STYLES}
              value={look.hair}
              onChange={(v) => set('hair', v)}
            />
            <Swatches
              label="PELO"
              colors={HAIR_COLORS}
              value={look.hairColor}
              onChange={(v) => set('hairColor', v)}
            />
            <Swatches
              label="PIEL"
              colors={SKIN_TONES}
              value={look.skin}
              onChange={(v) => set('skin', v)}
            />
            <Swatches
              label="ROPA"
              colors={SHIRT_COLORS}
              value={look.shirt}
              onChange={(v) => set('shirt', v)}
            />
            <Choice
              label="ACCESORIO"
              options={ACCESSORIES}
              value={look.accessory}
              onChange={(v) => set('accessory', v)}
            />
            <div className="pt-2">
              <Button size="sm" onClick={() => onSave(look)}>
                Guardar aspecto
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className="mb-1 text-white/55">{label}</p>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={cn(
              'rounded border px-2 py-0.5',
              value === o
                ? 'border-[#facc15] text-[#facc15]'
                : 'border-white/20 text-white/80 hover:bg-white/5',
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatches({
  label,
  colors,
  value,
  onChange,
}: {
  label: string;
  colors: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="mb-1 text-white/55">{label}</p>
      <div className="flex flex-wrap gap-1">
        {colors.map((c) => (
          <button
            key={c}
            onClick={() => onChange(c)}
            aria-label={`${label} ${c}`}
            className={cn(
              'size-6 rounded-sm border-2',
              value === c ? 'border-[#facc15]' : 'border-transparent',
            )}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

/** Panel lateral para la ficha del agente: no saca al usuario de la oficina. */
function AgentSheet({
  children,
  onClose,
  label,
}: {
  children: React.ReactNode;
  onClose: () => void;
  label: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="absolute inset-y-0 right-0 w-full max-w-3xl overflow-y-auto border-l border-border bg-canvas p-4 shadow-2xl sm:p-6"
      >
        {children}
      </section>
    </div>
  );
}
