import { describe, expect, it } from 'vitest';
import {
  computeEconomics,
  maxAdSetBudget,
  microTestVerdict,
  type EconomicsSettings,
  type MicroTestSettings,
} from './index';

// Mismos valores que supabase/seed.sql (settings.economics)
const S: EconomicsSettings = {
  hotmart_fee_pct: 0.099,
  hotmart_fixed_fee_usd: 0.5,
  withdrawal_cost_per_sale_usd: 0.3,
  default_refund_rate: 0.15,
  target_cpa_ratio: 0.7,
  realistic_cpa_usd: { directa_ticket_bajo: 20, directa_ticket_alto: 60, lanzamiento: 50 },
};

const M: MicroTestSettings = {
  max_budget_per_adset_be_multiple: 1.5,
  stop_rules: {
    no_sales_low_ctr: { spend_be_multiple: 1, ctr_below: 0.008 },
    no_sales: { spend_be_multiple: 1.5 },
    launch_high_cpl: { cpl_multiple_of_central: 2, min_spend_usd: 50 },
  },
  realistic_cpl_usd: { lanzamiento: 2 },
};

// Casos reales de la hoja 01_Pipeline_Oportunidades (pestaña Economía, 09/11/2026)
describe('computeEconomics · casos de la hoja del Cazador', () => {
  it.each([
    ['R2-01 Buttercream', 197, 0.6, 'lanzamiento', 106.2, 105.9, 90.01, 63.01, true],
    ['R1-01 IA docentes', 32.9, 0.7, 'directa_ticket_bajo', 20.4, 20.1, 17.09, 11.96, false],
    ['R2-02 Sublimación', 35, 0.7, 'directa_ticket_bajo', 21.72, 21.42, 18.21, 12.75, false],
    ['R1-02 Klarić', 400, 0.35, 'directa_ticket_alto', 125.97, 125.67, 106.82, 74.77, true],
  ] as const)('%s', (_n, price, pct, model, gross, net, be, target, passes) => {
    const r = computeEconomics({ price, commissionPct: pct, saleModel: model }, S);
    expect(r.computable).toBe(true);
    if (!r.computable) return;
    expect(r.grossCommission).toBe(gross);
    expect(r.netCommission).toBe(net);
    expect(r.breakEven).toBe(be);
    expect(r.targetCpa).toBe(target);
    expect(r.passesEconomics).toBe(passes);
    expect(r.refundIsDefault).toBe(true);
  });

  it('no inventa: sin precio no calcula', () => {
    expect(computeEconomics({ price: null, commissionPct: 0.6 }, S)).toEqual({
      computable: false,
      reason: 'Falta precio real o % de comisión',
    });
  });

  it('usa el reembolso real cuando existe y suma upsells [C]', () => {
    const r = computeEconomics(
      { price: 197, commissionPct: 0.6, refundRate: 0.1, upsellsUsd: 5 },
      S,
    );
    if (!r.computable) throw new Error('debería calcular');
    expect(r.breakEven).toBe(100.31); // 105.8982 × 0.9 + 5
    expect(r.refundIsDefault).toBe(false);
    expect(r.realisticCpa).toBeNull();
  });
});

describe('micro-test', () => {
  const be = 90;
  const base = { purchases: 0, impressions: 10000, clicks: 100, leads: 30 };

  it('presupuesto máximo por conjunto = 1,5 × break-even', () => {
    expect(maxAdSetBudget(90.01, M)).toBe(135.02);
  });

  it('para con 1,5 × break-even sin ventas', () => {
    expect(
      microTestVerdict({ ...base, spendUsd: 135 }, be, 'directa_ticket_alto', M),
    ).toMatchObject({
      stop: true,
      rule: 'no_sales',
    });
  });

  it('para con 1 × break-even sin ventas y CTR < 0,8%', () => {
    const v = microTestVerdict({ ...base, clicks: 50, spendUsd: 90 }, be, 'directa_ticket_alto', M);
    expect(v).toMatchObject({ stop: true, rule: 'no_sales_low_ctr' });
  });

  it('sigue con 1 × break-even y CTR ≥ 0,8%', () => {
    expect(
      microTestVerdict({ ...base, clicks: 80, spendUsd: 90 }, be, 'directa_ticket_alto', M),
    ).toEqual({
      stop: false,
    });
  });

  it('lanzamiento: para si CPL > 2 × central tras 50 US$', () => {
    const v = microTestVerdict({ ...base, leads: 10, spendUsd: 50 }, be, 'lanzamiento', M);
    expect(v).toMatchObject({ stop: true, rule: 'launch_high_cpl' });
  });

  it('venta directa con ventas no para', () => {
    expect(
      microTestVerdict({ ...base, purchases: 1, spendUsd: 200 }, be, 'directa_ticket_alto', M),
    ).toEqual({
      stop: false,
    });
  });
});
