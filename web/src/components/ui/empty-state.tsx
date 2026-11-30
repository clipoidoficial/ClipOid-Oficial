import type { ReactNode } from 'react';

/** Estado vacío ilustrado con una acción clara. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <svg width="120" height="88" viewBox="0 0 120 88" fill="none" aria-hidden className="mb-5">
        <rect
          x="14"
          y="18"
          width="92"
          height="62"
          rx="12"
          className="fill-surface-2 stroke-border"
          strokeWidth="1.5"
        />
        <rect x="26" y="32" width="40" height="6" rx="3" className="fill-surface-3" />
        <rect x="26" y="44" width="62" height="6" rx="3" className="fill-surface-3" />
        <rect x="26" y="56" width="28" height="6" rx="3" className="fill-surface-3" />
        <circle
          cx="92"
          cy="20"
          r="14"
          className="fill-accent-soft stroke-accent"
          strokeWidth="1.5"
        />
        <path
          d="m86 20 4 4 8-8"
          className="stroke-accent"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h3 className="text-md font-semibold text-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-text-3">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
