/**
 * Informe de Iris (mapa del nicho) en formato visual: el veredicto primero,
 * después la competencia, los ángulos, la oferta y el relevo para el equipo.
 * Tolera mapas antiguos (sin veredicto): muestra lo que haya.
 */
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileSearch,
  HelpCircle,
  Megaphone,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Markdown } from '@/components/markdown';
import { Badge } from '@/components/ui/badge';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatUsd } from '@/lib/utils';

type Decision = 'avanzar' | 'avanzar_con_condiciones' | 'devolver_a_hugo' | 'descartar';
type Tone = 'success' | 'accent' | 'warning' | 'danger' | 'neutral' | 'info';

interface Ad {
  ad_id?: string;
  advertiser?: string;
  is_producer?: boolean;
  library_url?: string;
  days_active?: number;
  active?: boolean;
  variants?: number;
  format?: string;
  hook?: string;
  angle_type?: string;
  verdict?: string;
  winner_score?: number;
  winner_signals?: string[];
  verdict_why?: string;
}
interface Check {
  claim: string;
  hugo?: string;
  iris?: string;
  status: 'confirmado' | 'contradicho' | 'no_verificable';
  impact?: string;
  source?: string;
}
export interface NicheMap {
  product_id?: string;
  markets?: string[];
  verdict?: {
    decision?: Decision;
    confidence?: string;
    reasons?: string[];
    conditions?: string[];
    questions_for_hugo?: string[];
  };
  prediction?: { ctr_pct?: number[]; cpa_usd?: number[]; basis?: string };
  hugo_check?: { claims_checked?: number; contradicted?: number; items?: Check[] };
  ads_analyzed?: number;
  ads?: Ad[];
  timing?: { winners?: number; quick_deaths?: number; new_last_7_days?: number; reading?: string };
  offer_score?: { total?: number; criteria?: { name: string; score: number; evidence?: string }[] };
  angles?: { name: string; type?: string; saturation?: string; winners?: number; why?: string }[];
  targeting?: {
    countries?: string[];
    age?: string;
    gender?: string;
    approach?: string;
    tag?: string;
    why?: string;
  };
  policy_risks?: string[];
  recommendation?: {
    priority?: number;
    angle: string;
    format?: string;
    hook_example?: string;
    why?: string;
  }[];
  deep_dives?: {
    advertiser?: string;
    landing_url?: string;
    page_type?: string;
    headline?: string;
    key_words?: string[];
    media?: string[];
    video_seconds?: number;
    proof?: string[];
    cta?: string;
    price_shown?: boolean;
    coherent_with_ad?: boolean;
    why_it_works?: string;
  }[];
  content_patterns?: { winning_formats?: string[]; losing_formats?: string[]; reading?: string };
  handoff?: Record<'lola' | 'coco' | 'max', Record<string, unknown> | undefined>;
  limitations?: string[];
}

export const VERDICT: Record<
  Decision,
  { label: string; tone: Tone; approve: string; effect: string }
> = {
  avanzar: {
    label: 'Pasa al equipo',
    tone: 'success',
    approve: 'Aprobar y pasar a Lola y Coco',
    effect: 'Al aprobar, Lola y Coco empiezan con el relevo de Iris.',
  },
  avanzar_con_condiciones: {
    label: 'Pasa con condiciones',
    tone: 'accent',
    approve: 'Aprobar y pasar a Lola y Coco',
    effect: 'Al aprobar, Lola y Coco empiezan respetando las condiciones de Iris.',
  },
  devolver_a_hugo: {
    label: 'Necesita que Hugo aclare',
    tone: 'warning',
    approve: 'Aprobar y devolver a Hugo',
    effect:
      'Al aprobar, la cadena se detiene y Hugo recibe las preguntas de Iris. El producto vuelve a «Falta información».',
  },
  descartar: {
    label: 'No sigue',
    tone: 'danger',
    approve: 'Aprobar y descartar el producto',
    effect:
      'Al aprobar, el producto queda DESCARTADO y se cancelan sus tareas. Rechaza si crees que Iris se equivoca.',
  },
};

export const decisionOf = (content: Record<string, unknown>): Decision | undefined => {
  const d = (content as NicheMap).verdict?.decision;
  return d && d in VERDICT ? d : undefined;
};

