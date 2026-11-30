import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cssColor } from '@/design/tokens';
import { ChartTooltip } from './chart-tooltip';

export interface RefLine {
  y: number;
  label: string;
  tone?: 'ref' | 'danger';
}

/** Una métrica, un eje. Las comparaciones van como líneas de referencia, nunca como segundo eje. */
export function MetricChart({
  data,
  format,
  refs = [],
  label,
}: {
  data: { day: string; value: number | null }[];
  format: (n: number) => string;
  refs?: RefLine[];
  label: string;
}) {
  const id = `g-${label.replace(/\W/g, '')}`;
  return (
    <div className="h-44" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={cssColor('chart-1', 0.22)} />
              <stop offset="100%" stopColor={cssColor('chart-1', 0)} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={cssColor('chart-grid')} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tick={{ fill: cssColor('chart-axis'), fontSize: 11 }}
            minTickGap={16}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: cssColor('chart-axis'), fontSize: 11 }}
            tickFormatter={format}
          />
          <Tooltip
            cursor={{ stroke: cssColor('border-strong'), strokeWidth: 1 }}
            content={
              <ChartTooltip
                render={(p) => {
                  const x = p as { day: string; value: number | null };
                  return { title: x.day, value: x.value == null ? 'Sin datos' : format(x.value) };
                }}
              />
            }
          />
          {refs.map((r) => (
            <ReferenceLine
              key={r.label}
              y={r.y}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              stroke={cssColor(
                r.tone === 'danger' ? 'danger' : 'chart-ref',
                r.tone === 'danger' ? 1 : 0.55,
              )}
              label={{
                value: r.label,
                position: 'insideTopLeft',
                fill: cssColor('text-2'),
                fontSize: 11,
              }}
            />
          ))}
          <Area
            type="monotone"
            dataKey="value"
            stroke={cssColor('chart-1')}
            strokeWidth={2}
            fill={`url(#${id})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: cssColor('surface') }}
            connectNulls
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
