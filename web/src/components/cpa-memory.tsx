/**
 * Memoria del CPA: cuánto cuesta de verdad conseguir una venta en cada mercado y
 * modelo de venta. Campañas reales (Max) > estimación de un socio > supuesto inicial.
 */
import { Brain, Lock, Plus, Pencil } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isPreview, supabase } from '@/lib/supabase';
import { formatUsd } from '@/lib/utils';

interface Row {
  market: string;
  sale_model: 'directa_ticket_bajo' | 'directa_ticket_alto' | 'lanzamiento';
  value: number | null;
  source: 'campanas' | 'estimado_socio' | 'supuesto_inicial' | 'sin_datos' | 'sin_modelo';
  measurements?: number;
  sales?: number;
}

const MARKET: Record<string, string> = {
  latam: 'Latinoamérica',
  us: 'EE. UU.',
  br: 'Brasil',
  es: 'España',
  uk: 'Reino Unido',
};
const MODEL: Record<Row['sale_model'], string> = {
  directa_ticket_bajo: 'Venta directa · ticket bajo',
  directa_ticket_alto: 'Venta directa · ticket alto',
  lanzamiento: 'Lanzamiento',
};
const SOURCE: Record<
  Row['source'],
  { label: string; tone: 'success' | 'accent' | 'neutral' | 'warning' }
> = {
  campanas: { label: 'Medido en campañas', tone: 'success' },
  estimado_socio: { label: 'Estimación de un socio', tone: 'accent' },
  supuesto_inicial: { label: 'Supuesto inicial', tone: 'neutral' },
  sin_datos: { label: 'Sin datos · bloqueado', tone: 'warning' },
  sin_modelo: { label: '—', tone: 'neutral' },
};

const DEMO: Row[] = [
  { market: 'latam', sale_model: 'directa_ticket_alto', value: 60, source: 'supuesto_inicial' },
  { market: 'latam', sale_model: 'directa_ticket_bajo', value: 20, source: 'supuesto_inicial' },
  { market: 'latam', sale_model: 'lanzamiento', value: 50, source: 'supuesto_inicial' },
  { market: 'us', sale_model: 'directa_ticket_bajo', value: null, source: 'sin_datos' },
];

export function CpaMemory() {
  const [rows, setRows] = useState<Row[]>(isPreview ? DEMO : []);
  const [form, setForm] = useState<{
    market: string;
    model: Row['sale_model'];
    value: string;
  } | null>(null);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase.rpc('cpa_memory');
    setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!form) return;
    const v = Number(form.value.replace(',', '.'));
    if (!(v > 0)) return toast.error('Escribe un CPA mayor que 0');
    if (isPreview || !supabase) {
      toast.success('Vista previa: estimación guardada');
      return setForm(null);
    }
    const { error } = await supabase.from('cpa_benchmarks').insert({
      market: form.market,
      sale_model: form.model,
      cpa_usd: v,
      source: 'estimado_socio',
    });
    if (error) return toast.error('No se pudo guardar', { description: error.message });
    toast.success('Estimación guardada: los productos de ese mercado se recalcularon');
    setForm(null);
    void load();
  };

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Brain className="size-4 text-accent-text" aria-hidden />
            Memoria del CPA
          </CardTitle>
          <CardDescription>
            Cuánto cuesta de verdad conseguir una venta, por mercado y modelo de venta. Se aprende
            con cada campaña de Max; manda sobre las estimaciones y los supuestos. Un mercado sin
            datos queda bloqueado hasta su primer micro-test.
          </CardDescription>
        </div>
        {!form ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setForm({ market: 'us', model: 'directa_ticket_bajo', value: '' })}
          >
            <Plus aria-hidden />
            Añadir estimación
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {form ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-accent/40 bg-accent-soft/30 p-3">
            <label className="text-xs text-text-3">
              Mercado
              <select
                value={form.market}
                onChange={(e) => setForm({ ...form, market: e.target.value })}
                className="mt-1 block h-9 rounded-md border border-border bg-surface px-2 text-sm text-text"
              >
                {Object.entries(MARKET).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-text-3">
              Modelo de venta
              <select
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value as Row['sale_model'] })}
                className="mt-1 block h-9 rounded-md border border-border bg-surface px-2 text-sm text-text"
              >
                {Object.entries(MODEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-text-3">
              CPA estimado (US$)
              <input
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                inputMode="decimal"
                placeholder="45"
                className="mt-1 block h-9 w-28 rounded-md border border-border bg-surface px-2 text-sm text-text"
              />
            </label>
            <Button size="sm" onClick={() => void save()}>
              Guardar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setForm(null)}>
              Cancelar
            </Button>
            <p className="w-full text-xs text-text-3">
              Una estimación se usa hasta que Max mida el CPA real en una campaña. Mientras sea
              estimado, no descarta productos: si el break-even lo supera, el producto pasa a Iris
              como «CPA por validar».
            </p>
          </div>
        ) : null}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {rows
            .filter((r) => r.source !== 'sin_modelo')
            .map((r) => (
              <li
                key={r.market + r.sale_model}
                className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
              >
                <span className="min-w-40 font-medium text-text">
                  {MARKET[r.market] ?? r.market}
                </span>
                <span className="min-w-48 flex-1 text-text-2">{MODEL[r.sale_model]}</span>
                <span className="tabular w-24 text-right font-semibold text-text">
                  {r.value != null ? (
                    formatUsd(r.value)
                  ) : (
                    <Lock className="ml-auto size-4 text-warning-text" aria-label="Bloqueado" />
                  )}
                </span>
                <Badge tone={SOURCE[r.source].tone}>
                  {SOURCE[r.source].label}
                  {r.source === 'campanas' && r.measurements
                    ? ` · ${r.measurements} ${r.measurements === 1 ? 'medición' : 'mediciones'}, ${r.sales ?? 0} ventas`
                    : ''}
                </Badge>
                {r.source !== 'campanas' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setForm({
                        market: r.market,
                        model: r.sale_model,
                        value: r.value != null ? String(r.value) : '',
                      })
                    }
                  >
                    <Pencil aria-hidden />
                    {r.value != null ? 'Editar' : 'Poner CPA'}
                  </Button>
                ) : null}
              </li>
            ))}
        </ul>
      </CardContent>
    </Card>
  );
}
