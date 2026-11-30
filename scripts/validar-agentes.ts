/**
 * Valida los manuales de agentes/ antes de que lleguen a los agentes.
 * Falla (código 1) si falta una regla crítica literal, una sección obligatoria
 * o si un ejemplo JSON del entregable no es válido.
 *
 *   pnpm validar:agentes
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../agentes/', import.meta.url));

// Reglas críticas que deben aparecer literalmente (pedidas por los socios)
const CRITICAL: Record<string, string[]> = {
  '_protocolo.md': [
    'NUNCA inventar precios, comisiones, reembolsos ni métricas',
    'Sin aprobación de un socio no se avanza',
  ],
  'pauta-meta.md': [
    'NUNCA activar campañas ni gastar presupuesto',
    'Toda campaña se especifica en estado PAUSED',
  ],
  'creativos.md': [
    'Sin promesas de ingresos',
    'Respetar las restricciones de tráfico del productor',
  ],
  'landing.md': ['Sin promesas de ingresos', 'Respetar las restricciones de tráfico del productor'],
};

// Secciones que todo manual de agente debe tener (alternativas separadas por |)
const SECTIONS = [
  'Perfil|Rol',
  'Entradas',
  'Proceso',
  'Pasos de progreso',
  'Entregable|Esquemas de entrega',
  'Criterios de calidad',
  'Prohibiciones|Reglas críticas',
];
// Los 5 de la cadena son obligatorios; cualquier otro .md (salvo protocolo y despachador) es un agente creado desde la Oficina
const CORE = ['cazador.md', 'inteligencia-ads.md', 'landing.md', 'creativos.md', 'pauta-meta.md'];
const REQUIRED_FILES = ['_protocolo.md', ...CORE];
const isAgent = (f: string) => !f.startsWith('_') && f !== 'despachador.md';

const errors: string[] = [];
const files = new Set(readdirSync(DIR).filter((f) => f.endsWith('.md')));

for (const f of REQUIRED_FILES) if (!files.has(f)) errors.push(`Falta el archivo agentes/${f}`);

for (const f of files) {
  const text = readFileSync(DIR + f, 'utf8');
  for (const phrase of CRITICAL[f] ?? []) {
    if (!text.includes(phrase)) errors.push(`${f}: falta la regla crítica «${phrase}»`);
  }
  if (isAgent(f)) {
    const headings = [...text.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1] ?? '');
    for (const s of SECTIONS) {
      const options = s.split('|');
      if (!headings.some((h) => options.some((o) => h.toLowerCase().includes(o.toLowerCase())))) {
        errors.push(`${f}: falta la sección «${options.join(' o ')}»`);
      }
    }
  }
  [...text.matchAll(/```json\n([\s\S]*?)```/g)].forEach((m, i) => {
    try {
      JSON.parse(m[1] ?? '');
    } catch (e) {
      errors.push(`${f}: el ejemplo JSON n.º ${i + 1} no es válido (${(e as Error).message})`);
    }
  });
}

if (errors.length) {
  console.error(
    `✗ Manuales con problemas (${errors.length}):\n` + errors.map((e) => `  · ${e}`).join('\n'),
  );
  process.exit(1);
}
console.log(
  `✓ ${files.size} manuales válidos: reglas críticas, secciones y ejemplos JSON correctos.`,
);
