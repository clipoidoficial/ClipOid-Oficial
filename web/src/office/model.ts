/**
 * Oficina virtual: mapa, salas, puestos y aspecto de los personajes.
 * Coordenadas en píxeles del mundo (1 baldosa = 16 px). El lienzo mide 768 × 448.
 */
import type { AgentName } from '@/lib/labels';

export const TILE = 16;
export const W = 48 * TILE;
export const H = 28 * TILE;
export const HALL_Y = 13.6 * TILE; // carril de paso del pasillo

export interface Room {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number; // en baldosas
  floor: 'madera' | 'baldosa' | 'alfombra' | 'moqueta' | 'tecnica';
  colors: [string, string]; // suelo base y veta
  door: { x: number; y: number }; // baldosa de la puerta (centro)
  top: boolean; // sala de la fila superior (puerta abajo)
}

export const ROOMS: Room[] = [
  {
    id: 'investigacion',
    name: 'INVESTIGACIÓN',
    x: 1,
    y: 1,
    w: 15,
    h: 10,
    floor: 'madera',
    colors: ['#b98b57', '#a87b4b'],
    door: { x: 8, y: 11 },
    top: true,
  },
  {
    id: 'inteligencia',
    name: 'INTELIGENCIA',
    x: 16,
    y: 1,
    w: 15,
    h: 10,
    floor: 'baldosa',
    colors: ['#7fb3ad', '#6ea29c'],
    door: { x: 23, y: 11 },
    top: true,
  },
  {
    id: 'despacho',
    name: 'DESPACHO DE SOCIOS',
    x: 31,
    y: 1,
    w: 16,
    h: 10,
    floor: 'alfombra',
    colors: ['#9c4a3c', '#8a3f33'],
    door: { x: 39, y: 11 },
    top: true,
  },
  {
    id: 'estudio',
    name: 'ESTUDIO CREATIVO',
    x: 1,
    y: 17,
    w: 23,
    h: 10,
    floor: 'moqueta',
    colors: ['#9b8ac4', '#8c7bb6'],
    door: { x: 12, y: 16 },
    top: false,
  },
  {
    id: 'pauta',
    name: 'SALA DE PAUTA',
    x: 24,
    y: 17,
    w: 23,
    h: 10,
    floor: 'tecnica',
    colors: ['#4d5a78', '#45516d'],
    door: { x: 35, y: 16 },
    top: false,
  },
];

/** Puesto de trabajo de cada agente (donde se sienta) y su sala. */
export const DESKS: Record<AgentName, { room: string; x: number; y: number }> = {
  cazador: { room: 'investigacion', x: 7 * TILE, y: 6.4 * TILE },
  inteligencia_ads: { room: 'inteligencia', x: 23 * TILE, y: 6.4 * TILE },
  landing: { room: 'estudio', x: 7 * TILE, y: 22.4 * TILE },
  creativos: { room: 'estudio', x: 17 * TILE, y: 22.4 * TILE },
  pauta_meta: { room: 'pauta', x: 35 * TILE, y: 22.4 * TILE },
};

/** Donde se deja una entrega: la bandeja del despacho de socios. */
export const INBOX = { room: 'despacho', x: 39 * TILE, y: 7.6 * TILE };

/** Lugares de descanso en la zona común. */
export const IDLE_SPOTS = [
  { x: 5 * TILE, y: 14.2 * TILE },
  { x: 9 * TILE, y: 14.2 * TILE },
  { x: 18 * TILE, y: 14.4 * TILE },
  { x: 22 * TILE, y: 13.6 * TILE },
  { x: 28 * TILE, y: 14.2 * TILE },
  { x: 33 * TILE, y: 13.8 * TILE },
  { x: 42 * TILE, y: 14.2 * TILE },
];

export const roomAt = (x: number, y: number): Room | undefined =>
  ROOMS.find(
    (r) => x >= r.x * TILE && x < (r.x + r.w) * TILE && y >= r.y * TILE && y < (r.y + r.h) * TILE,
  );
export const roomById = (id: string) => ROOMS.find((r) => r.id === id);

// ------------------------------------------------------------- aspecto
export type HairStyle = 'corto' | 'largo' | 'coleta' | 'rizado' | 'calvo';
export type Accessory = 'ninguno' | 'sombrero' | 'gafas' | 'boina' | 'auriculares' | 'lapiz';

export interface Look {
  hair: HairStyle;
  hairColor: string;
  skin: string;
  shirt: string;
  accessory: Accessory;
}

export const HAIR_COLORS = [
  '#1b1a1f',
  '#3b2a20',
  '#6b3f25',
  '#a16207',
  '#d9a441',
  '#e8d28a',
  '#b45309',
  '#9ca3af',
  '#f3f4f6',
  '#7c3aed',
  '#2563eb',
  '#0d9488',
  '#be185d',
];
export const SKIN_TONES = ['#f8dcc4', '#f1c7a3', '#e0a878', '#c68642', '#8d5a3b', '#5c3a24'];
export const SHIRT_COLORS = [
  '#7c4a1e',
  '#0f766e',
  '#be123c',
  '#6d28d9',
  '#1d4ed8',
  '#15803d',
  '#ca8a04',
  '#374151',
  '#db2777',
  '#0891b2',
];
export const HAIR_STYLES: HairStyle[] = ['corto', 'largo', 'coleta', 'rizado', 'calvo'];
export const ACCESSORIES: Accessory[] = [
  'ninguno',
  'sombrero',
  'gafas',
  'boina',
  'auriculares',
  'lapiz',
];

