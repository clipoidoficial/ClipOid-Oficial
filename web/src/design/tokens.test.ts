import { describe, expect, it } from 'vitest';
import { tokens, type ColorToken } from './tokens';

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

// [primer plano, fondo, mínimo]
const PAIRS: [ColorToken, ColorToken, number][] = [
  ['text', 'surface', 4.5],
  ['text', 'canvas', 4.5],
  ['text-2', 'surface', 4.5],
  ['text-2', 'surface-2', 4.5],
  ['text-3', 'surface', 4.5],
  ['text-3', 'canvas', 4.5],
  ['accent-fg', 'accent', 4.5],
  ['accent-fg', 'accent-hover', 4.5],
  ['accent-text', 'surface', 4.5],
  ['accent-text', 'accent-soft', 4.5],
  ['success-text', 'success-soft', 4.5],
  ['warning-text', 'warning-soft', 4.5],
  ['danger-text', 'danger-soft', 4.5],
  ['info-text', 'info-soft', 4.5],
  ['neutral-text', 'neutral-soft', 4.5],
  ['accent-fg', 'danger-hover', 4.5],
  ['border-strong', 'surface', 3],
  ['focus', 'surface', 3],
  ['chart-axis', 'surface', 4.5],
];

describe.each(['light', 'dark'] as const)('contraste AA · modo %s', (mode) => {
  const p = tokens.color[mode];
  it.each(PAIRS)('%s sobre %s ≥ %s:1', (fg, bg, min) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(min);
  });
});
