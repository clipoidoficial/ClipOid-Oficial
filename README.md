# Módulo de Agentes · ClipOid

Sistema en el que 5 agentes de IA trabajan en cadena para **encontrar, preparar, lanzar y medir** productos de afiliación (Hotmart, Whop) con anuncios en Meta. Los agentes no avanzan sin la aprobación de un socio y **ningún agente puede gastar dinero**.

```
Cazador → Inteligencia de Ads → [ Landing ∥ Creativos ] → Pauta Meta → Resultados
```

Principio rector: **una oportunidad existe solo si CPA objetivo ≥ CPA realista.**

## Estado

| Fase                  | Contenido                                                                              | Estado   |
| --------------------- | -------------------------------------------------------------------------------------- | -------- |
| 1 · Fundaciones       | Esquema, RLS, máquina de estados, funciones de agente, pruebas SQL, registro histórico | ✅ hecho |
| 2 · Sistema de diseño | Tokens, componentes, página de referencia                                              | ✅       |
| 3 · Panel             | Centro de mando, Cadena, Ficha, Bandeja, Actividad (Cloudflare Pages)                  | 🔄       |
| 4 · Agentes           | `agentes/*.md`, Actions de validación y sincronización, despachador                    | ⏳       |
| 5 · Avisos            | Telegram y email                                                                       | ⏳       |
| 6 · Landings          | `/l/[slug]` y plantillas                                                               | ⏳       |
| 7 · Meta              | Edge Functions y pantalla Campañas                                                     | ⏳       |

## Panel

Publicado en Cloudflare Pages: https://clipoid-oficial.pages.dev (acceso solo para socios invitados).

## Coste: 0 US$/mes

Supabase Free · GitHub Free (repo privado) · Cloudflare Pages Free · Meta Marketing API · Telegram Bot API · Gmail. Sin API de Anthropic: los agentes corren en la suscripción de Claude del socio principal.

## Estructura

```
supabase/migrations/   esquema, RLS, triggers, funciones SQL, pg_cron, Realtime
supabase/tests/        pruebas pgTAP (permisos y máquina de estados)
supabase/seed.sql      solo configuración real (fórmulas, umbrales, cadena)
packages/economics/    fórmulas en TypeScript (espejo de SQL) + pruebas
scripts/               import-registro.ts + data/registro.json (R1–R6)
docs/                  guías de operación y configuración
```

## Puesta en marcha local

Requisitos: Node 22, pnpm 10, Docker.

```bash
pnpm install
```

```bash
pnpm db:start
```

```bash
pnpm db:reset
```

```bash
pnpm db:test
```

```bash
pnpm import:registro
```

`pnpm test`, `pnpm lint` y `pnpm typecheck` cubren el código TypeScript.

## Puesta en marcha en Supabase (proyecto real)

1. Crea el proyecto en Supabase con la cuenta `clipoid.oficial@gmail.com` (plan Free).
2. Desde tu ordenador, enlaza y aplica las migraciones:

```bash
pnpm exec supabase login
```

```bash
pnpm exec supabase link --project-ref <ID_DEL_PROYECTO>
```

```bash
pnpm exec supabase db push --include-seed
```

3. Importa el registro histórico generando el SQL y pegándolo en el editor SQL del proyecto:

```bash
pnpm -s import:registro --sql > registro.sql
```

4. En **Authentication → Providers** deja solo _Email_ (enlace mágico) y desactiva los registros públicos. Invita a los socios desde **Authentication → Users**: los correos de `settings.partner_emails` reciben rol `socio`; el resto, `observador`.

Detalles en [docs/base-de-datos.md](docs/base-de-datos.md).

## Reglas que no se negocian

- Ningún agente aprueba ni gasta. Crear campañas (siempre en PAUSED) y activarlas solo ocurre cuando un socio con sesión pulsa el botón en el panel.
- Las fórmulas y umbrales viven en `settings`, nunca en el código.
- Los productos nunca se borran ni reutilizan su ID `R#-##`. La auditoría es inmutable.
- Ningún secreto en el repositorio. CI escanea todo el historial con gitleaks.

Ver [CONTRIBUTING.md](CONTRIBUTING.md) para el flujo de cambios entre socios.
