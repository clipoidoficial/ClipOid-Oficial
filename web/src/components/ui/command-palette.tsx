import { Command } from 'cmdk';
import { Bot, Box, FileCheck2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog } from './dialog';

export interface CommandItem {
  id: string;
  label: string;
  group: 'Productos' | 'Agentes' | 'Entregas';
  hint?: string;
  onSelect: () => void;
}

const ICONS = { Productos: Box, Agentes: Bot, Entregas: FileCheck2 };

/** Paleta de comandos: Ctrl/⌘ + K. */
export function CommandPalette({ items }: { items: CommandItem[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const groups = (['Productos', 'Agentes', 'Entregas'] as const).map(
    (g) => [g, items.filter((i) => i.group === g)] as const,
  );
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-text-3 shadow-xs hover:text-text-2"
      >
        <Search className="size-4" aria-hidden /> Buscar
        <kbd className="ml-4 hidden rounded border border-border bg-surface-2 px-1.5 text-[11px] font-medium sm:inline">
          Ctrl K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="Ir a…">
        <Command label="Paleta de comandos" className="-mx-2">
          <Command.Input
            autoFocus
            placeholder="Producto, agente o entrega"
            className="mb-2 h-10 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none placeholder:text-text-3 focus:border-accent"
          />
          <Command.List className="max-h-72 overflow-y-auto">
            <Command.Empty className="px-3 py-6 text-center text-sm text-text-3">
              Sin resultados
            </Command.Empty>
            {groups.map(([g, list]) =>
              list.length ? (
                <Command.Group
                  key={g}
                  heading={g}
                  className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-text-3"
                >
                  {list.map((i) => {
                    const Icon = ICONS[g];
                    return (
                      <Command.Item
                        key={i.id}
                        value={`${i.label} ${i.hint ?? ''}`}
                        onSelect={() => {
                          i.onSelect();
                          setOpen(false);
                        }}
                        className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent-soft data-[selected=true]:text-accent-text"
                      >
                        <Icon className="size-4 text-text-3" aria-hidden />
                        <span className="flex-1">{i.label}</span>
                        {i.hint ? <span className="text-xs text-text-3">{i.hint}</span> : null}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ) : null,
            )}
          </Command.List>
        </Command>
      </Dialog>
    </>
  );
}