const VERDICT_BG: Record<Tone, string> = {
  success: 'from-success-soft border-success/40',
  accent: 'from-accent-soft border-accent/40',
  warning: 'from-warning-soft border-warning/40',
  danger: 'from-danger-soft border-danger/40',
  neutral: 'from-surface-2 border-border',
  info: 'from-info-soft border-info/40',
};
const AD_VERDICT: Record<string, { label: string; tone: Tone }> = {
  ganador: { label: 'Ganador', tone: 'success' },
  prometedor: { label: 'Prometedor', tone: 'info' },
  neutral: { label: 'Neutral', tone: 'neutral' },
  perdedor: { label: 'Perdedor', tone: 'danger' },
};
const SIGNAL: Record<string, string> = {
  longevidad: 'Longevo',
  variantes: 'Varias versiones',
  iteracion: 'Sigue iterando',
  escala_anunciante: 'Anunciante que escala',
  creativo_replicado: 'Otros lo copian',
  convergencia: 'Ángulo validado por varios',
  multiplataforma: 'Varias plataformas',
  alcance_ue: 'Alcance comprobado (UE)',
  interaccion: 'Comentarios de compra',
  embudo_vivo: 'Embudo funcionando',
  ventas_visibles: 'Ventas visibles',
};
const HANDOFF = [
  { key: 'lola', who: 'Lola · landing' },
  { key: 'coco', who: 'Coco · creativos' },
  { key: 'max', who: 'Max · campaña' },
] as const;
const FIELD: Record<string, string> = {
  promise: 'Promesa',
  objections: 'Objeciones',
  proof_available: 'Prueba disponible',
  page_type: 'Tipo de página',
  reference_pages: 'Páginas de referencia',
  winning_hooks: 'Ganchos que ganan',
  formats: 'Formatos',
  reference_ads: 'Anuncios de referencia',
  gap: 'Hueco',
  do_not_say: 'No decir',
  countries: 'Países',
  age: 'Edad',
  approach: 'Enfoque',
  test_order: 'Orden de prueba',
  expected_cpa_usd: 'CPA esperado',
  timing: 'Cuándo lanzar',
};

const range = (r?: number[], fmt: (n: number) => string = String) => {
  const [a, b] = r ?? [];
  if (a == null) return null;
  return b == null ? fmt(a) : `${fmt(a)} – ${fmt(b)}`;
};

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Target;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-text-3">
        <Icon className="size-4" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

function Value({ v }: { v: unknown }) {
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x === 'number')) return <>{range(v as number[], formatUsd)}</>;
    return (
      <ul className="list-disc space-y-0.5 pl-4">
        {v.map((x, i) => (
          <li key={i}>
            {typeof x === 'string' && /^https?:\/\//.test(x) ? (
              <a href={x} target="_blank" rel="noreferrer" className="text-accent-text underline">
                {new URL(x).hostname}
              </a>
            ) : (
              String(x)
            )}
          </li>
        ))}
      </ul>
    );
  }
  return <>{String(v)}</>;
}

