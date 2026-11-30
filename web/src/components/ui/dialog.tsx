import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-[fadeIn_200ms]" />
        <D.Content className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl border border-border bg-surface p-6 shadow-lg sm:inset-x-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2">
          <D.Title className="text-lg font-semibold tracking-tight">{title}</D.Title>
          {description ? (
            <D.Description className="mt-1 text-sm text-text-2">{description}</D.Description>
          ) : null}
          <div className="mt-5">{children}</div>
          <D.Close
            className="absolute right-4 top-4 rounded-md p-1 text-text-3 hover:bg-surface-2 hover:text-text"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