/** Aspecto inicial: el mismo carácter de los rostros del panel. */
export const DEFAULT_LOOKS: Record<AgentName, Look> = {
  cazador: {
    hair: 'corto',
    hairColor: '#3b2a20',
    skin: '#e0a878',
    shirt: '#7c4a1e',
    accessory: 'sombrero',
  },
  inteligencia_ads: {
    hair: 'largo',
    hairColor: '#1b1a1f',
    skin: '#8d5a3b',
    shirt: '#0f766e',
    accessory: 'gafas',
  },
  landing: {
    hair: 'coleta',
    hairColor: '#6b3f25',
    skin: '#f1c7a3',
    shirt: '#be123c',
    accessory: 'lapiz',
  },
  creativos: {
    hair: 'rizado',
    hairColor: '#1b1a1f',
    skin: '#c68642',
    shirt: '#6d28d9',
    accessory: 'boina',
  },
  pauta_meta: {
    hair: 'corto',
    hairColor: '#a16207',
    skin: '#f5d0b0',
    shirt: '#1d4ed8',
    accessory: 'auriculares',
  },
};

export const AGENT_ORDER: AgentName[] = [
  'cazador',
  'inteligencia_ads',
  'landing',
  'creativos',
  'pauta_meta',
];
export const AGENT_NAMES: Record<AgentName, string> = {
  cazador: 'Hugo',
  inteligencia_ads: 'Iris',
  landing: 'Lola',
  creativos: 'Coco',
  pauta_meta: 'Max',
};

// ------------------------------------------------------------- actividad
export type ActivityKind = 'buscar' | 'leer' | 'crear' | 'revisar' | 'entregar' | 'fallo' | 'otro';

export const ACTIVITY_COLORS: Record<ActivityKind, string> = {
  buscar: '#eab308',
  leer: '#a3a3a3',
  crear: '#a855f7',
  revisar: '#22c55e',
  entregar: '#38bdf8',
  fallo: '#ef4444',
  otro: '#f472b6',
};
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  buscar: 'buscar',
  leer: 'leer',
  crear: 'crear',
  revisar: 'revisar',
  entregar: 'entregar',
  fallo: 'fallo',
  otro: 'otras',
};

/** Clasifica un paso de agente (agent_log_step) en un tipo de actividad para la línea de tiempo. */
export function classifyStep(step: string): ActivityKind {
  const s = step.toLowerCase();
  if (/(busqueda|biblioteca|competencia|prevuelo|checkout|ronda)/.test(s)) return 'buscar';
  if (/(brief|leer|economia|pendientes|lectura|reclamar|inicio)/.test(s)) return 'leer';
  if (/(texto|html|guion|visual|plan|estructura|tipo|patron)/.test(s)) return 'crear';
  if (/(politica|puerta|seguimiento|calidad)/.test(s)) return 'revisar';
  if (/(entrega|informe|fin)/.test(s)) return 'entregar';
  if (/(fallo|error)/.test(s)) return 'fallo';
  return 'otro';
}

export interface OfficeEvent {
  id: string;
  at: number;
  agent: string;
  kind: ActivityKind;
  message: string;
}
export type AgentStatus = 'libre' | 'trabajando' | 'entregando';

/** Escritorios libres para los agentes creados desde la Oficina (en orden de llegada). */
export const EXTRA_DESKS: { room: string; x: number; y: number }[] = [
  { room: 'investigacion', x: 12 * TILE, y: 6.4 * TILE },
  { room: 'pauta', x: 42 * TILE, y: 22.4 * TILE },
  { room: 'inteligencia', x: 28 * TILE, y: 6.4 * TILE },
  { room: 'estudio', x: 12 * TILE, y: 22.4 * TILE },
];

/** Puesto de un agente: el suyo si es de la cadena; si no, el escritorio libre que le toque. */
export function deskFor(
  key: string,
  extraIndex: number,
): { room: string; x: number; y: number } | null {
  const core = (DESKS as Record<string, { room: string; x: number; y: number }>)[key];
  if (core) return core;
  return EXTRA_DESKS[extraIndex] ?? null;
}

export const MONITORS: Record<string, number> = {
  cazador: 2,
  inteligencia_ads: 2,
  landing: 1,
  creativos: 2,
  pauta_meta: 3,
};

/** Aspecto por defecto de un agente nuevo. */
export const NEW_AGENT_LOOK: Look = {
  hair: 'corto',
  hairColor: '#3b2a20',
  skin: '#f1c7a3',
  shirt: '#15803d',
  accessory: 'ninguno',
};
export const lookFor = (key: string, looks: Record<string, Look>): Look =>
  looks[key] ?? (DEFAULT_LOOKS as Record<string, Look>)[key] ?? NEW_AGENT_LOOK;
