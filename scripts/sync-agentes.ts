/**
 * Sincroniza los manuales de agentes/ con Supabase (tabla agent_configs) y publica
 * los cambios aprobados desde el panel (agent_change_requests).
 *
 *   pnpm sync:agentes            → copia los manuales del repositorio a Supabase
 *   pnpm sync:agentes --aplicar  → además escribe los cambios aprobados, valida,
 *                                   hace commit/push y vuelve a sincronizar
 *
 * Variables: SUPABASE_URL y SUPABASE_SERVICE_KEY (secreto de GitHub Actions).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIR = `${ROOT}agentes/`;
const FILE_TO_AGENT: Record<string, string> = {
  'cazador.md': 'cazador',
  'inteligencia-ads.md': 'inteligencia_ads',
  'landing.md': 'landing',
  'creativos.md': 'creativos',
  'pauta-meta.md': 'pauta_meta',
  '_protocolo.md': '_protocolo',
  'despachador.md': 'despachador',
};
const AGENT_TO_FILE = Object.fromEntries(Object.entries(FILE_TO_AGENT).map(([f, a]) => [a, f]));

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) {
  console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY: se omite la sincronización.');
  process.exit(process.env.CI ? 1 : 0);
}

// Las claves nuevas (sb_secret_…) van solo en "apikey"; las antiguas (JWT) también en Authorization
const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;

async function rest(path: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string>) },
  });
  const text = await res.text();
  if (!res.ok)
    throw new Error(`${init.method ?? 'GET'} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

async function sync(): Promise<void> {
  const commit = process.env.GITHUB_SHA ?? git('rev-parse', 'HEAD');
  const rows = readdirSync(DIR)
    .filter((f) => FILE_TO_AGENT[f])
    .map((f) => {
      const content = readFileSync(DIR + f, 'utf8');
      let author = 'desconocido';
      try {
        author = git('log', '-1', '--format=%an', '--', `agentes/${f}`) || author;
      } catch {
        /* sin historial */
      }
      return {
        agent: FILE_TO_AGENT[f],
        content,
        content_hash: sha256(content),
        commit_sha: commit,
        author,
      };
    });
  const current = (await rest('agent_configs?select=agent,content_hash,commit_sha')) as {
    agent: string;
    content_hash: string;
    commit_sha: string;
  }[];
  const changed = rows.filter((r) => {
    const c = current.find((x) => x.agent === r.agent);
    if (!c) return true;
    // Cambio aplicado desde el panel y aún no guardado en GitHub: no se pisa con la versión vieja
    if (c.commit_sha === 'panel') return c.content_hash === r.content_hash;
    return c.content_hash !== r.content_hash;
  });
  if (!changed.length) {
    console.log(`✓ Manuales al día (${rows.length}).`);
    return;
  }
  await rest('agent_configs?on_conflict=agent', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(changed.map((r) => ({ ...r, synced_at: new Date().toISOString() }))),
  });
  console.log(`✓ Sincronizados: ${changed.map((r) => r.agent).join(', ')}`);
}

interface Request {
  id: string;
  agent: string;
  base_hash: string;
  proposed_content: string;
  reason: string;
  proposed_by: string;
  reviewed_by: string;
}

async function applyApproved(): Promise<void> {
  const reqs = (await rest(
    'agent_change_requests?status=eq.aprobada&order=created_at&select=id,agent,base_hash,proposed_content,reason,proposed_by,reviewed_by',
  )) as Request[];
  if (!reqs.length) {
    console.log('Sin cambios aprobados pendientes de publicar.');
    return;
  }
  const people = (await rest('profiles?select=user_id,email')) as {
    user_id: string;
    email: string;
  }[];
  const email = (id: string) => people.find((p) => p.user_id === id)?.email ?? 'socio';
  for (const r of reqs) {
    const file = AGENT_TO_FILE[r.agent];
    const mark = (body: Record<string, unknown>) =>
      rest(`agent_change_requests?id=eq.${r.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(body),
      });
    if (!file) {
      await mark({ status: 'fallida', error: 'Agente sin archivo' });
      continue;
    }
    const path = DIR + file;
    const before = readFileSync(path, 'utf8');
    if (sha256(before) !== r.base_hash) {
      await mark({
        status: 'fallida',
        error:
          'El manual cambió en GitHub después de proponer el cambio. Vuelve a proponerlo sobre la versión actual.',
      });
      console.log(`✗ ${file}: conflicto de versión`);
      continue;
    }
    writeFileSync(path, r.proposed_content);
    try {
      execFileSync('pnpm', ['-s', 'validar:agentes'], { cwd: ROOT, stdio: 'pipe' });
    } catch (e) {
      writeFileSync(path, before);
      await mark({
        status: 'fallida',
        error: `Validación: ${String((e as { stdout?: Buffer }).stdout ?? e).slice(0, 400)}`,
      });
      console.log(`✗ ${file}: no pasa la validación`);
      continue;
    }
    git('add', `agentes/${file}`);
    execFileSync(
      'git',
      [
        '-c',
        `user.name=Panel ClipOid (${email(r.proposed_by)})`,
        '-c',
        'user.email=panel@clipoid.local',
        'commit',
        '-m',
        `Manual de ${r.agent}: ${r.reason}\n\nPropuesto por ${email(r.proposed_by)} y aprobado por ${email(r.reviewed_by)} en el panel.\nSolicitud ${r.id}`,
      ],
      { cwd: ROOT },
    );
    if (!process.env.SYNC_NO_PUSH) git('push');
    await mark({
      status: 'publicada',
      commit_sha: git('rev-parse', 'HEAD'),
      published_at: new Date().toISOString(),
    });
    console.log(`✓ ${file}: publicado`);
  }
}

if (process.argv.includes('--aplicar')) await applyApproved();
await sync();
