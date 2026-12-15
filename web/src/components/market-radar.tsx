/**
 * Radar del mercado: todo lo que Hugo ha revisado, con su señal actual y su tendencia.
 * Y la opinión rápida de los socios (me gusta / no me convence) sobre cada producto.
 */
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Minus,
  Radar,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { productHref } from '@/app/route';
import { ToolLogo } from '@/components/tool-logo';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatUsd } from '@/lib/utils';

interface RadarRow {
  id: string;
  platform: string;
  name: string;
  url: string | null;
  niche: string | null;
  status: 'vigilando' | 'candidato' | 'registrado' | 'descartado';
  discard_reason: string | null;
  product_id: string | null;
  last_signals: Record<string, number>;
  last_seen: string;
  times_seen: number;
  signal_now: number | null;
  trend_pct: number | null;
}

const PLATFORM: Record<string, string> = {
  hotmart: 'Hotmart',
  clickbank: 'ClickBank',
  whop: 'Whop',
};
const signalLabel = (r: RadarRow) => {
  const s = r.last_signals;
  if (r.platform === 'hotmart' && s.temperature != null) return `${s.temperature}°`;
  if (r.platform === 'clickbank' && s.gravity != null) return `gravity ${s.gravity}`;
  if (s.rating != null)
    return `${String(s.rating).replace('.', ',')}★${s.reviews != null ? ` (${s.reviews})` : ''}`;
  if (s.reviews != null) return `${s.reviews} reseñas`;
  return '—';
};
const STATUS: Record<
  RadarRow['status'],
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }
> = {
  vigilando: { label: 'Vigilando', tone: 'info' },
  candidato: { label: 'Candidato', tone: 'warning' },
  registrado: { label: 'Registrado', tone: 'success' },
  descartado: { label: 'Descartado', tone: 'neutral' },
};

const ago = (iso: string) => {
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
};

const DEMO: RadarRow[] = [
  {
    id: '1',
    platform: 'hotmart',
    name: 'Curso en ascenso (DEMO)',
    url: null,
    niche: 'Oficios',
    status: 'vigilando',
    discard_reason: null,
    product_id: null,
    last_signals: { temperature: 34, profit_per_sale_usd: 88 },
    last_seen: new Date().toISOString(),
    times_seen: 3,
    signal_now: 34,
    trend_pct: 70,
  },
  {
    id: '2',
    platform: 'clickbank',
    name: 'Oferta estable (DEMO)',
    url: null,
    niche: 'Bienestar',
    status: 'candidato',
    discard_reason: null,
    product_id: null,
    last_signals: { gravity: 52, profit_per_sale_usd: 61 },
    last_seen: new Date().toISOString(),
    times_seen: 2,
    signal_now: 52,
    trend_pct: 4,
  },
  {
    id: '3',
    platform: 'whop',
    name: 'Comunidad a la baja (DEMO)',
    url: null,
    niche: 'Software',
    status: 'descartado',
    discard_reason: 'Calificación por debajo de 4',
    product_id: null,
    last_signals: { rating: 3.6, reviews: 40 },
    last_seen: new Date(Date.now() - 86_400_000 * 4).toISOString(),
    times_seen: 2,
    signal_now: 40,
    trend_pct: -20,
  },
];

