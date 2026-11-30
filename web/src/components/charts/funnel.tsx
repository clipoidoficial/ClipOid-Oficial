import { ChevronRight } from 'lucide-react';
import { formatInt, formatPct } from '@/lib/utils';

/** Embudo: con magnitudes tan distintas (miles → unidades) las cifras comunican mejor que barras. */
export function Funnel({ stages }: { stages: { label: string; value: number }[] }) {
  return (
    <ol className="grid grid-cols-2 gap-3 sm:flex sm:items-stretch sm:gap-0">
      {stages.map((s, i) => {
        const prev = stages[i - 1];
        return (
          <li key={s.label} className="flex items-center sm:flex-1">
            {prev ? (
              <ChevronRight
                className="mx-1 hidden size-4 shrink-0 text-text-3 sm:block"
                aria-hidden
              />
            ) : null}
            <div className="w-full rounded-lg bg-surface-2 px-4 py-3">
              <p className="text-xs text-text-3">{s.label}</p>
              <p className="tabular text-xl font-semibold">{formatInt(s.value)}</p>
              <p className="tabular text-xs text-text-2">
                {prev ? (
                  <>{formatPct(prev.value ? s.value / prev.value : 0, 2)} del paso anterior</>
                ) : (
                  'Punto de partida'
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
