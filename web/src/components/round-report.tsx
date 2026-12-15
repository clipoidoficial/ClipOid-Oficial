/**
 * Informe de ronda de Hugo en formato visual: la oportunidad primero, lo que
 * necesita de los socios, el embudo de la ronda y el detalle plegado.
 * Admite informes antiguos (candidatos como códigos) y nuevos (con su «por qué»).
 */
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Filter,
  Sparkles,
  Target,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { productHref } from '@/app/route';
import { AffiliationBadge, type AffiliationStatus } from '@/components/affiliation';
import { Markdown } from '@/components/markdown';
import { ProductFeedback } from '@/components/market-radar';
import { ToolLogo } from '@/components/tool-logo';
import { Badge } from '@/components/ui/badge';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatUsd } from '@/lib/utils';

interface Candidate {
  id: string;
  why?: string;
  signals?: string;
  risks?: string[];
  ad_angle?: string;
}
interface Content {
  round_id?: string;
  niche?: string;
  thesis?: string;
  headline?: string;
  reviewed?: number;
  candidates?: (string | Candidate)[];
  passed_gate?: string[];
  discarded?: { id?: string; name?: string; link?: string; reason: string }[];
  limitations?: string[];
  pending_partner_ok?: { action: string; why?: string }[];
  next_actions?: { action: string; owner: string }[];
  recommendation?: string;
  summary_5_lines?: string[];
  allocation?: { platform: string; explored?: number; deep?: number; why?: string }[];
  self_review?: {
    funnel?: {
      reviewed?: number;
      passed_quick_filter?: number;
      analyzed?: number;
      passed_gate?: number;
    };
    changed_from_last_round?: string;
    next_time?: string;
  };
}
interface ProductRow {
  id: string;
  name: string;
  platform: string | null;
  status: string;
  next_step: string | null;
  affiliation_status?: AffiliationStatus;
  links: { label: string; url: string }[] | null;
  economics_calc: {
    computable?: boolean;
    net_commission?: number;
    target_cpa?: number;
    realistic_cpa?: number;
    margin_usd?: number;
    passes_economics?: boolean;
    reason?: string;
  } | null;
}

const PLATFORM: Record<string, string> = {
  hotmart: 'Hotmart',
  clickbank: 'ClickBank',
  whop: 'Whop',
  digistore24: 'Digistore24',
};
const STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'neutral' | 'info' }> =
  {
    en_investigacion: { label: 'Pasa la puerta', tone: 'success' },
    pendiente_informacion: { label: 'Falta información', tone: 'warning' },
    descartado: { label: 'Descartado', tone: 'neutral' },
    nuevo: { label: 'Nuevo', tone: 'info' },
  };

const DEMO_PRODUCTS: ProductRow[] = [
  {
    id: 'R0-01',
    name: 'Producto de ejemplo (DEMO)',
    platform: 'hotmart',
    status: 'pendiente_informacion',
    affiliation_status: 'pendiente_socio',
    next_step: 'DEMO · Pendiente de OK de un socio: afiliarse para ver reembolsos y garantía.',
    links: [],
    economics_calc: {
      computable: true,
      net_commission: 142.5,
      target_cpa: 84.8,
      realistic_cpa: 60,
      margin_usd: 24.8,
      passes_economics: true,
    },
  },
];

const asCandidate = (c: string | Candidate): Candidate => (typeof c === 'string' ? { id: c } : c);

