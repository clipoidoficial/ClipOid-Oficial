import { BarChart3, Bot, Crosshair, LayoutTemplate, Megaphone, Palette } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { WORK_STATUS, type WorkStatus } from '@/lib/labels';
import { AgentAvatar } from './agent-avatar';
import { cn } from '@/lib/utils';

export type NodeId =
  'cazador' | 'inteligencia_ads' | 'landing' | 'creativos' | 'pauta_meta' | 'resultados';

const NODES: { id: NodeId; label: string; icon: LucideIcon; x: number; y: number }[] = [
  { id: 'cazador', label: 'Hugo', icon: Crosshair, x: 9, y: 50 },
  { id: 'inteligencia_ads', label: 'Iris', icon: Bot, x: 29.5, y: 50 },
  { id: 'landing', label: 'Lola', icon: LayoutTemplate, x: 50, y: 22 },
  { id: 'creativos', label: 'Coco', icon: Palette, x: 50, y: 78 },
  { id: 'pauta_meta', label: 'Max', icon: Megaphone, x: 70.5, y: 50 },
  { id: 'resultados', label: 'Resultados', icon: BarChart3, x: 91, y: 50 },
];
const EDGES: [NodeId, NodeId][] = [
  ['cazador', 'inteligencia_ads'],
  ['inteligencia_ads', 'landing'],
  ['inteligencia_ads', 'creativos'],
  ['landing', 'pauta_meta'],
  ['creativos', 'pauta_meta'],
  ['pauta_meta', 'resultados'],
];

const ring: Record<string, string> = {
  success: 'border-success/50',
  accent: 'border-accent ring-4 ring-accent/15',
  warning: 'border-warning/70',
  danger: 'border-danger/60',
  info: 'border-info/50',
  neutral: 'border-border',
};

/** Diagrama de la cadena por producto. Escritorio: flujo; móvil: lista vertical. */
export function PipelineFlow({ states }: { states: Record<NodeId, WorkStatus> }) {
  const pos = new Map(NODES.map((n) => [n.id, n]));
  return (
    <>
      {/* Escritorio */}
      <div className="relative hidden aspect-[1000/290] w-full md:block">
        <svg
          className="absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          {EDGES.map(([a, b]) => {
            const A = pos.get(a);
            const B = pos.get(b);
            if (!A || !B) return null;
            const done = states[a] === 'aprobada';
            const active =
              done && (states[b] === 'en_curso' || states[b] === 'esperando_aprobacion');
            const mx = (A.x + B.x) / 2;
            return (
              <path
                key={a + b}
                d={`M${A.x},${A.y} C${mx},${A.y} ${mx},${B.y} ${B.x},${B.y}`}
                fill="none"
                vectorEffect="non-scaling-stroke"
                strokeWidth={active ? 2 : 1.5}
                stroke={done ? 'rgb(var(--accent) / 0.55)' : 'rgb(var(--border-strong) / 0.45)'}
                strokeDasharray={active || !done ? '4 4' : undefined}
                className={active ? 'animate-flow' : undefined}
              />
            );
          })}
        </svg>
        {NODES.map((n) => (
          <Node
            key={n.id}
            {...n}
            status={states[n.id]}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
          />
        ))}
      </div>
      {/* Móvil */}
      <ol className="space-y-2 md:hidden">
        {NODES.map((n) => (
          <li key={n.id}>
            <Node {...n} status={states[n.id]} className="w-full" />
          </li>
        ))}
      </ol>
    </>
  );
}

function Node({
  id,
  label,
  icon: Icon,
  status,
  className,
  style,
}: {
  id: NodeId;
  label: string;
  icon: LucideIcon;
  status: WorkStatus;
  className?: string;
  style?: React.CSSProperties;
}) {
  const meta = WORK_STATUS[status];
  const SIcon = meta.icon;
  return (
    <div
      style={style}
      className={cn(
        'flex w-36 items-center gap-2.5 rounded-xl border-2 bg-surface px-3 py-2.5 shadow-sm transition-shadow duration-base',
        ring[meta.tone],
        className,
      )}
    >
      {id === 'resultados' ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-2">
          <Icon className="size-4" aria-hidden />
        </span>
      ) : (
        <AgentAvatar agent={id} size={32} />
      )}
      <span className="min-w-0">
        <span className="block text-sm font-medium leading-tight">{label}</span>
        <span className="flex items-center gap-1 text-xs text-text-3">
          <SIcon className={cn('size-3', status === 'en_curso' && 'animate-spin')} aria-hidden />
          {meta.label}
        </span>
      </span>
    </div>
  );
}
