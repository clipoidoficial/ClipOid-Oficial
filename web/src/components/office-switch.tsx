import { Power } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Tooltip } from '@/components/ui/tooltip';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

/** Estado de la oficina: abierta = los agentes trabajan solos en cada turno. */
interface Office {
  open: boolean;
  paused_reason: string | null;
  changed_at: string | null;
  changed_by_name: string | null;
  last_seen_at: string | null;
  last_turn_at: string | null;
  turn_running: boolean;
}

const CLOSED: Office = {
  open: false,
  paused_reason: null,
  changed_at: null,
  changed_by_name: null,
  last_seen_at: null,
  last_turn_at: null,
  turn_running: false,
};

// Sin noticias del despachador en este tiempo: el PC está apagado o la app cerrada
const STALE_MIN = 40;

const ago = (iso: string | null) => {
  if (!iso) return 'nunca';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
};

type Tone = 'off' | 'on' | 'busy' | 'warn';
function describe(o: Office): { tone: Tone; label: string; short: string; detail: string } {
  if (!o.open)
    return {
      tone: 'off',
      label: 'Oficina cerrada',
      short: 'Cerrada',
      detail: 'Los agentes no trabajan. Ábrela cuando estés con Chrome abierto.',
    };
  if (o.paused_reason === 'sin_chrome')
    return {
      tone: 'warn',
      label: 'En pausa: abre Chrome',
      short: 'Sin Chrome',
      detail: `El último turno no encontró Chrome (perfil «ClipOid Agentes»). Retoman solos al abrirlo. Último aviso ${ago(o.last_seen_at)}.`,
    };
  const stale =
    !o.last_seen_at || Date.now() - new Date(o.last_seen_at).getTime() > STALE_MIN * 60_000;
  if (stale)
    return {
      tone: 'warn',
      label: 'Abierta · sin turnos',
      short: 'Sin turnos',
      detail: `El despachador no pasa ${ago(o.last_seen_at)}: ¿el PC está apagado o la app de Claude cerrada?`,
    };
  if (o.turn_running)
    return {
      tone: 'busy',
      label: 'Trabajando',
      short: 'Trabajando',
      detail: `Hay un turno en curso. Lo empezó ${ago(o.last_turn_at)}.`,
    };
  return {
    tone: 'on',
    label: 'Oficina abierta',
    short: 'Abierta',
    detail: `Los agentes trabajan solos. Último turno ${ago(o.last_turn_at)}.`,
  };
}

export function useOffice() {
  const [office, setOffice] = useState<Office>(CLOSED);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase.rpc('office_status');
    if (data) setOffice({ ...CLOSED, ...(data as Partial<Office>) });
  }, []);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`office-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'settings', filter: 'key=eq.office' },
        () => void load(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_runs' },
        () => void load(),
      )
      .subscribe();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => {
      window.clearInterval(timer);
      void client.removeChannel(ch);
    };
  }, [load]);

  const setOpen = async (open: boolean) => {
    if (isPreview || !supabase) {
      setOffice((o) => ({
        ...o,
        open,
        paused_reason: null,
        last_seen_at: new Date().toISOString(),
        last_turn_at: new Date().toISOString(),
      }));
      return null;
    }
    const { data, error } = await supabase.rpc('set_office_open', { p_open: open });
    if (error) return error.message;
    setOffice({ ...CLOSED, ...(data as Partial<Office>) });
    return null;
  };
  return { office, setOpen };
}

export function OfficeSwitch() {
  const { office, setOpen } = useOffice();
  const [busy, setBusy] = useState(false);
  const d = describe(office);
  const toggle = async () => {
    setBusy(true);
    const err = await setOpen(!office.open);
    setBusy(false);
    if (err) return toast.error('No se pudo cambiar la oficina', { description: err });
    toast.success(office.open ? 'Oficina cerrada' : 'Oficina abierta', {
      description: office.open
        ? 'Los agentes terminan lo que tienen entre manos y paran.'
        : 'En el próximo turno (cada 15 min) se ponen a trabajar solos.',
    });
  };
  return (
    <Tooltip
      side="bottom"
      content={
        <span className="block space-y-1">
          <span className="block">{d.detail}</span>
          {office.changed_by_name ? (
            <span className="block opacity-75">
              {office.open ? 'Abierta' : 'Cerrada'} por {office.changed_by_name}{' '}
              {ago(office.changed_at)}.
            </span>
          ) : null}
          <span className="block opacity-75">
            Clic para {office.open ? 'cerrarla' : 'abrirla'}.
          </span>
        </span>
      }
    >
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={office.open}
        aria-label={`${d.label}. ${office.open ? 'Cerrar' : 'Abrir'} la oficina`}
        className={cn(
          'inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors duration-fast disabled:opacity-60',
          d.tone === 'off' && 'border-border bg-surface text-text-2 hover:bg-surface-2',
          d.tone === 'on' && 'border-success/40 bg-success-soft text-success-text',
          d.tone === 'busy' && 'border-success/40 bg-success-soft text-success-text',
          d.tone === 'warn' && 'border-warning/40 bg-warning-soft text-warning-text',
        )}
      >
        <span className="relative flex size-2.5" aria-hidden>
          {d.tone === 'busy' ? (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
          ) : null}
          <span
            className={cn(
              'relative inline-flex size-2.5 rounded-full',
              d.tone === 'off' && 'bg-text-3',
              (d.tone === 'on' || d.tone === 'busy') && 'bg-success',
              d.tone === 'warn' && 'bg-warning',
            )}
          />
        </span>
        <span className="hidden sm:inline">{d.label}</span>
        <span className="sm:hidden">{d.short}</span>
        <Power className="size-3.5 opacity-70" aria-hidden />
      </button>
    </Tooltip>
  );
}
