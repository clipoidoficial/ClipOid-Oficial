/**
 * Dibujo píxel a píxel de la oficina (diseño propio, sin imágenes externas).
 * El fondo se pinta una vez en un lienzo aparte; cada fotograma solo añade
 * pantallas encendidas y personajes.
 */
import type { AgentName } from '@/lib/labels';
import { DESKS, H, HALL_Y, INBOX, ROOMS, TILE, W, type Look, type Room } from './model';

type Ctx = CanvasRenderingContext2D;
const px = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

// ------------------------------------------------------------- suelos y paredes
function floor(c: Ctx, r: Room) {
  const [base, vein] = r.colors;
  const x0 = r.x * TILE,
    y0 = r.y * TILE,
    w = r.w * TILE,
    h = r.h * TILE;
  px(c, x0, y0, w, h, base);
  for (let ty = 0; ty < r.h; ty++)
    for (let tx = 0; tx < r.w; tx++) {
      const x = x0 + tx * TILE,
        y = y0 + ty * TILE;
      if (r.floor === 'madera') {
        px(c, x, y + (tx % 2 ? 7 : 15), TILE, 1, vein);
        if ((tx + ty) % 3 === 0) px(c, x + 15, y, 1, TILE, vein);
      } else if (r.floor === 'baldosa' || r.floor === 'tecnica') {
        px(c, x, y, TILE, 1, vein);
        px(c, x, y, 1, TILE, vein);
        if (r.floor === 'tecnica' && (tx + ty) % 4 === 0) px(c, x + 7, y + 7, 2, 2, '#5b6a8c');
      } else if (r.floor === 'moqueta') {
        if ((tx * 7 + ty * 3) % 5 === 0) px(c, x + 5, y + 9, 2, 2, vein);
        if ((tx * 3 + ty * 5) % 7 === 0) px(c, x + 11, y + 3, 2, 2, vein);
      } else {
        // alfombra con borde sobre madera
        px(c, x, y + (tx % 2 ? 7 : 15), TILE, 1, '#7a3329');
      }
    }
  if (r.floor === 'alfombra') {
    px(c, x0 + 3 * TILE, y0 + 3 * TILE, 10 * TILE, 5 * TILE, '#b45a3c');
    px(c, x0 + 3 * TILE + 4, y0 + 3 * TILE + 4, 10 * TILE - 8, 5 * TILE - 8, '#c66b44');
    for (let i = 0; i < 9; i++)
      px(c, x0 + 3 * TILE + 10 + i * 17, y0 + 5.4 * TILE, 6, 6, '#d9a441');
  }
}

function walls(c: Ctx, r: Room) {
  const x0 = r.x * TILE,
    y0 = r.y * TILE,
    w = r.w * TILE,
    h = r.h * TILE;
  const wall = '#e7e2d8',
    wallTop = '#c9c1b3',
    edge = '#2a2633';
  // pared del fondo con zócalo
  px(c, x0, y0, w, TILE * 1.6, wall);
  px(c, x0, y0 + TILE * 1.6, w, 3, wallTop);
  px(c, x0, y0, w, 2, edge);
  // laterales y pared frontal
  px(c, x0 - 2, y0, 2, h + 2, edge);
  px(c, x0 + w, y0, 2, h + 2, edge);
  const doorX = r.door.x * TILE - TILE;
  if (r.top) {
    px(c, x0, y0 + h, doorX - x0, 4, edge);
    px(c, doorX + 2 * TILE, y0 + h, x0 + w - doorX - 2 * TILE, 4, edge);
  } else {
    px(c, x0, y0 - 4, doorX - x0, 4, edge);
    px(c, doorX + 2 * TILE, y0 - 4, x0 + w - doorX - 2 * TILE, 4, edge);
  }
  // ventanas
  for (let i = 0; i < Math.floor(r.w / 5); i++) {
    const wx = x0 + 9 * TILE + i * 4 * TILE;
    if (wx + 30 > x0 + w - 4) break;
    px(c, wx, y0 + 5, 30, 14, '#8ecae6');
    px(c, wx, y0 + 5, 30, 2, '#ffffff');
    px(c, wx + 14, y0 + 5, 2, 14, '#c9c1b3');
  }
}

