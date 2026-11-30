import { Paintbrush, Radio, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { agentHref } from '@/app/route';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { agentByKey } from '@/data/agents';
import type { AgentName } from '@/lib/labels';
import { isPreview } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { statusOf, useDemoOffice, useLiveOffice, useLooks, type OfficeState } from '@/office/data';
import { drawCharacter, drawPortrait, drawScreens, drawWorld } from '@/office/draw';
import { createSims, setStatus, update, type Sim } from '@/office/engine';
import {
  ACCESSORIES,
  ACTIVITY_COLORS,
  ACTIVITY_LABELS,
  AGENT_NAMES,
  AGENT_ORDER,
  H,
  HAIR_COLORS,
  HAIR_STYLES,
  SHIRT_COLORS,
  SKIN_TONES,
  W,
  type ActivityKind,
  type Look,
} from '@/office/model';

const STATUS_TEXT = { libre: 'libre', trabajando: 'trabajando', entregando: 'entregando' } as const;

export function OficinaPage() {
  const [demo, setDemo] = useState(isPreview);
  const live = useLiveOffice(!demo);
  const sim = useDemoOffice(demo);
  const state = demo ? sim : live;
  const { looks, setLooks, save } = useLooks();
  const [selected, setSelected] = useState<AgentName>('cazador');
  const [editing, setEditing] = useState(false);
  const [positions, setPositions] = useState<
    { agent: AgentName; x: number; y: number; status: string }[]
  >([]);

  return (
    <>
      <PageHeader
        title="Oficina"
        purpose="Tus agentes trabajando en tiempo real: quién está libre, quién trabaja y qué entrega."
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

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-4">
          <div className="relative overflow-hidden rounded-xl border-2 border-[#2a2633] bg-[#1c1a24] shadow-md">
            <OfficeCanvas looks={looks} state={state} onPositions={setPositions} />
            {/* Nombres y bocadillos (HTML para que el texto sea nítido) */}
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
                      {AGENT_NAMES[p.agent]}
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
          <Timeline events={state.events} />
        </div>

        <aside className="space-y-4">
          <Card className="overflow-hidden bg-[#1c1a24] text-white">
            <div className="border-b border-white/10 px-4 py-3 font-mono text-xs font-bold tracking-wider">
              AGENTES
            </div>
            <ul className="p-2">
              {AGENT_ORDER.map((a) => {
                const st = statusOf(a, state);
                return (
                  <li key={a}>
                    <button
                      onClick={() => setSelected(a)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left font-mono text-xs hover:bg-white/5',
                        selected === a && 'bg-white/10 ring-1 ring-white/20',
                      )}
                    >
                      <Portrait look={looks[a]} size={28} />
                      <span className="flex-1">
                        <span className="block font-bold">{AGENT_NAMES[a]}</span>
                        <span className="block text-[10px] text-white/55">
                          {agentByKey(a)?.role}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'text-[10px]',
                          st === 'trabajando' ? 'text-[#4ade80]' : 'text-white/55',
                        )}
                      >
                        {STATUS_TEXT[st]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-white/10 px-4 py-3">
              <p className="font-mono text-[11px] font-bold">{AGENT_NAMES[selected]}</p>
              <ul className="mt-1.5 space-y-1 font-mono text-[10px] text-white/70">
                {state.events
                  .filter((e) => e.agent === selected)
                  .slice(-4)
                  .reverse()
                  .map((e) => (
                    <li key={e.id}>
                      {new Date(e.at).toLocaleTimeString('es-CO', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}{' '}
                      · {e.message}
                    </li>
                  ))}
                {!state.events.some((e) => e.agent === selected) ? (
                  <li>Sin actividad reciente.</li>
                ) : null}
              </ul>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setEditing(true)}
                >
                  <Paintbrush aria-hidden />
                  Aspecto
                </Button>
                <Button size="sm" variant="secondary" className="flex-1" asChild>
                  <a href={agentHref(agentByKey(selected)?.slug ?? '')}>Manual</a>
                </Button>
              </div>
            </div>
          </Card>
          {!demo && !state.events.length ? (
            <p className="px-1 text-xs text-text-3">
              Aún no hay actividad real: los agentes empezarán cuando se active su tarea programada.
              Pulsa «Demostración» para ver cómo se moverán.
            </p>
          ) : null}
        </aside>
      </div>

      {editing ? (
        <LookEditor
          agent={selected}
          look={looks[selected]}
          onClose={() => setEditing(false)}
          onChange={(l) => setLooks({ ...looks, [selected]: l })}
          onSave={async (l) => {
            const err = await save({ ...looks, [selected]: l });
            if (err) toast.error(err);
            else {
              toast.success(`Aspecto de ${AGENT_NAMES[selected]} guardado`);
              setEditing(false);
            }
          }}
        />
      ) : null}
    </>
  );
}

// ------------------------------------------------------------- lienzo
function OfficeCanvas({
  looks,
  state,
  onPositions,
}: {
  looks: Record<AgentName, Look>;
  state: OfficeState;
  onPositions: (p: { agent: AgentName; x: number; y: number; status: string }[]) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sims = useRef<Sim[]>(createSims());
  const lastDeliveries = useRef<Record<string, number>>({ ...state.deliveries });
  const looksRef = useRef(looks);
  const stateRef = useRef(state);
  looksRef.current = looks;
  stateRef.current = state;

  // Traduce la actividad en movimiento
  useEffect(() => {
    for (const s of sims.current) {
      const delivered = (state.deliveries[s.agent] ?? 0) > (lastDeliveries.current[s.agent] ?? 0);
      if (delivered) {
        s.status = 'trabajando';
        setStatus(s, 'entregando');
        s.resumeWork = state.working.has(s.agent);
        continue;
      }
      if (s.status === 'entregando') {
        s.resumeWork = state.working.has(s.agent);
        continue;
      }
      setStatus(s, state.working.has(s.agent) ? 'trabajando' : 'libre');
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
      drawScreens(c, stateRef.current.working, now / 1000);
      [...sims.current]
        .sort((a, b) => a.y - b.y)
        .forEach((s) => {
          const typing = s.goal === 'desk' && s.path.length === 0;
          // Personajes a escala 1,7 para que se lean bien en cualquier pantalla
          c.save();
          c.translate(Math.round(s.x), Math.round(s.y));
          c.scale(1.7, 1.7);
          drawCharacter(c, 0, 0, looksRef.current[s.agent], s.frame, s.facing, typing);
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

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      role="img"
      aria-label="Oficina virtual con los cinco agentes y su actividad"
      className="block h-auto w-full [image-rendering:pixelated]"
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

function Timeline({
  events,
}: {
  events: { id: string; at: number; agent: AgentName; kind: ActivityKind; message: string }[];
}) {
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
          {AGENT_ORDER.map((a) => (
            <div key={a} className="relative flex h-5 items-center border-b border-white/5">
              <span className="w-10 shrink-0 font-mono text-[10px] text-white/55">
                {AGENT_NAMES[a]}
              </span>
              <div className="relative h-full flex-1">
                {visible
                  .filter((e) => e.agent === a)
                  .map((e) => (
                    <span
                      key={e.id}
                      title={`${AGENT_NAMES[a]} · ${e.message}`}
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
          <div className="ml-10 mt-1 flex justify-between font-mono text-[10px] text-white/45">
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

// ------------------------------------------------------------- editor de aspecto
function LookEditor({
  agent,
  look,
  onChange,
  onSave,
  onClose,
}: {
  agent: AgentName;
  look: Look;
  onChange: (l: Look) => void;
  onSave: (l: Look) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, look);
  }, [look]);
  const set = <K extends keyof Look>(k: K, v: Look[K]) => onChange({ ...look, [k]: v });
  return (
    <Card className="mt-4 bg-[#1c1a24] text-white">
      <CardContent>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-mono text-xs font-bold tracking-wider">
            EDITAR <span className="text-[#facc15]">{AGENT_NAMES[agent].toUpperCase()}</span>
          </h2>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded border border-white/20 p-1 hover:bg-white/10"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="grid gap-6 sm:grid-cols-[140px_1fr]">
          <div className="flex items-center justify-center rounded-lg bg-white/5 p-3">
            <canvas
              ref={ref}
              width={96}
              height={144}
              className="h-36 w-24 [image-rendering:pixelated]"
              aria-label={`Aspecto de ${AGENT_NAMES[agent]}`}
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
              <Badge className="ml-2 bg-white/10 text-white/70">Lo verán los dos socios</Badge>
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
