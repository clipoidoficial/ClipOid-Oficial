/** Modelo de datos del panel (tipos y valores por defecto). Sin datos de negocio. */
import type { EconomicsSettings, SaleModel } from '@clipoid/economics';
import type { EvidenceTag, ProductStatus } from '@/lib/labels';

export interface EconField {
  value: unknown;
  tag: EvidenceTag;
  source?: string;
  date?: string;
  note?: string;
}
export interface Product {
  id: string;
  round_id: string;
  name: string;
  platform: string | null;
  producer?: string;
  niche?: string;
  status: ProductStatus;
  sale_model?: SaleModel;
  priority?: 'alta' | 'media' | 'baja';
  next_step?: string;
  next_step_owner?: string;
  affiliation_status?: import('@/components/affiliation').AffiliationStatus;
  affiliate_link?: string | null;
  affiliated_at?: string | null;
  affiliation_note?: string | null;
  discard_reason?: string;
  notes?: string;
  links?: { label: string; url: string }[];
  market_signals?: { temperature?: number; rating?: number; reviews?: number };
  economics: Partial<Record<EconKey, EconField>> & { commission_pct?: number };
}
export type EconKey =
  | 'price'
  | 'gross_commission'
  | 'net_commission'
  | 'break_even'
  | 'target_cpa'
  | 'refund_rate'
  | 'guarantee'
  | 'payout_terms'
  | 'upsells'
  | 'traffic_restrictions';

export const ECON_FIELDS: { key: EconKey; label: string }[] = [
  { key: 'price', label: 'Precio real' },
  { key: 'gross_commission', label: 'Comisión bruta' },
  { key: 'net_commission', label: 'Comisión neta' },
  { key: 'break_even', label: 'Break-even' },
  { key: 'target_cpa', label: 'CPA objetivo' },
  { key: 'refund_rate', label: 'Reembolso' },
  { key: 'guarantee', label: 'Garantía' },
  { key: 'payout_terms', label: 'Forma de pago' },
  { key: 'upsells', label: 'Upsells' },
  { key: 'traffic_restrictions', label: 'Restricciones de anuncios' },
];

// Valores de settings en Supabase (seed.sql)
export const DEFAULT_ECONOMICS: EconomicsSettings = {
  hotmart_fee_pct: 0.099,
  hotmart_fixed_fee_usd: 0.5,
  withdrawal_cost_per_sale_usd: 0.3,
  default_refund_rate: 0.15,
  target_cpa_ratio: 0.7,
  realistic_cpa_usd: { directa_ticket_bajo: 20, directa_ticket_alto: 60, lanzamiento: 50 },
};

export const fieldText = (f?: EconField): string => {
  if (!f || f.value == null || f.value === '') return f?.note ?? 'Sin dato';
  if (typeof f.value === 'number') return String(f.value).replace('.', ',');
  return String(f.value);
};

export interface Decision {
  decided_on: string;
  who_label: string;
  decision: string;
  reason: string | null;
  product_ids: string[];
}
export interface Learning {
  learned_on: string;
  topic: string;
  learning: string;
  evidence: string | null;
}
