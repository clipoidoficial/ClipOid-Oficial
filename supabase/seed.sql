-- =============================================================================
-- Seed: SOLO configuración real. Los datos históricos del Cazador se importan
-- con scripts/import-registro.ts (fuente: scripts/data/registro.json).
-- Todo lo marcado TODO-SOCIOS es decisión de negocio pendiente.
-- =============================================================================

insert into public.settings (key, value, description) values
('partner_emails', '["juanp31.inversiones@gmail.com", "aristyc7@gmail.com"]',
 'Correos personales de los socios: obtienen rol socio al iniciar sesión por primera vez. clipoid.oficial@gmail.com es la dueña de las cuentas, no un usuario del panel.'),

('economics', '{
  "hotmart_fee_pct": 0.099,
  "hotmart_fixed_fee_usd": 0.50,
  "withdrawal_cost_per_sale_usd": 0.30,
  "default_refund_rate": 0.15,
  "target_cpa_ratio": 0.70,
  "platform_fees": {"hotmart": {"pct": 0.099, "fixed_usd": 0.50, "withdrawal_usd": 0.30, "source": "[C] help.hotmart.com/es/article/208298448"}},
  "realistic_cpa_usd": {"directa_ticket_bajo": 20, "directa_ticket_alto": 60, "lanzamiento": 50},
  "sources": {
    "hotmart_fee_pct": "[C] help.hotmart.com/es/article/208298448 · verificado con el panel",
    "hotmart_fixed_fee_usd": "[C] ídem",
    "withdrawal_cost_per_sale_usd": "[E] 3 € por retiro > 200 €, repartido en ~10 ventas · help.hotmart.com/es/article/216440207",
    "default_refund_rate": "[E] supuesto prudente, no benchmark",
    "target_cpa_ratio": "Decisión del Director Creativo (06/11/2026)",
    "realistic_cpa_usd": "[E] valores centrales; se recalibran con campañas reales"
  }
}', 'Comisión = % × (precio × (1 − tarifa) − fija) · Neta = bruta − retiro · Break-even = neta × (1 − reembolso) + upsells [C] · CPA objetivo = ratio × break-even'),

('gate', '{
  "required_confirmed_fields": ["price", "gross_commission", "refund_rate", "guarantee", "payout_terms", "traffic_restrictions"],
  "model_criteria": {
    "min_ticket_usd": 150,
    "min_temperature": 15,
    "reviews_max_age_months": 12,
    "full_commission_no_producer_installments": true,
    "affiliation_max_wait_months": 1,
    "ads_allowed": ["meta", "tiktok"],
    "excluded_niches": ["ganar dinero online", "trading", "apuestas", "citas", "salud o cuerpo con riesgo de políticas", "reventa"]
  }
}', 'Puerta del Cazador: economía que pasa + campos comprobados [C]. Criterios del modelo del Gerente (09/11/2026). TODO-SOCIOS: confirmar la lista de campos obligatorios en [C].'),

('micro_test', '{
  "max_budget_per_adset_be_multiple": 1.5,
  "creatives_per_adset": 3,
  "stop_rules": {
    "no_sales_low_ctr": {"spend_be_multiple": 1.0, "ctr_below": 0.008},
    "no_sales": {"spend_be_multiple": 1.5},
    "launch_high_cpl": {"cpl_multiple_of_central": 2.0, "min_spend_usd": 50}
  },
  "realistic_cpl_usd": {"lanzamiento": null}
}', 'Regla de micro-test. TODO-SOCIOS: definir el CPL central de lanzamiento (realistic_cpl_usd.lanzamiento) para activar la regla de CPL.'),

('approvals', '{
  "double_approval_budget_usd": null,
  "telegram_low_risk_types": ["brief", "mapa_nicho", "creativo", "landing"]
}', 'double_approval_budget_usd = null → desactivado. Desde ese presupuesto, una campaña exige la aprobación de los dos socios.'),

('dispatcher', '{
  "max_tasks_per_run": 3,
  "max_failures_per_task": 3,
  "claim_timeout_minutes": 180,
  "runs_per_day": 3
}', 'Límites del despachador para no agotar la cuota de la suscripción de Claude.'),

('pipeline', '{
  "steps": [
    {"agent": "inteligencia_ads", "title": "Mapa del nicho", "priority": 60, "depends_on": []},
    {"agent": "landing", "title": "Landing", "priority": 50, "depends_on": ["inteligencia_ads"]},
    {"agent": "creativos", "title": "Creativos", "priority": 50, "depends_on": ["inteligencia_ads"]},
    {"agent": "pauta_meta", "title": "Especificación de campaña", "priority": 40, "depends_on": ["landing", "creativos"]}
  ]
}', 'Cadena que se crea al aprobar el brief de un producto.'),

('free_tier_limits', '{
  "db_bytes": 524288000,
  "storage_bytes": 1073741824,
  "edge_function_invocations_month": 500000,
  "auth_mau": 50000
}', 'Límites del plan gratuito de Supabase (verificar periódicamente en supabase.com/pricing).')
on conflict (key) do nothing;
