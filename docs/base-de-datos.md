# Base de datos: modelo, estados y seguridad

## Tablas

| Tabla                                    | Para qué                                                    | Quién escribe                                                        |
| ---------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `profiles`                               | Socios y observadores (rol, Telegram, avisos)               | Alta automática al iniciar sesión; cada uno edita su nombre y avisos |
| `settings`                               | Fórmulas, umbrales, cadena, límites                         | Socios                                                               |
| `rounds`, `products`                     | Rondas y productos del Cazador (ID `R#-##`, nunca se borra) | Cazador (vía funciones) y socios                                     |
| `tasks`                                  | Trabajo de cada agente, con dependencias                    | Sistema, agentes (vía funciones), socios (crear y reencolar)         |
| `agent_runs`, `agent_run_steps`          | Ejecuciones y pasos en vivo                                 | Agentes (vía funciones)                                              |
| `deliverables`                           | Entregas versionadas e inmutables                           | Agentes (vía funciones)                                              |
| `approvals`                              | Decisiones de socios (inmutables)                           | Socios (panel) o el webhook de Telegram                              |
| `campaigns`, `ad_sets`, `ads`, `metrics` | Meta                                                        | Solo el servidor (Edge Functions)                                    |
| `learnings`, `decisions`                 | Conocimiento con evidencia                                  | Socios y agentes                                                     |
| `agent_configs` (+ historial)            | Manuales de los agentes sincronizados desde GitHub          | Solo la Action de sincronización                                     |
| `events`                                 | Auditoría automática e inmutable                            | Triggers                                                             |
| `notifications_outbox`                   | Avisos pendientes de enviar                                 | Triggers; los envía `notify` (fase 5)                                |

## Máquina de estados

**Tareas** (`work_status`):

```
pendiente → lista → en_curso → esperando_aprobacion → aprobada
                       │                 └──────────→ rechazada → lista (comentario = instrucción extra, intento + 1)
                       ├→ lista (fallo con reintento)
                       └→ fallida (3.er fallo: lo revisa un socio)
cualquier abierta → cancelada (producto descartado)
```

Se añadieron `fallida` y `cancelada` a la máquina pedida para limitar reintentos y cerrar el trabajo de productos descartados.

- `en_curso`, `esperando_aprobacion` y `fallida` solo los fija un agente mediante sus funciones.
- `aprobada` y `rechazada` solo existen como efecto de una aprobación.

**Productos**: `nuevo → en_investigacion ⇄ pendiente_informacion → aprobado_analisis_publicitario → en_pruebas → rentable_validado`, o `descartado` (con motivo).

- `aprobado_analisis_publicitario`: solo al aprobar un brief (o un socio).
- `en_pruebas`: solo el servidor, al activar una campaña.
- `rentable_validado`: solo un socio, y solo con métricas reales con ventas.

## Cadena

Al aprobarse el **brief** de un producto se crean sus tareas según `settings.pipeline`:

```
inteligencia_ads (lista) → landing ∥ creativos (pendiente) → pauta_meta (pendiente)
```

Cada aprobación desbloquea las tareas cuyas dependencias están todas aprobadas.

## Funciones de agente

Únicas puertas de entrada de los agentes. Validan estado, propiedad de la tarea y tipo de entrega, y marcan al actor en la auditoría.

| Función                                                                                    | Uso                                                                        |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `agent_start_run(kind, agent, parent, is_demo)`                                            | Abre una ejecución                                                         |
| `agent_next_tasks(run, limit)`                                                             | Tareas listas con dependencias aprobadas, por prioridad, con tope          |
| `agent_get_config(agent)`                                                                  | Manual vigente y su hash                                                   |
| `agent_claim_task(run, task, hash)`                                                        | Reclama la tarea (exige el hash del manual vigente) y devuelve el contexto |
| `agent_task_context(run, task)`                                                            | Producto, entregas aprobadas previas, rechazos, ajustes                    |
| `agent_log_step(run, step, message, progress, task)`                                       | Paso legible para la vista en vivo                                         |
| `agent_upsert_round(run, round)`                                                           | Crea la siguiente ronda o la completa                                      |
| `agent_upsert_product(run, product)`                                                       | Crea (ID nuevo) o actualiza un producto en investigación                   |
| `agent_submit_deliverable(run, task, type, title, content, md, files, checklist, product)` | Entrega una versión                                                        |
| `agent_fail_task(run, task, reason)`                                                       | Falla con motivo                                                           |
| `agent_add_learning`, `agent_add_decision`                                                 | Conocimiento con evidencia                                                 |
| `agent_finish_run(run, status, summary, error)`                                            | Cierra (lo no entregado vuelve a la cola)                                  |

Reglas aplicadas en el servidor:

- Un brief solo se entrega si el producto pasa la puerta: economía con CPA objetivo ≥ CPA realista **y** campos de `settings.gate.required_confirmed_fields` en [C].
- Landings y creativos exigen su checklist de políticas. La landing exige un `slug` válido y su HTML.
- La especificación de campaña se fuerza a `PAUSED` y ningún conjunto puede superar `1,5 × break-even`.

## Economía

`compute_economics` (SQL) y `packages/economics` (TypeScript) aplican los parámetros de `settings.economics`:

```
Comisión bruta = % × (precio × (1 − 9,9%) − 0,50)
Comisión neta  = bruta − 0,30 (coste de retiro prorrateado)
Break-even     = neta × (1 − reembolso) + upsells [C]
CPA objetivo   = 70% × break-even
```

Sin reembolso real se usa el prudente del 15% y se marca `refund_is_default`. Cambiar `settings.economics` recalcula todos los productos.

## Aprobaciones

- **Panel**: requiere sesión de un socio. El aprobador se toma del JWT, nunca del formulario.
- **Telegram**: solo el webhook (con service role), solo para un socio con `telegram_user_id` vinculado y solo para brief, mapa del nicho, creativos y landing.
- **Doble aprobación**: si `settings.approvals.double_approval_budget_usd` tiene valor y una especificación lo alcanza, hacen falta los dos socios. Por defecto está desactivada.
- Rechazar exige comentario. Un socio no cuenta dos veces.

## Límites de seguridad conocidos

El conector de Supabase de Claude entra como administrador. Las funciones `agent_*` son la vía prevista, pero la base de datos no puede impedir técnicamente que un administrador ejecute otro SQL. Mitigaciones:

1. **El dinero no depende de la base de datos.** Activar el gasto exige el JWT firmado de un socio, verificado por la Edge Function. Ese JWT no se puede fabricar desde SQL.
2. Triggers que bloquean los cambios críticos (estado y presupuesto de campañas, métricas, estados de producto, entregas, aprobaciones) salvo desde el servidor o por aprobación.
3. Toda escritura sin sesión ni marca de agente queda auditada como `conexion-directa:*`.

## Mantenimiento

- `pg_cron` ejecuta `daily_maintenance()` a diario: libera tareas reclamadas y abandonadas, cierra ejecuciones colgadas y purga pasos de más de 60 días y avisos enviados de más de 30.
- La Action `mantener-activo.yml` hace un ping diario a la API para que Supabase Free no pause el proyecto.
- `system_health()` alimenta la tarjeta de Salud del sistema: tamaño de base y almacenamiento frente a los límites, última ejecución del despachador y fallos.