export function RoundReport({ content, markdown }: { content: Content; markdown: string | null }) {
  const candidates = (content.candidates ?? []).map(asCandidate);
  const idsKey = candidates.map((c) => c.id).join(',');
  const [products, setProducts] = useState<ProductRow[]>(isPreview ? DEMO_PRODUCTS : []);
  useEffect(() => {
    if (isPreview || !supabase || !idsKey) return;
    void supabase
      .from('products')
      .select('id,name,platform,status,next_step,links,economics_calc,affiliation_status')
      .in('id', idsKey.split(','))
      .then(({ data }) => setProducts((data ?? []) as ProductRow[]));
  }, [idsKey]);

  const byId = (id: string) => products.find((p) => p.id === id);
  // Orden: los que pasan la puerta, luego por margen
  const ranked = [...candidates].sort((a, b) => {
    const pa = byId(a.id),
      pb = byId(b.id);
    const ga = content.passed_gate?.includes(a.id) ? 1 : 0;
    const gb = content.passed_gate?.includes(b.id) ? 1 : 0;
    return (
      gb - ga || (pb?.economics_calc?.margin_usd ?? -1e9) - (pa?.economics_calc?.margin_usd ?? -1e9)
    );
  });
  const funnel = content.self_review?.funnel;
  const steps = [
    { label: 'Fichas revisadas', n: funnel?.reviewed ?? content.reviewed ?? 0 },
    ...(funnel?.passed_quick_filter != null
      ? [{ label: 'Pasan el filtro rápido', n: funnel.passed_quick_filter }]
      : []),
    { label: 'Candidatos', n: funnel?.analyzed ?? candidates.length },
    { label: 'Pasan la puerta', n: funnel?.passed_gate ?? content.passed_gate?.length ?? 0 },
  ];
  const maxN = Math.max(1, ...steps.map((s) => s.n));
  const headline =
    content.headline ??
    (content.passed_gate?.length
      ? `${content.passed_gate.length} ${content.passed_gate.length === 1 ? 'producto pasa' : 'productos pasan'} la puerta`
      : candidates.length
        ? `${candidates.length} ${candidates.length === 1 ? 'candidato prometedor' : 'candidatos prometedores'}, ninguno pasa la puerta todavía`
        : 'Ronda sin candidatos');

  return (
    <div className="space-y-6">
      {/* Titular */}
      <div className="rounded-2xl bg-gradient-to-br from-accent-soft to-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-accent-text">
          {content.round_id ? `Ronda ${content.round_id.replace(/^R/, '')}` : 'Ronda'} ·{' '}
          {content.niche ?? 'Sin nicho'}
        </p>
        <p className="mt-1 text-xl font-semibold tracking-tight text-text">{headline}</p>
        {content.recommendation ? (
          <p className="mt-2 flex gap-2 text-sm text-text">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
            <span>
              <strong>Recomendación de Hugo:</strong> {content.recommendation}
            </span>
          </p>
        ) : null}
      </div>

      {/* Oportunidades */}
      {ranked.length ? (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-text-3">
            <Target className="size-4" aria-hidden />
            Las oportunidades
          </h3>
          {ranked.map((c, i) => (
            <OpportunityCard
              key={c.id}
              c={c}
              p={byId(c.id)}
              rank={i + 1}
              passes={content.passed_gate?.includes(c.id) ?? false}
              recommended={i === 0 && Boolean(content.recommendation?.includes(c.id))}
            />
          ))}
        </section>
      ) : null}

      {/* Lo que necesita de ti */}
      {content.pending_partner_ok?.length ? (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-text-3">
            <UserRound className="size-4" aria-hidden />
            Lo que necesita de ti
          </h3>
          <ol className="space-y-2">
            {content.pending_partner_ok.map((a, i) => (
              <li
                key={a.action}
                className="flex gap-3 rounded-xl border border-warning/40 bg-warning-soft/50 px-4 py-3"
              >
                <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-warning text-xs font-semibold text-white">
                  {i + 1}
                </span>
                <span className="text-sm">
                  <span className="font-medium text-text">{a.action}</span>
                  {a.why ? <span className="mt-0.5 block text-text-2">{a.why}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Embudo y reparto */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text">
            <Filter className="size-4 text-text-3" aria-hidden />
            Embudo de la ronda
          </h3>
          <ul className="space-y-2">
            {steps.map((s) => (
              <li key={s.label}>
                <div className="flex justify-between text-xs text-text-2">
                  <span>{s.label}</span>
                  <span className="tabular font-medium text-text">{s.n}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(3, (s.n / maxN) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="mb-3 text-sm font-semibold text-text">Dónde buscó</h3>
          {content.allocation?.length ? (
            <ul className="space-y-2.5">
              {content.allocation.map((a) => (
                <li key={a.platform} className="flex items-start gap-3">
                  <ToolLogo
                    toolKey={a.platform}
                    name={PLATFORM[a.platform] ?? a.platform}
                    size={30}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="font-medium text-text">
                      {PLATFORM[a.platform] ?? a.platform}
                    </span>
                    <span className="tabular text-text-3">
                      {' '}
                      · {(a.explored ?? 0) + (a.deep ?? 0)} fichas
                    </span>
                    {a.why ? <span className="block text-xs text-text-2">{a.why}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-3">
              Este informe no detalla el reparto por plataforma (lo incluyen las rondas nuevas).
            </p>
          )}
        </div>
      </section>

      {/* Limitaciones */}
      {content.limitations?.length ? (
        <Fold
          title={`Limitaciones de la ronda (${content.limitations.length})`}
          icon={AlertTriangle}
          tone="warning"
          open
        >
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-2">
            {content.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Fold>
      ) : null}

      {/* Siguiente acción */}
      {content.next_actions?.length ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-text-3">
            Siguientes pasos
          </h3>
          <ul className="space-y-1.5">
            {content.next_actions.map((a) => (
              <li key={a.action} className="flex items-start gap-2 text-sm">
                <Badge tone={/socio/i.test(a.owner) ? 'warning' : 'accent'}>{a.owner}</Badge>
                <span className="text-text">{a.action}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Descartados */}
      {content.discarded?.length ? (
        <Fold title={`Descartados (${content.discarded.length})`} icon={XCircle}>
          <ul className="divide-y divide-border">
            {content.discarded.map((d, i) => (
              <li key={(d.id ?? d.name ?? '') + i} className="py-2 text-sm">
                <span className="font-medium text-text">{d.id ?? d.name}</span>
                <span className="text-text-2"> — {d.reason}</span>
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}

      {/* Autoevaluación */}
      {content.self_review?.changed_from_last_round || content.self_review?.next_time ? (
        <Fold title="Autoevaluación de Hugo" icon={Sparkles}>
          <div className="space-y-2 text-sm text-text-2">
            {content.self_review.changed_from_last_round ? (
              <p>
                <strong className="text-text">Qué cambió por lo aprendido:</strong>{' '}
                {content.self_review.changed_from_last_round}
              </p>
            ) : null}
            {content.self_review.next_time ? (
              <p>
                <strong className="text-text">Qué haría distinto:</strong>{' '}
                {content.self_review.next_time}
              </p>
            ) : null}
          </div>
        </Fold>
      ) : null}

      {/* Informe completo */}
      {markdown ? (
        <Fold title="Informe completo en texto" icon={ChevronDown}>
          <Markdown text={markdown} />
        </Fold>
      ) : null}
    </div>
  );
}

function OpportunityCard({
  c,
  p,
  rank,
  passes,
  recommended,
}: {
  c: Candidate;
  p: ProductRow | undefined;
  rank: number;
  passes: boolean;
  recommended: boolean;
}) {
  const e = p?.economics_calc;
  const st = STATUS[p?.status ?? ''] ?? { label: p?.status ?? '—', tone: 'neutral' as const };
  const numbers = e?.computable
    ? [
        { label: 'Ganas por venta', value: formatUsd(e.net_commission ?? 0) },
        {
          label: 'Puedes pagar por venta',
          value: formatUsd(e.target_cpa ?? 0),
          hint: 'CPA objetivo',
        },
        {
          label: 'Suele costar',
          value: e.realistic_cpa != null ? formatUsd(e.realistic_cpa) : '—',
          hint: 'CPA realista',
        },
        {
          label: 'Margen',
          value: e.margin_usd != null ? formatUsd(e.margin_usd) : '—',
          good: (e.margin_usd ?? 0) > 0,
        },
      ]
    : null;
  return (
    <article
      className={cn(
        'rounded-2xl border bg-surface p-5 shadow-xs',
        recommended ? 'border-accent ring-2 ring-accent/15' : 'border-border',
      )}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="tabular flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-text-2">
          #{rank}
        </span>
        {p?.platform ? (
          <ToolLogo toolKey={p.platform} name={PLATFORM[p.platform] ?? p.platform} size={40} />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-semibold text-text">{p?.name ?? c.id}</h4>
            {recommended ? <Badge tone="accent">Recomendado</Badge> : null}
          </div>
          <p className="text-xs text-text-3">
            {p?.platform ? (PLATFORM[p.platform] ?? p.platform) : ''}
            {c.signals ? ` · ${c.signals}` : ''}
            <span className="opacity-60"> · código {c.id}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={passes ? 'success' : st.tone}>{passes ? 'Pasa la puerta' : st.label}</Badge>
          <AffiliationBadge status={p?.affiliation_status} />
        </div>
      </div>

      {numbers ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {numbers.map((n) => (
            <div key={n.label} className="rounded-xl bg-surface-2/70 px-3 py-2.5">
              <p className="text-[11px] text-text-3">{n.label}</p>
              <p
                className={cn(
                  'tabular text-lg font-semibold',
                  'good' in n ? (n.good ? 'text-success-text' : 'text-danger-text') : 'text-text',
                )}
              >
                {n.value}
              </p>
              {'hint' in n && n.hint ? <p className="text-[10px] text-text-3">{n.hint}</p> : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-surface-2/70 px-3 py-2.5 text-sm text-text-2">
          Aún no se puede calcular su economía{e?.reason ? `: ${e.reason.toLowerCase()}` : ''}.
        </p>
      )}

      {c.why ? (
        <p className="mt-3 text-sm text-text">
          <strong>Por qué es una oportunidad:</strong> {c.why}
        </p>
      ) : null}
      {c.ad_angle ? (
        <p className="mt-1.5 text-sm text-text-2">
          <strong className="text-text">Cómo se vendería:</strong> {c.ad_angle}
        </p>
      ) : null}
      {c.risks?.length ? (
        <p className="mt-1.5 text-sm text-text-2">
          <strong className="text-text">Riesgos:</strong> {c.risks.join(' · ')}
        </p>
      ) : null}
      {p?.next_step ? (
        <p className="mt-3 flex gap-2 rounded-xl border border-warning/40 bg-warning-soft/50 px-3 py-2 text-sm text-text">
          <ArrowRight className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
          {p.next_step}
        </p>
      ) : null}

      <div className="mt-3 border-t border-border pt-3">
        <ProductFeedback productId={c.id} compact />
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        <a href={productHref(c.id)} className="font-medium text-accent-text hover:underline">
          Ver ficha completa →
        </a>
        {(p?.links ?? [])
          .filter((l) => /^https?:\/\//.test(l.url))
          .map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-text-2 hover:text-text"
            >
              {l.label}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ))}
      </div>
    </article>
  );
}

function Fold({
  title,
  icon: Icon,
  children,
  tone,
  open,
}: {
  title: string;
  icon: typeof AlertTriangle;
  children: React.ReactNode;
  tone?: 'warning';
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className={cn(
        'group rounded-2xl border px-4 py-3',
        tone === 'warning' ? 'border-warning/40 bg-warning-soft/40' : 'border-border bg-surface',
      )}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-text">
        <Icon
          className={cn('size-4', tone === 'warning' ? 'text-warning-text' : 'text-text-3')}
          aria-hidden
        />
        {title}
        <ChevronDown
          className="ml-auto size-4 text-text-3 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
