import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));

const usd = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'code',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** 197 → «197,00 US$» */
export const formatUsd = (n: number): string => usd.format(n).replace('USD', '').trim() + ' US$';
export const formatInt = (n: number): string => new Intl.NumberFormat('es-CO').format(n);
export const formatPct = (n: number, digits = 1): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