// ------------------------------------------------------------- muebles
function plant(c: Ctx, x: number, y: number) {
  px(c, x + 3, y + 10, 10, 6, '#9a5b34');
  px(c, x + 4, y + 9, 8, 2, '#7a4526');
  px(c, x + 2, y + 1, 12, 9, '#2f7d43');
  px(c, x + 5, y - 2, 6, 5, '#3c9a54');
  px(c, x + 3, y + 3, 3, 3, '#55b76b');
}

function desk(c: Ctx, x: number, y: number, monitors = 1) {
  // tablero con patas
  px(c, x - 22, y - 14, 44, 12, '#8b5a2b');
  px(c, x - 22, y - 14, 44, 2, '#a8723d');
  px(c, x - 20, y - 2, 3, 6, '#5e3b1c');
  px(c, x + 17, y - 2, 3, 6, '#5e3b1c');
  // pantallas (apagadas: se encienden en cada fotograma)
  for (let i = 0; i < monitors; i++) {
    const mx = x - 6 * monitors + i * 13 - 1;
    px(c, mx, y - 27, 12, 10, '#23212b');
    px(c, mx + 1, y - 26, 10, 7, '#3a3f4b');
    px(c, mx + 5, y - 17, 2, 3, '#23212b');
  }
  px(c, x - 18, y - 12, 8, 3, '#d6d3d1'); // teclado
  px(c, x + 12, y - 13, 4, 4, '#f5f5f4'); // taza
  // silla
  px(c, x - 6, y + 7, 12, 3, '#33303d');
  px(c, x - 5, y + 2, 10, 5, '#4b4757');
}

function shelf(c: Ctx, x: number, y: number) {
  px(c, x, y, 26, 22, '#6b4423');
  const books = ['#be123c', '#2563eb', '#ca8a04', '#15803d', '#7c3aed', '#0891b2'];
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 6; i++)
      px(c, x + 2 + i * 4, y + 2 + row * 10, 3, 8, books[(i + row) % 6] ?? '#888');
}

function whiteboard(c: Ctx, x: number, y: number) {
  px(c, x, y, 40, 18, '#f8fafc');
  px(c, x, y, 40, 1, '#94a3b8');
  px(c, x + 4, y + 4, 16, 2, '#2563eb');
  px(c, x + 4, y + 9, 26, 2, '#94a3b8');
  px(c, x + 4, y + 13, 20, 2, '#ef4444');
}

function chartScreen(c: Ctx, x: number, y: number) {
  px(c, x, y, 48, 20, '#111827');
  px(c, x + 2, y + 2, 44, 16, '#0b1220');
  const pts = [14, 11, 12, 8, 9, 6, 7, 4];
  pts.forEach((p, i) => px(c, x + 4 + i * 5, y + 2 + p, 4, 2, '#22c55e'));
}

function sofa(c: Ctx, x: number, y: number) {
  px(c, x, y, 40, 14, '#3f6fb5');
  px(c, x, y - 6, 40, 7, '#355f9c');
  px(c, x - 3, y - 4, 4, 16, '#2c4f82');
  px(c, x + 39, y - 4, 4, 16, '#2c4f82');
}

function cooler(c: Ctx, x: number, y: number) {
  px(c, x, y, 10, 18, '#e5e7eb');
  px(c, x + 1, y - 10, 8, 10, '#93c5fd');
  px(c, x + 2, y - 9, 2, 8, '#dbeafe');
  px(c, x + 3, y + 6, 4, 2, '#3b82f6');
}

function inbox(c: Ctx, x: number, y: number) {
  px(c, x - 30, y - 18, 60, 16, '#5e3b1c');
  px(c, x - 30, y - 18, 60, 2, '#7a4f2a');
  px(c, x - 8, y - 26, 16, 8, '#d6d3d1');
  px(c, x - 6, y - 28, 12, 2, '#f5f5f4');
  px(c, x + 14, y - 30, 12, 10, '#23212b');
  px(c, x + 15, y - 29, 10, 7, '#3a3f4b');
}

