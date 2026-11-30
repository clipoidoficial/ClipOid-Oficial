import type { Config } from 'tailwindcss';
import { tokens, type ColorToken } from './src/design/tokens';

const colors = Object.fromEntries(
  (Object.keys(tokens.color.light) as ColorToken[]).map((k) => [
    k,
    `rgb(var(--${k}) / <alpha-value>)`,
  ]),
);

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#ffffff',
      black: '#000000',
      ...colors,
    },
    fontFamily: { sans: ['var(--font-sans)'], mono: ['var(--font-mono)'] },
    fontSize: Object.fromEntries(
      Object.entries(tokens.text).map(([k, [size, lineHeight]]) => [k, [size, { lineHeight }]]),
    ),
    borderRadius: {
      none: '0',
      ...Object.fromEntries(Object.keys(tokens.radius).map((k) => [k, `var(--radius-${k})`])),
      DEFAULT: 'var(--radius-md)',
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
      ...Object.fromEntries(Object.keys(tokens.shadow).map((k) => [k, `var(--shadow-${k})`])),
    },
    extend: {
      transitionTimingFunction: { brand: 'var(--motion-ease)' },
      transitionDuration: { fast: '120ms', base: '200ms', slow: '320ms' },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgb(var(--accent) / 0.45)' },
          '100%': { boxShadow: '0 0 0 8px rgb(var(--accent) / 0)' },
        },
        flow: { to: { strokeDashoffset: '-16' } },
      },
      animation: {
        shimmer: 'shimmer 1.4s infinite',
        'pulse-ring': 'pulseRing 1.6s var(--motion-ease) infinite',
        flow: 'flow 0.9s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
