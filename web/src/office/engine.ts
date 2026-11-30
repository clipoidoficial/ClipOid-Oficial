/**
 * Movimiento de los personajes: rutas por las puertas, caminar, teclear y
 * llevar entregas al despacho. Admite cualquier número de agentes.
 */
import type { Facing } from './draw';
import {
  HALL_Y,
  IDLE_SPOTS,
  INBOX,
  TILE,
  deskFor,
  roomAt,
  roomById,
  type AgentStatus,
} from './model';

interface Point {
  x: number;
  y: number;
}

export interface Sim {
  agent: string;
  index: number;
  desk: Point | null;
  x: number;
  y: number;
  path: Point[];
  facing: Facing;
  frame: number;
  frameT: number;
  status: AgentStatus;
  goal: 'desk' | 'inbox' | 'idle';
  wait: number;
  resumeWork: boolean;
}

const SPEED = 46; // px por segundo

function doorPoint(roomId: string): Point | null {
  const r = roomById(roomId);
  if (!r) return null;
  return { x: r.door.x * TILE, y: (r.top ? r.door.y - 0.6 : r.door.y + 0.6) * TILE };
}

/** Ruta: salir por la puerta → pasillo → entrar por la puerta de destino. */
export function route(from: Point, to: Point): Point[] {
  const a = roomAt(from.x, from.y);
  const b = roomAt(to.x, to.y);
  if (a && b && a.id === b.id) return [{ x: to.x, y: from.y }, to];
  const pts: Point[] = [];
  if (a) {
    const d = doorPoint(a.id);
    if (d) pts.push({ x: d.x, y: from.y }, d, { x: d.x, y: HALL_Y });
  } else pts.push({ x: from.x, y: HALL_Y });
  if (b) {
    const d = doorPoint(b.id);
    if (d) pts.push({ x: d.x, y: HALL_Y }, d, { x: d.x, y: to.y });
  }
  pts.push({ x: to.x, y: b ? to.y : HALL_Y }, to);
  return pts;
}

const spot = (i: number) =>
  IDLE_SPOTS[((i % IDLE_SPOTS.length) + IDLE_SPOTS.length) % IDLE_SPOTS.length] ?? {
    x: 20 * TILE,
    y: HALL_Y,
  };

/** Crea los personajes que falten y retira los que ya no existen. */
export function syncSims(sims: Sim[], keys: string[], coreKeys: string[]): Sim[] {
  let extra = 0;
  return keys.map((agent, i) => {
    const existing = sims.find((s) => s.agent === agent);
    const extraIndex = coreKeys.includes(agent) ? 0 : extra++;
    const d = deskFor(agent, extraIndex);
    const desk = d ? { x: d.x, y: d.y + 4 } : null;
    if (existing) return { ...existing, index: i, desk };
    const s = spot(i * 2);
    return {
      agent,
      index: i,
      desk,
      x: s.x,
      y: s.y,
      path: [],
      facing: 'abajo',
      frame: 0,
      frameT: 0,
      status: 'libre',
      goal: 'idle',
      wait: 2 + i,
      resumeWork: false,
    };
  });
}

/** Sin escritorio libre, trabaja en el banco de la zona común. */
const workSpot = (s: Sim): Point => s.desk ?? { x: 16 * TILE, y: 14.4 * TILE };

export function setStatus(sim: Sim, status: AgentStatus) {
  if (sim.status === status) return;
  const wasWorking = sim.status === 'trabajando';
  sim.status = status;
  if (status === 'trabajando') {
    sim.goal = 'desk';
    sim.path = route(sim, workSpot(sim));
  } else if (status === 'entregando') {
    sim.goal = 'inbox';
    sim.resumeWork = wasWorking;
    sim.path = route(sim, { x: INBOX.x + ((sim.index % 3) - 1) * 12, y: INBOX.y + 10 });
  } else {
    sim.goal = 'idle';
    sim.path = route(sim, spot(sim.index * 2 + Math.floor(Math.random() * 3)));
  }
}

export function update(sims: Sim[], dt: number, reduceMotion: boolean) {
  for (const s of sims) {
    const next = s.path[0];
    if (next) {
      const dx = next.x - s.x;
      const dy = next.y - s.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = reduceMotion ? dist : SPEED * dt;
      if (dist <= stepLen) {
        s.x = next.x;
        s.y = next.y;
        s.path.shift();
      } else {
        s.x += (dx / dist) * stepLen;
        s.y += (dy / dist) * stepLen;
      }
      s.facing =
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? 'derecha'
            : 'izquierda'
          : dy > 0
            ? 'abajo'
            : 'arriba';
      s.frameT += dt;
      if (s.frameT > 0.18) {
        s.frame++;
        s.frameT = 0;
      }
      continue;
    }
    if (s.goal === 'desk') {
      s.facing = s.desk ? 'arriba' : 'abajo';
      s.frameT += dt;
      if (s.frameT > 0.22) {
        s.frame++;
        s.frameT = 0;
      }
    } else if (s.goal === 'inbox') {
      s.facing = 'arriba';
      s.wait -= dt;
      if (s.wait <= -1.4) {
        s.wait = 0;
        s.status = s.resumeWork ? 'trabajando' : 'libre';
        s.goal = s.resumeWork ? 'desk' : 'idle';
        s.path = route(s, s.resumeWork ? workSpot(s) : spot(s.index * 2));
      }
    } else {
      s.facing = 'abajo';
      s.frame = 0;
      s.wait -= dt;
      if (s.wait <= 0 && !reduceMotion) {
        s.wait = 4 + Math.random() * 6;
        s.path = route(s, spot(Math.floor(Math.random() * IDLE_SPOTS.length)));
      }
    }
  }
}