/** Fondo estático de la oficina. */
export function drawWorld(c: Ctx) {
  c.imageSmoothingEnabled = false;
  px(c, 0, 0, W, H, '#1c1a24');
  // pasillo
  px(c, 0, 11.2 * TILE, W, 5.6 * TILE, '#d7d2c8');
  for (let x = 0; x < W; x += TILE) px(c, x, 11.2 * TILE, 1, 5.6 * TILE, '#cbc5b9');
  px(c, 0, HALL_Y + 6, W, 2, '#cbc5b9');
  ROOMS.forEach((r) => {
    floor(c, r);
    walls(c, r);
  });
  // nombres de sala (píxel)
  c.font = 'bold 9px ui-monospace, monospace';
  ROOMS.forEach((r) => {
    const w = c.measureText(r.name).width + 8;
    px(c, r.x * TILE + 2, r.y * TILE + 3, w, 13, '#2a2633');
    c.fillStyle = '#f5f0e6';
    c.fillText(r.name, r.x * TILE + 6, r.y * TILE + 13);
  });

  // mobiliario por sala
  desk(c, DESKS.cazador.x, DESKS.cazador.y, 2);
  shelf(c, 2 * TILE, 3 * TILE);
  desk(c, 12 * TILE, 6.4 * TILE, 1);
  plant(c, 14 * TILE, 8.5 * TILE);
  desk(c, DESKS.inteligencia_ads.x, DESKS.inteligencia_ads.y, 2);
  whiteboard(c, 26 * TILE, 3 * TILE);
  plant(c, 17 * TILE, 8.5 * TILE);
  inbox(c, INBOX.x, INBOX.y);
  shelf(c, 44 * TILE, 3 * TILE);
  plant(c, 32 * TILE, 8.5 * TILE);
  plant(c, 45 * TILE, 8.5 * TILE);
  desk(c, DESKS.landing.x, DESKS.landing.y, 1);
  desk(c, DESKS.creativos.x, DESKS.creativos.y, 2);
  whiteboard(c, 3 * TILE, 19 * TILE);
  plant(c, 21.5 * TILE, 24.5 * TILE);
  desk(c, DESKS.pauta_meta.x, DESKS.pauta_meta.y, 3);
  chartScreen(c, 27 * TILE, 19 * TILE);
  chartScreen(c, 40 * TILE, 19 * TILE);
  desk(c, 42 * TILE, 22.4 * TILE, 1);
  // zona común
  sofa(c, 7 * TILE, 13 * TILE);
  cooler(c, 24 * TILE, 13 * TILE);
  plant(c, 2 * TILE, 12.2 * TILE);
  plant(c, 30 * TILE, 12.2 * TILE);
  plant(c, 45.5 * TILE, 12.2 * TILE);
  px(c, 15 * TILE, 13.2 * TILE, 30, 10, '#8b5a2b'); // banco
}

/** Pantallas encendidas de quien trabaja (parpadeo suave). */
export function drawScreens(c: Ctx, working: Set<AgentName>, t: number) {
  const monitors: Record<AgentName, number> = {
    cazador: 2,
    inteligencia_ads: 2,
    landing: 1,
    creativos: 2,
    pauta_meta: 3,
  };
  working.forEach((a) => {
    const d = DESKS[a];
    const n = monitors[a];
    for (let i = 0; i < n; i++) {
      const mx = d.x - 6 * n + i * 13 - 1;
      px(c, mx + 1, d.y - 26, 10, 7, '#0f2f2a');
      for (let l = 0; l < 3; l++) {
        const len = 3 + ((Math.floor(t * 4) + l * 3 + i) % 6);
        px(c, mx + 2, d.y - 25 + l * 2, len, 1, l === 1 ? '#facc15' : '#34d399');
      }
    }
  });
}

// ------------------------------------------------------------- personajes
export type Facing = 'abajo' | 'arriba' | 'izquierda' | 'derecha';

