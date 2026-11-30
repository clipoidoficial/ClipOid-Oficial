/**
 * Aplica en el proyecto real de Supabase las migraciones pendientes (y opcionalmente
 * el seed y el registro) usando la API de gestión por HTTPS.
 *
 * Registra cada migración en supabase_migrations.schema_migrations, igual que
 * `supabase db push`, para que ambas vías sean intercambiables.
 *
 * Uso:
 *   SUPABASE_ACCESS_TOKEN=... pnpm tsx scripts/aplicar-remoto.ts <project-ref> [--seed] [--registro] [--dry-run]
 *
 * El token nunca va en el repositorio. En la nube de Claude lo inyecta el proxy.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [ref, ...rest] = process.argv.slice(2);
const flags = new Set(rest);
if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
  console.error('Uso: aplicar-remoto.ts <project-ref> [--seed] [--registro] [--dry-run]');
  process.exit(2);
}
const token = process.env.SUPABASE_ACCESS_TOKEN ?? 'proxy-injected';
const root = fileURLToPath(new URL('..', import.meta.url));
const migrationsDir = `${root}supabase/migrations`;

async function query(sql: string): Promise<unknown> {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 800)}`);
  return body ? JSON.parse(body) : null;
}

const q = (s: string): string => `'${s.replace(/'/g, "''")}'`;

async function main(): Promise<void> {
  await query(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key, statements text[], name text)`);
  const applied = new Set(
    (
      (await query('select version from supabase_migrations.schema_migrations')) as {
        version: string;
      }[]
    ).map((r) => r.version),
  );
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    const [version, ...nameParts] = f.replace(/\.sql$/, '').split('_');
    if (!version || applied.has(version)) {
      console.log(` = ya aplicada: ${f}`);
      continue;
    }
    const sql = readFileSync(`${migrationsDir}/${f}`, 'utf8');
    if (flags.has('--dry-run')) {
      console.log(` · aplicaría: ${f}`);
      continue;
    }
    // Migración y registro en la misma transacción: o todo o nada
    await query(`begin;\n${sql}\n;insert into supabase_migrations.schema_migrations (version, name, statements)
      values (${q(version)}, ${q(nameParts.join('_'))}, array[${q(sql)}]);\ncommit;`);
    console.log(` ✓ aplicada: ${f}`);
  }
  if (flags.has('--seed') && !flags.has('--dry-run')) {
    await query(readFileSync(`${root}supabase/seed.sql`, 'utf8'));
    console.log(' ✓ configuración (seed) aplicada');
  }
  if (flags.has('--registro') && !flags.has('--dry-run')) {
    const sql = execFileSync('pnpm', ['-s', 'tsx', 'scripts/import-registro.ts', '--sql'], {
      cwd: root,
      encoding: 'utf8',
    });
    await query(sql);
    console.log(' ✓ registro histórico importado');
  }
}

main().catch((err: unknown) => {
  console.error('Error, se detiene sin continuar:', (err as Error).message);
  process.exitCode = 1;
});