export function IrisReport({
  content,
  markdown,
  productId,
}: {
  content: NicheMap;
  markdown: string | null;
  productId: string | null;
}) {
  const [targetCpa, setTargetCpa] = useState<number | null>(isPreview ? 84.8 : null);
  const [allAds, setAllAds] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (isPreview || !supabase || !productId) return;
    void supabase
      .from('products')
      .select('economics_calc')
      .eq('id', productId)
      .maybeSingle()
      .then(({ data }) => {
        const t = (data?.economics_calc as { target_cpa?: number } | null)?.target_cpa;
        setTargetCpa(typeof t === 'number' ? t : null);
      });
  }, [productId]);

  const decision = content.verdict?.decision;
  const v = decision ? VERDICT[decision] : undefined;
  const ads = [...(content.ads ?? [])].sort((a, b) => (b.days_active ?? 0) - (a.days_active ?? 0));
  const winners = content.timing?.winners ?? ads.filter((a) => a.verdict === 'ganador').length;
  const quick = content.timing?.quick_deaths ?? ads.filter((a) => a.verdict === 'perdedor').length;
  const cpa = content.prediction?.cpa_usd;
  const cpaHigh = cpa?.at(-1);
  const cpaFits = cpaHigh != null && targetCpa != null ? cpaHigh <= targetCpa : null;
  const checks = content.hugo_check?.items ?? [];
  const score = content.offer_score;

  return (
    <div className="space-y-6">
      {/* Veredicto */}
      <div
        className={cn(
          'rounded-2xl border bg-gradient-to-br to-surface p-5',
          VERDICT_BG[v?.tone ?? 'neutral'],
        )}
      >
        <p className="text-xs font-medium uppercase tracking-wide text-text-3">
          Veredicto de Iris{content.markets?.length ? ` · ${content.markets.join(', ')}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p className="text-xl font-semibold tracking-tight text-text">
            {v?.label ?? 'Sin veredicto'}
          </p>
          {content.verdict?.confidence ? (
            <Badge tone="neutral">Confianza {content.verdict.confidence}</Badge>
          ) : null}
        </div>
        {content.verdict?.reasons?.length ? (
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-text">
            {content.verdict.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
        {content.verdict?.conditions?.length ? (
          <div className="mt-3 text-sm">
            <p className="font-medium text-text">Condiciones</p>
            <ul className="list-disc space-y-0.5 pl-5 text-text-2">
              {content.verdict.conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {content.verdict?.questions_for_hugo?.length ? (
          <div className="mt-3 text-sm">
            <p className="flex items-center gap-1.5 font-medium text-text">
              <HelpCircle className="size-4" aria-hidden />
              Preguntas para Hugo
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-text-2">
              {content.verdict.questions_for_hugo.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Cifras clave */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'Anuncios analizados', value: content.ads_analyzed ?? ads.length },
          { label: 'Ganadores', value: winners, hint: 'con varias señales' },
          { label: 'Murieron rápido', value: quick, hint: 'menos de 7 días' },
          {
            label: 'Oferta',
            value: score?.total != null ? `${score.total}/20` : '—',
            hint:
              score?.total == null
                ? undefined
                : score.total >= 14
                  ? 'fuerte'
                  : score.total >= 10
                    ? 'vendible'
                    : 'débil',
          },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-border px-3 py-2.5">
            <p className="text-xs text-text-3">{k.label}</p>
            <p className="tabular text-lg font-semibold text-text">{k.value}</p>
            {k.hint ? <p className="text-xs text-text-3">{k.hint}</p> : null}
          </div>
        ))}
      </div>

      {/* Predicción */}
      {cpa?.length ? (
        <div
          className={cn(
            'rounded-xl border px-4 py-3 text-sm',
            cpaFits === false ? 'border-danger/40 bg-danger-soft/40' : 'border-border',
          )}
        >
          <p className="text-text">
            <strong>CPA esperado:</strong> {range(cpa, formatUsd)}
            {targetCpa != null ? (
              <>
                {' '}
                frente a <strong>{formatUsd(targetCpa)}</strong> de objetivo{' '}
                {cpaFits ? (
                  <Badge tone="success">cabe</Badge>
                ) : (
                  <Badge tone="danger">no cabe</Badge>
                )}
              </>
            ) : null}
            {content.prediction?.ctr_pct?.length ? (
              <span className="text-text-2">
                {' '}
                · CTR {range(content.prediction.ctr_pct, (n) => `${n} %`)}
              </span>
            ) : null}
          </p>
          {content.prediction?.basis ? (
            <p className="mt-0.5 text-xs text-text-3">Estimación [E]: {content.prediction.basis}</p>
          ) : null}
        </div>
      ) : null}

      {/* Ángulos */}
      {content.recommendation?.length ? (
        <Section icon={Target} title="Qué probar primero">
          <ol className="space-y-2">
            {content.recommendation.map((r, i) => (
              <li key={r.angle} className="flex gap-3 rounded-xl border border-border px-4 py-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text">
                  {r.priority ?? i + 1}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-text">
                    {r.angle}
                    {r.format ? (
                      <span className="font-normal text-text-3"> · {r.format}</span>
                    ) : null}
                  </p>
                  {r.hook_example ? (
                    <p className="mt-0.5 italic text-text-2">«{r.hook_example}»</p>
                  ) : null}
                  {r.why ? <p className="mt-0.5 text-text-3">{r.why}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {/* Competencia */}
      {ads.length ? (
        <Section icon={Megaphone} title="La competencia">
          {content.timing?.reading ? (
            <p className="text-sm text-text-2">{content.timing.reading}</p>
          ) : null}
          <ul className="divide-y divide-border rounded-xl border border-border">
            {(allAds ? ads : ads.slice(0, 6)).map((a, i) => {
              const av = a.verdict ? AD_VERDICT[a.verdict] : undefined;
              return (
                <li key={a.ad_id ?? i} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                  <span className="tabular w-14 shrink-0 text-right font-semibold text-text">
                    {a.days_active != null ? `${a.days_active} d` : '—'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-text">
                      {a.advertiser ?? 'Anunciante'}
                      {a.is_producer ? (
                        <span className="text-text-3"> · productor</span>
                      ) : a.is_producer === false ? (
                        <span className="text-text-3"> · afiliado</span>
                      ) : null}
                      {a.variants && a.variants > 1 ? (
                        <span className="text-text-3"> · {a.variants} versiones</span>
                      ) : null}
                    </p>
                    {a.hook ? <p className="truncate text-text-2">«{a.hook}»</p> : null}
                    <p className="text-xs text-text-3">
                      {[a.angle_type, a.format].filter(Boolean).join(' · ')}
                    </p>
                    {a.winner_signals?.length ? (
                      <p className="mt-1 flex flex-wrap gap-1">
                        {a.winner_signals.map((sg) => (
                          <span
                            key={sg}
                            className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-text-2"
                          >
                            {SIGNAL[sg] ?? sg}
                          </span>
                        ))}
                      </p>
                    ) : null}
                    {a.verdict_why ? (
                      <p className="mt-0.5 text-xs text-text-2">{a.verdict_why}</p>
                    ) : null}
                  </div>
                  {av ? (
                    <Badge tone={av.tone}>
                      {av.label}
                      {a.winner_score != null ? ` · ${a.winner_score}` : ''}
                    </Badge>
                  ) : null}
                  {a.library_url ? (
                    <a
                      href={a.library_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Ver en la Biblioteca de anuncios"
                      className="text-text-3 hover:text-text"
                    >
                      <ExternalLink className="size-4" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {ads.length > 6 ? (
            <button
              onClick={() => setAllAds((x) => !x)}
              className="text-xs text-text-3 hover:text-text"
            >
              {allAds ? 'Ver menos' : `Ver los ${ads.length} anuncios`}
            </button>
          ) : null}
        </Section>
      ) : null}

      {/* A fondo */}
      {content.deep_dives?.length || content.content_patterns ? (
        <Section icon={FileSearch} title="A fondo: lo que funciona después del clic">
          {content.content_patterns ? (
            <div className="rounded-xl border border-border px-4 py-3 text-sm">
              {content.content_patterns.reading ? (
                <p className="text-text">{content.content_patterns.reading}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {content.content_patterns.winning_formats?.map((f) => (
                  <Badge key={f} tone="success">
                    {f}
                  </Badge>
                ))}
                {content.content_patterns.losing_formats?.map((f) => (
                  <Badge key={f} tone="danger">
                    {f}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
          {content.deep_dives?.map((d, i) => (
            <div
              key={d.landing_url ?? i}
              className="rounded-xl border border-border px-4 py-3 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-text">
                  {d.advertiser ?? 'Landing'}
                  {d.page_type ? (
                    <span className="font-normal text-text-3"> · {d.page_type}</span>
                  ) : null}
                </p>
                {d.landing_url ? (
                  <a
                    href={d.landing_url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Abrir la landing"
                    className="text-text-3 hover:text-text"
                  >
                    <ExternalLink className="size-4" />
                  </a>
                ) : null}
              </div>
              {d.headline ? <p className="mt-1 italic text-text-2">«{d.headline}»</p> : null}
              {d.why_it_works ? (
                <p className="mt-1 text-text">
                  <strong>Por qué funciona:</strong> {d.why_it_works}
                </p>
              ) : null}
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                {d.key_words?.length ? (
                  <div>
                    <dt className="text-xs text-text-3">Palabras que repite</dt>
                    <dd className="mt-0.5 flex flex-wrap gap-1">
                      {d.key_words.map((w) => (
                        <span key={w} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">
                          {w}
                        </span>
                      ))}
                    </dd>
                  </div>
                ) : null}
                {d.media?.length ? (
                  <div>
                    <dt className="text-xs text-text-3">Contenido</dt>
                    <dd className="text-text-2">
                      {d.media.join(', ')}
                      {d.video_seconds ? ` · video de ${Math.round(d.video_seconds / 60)} min` : ''}
                    </dd>
                  </div>
                ) : null}
                {d.proof?.length ? (
                  <div>
                    <dt className="text-xs text-text-3">Prueba</dt>
                    <dd className="text-text-2">{d.proof.join(' · ')}</dd>
                  </div>
                ) : null}
                {d.cta ? (
                  <div>
                    <dt className="text-xs text-text-3">Llamada a la acción</dt>
                    <dd className="text-text-2">
                      {d.cta}
                      {d.price_shown === false ? ' · no muestra el precio' : ''}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {d.coherent_with_ad === false ? (
                <p className="mt-2 text-xs text-warning-text">
                  La página no cumple lo que promete el anuncio.
                </p>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {/* Oferta */}
      {score?.criteria?.length ? (
        <Section icon={CheckCircle2} title={`La oferta · ${score.total ?? '?'}/20`}>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {score.criteria.map((c) => (
              <li key={c.name} className="rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text">{c.name}</span>
                  <span className="flex gap-0.5" aria-label={`${c.score} de 2`}>
                    {[0, 1].map((n) => (
                      <span
                        key={n}
                        className={cn(
                          'h-1.5 w-5 rounded-full',
                          c.score > n
                            ? c.score === 2
                              ? 'bg-success'
                              : 'bg-warning'
                            : 'bg-surface-3',
                        )}
                      />
                    ))}
                  </span>
                </div>
                {c.evidence ? <p className="mt-0.5 text-xs text-text-3">{c.evidence}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* Brief de Hugo */}
      {checks.length ? (
        <Section icon={CheckCircle2} title="Lo que Iris comprobó del brief">
          <ul className="divide-y divide-border rounded-xl border border-border">
            {checks.map((c) => (
              <li key={c.claim} className="flex items-start gap-2.5 px-4 py-2.5 text-sm">
                {c.status === 'confirmado' ? (
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success-text"
                    aria-label="Confirmado"
                  />
                ) : c.status === 'contradicho' ? (
                  <XCircle
                    className="mt-0.5 size-4 shrink-0 text-danger-text"
                    aria-label="Distinto"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-warning-text"
                    aria-label="Sin verificar"
                  />
                )}
                <span>
                  <span className="text-text">{c.claim}</span>
                  {c.status === 'contradicho' ? (
                    <span className="block text-xs text-text-2">
                      Hugo: {c.hugo} <ArrowRight className="inline size-3" aria-hidden /> Iris:{' '}
                      {c.iris}
                    </span>
                  ) : c.hugo ? (
                    <span className="block text-xs text-text-3">{c.hugo}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* Segmentación */}
      {content.targeting ? (
        <Section icon={Users} title="Segmentación">
          <div className="rounded-xl border border-border px-4 py-3 text-sm">
            <p className="flex flex-wrap items-center gap-2 text-text">
              {[
                content.targeting.countries?.join(', '),
                content.targeting.age ? `${content.targeting.age} años` : null,
                content.targeting.gender,
                content.targeting.approach,
              ]
                .filter(Boolean)
                .join(' · ')}
              {content.targeting.tag ? (
                <Badge tone={content.targeting.tag === 'C' ? 'success' : 'neutral'}>
                  {content.targeting.tag === 'C' ? 'Comprobada' : 'Deducida'}
                </Badge>
              ) : null}
            </p>
            {content.targeting.why ? (
              <p className="mt-0.5 text-text-3">{content.targeting.why}</p>
            ) : null}
          </div>
        </Section>
      ) : null}

      {/* Relevo */}
      {content.handoff ? (
        <Section icon={ArrowRight} title="El relevo para el equipo">
          <div className="grid gap-2 lg:grid-cols-3">
            {HANDOFF.map(({ key, who }) => {
              const h = content.handoff?.[key];
              return (
                <div key={key} className="rounded-xl border border-border px-4 py-3 text-sm">
                  <p className="font-medium text-text">{who}</p>
                  {h && Object.keys(h).length ? (
                    <dl className="mt-1.5 space-y-1.5">
                      {Object.entries(h).map(([k, val]) => (
                        <div key={k}>
                          <dt className="text-xs text-text-3">{FIELD[k] ?? k}</dt>
                          <dd className="text-text-2">
                            <Value v={val} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-1 text-text-3">Sin indicaciones.</p>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      ) : null}

      {/* Riesgos */}
      {content.policy_risks?.length || content.limitations?.length ? (
        <Section icon={AlertTriangle} title="Riesgos y límites">
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-text-2">
            {[...(content.policy_risks ?? []), ...(content.limitations ?? [])].map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* Informe completo */}
      {markdown ? (
        <div>
          <button
            onClick={() => setFull((x) => !x)}
            className="flex items-center gap-1 text-sm text-text-3 hover:text-text"
          >
            <ChevronDown className={cn('size-4 transition', full && 'rotate-180')} aria-hidden />
            {full ? 'Ocultar el informe escrito' : 'Ver el informe escrito con sus fuentes'}
          </button>
          {full ? (
            <div className="mt-2 rounded-xl border border-border px-5 py-4">
              <Markdown text={markdown} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
