import { cva } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';
import {
  EVIDENCE,
  PRODUCT_STATUS,
  WORK_STATUS,
  type EvidenceTag,
  type ProductStatus,
  type Tone,
  type WorkStatus,
} from '@/lib/labels';
import { cn } from '@/lib/utils';
import { Tooltip } from './tooltip';

export const toneClasses = cva('', {
  variants: {
    tone: {
      neutral: 'bg-neutral-soft text-neutral-text',
      info: 'bg-info-soft text-info-text',
      accent: 'bg-accent-soft text-accent-text',
      warning: 'bg-warning-soft text-warning-text',
      success: 'bg-success-soft text-success-text',
      danger: 'bg-danger-soft text-danger-text',
    },
  },
});

export function Badge({
  tone = 'neutral',
  className,
  ...p
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium',
        toneClasses({ tone }),
        className,
      )}
      {...p}
    />
  );
}

/** Estado con icono + texto: el color nunca va solo. */
export function StatusBadge({
  status,
  kind = 'work',
}: {
  status: WorkStatus | ProductStatus;
  kind?: 'work' | 'product';
}) {
  const meta =
    kind === 'work' ? WORK_STATUS[status as WorkStatus] : PRODUCT_STATUS[status as ProductStatus];
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      <Icon
        className={cn('size-3.5', meta.live && status === 'en_curso' && 'animate-spin')}
        aria-hidden
      />
      {meta.label}
    </Badge>
  );
}

/** Insignia [C]/[E]/N/D con fuente y fecha en el tooltip. */
export function EvidenceBadge({
  tag,
  source,
  date,
}: {
  tag: EvidenceTag;
  source?: string;
  date?: string;
}) {
  const meta = EVIDENCE[tag];
  const content: ReactNode = (
    <span className="block">
      <strong className="font-semibold">{meta.label}</strong> · {meta.help}
      {source ? <span className="mt-1 block opacity-80">Fuente: {source}</span> : null}
      {date ? <span className="block opacity-80">Fecha: {date}</span> : null}
    </span>
  );
  return (
    <Tooltip content={content}>
      <button
        type="button"
        className={cn(
          'inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[11px] font-semibold tabular',
          toneClasses({ tone: meta.tone }),
        )}
        aria-label={`${meta.label}${source ? `. Fuente: ${source}` : ''}${date ? `. Fecha: ${date}` : ''}`}
      >
        {meta.short}
      </button>
    </Tooltip>
  );
}
