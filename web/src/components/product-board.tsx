/**
 * Lista de productos pensada para decidir: qué te toca a ti, cuál es mejor y qué le falta.
 */
import { computeEconomics, type EconomicsSettings } from '@clipoid/economics';
import { Compass, ExternalLink, PauseCircle, Sparkles, Trophy, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { productHref } from '@/app/route';
import { AGENT_PARAMS } from '@/data/agent-params';
import { useAgentParams } from '@/data/manuals';
import type { EconKey, Product } from '@/data/model';
import { useData } from '@/data/store';
import { AffiliationBadge } from '@/components/affiliation';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatUsd } from '@/lib/utils';

export function econ(p: Product, settings: EconomicsSettings) {
  const price =
    p.economics.price?.tag !== 'NO_DISPONIBLE' && typeof p.economics.price?.value === 'number'
      ? p.economics.price.value
      : null;
  return computeEconomics(
    { price, commissionPct: p.economics.commission_pct ?? null, saleModel: p.sale_model ?? null },
    settings,
  );
}

// Datos que deben estar comprobados [C] para pasar la puerta (settings.gate)
const DEFAULT_REQUIRED: EconKey[] = [
  'price',
  'gross_commission',
  'payout_terms',
  'traffic_restrictions',
];
export function useRequiredFields() {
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

// ------------------------------------------------------------- etapa
type Stage = 'tu_turno' | 'hugo' | 'iris' | 'pruebas' | 'descartado';
const STAGE: Record<Stage, { label: string; help: string; cls: string; icon: LucideIcon }> = {
  tu_turno: {
    label: 'Te toca a ti',
    help: 'Espera que te afilies, entres a un grupo o des un OK',
    cls: 'bg-warning-soft text-warning-text border-warning/50',
    icon: UserRound,
  },
  hugo: {
    label: 'Hugo completa datos',
    help: 'Hugo lo termina solo en su próxima ronda',
    cls: 'bg-accent-soft text-accent-text border-accent/40',
    icon: Compass,
  },
  iris: {
    label: 'Con Iris y el equipo',
    help: 'Pasó la puerta: Iris estudia la competencia',
    cls: 'bg-info-soft text-info-text border-info/40',
    icon: Sparkles,
  },
  pruebas: {
    label: 'En pruebas',
    help: 'Con campaña o validado',
    cls: 'bg-success-soft text-success-text border-success/40',
    icon: Trophy,
  },
  descartado: {
    label: 'Descartado',
    help: 'No pasó el filtro',
    cls: 'bg-surface-2 text-text-3 border-border',
    icon: Compass,
  },
};

export const waitsForPartner = (p: Product) =>
  (p.status === 'en_investigacion' || p.status === 'pendiente_informacion') &&
  (p.affiliation_status === 'pendiente_socio' ||
    p.affiliation_status === 'requiere_grupo' ||
    /socio|gerente/i.test(p.next_step_owner ?? ''));

function stageOf(p: Product): Stage {
  if (p.status === 'descartado') return 'descartado';
  if (p.status === 'en_pruebas' || p.status === 'rentable_validado') return 'pruebas';
  if (p.status === 'aprobado_analisis_publicitario') return 'iris';
  return waitsForPartner(p) ? 'tu_turno' : 'hugo';
}

/** Ganancia neta por venta: la del sistema si hay datos, si no la estimación de Hugo. */
function profitOf(
  p: Product,
  settings: EconomicsSettings,
): { value: number | null; sure: boolean } {
  const e = econ(p, settings);
  if (e.computable) return { value: e.netCommission, sure: p.economics.price?.tag === 'C' };
  const v = p.economics.net_commission?.value;
  return typeof v === 'number'
    ? { value: v, sure: p.economics.net_commission?.tag === 'C' }
    : { value: null, sure: false };
}

/** Qué hay que hacer, en una frase corta. */
function nextAction(p: Product, stage: Stage): string {
  if (stage === 'descartado') return p.discard_reason ?? 'Descartado';
  const raw = (p.next_step ?? '').replace(/^Pendiente de OK de un socio:\s*/i, '');
  const first = raw.split(/(?<=[.;])\s/)[0] ?? raw;
  if (first) return first.charAt(0).toUpperCase() + first.slice(1);
  if (stage === 'iris') return 'Iris prepara su veredicto';
  return 'Hugo lo revisa en su próxima ronda';
}

const DEMAND = (p: Product): string | null => {
  const m = p.market_signals;
  if (!m) return null;
  const parts = [
    m.temperature != null ? `${m.temperature}°` : null,
    m.rating != null ? `${String(m.rating).replace('.', ',')}★` : null,
    m.reviews != null ? `${m.reviews} reseñas` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

// ------------------------------------------------------------- resumen
export function ProductSummary({ products }: { products: Product[] }) {
  const { values } = useAgentParams('cazador');
  const def = AGENT_PARAMS.cazador.find((x) => x.id === 'pausa_pendientes')?.value;
  const limit = Number(values?.pausa_pendientes ?? def ?? 10);
  const active = products.filter((p) => p.status !== 'descartado');
  const n = (s: Stage) => active.filter((p) => stageOf(p) === s).length;
  const yours = n('tu_turno');
  const tiles: { stage: Stage; value: number; text: string }[] = [
    { stage: 'tu_turno', value: yours, text: 'esperan tu afiliación o tu OK' },
    { stage: 'hugo', value: n('hugo'), text: 'Hugo los termina solo' },
    { stage: 'iris', value: n('iris'), text: 'en análisis de Iris' },
    { stage: 'pruebas', value: n('pruebas'), text: 'en pruebas o rentables' },
  ];
  return (
    <div className="mb-6 space-y-3">
      {limit > 0 && yours >= limit ? (
        <p className="flex items-start gap-2 rounded-xl border border-warning/50 bg-warning-soft px-4 py-3 text-sm">
          <PauseCircle className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
          <span>
            <strong>Hugo está en pausa:</strong> {yours} productos esperan una acción tuya (el tope
            es {limit}). Resuelve los primeros de la lista y vuelve a buscar solo.
          </span>
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const s = STAGE[t.stage];
          return (
            <div
              key={t.stage}
              className={cn(
                'rounded-xl border px-4 py-3',
                t.stage === 'tu_turno' && t.value > 0 ? s.cls : 'border-border bg-surface',
              )}
            >
              <p className="flex items-center gap-1.5 text-xs font-medium">
                <s.icon className="size-3.5" aria-hidden />
                {s.label}
              </p>
              <p className="tabular mt-1 text-2xl font-semibold">{t.value}</p>
              <p className="text-xs opacity-80">{t.text}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------- lista
const ORDER: Record<Stage, number> = { pruebas: 0, iris: 1, tu_turno: 2, hugo: 3, descartado: 4 };

// ------------------------------------------------------------- afiliación en cada tarjeta
const hrefOf = (u: string) => (/^https?:\/\//.test(u) ? u : `https://${u}`);

/** Dónde se afilia el socio: el enlace «Afiliarse» de Hugo; si no, el marketplace o el panel. */
function affiliateTarget(p: Product) {
  const links = p.links ?? [];
  const pick =
    links.find((l) => /afili/i.test(l.label)) ??
    links.find((l) => /marketplace|página del producto/i.test(l.label)) ??
    links.find((l) => /panel/i.test(l.label));
  const id = links.map((l) => /producto\s+(\d+)/i.exec(l.label)?.[1]).find(Boolean);
  return { url: pick ? hrefOf(pick.url) : null, id: id ?? null };
}

/** Afiliación compacta en la fila: estado y, si te toca, el botón para afiliarte. */
function AffiliationCell({ p }: { p: Product }) {
  const st = p.affiliation_status ?? 'sin_afiliar';
  const done = st === 'afiliado' || st === 'no_requiere';
  const yours = st === 'pendiente_socio' || st === 'requiere_grupo' || st === 'solicitada';
  const { url, id } = affiliateTarget(p);
  const link = done && p.affiliate_link ? hrefOf(p.affiliate_link) : yours ? url : null;
  return (
    <div className="flex items-center gap-1.5">
      <span title={p.affiliation_note ?? undefined}>
        <AffiliationBadge status={st} />
      </span>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          title={yours && id ? `ID del producto: ${id}` : undefined}
          className={cn(
            'inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold',
            yours
              ? 'bg-accent text-accent-fg hover:bg-accent-hover'
              : 'border border-border text-text-2 hover:bg-surface-2',
          )}
        >
          {yours ? 'Afiliarme' : 'Mi enlace'}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------- filtro por afiliación
type AffFilter = 'todos' | 'afiliados' | 'pendientes' | 'sin_afiliar';
const AFF_FILTER: { key: AffFilter; label: string; match: (p: Product) => boolean }[] = [
  { key: 'todos', label: 'Todos', match: () => true },
  {
    key: 'afiliados',
    label: 'Afiliados',
    match: (p) => p.affiliation_status === 'afiliado' || p.affiliation_status === 'no_requiere',
  },
  {
    key: 'pendientes',
    label: 'Por afiliar (te toca)',
    match: (p) =>
      p.affiliation_status === 'pendiente_socio' ||
      p.affiliation_status === 'requiere_grupo' ||
      p.affiliation_status === 'solicitada',
  },
  {
    key: 'sin_afiliar',
    label: 'Hugo aún no lo intenta',
    match: (p) => !p.affiliation_status || p.affiliation_status === 'sin_afiliar',
  },
];

export function ProductBoard({ list, discarded }: { list: Product[]; discarded: boolean }) {
  const { economics } = useData();
  const required = useRequiredFields();
  const [aff, setAff] = useState<AffFilter>('todos');
  const match = (AFF_FILTER.find((f) => f.key === aff) ?? { match: () => true }).match;
  const rows = list
    .filter(match)
    .map((p) => {
      const stage = stageOf(p);
      const profit = profitOf(p, economics);
      const done = required.filter((k) => p.economics[k]?.tag === 'C').length;
      return { p, stage, profit, done };
    })
    // Mejor oportunidad primero: más ganancia por venta; a igualdad, más avanzado
    .sort(
      (a, b) =>
        (b.profit.value ?? -1) - (a.profit.value ?? -1) ||
        ORDER[a.stage] - ORDER[b.stage] ||
        b.done - a.done,
    );
  const chips = discarded ? null : (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por afiliación">
      {AFF_FILTER.map((f) => (
        <button
          key={f.key}
          onClick={() => setAff(f.key)}
          aria-pressed={aff === f.key}
          className={cn(
            'h-8 rounded-full border px-3 text-xs font-medium transition-colors',
            aff === f.key
              ? 'border-accent bg-accent text-accent-fg'
              : 'border-border text-text-2 hover:bg-surface-2',
          )}
        >
          {f.label} <span className="tabular opacity-70">{list.filter(f.match).length}</span>
        </button>
      ))}
    </div>
  );
  if (!rows.length && aff !== 'todos')
    return (
      <div className="space-y-3">
        {chips}
        <Card>
          <EmptyState title="Nada en este filtro" description="Prueba con «Todos»." />
        </Card>
      </div>
    );
  if (!rows.length)
    return (
      <Card>
        <EmptyState
          title={discarded ? 'Nada descartado' : 'Sin productos todavía'}
          description={
            discarded
              ? 'Aquí verás lo que no pasó el filtro y por qué.'
              : 'Abre la oficina y Hugo empezará a buscar.'
          }
        />
      </Card>
    );
  let rank = 0;
  return (
    <div className="space-y-3">
      {chips}
      <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {rows.map(({ p, stage, profit, done }) => {
          const s = STAGE[stage];
          const top = !discarded && profit.value != null && rank < 3 ? ++rank : null;
          return (
            <li
              key={p.id}
              className={cn(
                'flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 hover:bg-surface-2/50 sm:flex-nowrap sm:px-4',
                top === 1 && 'bg-success-soft/30',
              )}
            >
              <a href={productHref(p.id)} className="group min-w-0 flex-1 basis-full sm:basis-auto">
                <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-text group-hover:underline">
                  {top ? (
                    <span
                      title={top === 1 ? 'Mejor oportunidad' : `Top ${top}`}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded bg-success-soft px-1 text-xs text-success-text"
                    >
                      <Trophy className="size-3" aria-hidden />
                      {top}
                    </span>
                  ) : null}
                  <span className="truncate">{p.name}</span>
                </p>
                <p
                  className={cn(
                    'truncate text-xs',
                    stage === 'tu_turno' ? 'text-warning-text' : 'text-text-3',
                  )}
                >
                  {[
                    p.platform ? p.platform.charAt(0).toUpperCase() + p.platform.slice(1) : null,
                    p.id,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {' · '}
                  {stage === 'tu_turno' ? <strong>Tú: </strong> : null}
                  {nextAction(p, stage)}
                </p>
              </a>
              <div
                className="w-24 shrink-0 text-right"
                title={[profit.sure ? 'Comprobado' : 'Estimado', DEMAND(p)]
                  .filter(Boolean)
                  .join(' · ')}
              >
                <p className="tabular whitespace-nowrap text-sm font-semibold">
                  {profit.value != null ? formatUsd(profit.value) : '—'}
                </p>
                <p className="text-xs text-text-3">
                  {profit.value == null ? 'sin datos' : profit.sure ? 'por venta' : 'estimado'}
                </p>
              </div>
              <div
                className="hidden w-20 shrink-0 md:block"
                title={`Datos clave: ${done} de ${required.length}`}
              >
                <p className="tabular whitespace-nowrap text-xs text-text-3">
                  {done}/{required.length} datos
                </p>
                <div className="mt-1 flex gap-0.5" aria-hidden>
                  {required.map((k, i) => (
                    <span
                      key={k}
                      className={cn(
                        'h-1 flex-1 rounded-full',
                        i < done ? 'bg-success' : 'bg-surface-3',
                      )}
                    />
                  ))}
                </div>
              </div>
              <span
                title={s.help}
                className={cn(
                  'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-xs font-medium',
                  s.cls,
                )}
              >
                <s.icon className="size-3.5" aria-hidden />
                {s.label}
              </span>
              {!discarded ? <AffiliationCell p={p} /> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
