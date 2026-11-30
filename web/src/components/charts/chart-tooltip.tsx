interface Rendered {
  title: string;
  value: string;
  note?: string;
}

/** Tooltip común de los gráficos (tokens de texto, nunca el color de la serie). */
export function ChartTooltip({
  active,
  payload,
  render,
}: {
  active?: boolean;
  payload?: { payload: unknown }[];
  render: (row: unknown) => Rendered;
}) {
  if (!active || !payload?.length || !payload[0]) return null;
  const r = render(payload[0].payload);
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 shadow-md">
      <p className="text-xs text-text-3">{r.title}</p>
      <p className="tabular text-sm font-semibold text-text">{r.value}</p>
      {r.note ? <p className="mt-0.5 text-xs text-text-2">{r.note}</p> : null}
    </div>
  );
}