/** Personaje de 12 × 20 px. (x, y) = pies. frame alterna paso; typing mueve las manos. */
export function drawCharacter(
  c: Ctx,
  x: number,
  y: number,
  look: Look,
  frame: number,
  facing: Facing,
  typing: boolean,
) {
  const X = Math.round(x) - 6;
  const Y = Math.round(y) - 20;
  const pants = '#2b2d42';
  const eyes = '#1f2937';
  // sombra
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.fillRect(X + 1, Y + 19, 10, 2);
  // piernas (paso)
  const step = frame % 2 === 1 && !typing;
  px(c, X + 3, Y + 14, 2, step ? 4 : 5, pants);
  px(c, X + 7, Y + 14, 2, step ? 5 : 4, pants);
  px(c, X + 3, Y + 18 + (step ? -1 : 0), 2, 1, '#111');
  px(c, X + 7, Y + 18 + (step ? 0 : -1), 2, 1, '#111');
  // cuerpo y brazos
  px(c, X + 2, Y + 8, 8, 6, look.shirt);
  px(c, X + 2, Y + 8, 8, 1, 'rgba(255,255,255,0.15)');
  const armUp = typing && frame % 2 === 0 ? -1 : 0;
  px(c, X + 1, Y + 9 + armUp, 1, 4, look.skin);
  px(c, X + 10, Y + 9 - armUp, 1, 4, look.skin);
  // cabeza
  px(c, X + 2, Y + 1, 8, 7, look.skin);
  hair(c, X, Y, look, facing);
  if (facing !== 'arriba') {
    const ex = facing === 'izquierda' ? -1 : facing === 'derecha' ? 1 : 0;
    px(c, X + 4 + ex, Y + 4, 1, 1, eyes);
    px(c, X + 7 + ex, Y + 4, 1, 1, eyes);
    px(c, X + 5 + ex, Y + 6, 2, 1, '#c2410c');
  }
  accessory(c, X, Y, look, facing);
}

function hair(c: Ctx, X: number, Y: number, l: Look, facing: Facing) {
  const h = l.hairColor;
  switch (l.hair) {
    case 'calvo':
      px(c, X + 2, Y + 1, 8, 1, 'rgba(255,255,255,0.25)');
      return;
    case 'corto':
      px(c, X + 2, Y, 8, 2, h);
      px(c, X + 2, Y + 2, 1, 2, h);
      px(c, X + 9, Y + 2, 1, 2, h);
      if (facing === 'arriba') px(c, X + 2, Y + 2, 8, 4, h);
      return;
    case 'largo':
      px(c, X + 1, Y, 10, 2, h);
      px(c, X + 1, Y + 2, 2, 8, h);
      px(c, X + 9, Y + 2, 2, 8, h);
      if (facing === 'arriba') px(c, X + 2, Y + 2, 8, 7, h);
      return;
    case 'coleta':
      px(c, X + 2, Y, 8, 2, h);
      px(c, X + 4, Y - 3, 4, 3, h);
      px(c, X + 2, Y + 2, 1, 2, h);
      px(c, X + 9, Y + 2, 1, 2, h);
      if (facing === 'arriba') px(c, X + 2, Y + 2, 8, 4, h);
      return;
    case 'rizado':
      for (let i = 0; i < 5; i++) px(c, X + 1 + i * 2, Y - 1 + (i % 2), 3, 3, h);
      px(c, X + 1, Y + 2, 2, 3, h);
      px(c, X + 9, Y + 2, 2, 3, h);
      if (facing === 'arriba') px(c, X + 2, Y + 2, 8, 5, h);
  }
}

function accessory(c: Ctx, X: number, Y: number, l: Look, facing: Facing) {
  switch (l.accessory) {
    case 'sombrero':
      px(c, X - 1, Y + 1, 14, 2, '#7c4a1e');
      px(c, X + 2, Y - 3, 8, 4, '#92400e');
      px(c, X + 2, Y, 8, 1, '#451a03');
      return;
    case 'gafas':
      if (facing === 'arriba') return;
      px(c, X + 3, Y + 3, 3, 3, 'rgba(17,24,39,0.85)');
      px(c, X + 6, Y + 3, 3, 3, 'rgba(17,24,39,0.85)');
      px(c, X + 4, Y + 4, 1, 1, '#93c5fd');
      px(c, X + 7, Y + 4, 1, 1, '#93c5fd');
      return;
    case 'boina':
      px(c, X + 1, Y - 1, 10, 3, '#be123c');
      px(c, X + 5, Y - 2, 2, 1, '#be123c');
      return;
    case 'auriculares':
      px(c, X + 2, Y - 1, 8, 1, '#111827');
      px(c, X, Y + 2, 2, 4, '#111827');
      px(c, X + 10, Y + 2, 2, 4, '#111827');
      return;
    case 'lapiz':
      px(c, X + 10, Y + 1, 1, 4, '#f59e0b');
      px(c, X + 10, Y + 5, 1, 1, '#1f2937');
  }
}

/** Retrato grande para el editor de aspecto. */
export function drawPortrait(canvas: HTMLCanvasElement, look: Look) {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  c.scale(canvas.width / 16, canvas.height / 24);
  drawCharacter(c, 8, 23, look, 0, 'abajo', false);
  c.restore();
}
