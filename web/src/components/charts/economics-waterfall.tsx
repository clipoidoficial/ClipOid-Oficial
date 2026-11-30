import { computeEconomics, type EconomicsSettings, type SaleModel } from '@clipoid/economics';
import { CheckCircle2, Table2, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cssColor } from '@/design/tokens';
import { cn, formatUsd } from '@/lib/utils';
import { Badge } from '../ui/badge';
import { ChartTooltip } from './chart-tooltip';

interface Row {
  name: string;
  short: string;
  kind: 'total' | 'resta';
  value: number;
  base: number;
  note: string;
}

/**
 * Cascada precio → comisión → neta → break-even → CPA objetivo, frente al CPA realista.
 * Usa la misma fórmula que la base de datos (@clipoid/economics).
 */
export function EconomicsWaterfall({
  price,
  commissionPct,
  refundRate,
  saleModel,
  settings,
}: {
  price: number;
  commissionPct: number;
  refundRate: number | null;
  saleModel: SaleModel;
  settings: EconomicsSettings;
}) {
  const [asTable, setAsTable] = useState(false);
  const narrow = useNarrow();
  const r = computeEconomics({ price, commissionPct, refundRate, saleModel }, settings);

  const rows = useMemo<Row[]>(() => {
    if (!r.computable) return [];
    const fee = price * settings.hotmart_fee_pct + settings.hotmart_fixed_fee_usd;
    const producer = price - fee - r.grossCommission;
    const refunds = r.netCommission - r.breakEven;
    const safety = r.breakEven - r.targetCpa;
    const pct = (n: number) => `${Math.round(n * 1000) / 10}%`.replace('.', ',');
    return [
      {
        name: 'Precio',
        short: 'Precio',
        kind: 'total',
        value: price,
        base: 0,
        note: 'Precio real del checkout',
      },
      {
        name: 'Tarifa Hotmart',
        short: 'Hotmart',
        kind: 'resta',
        value: fee,
        base: price - fee,
        note: `${pct(settings.hotmart_fee_pct)} + ${formatUsd(settings.hotmart_fixed_fee_usd)}`,
      },
      {
        name: 'Productor',
        short: 'Productor',
        kind: 'resta',
        value: producer,
        base: r.grossCommission,
        note: `Se queda el ${pct(1 - commissionPct)}`,
      },
      {
        name: 'Comisión bruta',
        short: 'Bruta',
        kind: 'total',
        value: r.grossCommission,
        base: 0,
        note: `${pct(commissionPct)} del neto`,
      },
      {
        name: 'Retiro',
        short: 'Retiro',
        kind: 'resta',
        value: settings.withdrawal_cost_per_sale_usd ?? 0,
        base: r.netCommission,
        note: 'Coste de retiro por venta',
      },
      {
        name: 'Neta',
        short: 'Neta',
        kind: 'total',
        value: r.netCommission,
        base: 0,
        note: 'Lo que ganas por venta',
      },
      {
        name: 'Reembolsos',
        short: 'Reemb.',
        kind: 'resta',
        value: refunds,
        base: r.breakEven,
        note: `${pct(r.refundRateUsed)}${r.refundIsDefault ? ' prudente [E]' : ''}`,
      },
      {
        name: 'Break-even',
        short: 'Equilibrio',
        kind: 'total',
        value: r.breakEven,
        base: 0,
        note: 'Máximo sin perder dinero',
      },
      {
        name: 'Margen',
        short: 'Margen',
        kind: 'resta',
        value: safety,
        base: r.targetCpa,
        note: `Seguridad del ${pct(1 - settings.target_cpa_ratio)}`,
      },
      {
        name: 'CPA objetivo',
        short: 'Objetivo',
        kind: 'total',
        value: r.targetCpa,
        base: 0,
        note: 'Máximo a pagar por venta',
      },
    ];
  }, [r, price, commissionPct, settings]);

  if (!r.computable) return <p className="text-sm text-text-3">{r.reason}</p>;
  const passes = r.passesEconomics === true;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge tone={passes ? 'success' : 'danger'} className="h-7 px-3 text-sm">
          {passes ? (
            <CheckCircle2 className="size-4" aria-hidden />
          ) : (
            <XCircle className="size-4" aria-hidden />
          )}
          {passes ? 'Pasa la puerta económica' : 'No pasa la puerta económica'}
        </Badge>
        <span className="tabular text-sm text-text-2">
          CPA objetivo <strong className="text-text">{formatUsd(r.targetCpa)}</strong> frente a
          realista <strong className="text-text">{formatUsd(r.realisticCpa ?? 0)}</strong>
          {r.marginUsd != null ? (
            <>
              {' '}
              · margen{' '}
              <strong className={passes ? 'text-success-text' : 'text-danger-text'}>
                {formatUsd(r.marginUsd)}
              </strong>
            </>
          ) : null}
        </span>
        <button
          onClick={() => setAsTable((t) => !t)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-text-2 hover:bg-surface-2"
        >
          <Table2 className="size-3.5" aria-hidden /> {asTable ? 'Ver gráfico' : 'Ver tabla'}
        </button>
      </div>

      {asTable ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-text-3">
              <th className="py-2 font-medium">Concepto</th>
              <th className="py-2 text-right font-medium">US$</th>
              <th className="hidden py-2 pl-4 font-medium sm:table-cell">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.name} className="border-b border-border/60">
                <td className={cn('py-2', x.kind === 'total' && 'font-medium')}>{x.name}</td>
                <td className="tabular py-2 text-right">
                  {x.kind === 'resta' ? '−' : ''}
                  {formatUsd(x.value)}
                </td>
                <td className="hidden py-2 pl-4 text-text-3 sm:table-cell">{x.note}</td>
              </tr>
            ))}
            <tr>
              <td className="py-2 font-medium">CPA realista</td>
              <td className="tabular py-2 text-right">{formatUsd(r.realisticCpa ?? 0)}</td>
              <td className="hidden py-2 pl-4 text-text-3 sm:table-cell">
                Supuesto central del modelo de venta
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <div
          className="h-72"
          role="img"
          aria-label={`Cascada: precio ${formatUsd(price)}, CPA objetivo ${formatUsd(r.targetCpa)}, CPA realista ${formatUsd(r.realisticCpa ?? 0)}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={{ top: 24, right: 8, left: 0, bottom: 0 }}
              barCategoryGap="18%"
            >
              <XAxis
                dataKey="short"
                tickLine={false}
                axisLine={{ stroke: cssColor('border') }}
                interval={0}
                tick={{ fill: cssColor('chart-axis'), fontSize: narrow ? 10 : 11 }}
                angle={narrow ? -40 : 0}
                textAnchor={narrow ? 'end' : 'middle'}
                height={narrow ? 56 : 36}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fill: cssColor('chart-axis'), fontSize: 11 }}
                tickFormatter={(v: number) => `${v}`}
              />
              <Tooltip
                cursor={{ fill: cssColor('surface-2') }}
                content={
                  <ChartTooltip
                    render={(p) => {
                      const x = p as Row;
                      return {
                        title: x.name,
                        value: `${x.kind === 'resta' ? '−' : ''}${formatUsd(x.value)}`,
                        note: x.note,
                      };
                    }}
                  />
                }
              />
              <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
              <Bar dataKey="value" stackId="w" radius={[4, 4, 0, 0]} animationDuration={500}>
                {rows.map((x) => (
                  <Cell
                    key={x.name}
                    fill={x.kind === 'total' ? cssColor('chart-1') : cssColor('text-3', 0.28)}
                    stroke={
                      x.name === 'CPA objetivo'
                        ? cssColor(passes ? 'success' : 'danger')
                        : undefined
                    }
                    strokeWidth={x.name === 'CPA objetivo' ? 2 : 0}
                  />
                ))}
              </Bar>
              <ReferenceLine
                y={r.realisticCpa ?? 0}
                stroke={cssColor('chart-ref')}
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {!asTable ? (
        <ul
          className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-text-2"
          aria-label="Leyenda"
        >
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-1" aria-hidden />
            Importe resultante
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-text-3/30" aria-hidden />
            Lo que se descuenta
          </li>
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-chart-ref" aria-hidden />
            CPA realista {formatUsd(r.realisticCpa ?? 0)}
          </li>
        </ul>
      ) : null}
    </div>
  );
}

/** Pantallas estrechas: etiquetas inclinadas para que no se pisen. */
function useNarrow(): boolean {
  const q = '(max-width: 640px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}
