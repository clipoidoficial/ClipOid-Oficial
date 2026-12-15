import {
  BookOpen,
  Building2,
  Home,
  Inbox,
  Megaphone,
  MessagesSquare,
  Package,
  Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { CommandPalette } from '@/components/ui/command-palette';
import { OfficeSwitch } from '@/components/office-switch';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { AGENT_PROFILES } from '@/data/agents';
import { cn } from '@/lib/utils';
import { useData } from '@/data/store';
import { useInbox } from '@/data/inbox';
import { useChatUnread } from '@/components/team-chat';
import { isPreview } from '@/lib/supabase';
import { agentHref, productHref, type Page } from './route';

interface NavItem {
  page: Page;
  label: string;
  short: string;
  icon: LucideIcon;
  count?: number;
}

export const NAV: NavItem[] = [
  { page: 'inicio', label: 'Inicio', short: 'Inicio', icon: Home },
  { page: 'aprobaciones', label: 'Aprobaciones', short: 'Bandeja', icon: Inbox },
  { page: 'chat', label: 'Chat', short: 'Chat', icon: MessagesSquare },
  { page: 'oficina', label: 'Oficina', short: 'Oficina', icon: Building2 },
  { page: 'productos', label: 'Productos', short: 'Productos', icon: Package },
  { page: 'campanas', label: 'Campañas', short: 'Campañas', icon: Megaphone },
  { page: 'ajustes', label: 'Ajustes', short: 'Ajustes', icon: Settings },
];
// Secundarias: van abajo en el menú lateral y fuera de la barra móvil
const SECONDARY: Page[] = ['guia', 'ajustes'];
const GUIDE: NavItem = { page: 'guia', label: 'Guía', short: 'Guía', icon: BookOpen };

export function Shell({ current, children }: { current: Page; children: ReactNode }) {
  const { products } = useData();
  const { items: inbox } = useInbox();
  const unread = useChatUnread();
  const counts: Partial<Record<Page, number>> = { aprobaciones: inbox.length, chat: unread };
  const active =
    current === 'producto'
      ? 'productos'
      : current === 'agente' || current === 'agentes'
        ? 'oficina'
        : current;
  const go = (hash: string) => () => {
    window.location.hash = hash;
  };
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      {/* Menú lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface px-3 py-4 lg:flex">
        <a href="#inicio" className="mb-6 flex items-center gap-2.5 px-2">
          <Logo />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">ClipOid</span>
            <span className="block text-xs text-text-3">Agentes de afiliación</span>
          </span>
        </a>
        <nav aria-label="Principal" className="space-y-0.5">
          {NAV.filter((n) => !SECONDARY.includes(n.page)).map((n) => (
            <a
              key={n.page}
              href={`#${n.page}`}
              aria-current={active === n.page ? 'page' : undefined}
              className={cn(
                'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm text-text-2 transition-colors duration-fast hover:bg-surface-2 hover:text-text',
                active === n.page &&
                  'bg-accent-soft font-medium text-accent-text hover:bg-accent-soft hover:text-accent-text',
              )}
            >
              <n.icon className="size-4" aria-hidden />
              <span className="flex-1">{n.label}</span>
              {counts[n.page] ? (
                <span className="tabular rounded-full bg-warning px-1.5 text-xs font-medium text-white">
                  {counts[n.page]}
                </span>
              ) : null}
            </a>
          ))}
        </nav>
        <nav aria-label="Secundaria" className="mt-auto space-y-0.5 border-t border-border pt-3">
          {[GUIDE, ...NAV.filter((n) => n.page === 'ajustes')].map((n) => (
            <a
              key={n.page}
              href={`#${n.page}`}
              aria-current={active === n.page ? 'page' : undefined}
              className={cn(
                'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm text-text-2 transition-colors duration-fast hover:bg-surface-2 hover:text-text',
                active === n.page &&
                  'bg-accent-soft font-medium text-accent-text hover:bg-accent-soft hover:text-accent-text',
              )}
            >
              <n.icon className="size-4" aria-hidden />
              {n.label}
            </a>
          ))}
        </nav>
        <div className="mt-3 space-y-2 px-1">
          <ThemeToggle />
          {isPreview ? <p className="text-xs text-text-3">Vista previa con datos DEMO</p> : null}
        </div>
      </aside>

      <div className="min-w-0 pb-24 lg:pb-0">
        {/* Barra superior */}
        <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 flex h-14 items-center gap-3 border-b border-border bg-canvas/85 px-4 backdrop-blur sm:px-6">
          <a href="#inicio" className="flex items-center gap-2 lg:hidden">
            <Logo />
            <span className="text-sm font-semibold">ClipOid</span>
          </a>
          <div className="ml-auto flex items-center gap-2">
            <OfficeSwitch />
            <CommandPalette
              items={[
                ...products
                  .filter((p) => p.status !== 'descartado')
                  .map((p) => ({
                    id: p.id,
                    group: 'Productos' as const,
                    label: `${p.id} · ${p.name}`,
                    onSelect: go(productHref(p.id)),
                  })),
                {
                  id: 'guia',
                  group: 'Entregas',
                  label: 'Guía: cómo funciona',
                  onSelect: go('guia'),
                },
                ...AGENT_PROFILES.map((a) => ({
                  id: a.slug,
                  group: 'Agentes' as const,
                  label: `${a.name} · ${a.role}`,
                  onSelect: go(agentHref(a.slug)),
                })),
                {
                  id: 'b',
                  group: 'Entregas',
                  label: 'Bandeja de aprobación',
                  onSelect: go('aprobaciones'),
                },
              ]}
            />
            <a
              href="#ajustes"
              className="inline-flex size-9 items-center justify-center rounded-lg text-text-2 hover:bg-surface-2 lg:hidden"
              aria-label="Ajustes"
            >
              <Settings className="size-4" aria-hidden />
            </a>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </div>

      {/* Barra inferior (móvil) */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur lg:hidden"
      >
        {NAV.filter((n) => !SECONDARY.includes(n.page)).map((n) => (
          <a
            key={n.page}
            href={`#${n.page}`}
            aria-current={active === n.page ? 'page' : undefined}
            className={cn(
              'flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-text-3',
              active === n.page && 'font-medium text-accent-text',
            )}
          >
            <n.icon className="size-5" aria-hidden />
            {n.short}
          </a>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({
  title,
  purpose,
  actions,
}: {
  title: string;
  purpose: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-2">{purpose}</p>
      </div>
      {actions}
    </div>
  );
}

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <path
        d="M9 20.5 14 11l4 7 2.5-4L24 20.5"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const notReady = (what: string) => () => toast(`${what}: disponible en la fase 3`);
