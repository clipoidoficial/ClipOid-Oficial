import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

/** Tarjeta KPI: cifra protagonista + contexto. Sin gráfico si no aporta. */
export function Kpi({
  label,
  value,
  hint,
  delta,
  icon,
  spark,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  delta?: { value: string; good: boolean; up: boolean };
  icon?: ReactNode;
  spark?: number[];
}) {
  return (
    <Card className="flex flex-col gap-2 p-4 sm:gap-3 sm:p-5">
      <div className="flex items-center justify-between text-sm text-text-2">
        <span>{label}</span>
        {icon ? (
          <span className="text-text-3 [&_svg]:size-4" aria-hidden>
            {icon}
          </span>
        ) : null}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="tabular whitespace-nowrap text-xl sm:text-3xl font-semibold tracking-tight text-text">
          {value}
        </div>
        {spark ? <Sparkline points={spark} /> : null}
      </div>
      <div className="flex min-h-5 items-center gap-2 text-xs text-text-3">
        {delta ? (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-medium',
              delta.good ? 'text-success-text' : 'text-danger-text',
            )}
          >
            {delta.up ? (
              <ArrowUpRight className="size-3.5" aria-hidden />
            ) : (
              <ArrowDownRight className="size-3.5" aria-hidden />
            )}
            {delta.value}
          </span>
        ) : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </Card>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const w = 64,
    h = 28,
    max = Math.max(...points),
    min = Math.min(...points);
  const d = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${(i / (points.length - 1)) * w},${h - 2 - ((p - min) / (max - min || 1)) * (h - 4)}`,
    )
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
      <path
        d={d}
        fill="none"
        stroke="rgb(var(--chart-1))"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
