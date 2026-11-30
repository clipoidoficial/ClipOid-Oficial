/**
 * Importa el registro histórico del Cazador (scripts/data/registro.json).
 *
 * - Idempotente: lo ya importado no se duplica ni se sobrescribe.
 * - No inventa: copia tal cual lo transcrito; lo ausente queda NO_DISPONIBLE.
 * - Modos:
 *     pnpm import:registro --dry-run      → muestra qué haría, sin escribir
 *     pnpm import:registro                → escribe en DATABASE_URL
 *     pnpm import:registro --sql > x.sql  → genera SQL para pegar en el editor de Supabase
 *
 * DATABASE_URL por defecto: base local de `supabase start`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

interface Registro {
  rounds: Record<string, unknown>[];
  products: Record<string, unknown>[];
  decisions: Record<string, unknown>[];
  learnings: Record<string, unknown>[];
}

const FILE = fileURLToPath(new URL('./data/registro.json', import.meta.url));
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const sqlMode = args.has('--sql');

const data = JSON.parse(readFileSync(FILE, 'utf8')) as Registro;

/** Literal SQL seguro para el modo --sql. */
function lit(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return `'${s.replace(/'/g, "''")}'`;
}

type Stmt = { text: string; values: unknown[]; label: string };

function statements(): Stmt[] {
  const out: Stmt[] = [];
  for (const r of data.rounds) {
    out.push({
      label: `ronda ${String(r.id)}`,
      text: `insert into public.rounds (id, number, round_date, niche, thesis, sources, limitations, discarded, report_url, summary)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict (id) do nothing`,
      values: [
        r.id,
        r.number,
        r.round_date ?? null,
        r.niche ?? null,
        r.thesis ?? null,
        JSON.stringify(r.sources ?? []),
        r.limitations ?? null,
        JSON.stringify(r.discarded ?? []),
        r.report_url ?? null,
        r.summary ?? null,
      ],
    });
  }
  for (const p of data.products) {
    out.push({
      label: `producto ${String(p.id)}`,
      text: `insert into public.products (id, round_id, name, platform, producer, niche, links, status, sale_model,
               priority, next_step, next_step_owner, economics, market_signals, discard_reason, notes)
             values ($1, $2, $3, $4, $5, $6, $7, $8::public.product_status, $9::public.sale_model,
               $10, $11, $12, $13, $14, $15, $16) on conflict (id) do nothing`,
      values: [
        p.id,
        p.round_id,
        p.name,
        p.platform ?? null,
        p.producer ?? null,
        p.niche ?? null,
        JSON.stringify(p.links ?? []),
        p.status,
        p.sale_model ?? null,
        p.priority ?? null,
        p.next_step ?? null,
        p.next_step_owner ?? null,
        JSON.stringify(p.economics ?? {}),
        JSON.stringify(p.market_signals ?? {}),
        p.discard_reason ?? null,
        p.notes ?? null,
      ],
    });
  }
  for (const d of data.decisions) {
    out.push({
      label: `decisión ${String(d.decided_on)}`,
      text: `insert into public.decisions (decided_on, who_label, decision, reason, product_ids)
             select $1, $2, $3, $4, $5::text[]
             where not exists (select 1 from public.decisions where decided_on = $1 and decision = $3)`,
      values: [d.decided_on, d.who_label, d.decision, d.reason ?? null, d.product_ids ?? []],
    });
  }
  for (const l of data.learnings) {
    out.push({
      label: `aprendizaje ${String(l.learned_on)}`,
      text: `insert into public.learnings (learned_on, topic, learning, evidence, product_ids, source_label)
             select $1, $2, $3, $4, $5::text[], 'importación del registro'
             where not exists (select 1 from public.learnings where learned_on = $1 and learning = $3)`,
      values: [l.learned_on, l.topic, l.learning, l.evidence ?? null, l.product_ids ?? []],
    });
  }
  return out;
}

const PRELUDE = [
  "select set_config('app.actor', 'sistema:import-registro', true)",
  "select set_config('app.via_import', 'on', true)",
];

function toSql(s: Stmt): string {
  return s.text.replace(/\$(\d+)(::[a-z_.[\]]+)?/g, (_m, i: string, cast?: string) => {
    const v = s.values[Number(i) - 1];
    if (Array.isArray(v)) return `array[${v.map(lit).join(', ')}]::text[]`;
    return lit(v) + (cast ?? '');
  });
}

async function main(): Promise<void> {
  const stmts = statements();
  if (sqlMode) {
    console.log('begin;');
    for (const p of PRELUDE) console.log(`${p};`);
    for (const s of stmts) console.log(`-- ${s.label}\n${toSql(s)};`);
    console.log('commit;');
    return;
  }
  if (dryRun) {
    console.log(`Simulación: ${stmts.length} operaciones`);
    for (const s of stmts) console.log(` · ${s.label}`);
    return;
  }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? LOCAL_DB });
  await client.connect();
  let inserted = 0;
  try {
    await client.query('begin');
    for (const p of PRELUDE) await client.query(p);
    for (const s of stmts) {
      const r = await client.query(s.text, s.values);
      inserted += r.rowCount ?? 0;
      if ((r.rowCount ?? 0) === 0) console.log(` = ya existía: ${s.label}`);
    }
    await client.query('commit');
    console.log(`Importación completada: ${inserted} filas nuevas de ${stmts.length}.`);
  } catch (err) {
    await client.query('rollback');
    console.error('Importación cancelada, no se escribió nada:', (err as Error).message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

await main();