export function MarketRadar() {
  const [rows, setRows] = useState<RadarRow[]>(isPreview ? DEMO : []);
  const [rising, setRising] = useState(false);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('market_radar')
      .select(
        'id,platform,name,url,niche,status,discard_reason,product_id,last_signals,last_seen,times_seen,signal_now,trend_pct',
      )
      .eq('is_demo', false)
      .order('last_seen', { ascending: false })
      .limit(300);
    setRows((data ?? []) as RadarRow[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const list = rising ? rows.filter((r) => (r.trend_pct ?? 0) >= 15) : rows;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-sm">
        <span className="flex items-center gap-2 text-text-2">
          <Radar className="size-4 text-accent-text" aria-hidden />
          Todo lo que Hugo ha revisado, con su señal de demanda y cómo cambió desde la vez anterior.
          {isPreview ? ' Datos DEMO.' : ''}
        </span>
        <label className="inline-flex items-center gap-2 font-medium text-text">
          <input type="checkbox" checked={rising} onChange={(e) => setRising(e.target.checked)} />
          Solo los que suben
        </label>
      </div>
      {list.length === 0 ? (
        <Card>
          <p className="px-5 py-10 text-center text-sm text-text-3">
            {rows.length
              ? 'Ningún producto ha subido un 15 % o más desde la última ronda.'
              : 'El radar se llena con las próximas rondas de Hugo: guarda cada ficha que revisa.'}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-2 text-left text-xs text-text-3">
              <tr>
                <th className="px-5 py-2.5 font-medium">Producto</th>
                <th className="px-3 py-2.5 font-medium">Demanda</th>
                <th className="px-3 py-2.5 font-medium">Tendencia</th>
                <th className="hidden px-3 py-2.5 text-right font-medium md:table-cell">
                  Ganas por venta
                </th>
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Visto</th>
                <th className="px-5 py-2.5 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((r) => {
                const t = r.trend_pct;
                return (
                  <tr key={r.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <ToolLogo
                          toolKey={r.platform}
                          name={PLATFORM[r.platform] ?? r.platform}
                          size={30}
                        />
                        <div className="min-w-0">
                          {r.product_id ? (
                            <a
                              href={productHref(r.product_id)}
                              className="font-medium text-text hover:underline"
                            >
                              {r.name}
                            </a>
                          ) : r.url ? (
                            <a
                              href={r.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-text hover:underline"
                            >
                              {r.name} <ExternalLink className="size-3" aria-hidden />
                            </a>
                          ) : (
                            <span className="font-medium text-text">{r.name}</span>
                          )}
                          <p className="text-xs text-text-3">
                            {PLATFORM[r.platform] ?? r.platform}
                            {r.niche ? ` · ${r.niche}` : ''}
                            {r.product_id ? ` · ${r.product_id}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="tabular px-3 py-3">{signalLabel(r)}</td>
                    <td className="px-3 py-3">
                      {t == null ? (
                        <span className="inline-flex items-center gap-1 text-xs text-text-3">
                          <Minus className="size-3.5" aria-hidden /> Primera vez
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'tabular inline-flex items-center gap-1 text-xs font-semibold',
                            t >= 15
                              ? 'text-success-text'
                              : t <= -15
                                ? 'text-danger-text'
                                : 'text-text-2',
                          )}
                        >
                          {t >= 0 ? (
                            <ArrowUpRight className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowDownRight className="size-3.5" aria-hidden />
                          )}
                          {t > 0 ? '+' : ''}
                          {String(t).replace('.', ',')} %
                        </span>
                      )}
                    </td>
                    <td className="tabular hidden px-3 py-3 text-right md:table-cell">
                      {r.last_signals.profit_per_sale_usd != null
                        ? formatUsd(r.last_signals.profit_per_sale_usd)
                        : '—'}
                    </td>
                    <td className="hidden px-3 py-3 text-xs text-text-3 sm:table-cell">
                      {r.times_seen} {r.times_seen === 1 ? 'vez' : 'veces'} · {ago(r.last_seen)}
                    </td>
                    <td className="px-5 py-3" title={r.discard_reason ?? undefined}>
                      <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
interface Vote {
  vote: 'up' | 'down';
  reason: string | null;
  created_at: string;
}
export function ProductFeedback({ productId, compact }: { productId: string; compact?: boolean }) {
  const [votes, setVotes] = useState<Vote[]>([]);
  const [pick, setPick] = useState<'up' | 'down' | null>(null);
  const [reason, setReason] = useState('');
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('product_feedback')
      .select('vote,reason,created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(5);
    setVotes((data ?? []) as Vote[]);
  }, [productId]);
  useEffect(() => {
    void load();
  }, [load]);
  const send = async () => {
    if (!pick) return;
    if (isPreview || !supabase) {
      setVotes((v) => [
        { vote: pick, reason: reason || null, created_at: new Date().toISOString() },
        ...v,
      ]);
    } else {
      const { error } = await supabase
        .from('product_feedback')
        .insert({ product_id: productId, vote: pick, reason: reason.trim() || null });
      if (error) return toast.error('No se pudo guardar', { description: error.message });
      void load();
    }
    toast.success('Hugo lo tendrá en cuenta en su próxima ronda');
    setPick(null);
    setReason('');
  };
  const last = votes[0];
  return (
    <div className={cn('space-y-2', !compact && 'rounded-2xl border border-border bg-surface p-4')}>
      {!compact ? <p className="text-sm font-semibold text-text">Tu opinión para Hugo</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setPick(pick === 'up' ? null : 'up')}
          aria-pressed={pick === 'up'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
            pick === 'up'
              ? 'border-success/50 bg-success-soft text-success-text'
              : 'border-border text-text-2 hover:bg-surface-2',
          )}
        >
          <ThumbsUp className="size-3.5" aria-hidden /> Me gusta
        </button>
        <button
          onClick={() => setPick(pick === 'down' ? null : 'down')}
          aria-pressed={pick === 'down'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
            pick === 'down'
              ? 'border-danger/50 bg-danger-soft text-danger-text'
              : 'border-border text-text-2 hover:bg-surface-2',
          )}
        >
          <ThumbsDown className="size-3.5" aria-hidden /> No me convence
        </button>
        {last && !pick ? (
          <span className="text-xs text-text-3">
            Última opinión: {last.vote === 'up' ? '👍' : '👎'}
            {last.reason ? ` «${last.reason}»` : ''}
          </span>
        ) : null}
      </div>
      {pick ? (
        <div className="flex flex-wrap gap-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={pick === 'up' ? '¿Qué te gusta? (opcional)' : '¿Por qué no? (opcional)'}
            className="h-8 min-w-48 flex-1 rounded-md border border-border bg-surface px-2.5 text-xs"
          />
          <button
            onClick={() => void send()}
            className="rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:bg-accent-hover"
          >
            Enviar
          </button>
        </div>
      ) : null}
    </div>
  );
}
