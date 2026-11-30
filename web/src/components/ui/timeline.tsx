import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface Step {
  id: string;
  message: string;
  at: string;
  done: boolean;
}

/** Línea de tiempo en vivo de una ejecución de agente. */
export function LiveTimeline({ steps }: { steps: Step[] }) {
  const reduce = useReducedMotion();
  return (
    <ol className="relative space-y-4 pl-6" aria-live="polite">
      <span className="absolute bottom-2 left-[7px] top-2 w-px bg-border" aria-hidden />
      <AnimatePresence initial={false}>
        {steps.map((s, i) => {
          const current = !s.done && i === steps.length - 1;
          return (
            <motion.li
              key={s.id}
              initial={reduce ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
              className="relative"
            >
              <span
                className={cn(
                  'absolute -left-6 top-1 size-3.5 rounded-full border-2 border-surface',
                  s.done ? 'bg-success' : 'bg-accent',
                  current && 'animate-pulse-ring',
                )}
                aria-hidden
              />
              <p className={cn('text-sm', current ? 'font-medium text-text' : 'text-text-2')}>
                {s.message}
              </p>
              <p className="tabular text-xs text-text-3">
                {s.at}
                {current ? ' · en curso' : ''}
              </p>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}
