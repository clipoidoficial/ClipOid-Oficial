-- =============================================================================
-- La tasa de reembolso y la garantía dejan de ser datos obligatorios de la puerta
-- Somos afiliados (media buyers), no productores: las plataformas no nos muestran
-- la tasa de reembolso ni la garantía (son datos del productor). La economía sigue usando el reembolso prudente de ajustes
-- (default_refund_rate) cuando no hay dato, marcado como supuesto.
-- =============================================================================
update public.settings
set value = jsonb_set(value, '{required_confirmed_fields}',
      coalesce((select jsonb_agg(f) from jsonb_array_elements(value -> 'required_confirmed_fields') f
                where f #>> '{}' not in ('refund_rate', 'guarantee')), '[]'::jsonb))
where key = 'gate';
