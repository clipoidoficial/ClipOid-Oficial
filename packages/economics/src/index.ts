/**
 * Economía del producto: espejo exacto de public.compute_economics (SQL).
 * Los parámetros llegan desde settings.economics; nunca se fijan en el código.
 */

export type SaleModel = 'directa_ticket_bajo' | 'directa_ticket_alto' | 'lanzamiento';
export type EvidenceTag = 'C' | 'E' | 'NO_DISPONIBLE';

export interface EconomicsSettings {
  hotmart_fee_pct: number;
  hotmart_fixed_fee_usd: number;
  withdrawal_cost_per_sale_usd?: number;
  default_refund_rate: number;
  target_cpa_ratio: number;
  realistic_cpa_usd: Record<SaleModel, number>;
}

export interface EconomicsInput {
  price: number | null;
  commissionPct: number | null; // 0..1
  refundRate?: number | null; // 0..1; null → reembolso prudente
  upsellsUsd?: number; // solo upsells [C]
  saleModel?: SaleModel | null;
}

export type EconomicsResult =
  | { computable: false; reason: string }
  | {
      computable: true;
      grossCommission: number;
      netCommission: number;
      refundRateUsed: number;
      refundIsDefault: boolean;
      breakEven: number;
      targetCpa: number;
      realisticCpa: number | null;
      marginUsd: number | null;
      passesEconomics: boolean | null;
    };

/** Redondeo a 2 decimales igual que round(numeric, 2) de Postgres (mitad hacia fuera). */
export function round2(n: number): number {
  const sign = Math.sign(n);
  return (sign * Math.round(Math.abs(n) * 100 + Number.EPSILON * 100)) / 100;
}

export function computeEconomics(input: EconomicsInput, s: EconomicsSettings): EconomicsResult {
  const { price, commissionPct } = input;
  if (price == null || commissionPct == null) {
    return { computable: false, reason: 'Falta precio real o % de comisión' };
  }
  const refundIsDefault = input.refundRate == null;
  const refund = input.refundRate ?? s.default_refund_rate;
  const gross = commissionPct * (price * (1 - s.hotmart_fee_pct) - s.hotmart_fixed_fee_usd);
  const net = gross - (s.withdrawal_cost_per_sale_usd ?? 0);
  const breakEven = net * (1 - refund) + (input.upsellsUsd ?? 0);
  const target = breakEven * s.target_cpa_ratio;
  const realistic = input.saleModel ? (s.realistic_cpa_usd[input.saleModel] ?? null) : null;
  return {
    computable: true,
    grossCommission: round2(gross),
    netCommission: round2(net),
    refundRateUsed: refund,
    refundIsDefault,
    breakEven: round2(breakEven),
    targetCpa: round2(target),
    realisticCpa: realistic,
    marginUsd: realistic == null ? null : round2(target - realistic),
    passesEconomics: realistic == null ? null : target >= realistic,
  };
}

export interface MicroTestSettings {
  max_budget_per_adset_be_multiple: number;
  stop_rules: {
    no_sales_low_ctr: { spend_be_multiple: number; ctr_below: number };
    no_sales: { spend_be_multiple: number };
    launch_high_cpl: { cpl_multiple_of_central: number; min_spend_usd: number };
  };
  realistic_cpl_usd?: { lanzamiento?: number | null };
}

export interface AdSetSnapshot {
  spendUsd: number;
  purchases: number;
  impressions: number;
  clicks: number;
  leads: number;
}

export type StopVerdict =
  | { stop: false }
  | { stop: true; rule: 'no_sales_low_ctr' | 'no_sales' | 'launch_high_cpl'; reason: string };

/** Regla de parada del micro-test para un conjunto de anuncios. */
export function microTestVerdict(
  snap: AdSetSnapshot,
  breakEven: number,
  saleModel: SaleModel | null,
  s: MicroTestSettings,
): StopVerdict {
  const r = s.stop_rules;
  const ctr = snap.impressions > 0 ? snap.clicks / snap.impressions : 0;
  if (snap.purchases === 0 && snap.spendUsd >= r.no_sales.spend_be_multiple * breakEven) {
    return {
      stop: true,
      rule: 'no_sales',
      reason: `Gasto ≥ ${r.no_sales.spend_be_multiple} × break-even sin ventas`,
    };
  }
  if (
    snap.purchases === 0 &&
    snap.spendUsd >= r.no_sales_low_ctr.spend_be_multiple * breakEven &&
    ctr < r.no_sales_low_ctr.ctr_below
  ) {
    return {
      stop: true,
      rule: 'no_sales_low_ctr',
      reason: `Gasto ≥ ${r.no_sales_low_ctr.spend_be_multiple} × break-even sin ventas y CTR < ${(
        r.no_sales_low_ctr.ctr_below * 100
      ).toFixed(1)}%`,
    };
  }
  const centralCpl = s.realistic_cpl_usd?.lanzamiento;
  if (
    saleModel === 'lanzamiento' &&
    centralCpl != null &&
    snap.spendUsd >= r.launch_high_cpl.min_spend_usd &&
    (snap.leads === 0 ||
      snap.spendUsd / snap.leads > r.launch_high_cpl.cpl_multiple_of_central * centralCpl)
  ) {
    return {
      stop: true,
      rule: 'launch_high_cpl',
      reason: `CPL > ${r.launch_high_cpl.cpl_multiple_of_central} × el central tras ${r.launch_high_cpl.min_spend_usd} US$`,
    };
  }
  return { stop: false };
}

/** Presupuesto máximo por conjunto en el micro-test. */
export function maxAdSetBudget(breakEven: number, s: MicroTestSettings): number {
  return round2(s.max_budget_per_adset_be_multiple * breakEven);
}
