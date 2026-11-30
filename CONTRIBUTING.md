# Cómo proponer cambios

GitHub Free no protege ramas en repositorios privados. Lo compensamos con disciplina y automatismos:

## Flujo

1. **Nunca** se trabaja directamente en `main`. Crea una rama: `fase-N-descripcion`, `agente-cazador-ajuste`, `fix-...`.
2. Commits pequeños, en español y en imperativo: `Añade regla de parada por CPL`.
3. Abre un Pull Request hacia `main` y pide revisión **al otro socio**.
4. Se fusiona solo con:
   - CI en verde (lint, tipos, pruebas unitarias, pruebas SQL, escaneo de secretos);
   - la aprobación del otro socio en el PR.
5. Los cambios en `agentes/*.md` (cerebro de los agentes) se sincronizan con Supabase solo desde `main` y solo si contienen las reglas críticas (fase 4).

## Qué revisar en un PR

- ¿Cambia dinero o permisos? (Edge Functions de Meta, RLS, triggers de aprobación) → revisión línea a línea.
- ¿Introduce un número de negocio en el código? Debe ir a `settings`.
- ¿Inventa datos? Los datos sin fuente se etiquetan `NO_DISPONIBLE`.
- ¿Añade un secreto o un `.env`? Se rechaza y se rota el secreto.

## Base de datos

- Toda modificación de esquema va en una migración nueva en `supabase/migrations/` (nunca se editan las ya aplicadas en producción).
- Cada regla nueva de la máquina de estados lleva su prueba en `supabase/tests/`.
- `pnpm db:reset && pnpm db:test` debe pasar en local antes del PR.

## Auditoría

Toda escritura queda en la tabla `events` (quién, qué, cuándo, antes y después). Las escrituras por conexión directa de administrador aparecen como `conexion-directa:postgres` y el panel las resaltará.
