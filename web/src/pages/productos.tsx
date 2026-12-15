import { computeEconomics } from '@clipoid/economics';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  Flame,
  ShieldCheck,
  ShieldAlert,
  Star,
  UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/app/shell';
import { productHref } from '@/app/route';
import { EconomicsWaterfall } from '@/components/charts/economics-waterfall';
import { EvidenceBadge, StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { AffiliationBadge, AffiliationControl } from '@/components/affiliation';
import { MarketRadar, ProductFeedback } from '@/components/market-radar';
import type { EconomicsSettings } from '@clipoid/economics';
import { ECON_FIELDS, fieldText, type EconField, type EconKey, type Product } from '@/data/model';
import { useData } from '@/data/store';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatPct, formatUsd } from '@/lib/utils';

const MODEL: Record<string, string> = {
  directa_ticket_bajo: 'Venta directa · ticket bajo',
  directa_ticket_alto: 'Venta directa · ticket alto',
  lanzamiento: 'Lanzamiento',
};

function econ(p: Product, settings: EconomicsSettings) {
  const price =
    p.economics.price?.tag !== 'NO_DISPONIBLE' && typeof p.economics.price?.value === 'number'
      ? p.economics.price.value
      : null;
  return computeEconomics(
    { price, commissionPct: p.economics.commission_pct ?? null, saleModel: p.sale_model ?? null },
    settings,
  );
}
const confirmed = (p: Product) => ECON_FIELDS.filter((f) => p.economics[f.key]?.tag === 'C').length;

// Datos que deben estar comprobados [C] para pasar la puerta (settings.gate)
const DEFAULT_REQUIRED: EconKey[] = [
  'price',
  'gross_commission',
  'refund_rate',
  'guarantee',
  'payout_terms',
  'traffic_restrictions',
];
function useRequiredFields() {
  const [req, setReq] = useState<EconKey[]>(DEFAULT_REQUIRED);
  useEffect(() => {
    if (isPreview || !supabase) return;
    void supabase
      .from('settings')
      .select('value')
      .eq('key', 'gate')
      .maybeSingle()
      .then(({ data }) => {
        const v = (data?.value as { required_confirmed_fields?: EconKey[] } | null)
          ?.required_confirmed_fields;
        if (v?.length) setReq(v);
      });
  }, []);
  return req;
}
// Campos que calcula el sistema: se muestra su cálculo y la estimación del agente queda como referencia
const CALC: Partial<
  Record<EconKey, 'grossCommission' | 'netCommission' | 'breakEven' | 'targetCpa'>
> = {
  gross_commission: 'grossCommission',
  net_commission: 'netCommission',
  break_even: 'breakEven',
  target_cpa: 'targetCpa',
};

type Filter = 'activos' | 'descartados' | 'todos' | 'radar';

