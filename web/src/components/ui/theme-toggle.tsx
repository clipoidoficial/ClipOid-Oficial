import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type Theme = 'system' | 'light' | 'dark';

function apply(t: Theme) {
  const el = document.documentElement;
  if (t === 'system') delete el.dataset.theme;
  else el.dataset.theme = t;
  try {
    localStorage.setItem('theme', t);
  } catch {
    /* modo privado */
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('theme') as Theme | null) ?? 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => apply(theme), [theme]);
  const opts: { v: Theme; label: string; Icon: typeof Sun }[] = [
    { v: 'light', label: 'Claro', Icon: Sun },
    { v: 'system', label: 'Sistema', Icon: Monitor },
    { v: 'dark', label: 'Oscuro', Icon: Moon },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5"
    >
      {opts.map(({ v, label, Icon }) => (
        <button
          key={v}
          role="radio"
          aria-checked={theme === v}
          aria-label={label}
          title={label}
          onClick={() => setTheme(v)}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-md text-text-3 transition-colors duration-fast',
            theme === v && 'bg-surface text-text shadow-xs',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}
