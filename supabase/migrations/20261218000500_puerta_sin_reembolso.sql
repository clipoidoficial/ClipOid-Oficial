-- =============================================================================
-- La tasa de reembolso deja de ser un dato obligatorio de la puerta
-- Somos afiliados (media buyers), no productores: las plataformas no nos muestran
-- la tasa de reembolso. La economía sigue usando el reembolso prudente de ajustes
-- (default_refund_rate) cuando no hay dato, marcado como supuesto.
-- =============================================================================
update public.settings
set value = jsonb_set(value, '{required_confirmed_fields}',
      coalesce((select jsonb_agg(f) from jsonb_array_elements(value -> 'required_confirmed_fields') f
                where f #>> '{}' <> 'refund_rate'), '[]'::jsonb))
where key = 'gate';