export function ProductosPage() {
  const [filter, setFilter] = useState<Filter>('activos');
  const { products: PRODUCTS, economics } = useData();
  const list = PRODUCTS.filter(
    (p) =>
      filter === 'todos' ||
      (filter === 'activos' ? p.status !== 'descartado' : p.status === 'descartado'),
  );
  const counts = {
    activos: PRODUCTS.filter((p) => p.status !== 'descartado').length,
    descartados: PRODUCTS.filter((p) => p.status === 'descartado').length,
    todos: PRODUCTS.length,
    radar: null,
  };
  const LABEL: Record<Filter, string> = {
    activos: 'Activos',
    descartados: 'Descartados',
    todos: 'Todos',
    radar: 'Radar del mercado',
  };
  return (
    <>
      <PageHeader
        title="Productos"
        purpose="Todo lo que ha encontrado el Cazador. Un producto solo avanza si su CPA objetivo supera el CPA realista y sus datos clave están comprobados."
      />
      <div
        role="tablist"
        aria-label="Filtro"
        className="mb-4 inline-flex rounded-lg border border-border bg-surface-2 p-0.5"
      >
        {(['activos', 'descartados', 'todos', 'radar'] as const).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm text-text-2',
              filter === f && 'bg-surface font-medium text-text shadow-xs',
            )}
          >
            {LABEL[f]}{' '}
            {counts[f] != null ? <span className="tabular text-text-3">{counts[f]}</span> : null}
          </button>
        ))}
      </div>
      {filter === 'radar' ? (
        <MarketRadar />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border bg-surface-2 text-left text-xs text-text-3">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Producto</th>
                  <th className="px-3 py-2.5 font-medium">Estado</th>
                  <th className="px-3 py-2.5 font-medium">Afiliación</th>
                  <th className="px-3 py-2.5 text-right font-medium">Precio</th>
                  <th className="px-3 py-2.5 text-right font-medium">CPA objetivo / realista</th>
                  <th className="px-5 py-2.5 text-right font-medium">Datos comprobados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((p) => {
                  const e = econ(p, economics);
                  return (
                    <tr
                      key={p.id}
                      className="cursor-pointer hover:bg-surface-2"
                      onClick={() => {
                        window.location.hash = productHref(p.id);
                      }}
                    >
                      <td className="px-5 py-3">
                        <a href={productHref(p.id)} className="font-medium hover:underline">
                          {p.name}
                        </a>
                        <p className="tabular text-xs text-text-3">
                          {p.id} · {p.niche ?? 'Nicho sin registrar'}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={p.status} kind="product" />
                      </td>
                      <td className="px-3 py-3">
                        <AffiliationBadge status={p.affiliation_status} />
                      </td>
                      <td className="tabular px-3 py-3 text-right">
                        {typeof p.economics.price?.value === 'number' ? (
                          formatUsd(p.economics.price.value)
                        ) : (
                          <span className="text-text-3">—</span>
                        )}
                      </td>
                      <td className="tabular px-3 py-3 text-right">
                        {e.computable && e.realisticCpa != null ? (
                          <span
                            className={e.passesEconomics ? 'text-success-text' : 'text-danger-text'}
                          >
                            {formatUsd(e.targetCpa)} / {formatUsd(e.realisticCpa)}
                          </span>
                        ) : (
                          <span className="text-text-3">—</span>
                        )}
                      </td>
                      <td className="tabular px-5 py-3 text-right text-text-2">
                        {confirmed(p)} de 10
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

export function ProductoPage({ id }: { id: string }) {
  const { products: PRODUCTS, economics, loading } = useData();
  const required = useRequiredFields();
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p && loading) return null;
  if (!p)
    return (
      <Card>
        <EmptyState
          title="Producto no encontrado"
          description={`No existe el producto ${id}.`}
          action={
            <a href="#productos" className="text-sm text-accent-text">
              Volver a productos
            </a>
          }
        />
      </Card>
    );
  const e = econ(p, economics);
  const price = typeof p.economics.price?.value === 'number' ? p.economics.price.value : null;
  const label = (k: EconKey) => ECON_FIELDS.find((f) => f.key === k)?.label ?? k;
  const missing = required.filter((k) => p.economics[k]?.tag !== 'C');
  const numbersOk = e.computable && e.passesEconomics === true;
  const passes = numbersOk && missing.length === 0;
  const hotmartFees = !p.platform || p.platform === 'hotmart';
  const sys = (k: EconKey): number | null => {
    const c = CALC[k];
    return c && e.computable && hotmartFees ? e[c] : null;
  };
  return (
    <>
      <a
        href="#productos"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Productos
      </a>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="tabular text-sm text-text-3">
            Ronda {p.round_id.replace(/^R/, '')}
            {p.platform ? ` · ${p.platform.charAt(0).toUpperCase()}${p.platform.slice(1)}` : ''}
            <span className="opacity-60"> · código {p.id}</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{p.name}</h1>
          <p className="mt-1 text-sm text-text-2">
            {[p.producer, p.niche, p.sale_model ? MODEL[p.sale_model] : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={p.status} kind="product" />
          <AffiliationBadge status={p.affiliation_status} />
        </div>
      </div>

      {p.next_step || p.discard_reason ? (
        <div
          className={cn(
            'mb-6 rounded-xl border p-4',
            p.discard_reason ? 'border-border bg-surface-2' : 'border-warning/50 bg-warning-soft',
          )}
        >
          <p className="text-xs font-medium uppercase tracking-wide text-text-3">
            {p.discard_reason ? 'Por qué se descartó' : 'Siguiente paso'}
          </p>
          <p className="mt-1 text-sm font-medium">{p.discard_reason ?? p.next_step}</p>
          {p.next_step_owner ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-text-2">
              <UserRound className="size-4" aria-hidden />
              {p.next_step_owner}
            </p>
          ) : null}
        </div>
      ) : null}

      {p.status !== 'descartado' ? (
        <Card className={cn('mb-6', passes ? 'border-success/40' : '')}>
          <CardContent className="flex flex-wrap items-start gap-x-8 gap-y-4">
            <div className="flex items-center gap-3">
              {passes ? (
                <ShieldCheck className="size-8 text-success-text" aria-hidden />
              ) : (
                <ShieldAlert className="size-8 text-warning-text" aria-hidden />
              )}
              <div>
                <p className="font-semibold text-text">
                  {passes ? 'Pasa la puerta' : 'Aún no pasa la puerta'}
                </p>
                <p className="text-sm text-text-2">
                  {passes
                    ? 'Listo para que lo apruebes y arranque la cadena.'
                    : 'Necesita las dos condiciones.'}
                </p>
              </div>
            </div>
            <ul className="min-w-60 flex-1 space-y-2 text-sm">
              <li className="flex items-start gap-2">
                {numbersOk ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success-text"
                    aria-label="Cumple"
                  />
                ) : (
                  <Circle
                    className="mt-0.5 size-4 shrink-0 text-warning-text"
                    aria-label="Pendiente"
                  />
                )}
                <span>
                  <span className="font-medium">Los números dan</span>
                  <span className="block text-text-2">
                    {e.computable && e.realisticCpa != null
                      ? `CPA objetivo ${formatUsd(e.targetCpa)} frente a ${formatUsd(e.realisticCpa)} realista`
                      : 'Aún no se puede calcular'}
                  </span>
                </span>
              </li>
              <li className="flex items-start gap-2">
                {missing.length === 0 ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success-text"
                    aria-label="Cumple"
                  />
                ) : (
                  <Circle
                    className="mt-0.5 size-4 shrink-0 text-warning-text"
                    aria-label="Pendiente"
                  />
                )}
                <span>
                  <span className="font-medium">
                    Datos clave comprobados: {required.length - missing.length} de {required.length}
                  </span>
                  {missing.length ? (
                    <span className="block text-text-2">
                      Faltan: {missing.map(label).join(', ').toLowerCase()}
                    </span>
                  ) : null}
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>¿Vale la pena?</CardTitle>
                <CardDescription>
                  Cuánto ganas por venta y cuánto puedes pagar en anuncios.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {!hotmartFees ? (
                <EmptyState
                  title="Se calcula con los datos del panel"
                  description={`Las tarifas de ${p.platform} no están verificadas: la economía usa la comisión por venta que muestra su panel de afiliado.`}
                />
              ) : price != null && p.economics.commission_pct != null && p.sale_model ? (
                <EconomicsWaterfall
                  price={price}
                  commissionPct={p.economics.commission_pct}
                  refundRate={null}
                  saleModel={p.sale_model}
                  settings={economics}
                />
              ) : (
                <EmptyState
                  title="Aún no se puede calcular"
                  description={
                    !e.computable
                      ? 'Falta el precio real comprobado o el % de comisión. El Cazador los conseguirá en el panel de Hotmart.'
                      : 'Falta el modelo de venta.'
                  }
                />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Economía del producto</CardTitle>
                <CardDescription>
                  C = comprobado, E = estimado, N/D = no disponible. Toca la etiqueta para ver
                  fuente y fecha.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0 pt-3">
              <ul className="divide-y divide-border">
                {ECON_FIELDS.map((f) => {
                  const v = p.economics[f.key];
                  return (
                    <li
                      key={f.key}
                      className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-5 py-3 sm:grid-cols-[auto_180px_1fr]"
                    >
                      <EvidenceBadge
                        tag={v?.tag ?? 'NO_DISPONIBLE'}
                        source={v?.source}
                        date={v?.date}
                      />
                      <span className="text-sm text-text-2">{f.label}</span>
                      <span className="col-span-2 text-sm sm:col-span-1">
                        {sys(f.key) != null ? (
                          <>
                            <span className="tabular font-medium">
                              {formatUsd(sys(f.key) ?? 0)}
                            </span>
                            <span className="ml-1.5 text-xs text-text-3">
                              calculado por el sistema
                            </span>
                            {v && fieldValue(f.key, v) !== formatUsd(sys(f.key) ?? 0) ? (
                              <span className="block text-xs text-text-3">
                                Estimación de Hugo: {fieldValue(f.key, v)}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          fieldValue(f.key, v)
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          {p.status !== 'descartado' ? (
            <AffiliationControl
              key={p.id + (p.affiliation_status ?? '')}
              productId={p.id}
              status={p.affiliation_status}
              link={p.affiliate_link}
              note={p.affiliation_note}
              affiliatedAt={p.affiliated_at}
            />
          ) : null}
          {p.status !== 'descartado' ? <ProductFeedback productId={p.id} /> : null}
          {p.market_signals?.temperature != null || p.links?.length ? (
            <Card>
              <CardContent className="space-y-3">
                {p.market_signals?.temperature != null ? (
                  <div className="flex flex-wrap gap-4 text-sm">
                    <span className="flex items-center gap-1.5">
                      <Flame className="size-4 text-text-3" aria-hidden />
                      {p.market_signals.temperature}° temperatura
                    </span>
                    {p.market_signals.rating ? (
                      <span className="flex items-center gap-1.5">
                        <Star className="size-4 text-text-3" aria-hidden />
                        {String(p.market_signals.rating).replace('.', ',')} (
                        {p.market_signals.reviews} reseñas)
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {p.links?.map((l) => (
                  <a
                    key={l.url + l.label}
                    href={l.url.startsWith('http') ? l.url : `https://${l.url}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-sm text-accent-text hover:underline"
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    {l.label}
                  </a>
                ))}
              </CardContent>
            </Card>
          ) : null}
          {p.notes ? (
            <Card>
              <CardContent>
                <p className="text-xs font-medium uppercase tracking-wide text-text-3">
                  Notas del Cazador
                </p>
                <p className="mt-1 text-sm text-text-2">{p.notes}</p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

const USD_FIELDS: EconKey[] = [
  'price',
  'gross_commission',
  'net_commission',
  'break_even',
  'target_cpa',
];
function fieldValue(key: EconKey, v?: EconField): string {
  if (typeof v?.value === 'number')
    return key === 'refund_rate'
      ? formatPct(v.value, 0)
      : USD_FIELDS.includes(key)
        ? formatUsd(v.value)
        : String(v.value);
  return fieldText(v);
}
