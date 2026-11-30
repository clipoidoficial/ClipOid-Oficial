/**
 * TOKENS DE DISEÑO · fuente única de la marca.
 *
 * Cambiar la marca = cambiar este archivo. Todo lo demás (Tailwind, componentes,
 * gráficos) lee de aquí mediante variables CSS generadas por `tokensToCss()`.
 *
 * Contraste: cada par texto/fondo se valida AA en `tokens.test.ts`
 * (≥ 4,5:1 texto normal, ≥ 3:1 bordes de control y texto grande).
 */

type Palette = Record<ColorToken, string>;

export type ColorToken =
  // Superficies
  | 'canvas'
  | 'surface'
  | 'surface-2'
  | 'surface-3'
  | 'border'
  | 'border-strong'
  // Texto
  | 'text'
  | 'text-2'
  | 'text-3'
  | 'text-inverse'
  // Acento de marca
  | 'accent'
  | 'accent-hover'
  | 'accent-fg'
  | 'accent-soft'
  | 'accent-text'
  | 'focus'
  // Semánticos (fondo suave · texto · sólido)
  | 'success-soft'
  | 'success-text'
  | 'success'
  | 'warning-soft'
  | 'warning-text'
  | 'warning'
  | 'danger-soft'
  | 'danger-text'
  | 'danger'
  | 'danger-hover'
  | 'info-soft'
  | 'info-text'
  | 'info'
  | 'neutral-soft'
  | 'neutral-text'
  // Gráficos (método dataviz: categóricos en orden fijo, estado reservado)
  | 'chart-1'
  | 'chart-2'
  | 'chart-3'
  | 'chart-grid'
  | 'chart-axis'
  | 'chart-ref';

const light: Palette = {
  canvas: '#f6f6f7',
  surface: '#ffffff',
  'surface-2': '#f4f4f5',
  'surface-3': '#e9e9ec',
  border: '#e4e4e7',
  'border-strong': '#8e8e98',
  text: '#18181b',
  'text-2': '#52525b',
  'text-3': '#6b6b75',
  'text-inverse': '#ffffff',

  accent: '#4f46e5',
  'accent-hover': '#4338ca',
  'accent-fg': '#ffffff',
  'accent-soft': '#eef0ff',
  'accent-text': '#4338ca',
  focus: '#4f46e5',

  'success-soft': '#e9f8ee',
  'success-text': '#0f6b2c',
  success: '#16a34a',
  'warning-soft': '#fff6e0',
  'warning-text': '#8a4b00',
  warning: '#f2a600',
  'danger-soft': '#fdecec',
  'danger-text': '#b42323',
  danger: '#dc2626',
  'danger-hover': '#b91c1c',
  'info-soft': '#e8f1fd',
  'info-text': '#1b5fb3',
  info: '#257de0',
  'neutral-soft': '#f1f1f3',
  'neutral-text': '#52525b',

  'chart-1': '#257de0',
  'chart-2': '#f47230',
  'chart-3': '#00b894',
  'chart-grid': '#ececef',
  'chart-axis': '#6b6b75',
  'chart-ref': '#18181b',
};

const dark: Palette = {
  canvas: '#0b0b0e',
  surface: '#131317',
  'surface-2': '#1a1a20',
  'surface-3': '#24242c',
  border: '#272730',
  'border-strong': '#6e6e7a',
  text: '#f4f4f5',
  'text-2': '#a8a8b3',
  'text-3': '#8e8e99',
  'text-inverse': '#18181b',

  accent: '#5f57e8',
  'accent-hover': '#5048dc',
  'accent-fg': '#ffffff',
  'accent-soft': '#1f1d3d',
  'accent-text': '#a5a0ff',
  focus: '#a5a0ff',

  'success-soft': '#0f2a19',
  'success-text': '#5fd38a',
  success: '#22c55e',
  'warning-soft': '#2e2208',
  'warning-text': '#f5c255',
  warning: '#f2a600',
  'danger-soft': '#341416',
  'danger-text': '#ff8a8a',
  danger: '#ef4444',
  'danger-hover': '#dc2626',
  'info-soft': '#0f2238',
  'info-text': '#7db6f5',
  info: '#338ced',
  'neutral-soft': '#1f1f25',
  'neutral-text': '#a8a8b3',

  'chart-1': '#338ced',
  'chart-2': '#e76624',
  'chart-3': '#00a888',
  'chart-grid': '#23232b',
  'chart-axis': '#8e8e99',
  'chart-ref': '#f4f4f5',
};

export const tokens = {
  color: { light, dark },
  font: {
    sans: "'Inter Variable', 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    mono: "ui-monospace, 'SF Mono', 'Cascadia Code', Menlo, monospace",
  },
  // Escala tipográfica (px / interlineado)
  text: {
    xs: ['12px', '16px'],
    sm: ['13px', '20px'],
    base: ['14px', '22px'],
    md: ['15px', '24px'],
    lg: ['17px', '26px'],
    xl: ['20px', '28px'],
    '2xl': ['24px', '32px'],
    '3xl': ['30px', '38px'],
    display: ['40px', '46px'],
  },
  radius: { sm: '6px', md: '8px', lg: '12px', xl: '16px', '2xl': '20px' },
  shadow: {
    xs: '0 1px 2px rgb(16 16 24 / 0.05)',
    sm: '0 1px 3px rgb(16 16 24 / 0.07), 0 1px 2px rgb(16 16 24 / 0.04)',
    md: '0 4px 12px -2px rgb(16 16 24 / 0.08), 0 2px 4px -2px rgb(16 16 24 / 0.05)',
    lg: '0 16px 40px -8px rgb(16 16 24 / 0.16), 0 4px 10px -4px rgb(16 16 24 / 0.06)',
  },
  motion: {
    fast: '120ms',
    base: '200ms',
    slow: '320ms',
    ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  },
} as const;

/** '#4f46e5' → '79 70 229' (formato que Tailwind necesita para la opacidad). */
export function hexToRgbChannels(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function block(p: Palette): string {
  return Object.entries(p)
    .map(([k, v]) => `--${k}: ${hexToRgbChannels(v)};`)
    .join('');
}

/** Genera las variables CSS para claro, oscuro y preferencia del sistema. */
export function tokensToCss(): string {
  const shared = [
    ...Object.entries(tokens.radius).map(([k, v]) => `--radius-${k}: ${v};`),
    ...Object.entries(tokens.shadow).map(([k, v]) => `--shadow-${k}: ${v};`),
    ...Object.entries(tokens.motion).map(([k, v]) => `--motion-${k}: ${v};`),
    `--font-sans: ${tokens.font.sans};`,
    `--font-mono: ${tokens.font.mono};`,
  ].join('');
  return [
    `:root{color-scheme:light;${shared}${block(light)}}`,
    `:root[data-theme="dark"]{color-scheme:dark;${block(dark)}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;${block(dark)}}}`,
  ].join('\n');
}

/** Lee un color como 'rgb(r g b)' para librerías que no entienden variables (Recharts). */
export const cssColor = (t: ColorToken, alpha?: number): string =>
  alpha == null ? `rgb(var(--${t}))` : `rgb(var(--${t}) / ${alpha})`;
