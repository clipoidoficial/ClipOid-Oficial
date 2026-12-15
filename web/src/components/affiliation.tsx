/**
 * Estado de afiliación de un producto: insignia de color y control para los socios.
 */
import {
  BadgeCheck,
  CircleDashed,
  Clock,
  ExternalLink,
  Link2Off,
  MessageCircle,
  Send,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { isPreview, supabase } from '@/lib/supabase';

export type AffiliationStatus =
  | 'sin_afiliar'
  | 'pendiente_socio'
  | 'requiere_grupo'
  | 'solicitada'
  | 'afiliado'
  | 'rechazada'
  | 'no_requiere';

export const AFFILIATION: Record<
  AffiliationStatus,
  { label: string; help: string; cls: string; icon: typeof BadgeCheck }
> = {
  afiliado: {
    label: 'Afiliado',
    help: 'Ya tenemos enlace de afiliado',
    cls: 'bg-success-soft text-success-text border-success/40',
    icon: BadgeCheck,
  },
  no_requiere: {
    label: 'No requiere afiliación',
    help: 'La plataforma da el enlace sin afiliarse (p. ej. ClickBank)',
    cls: 'bg-success-soft/60 text-success-text border-success/30',
    icon: Link2Off,
  },
  solicitada: {
    label: 'Solicitud enviada',
    help: 'Esperando la aprobación del productor',
    cls: 'bg-accent-soft text-accent-text border-accent/40',
    icon: Send,
  },
  requiere_grupo: {
    label: 'Requiere grupo',
    help: 'El productor exige unirse a un grupo de Telegram o WhatsApp: decide un socio',
    cls: 'bg-info-soft text-info-text border-info/40',
    icon: MessageCircle,
  },
  pendiente_socio: {
    label: 'Pendiente de un socio',
    help: 'Pide formulario, grupo o aprobación: lo hace un socio',
    cls: 'bg-warning-soft text-warning-text border-warning/50',
    icon: UserRound,
  },
  rechazada: {
    label: 'Afiliación rechazada',
    help: 'El productor no aprobó la afiliación',
    cls: 'bg-danger-soft text-danger-text border-danger/40',
    icon: XCircle,
  },
  sin_afiliar: {
    label: 'Sin afiliar',
    help: 'Todavía no se ha intentado',
    cls: 'bg-surface-2 text-text-2 border-border',
    icon: CircleDashed,
  },
};

export function AffiliationBadge({
  status,
  className,
}: {
  status: AffiliationStatus | undefined;
  className?: string;
}) {
  const a = AFFILIATION[status ?? 'sin_afiliar'];
  return (
    <span
      title={a.help}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        a.cls,
        className,
      )}
    >
      <a.icon className="size-3.5" aria-hidden />
      {a.label}
    </span>
  );
}

/** Tarjeta de afiliación en la ficha del producto: los socios cambian el estado y el enlace. */
export function AffiliationControl({
  productId,
  status,
  link,
  note,
  affiliatedAt,
}: {
  productId: string;
  status: AffiliationStatus | undefined;
  link: string | null | undefined;
  note: string | null | undefined;
  affiliatedAt: string | null | undefined;
}) {
  const [st, setSt] = useState<AffiliationStatus>(status ?? 'sin_afiliar');
  const [url, setUrl] = useState(link ?? '');
  const [busy, setBusy] = useState(false);
  const dirty = st !== (status ?? 'sin_afiliar') || url !== (link ?? '');

  const save = async () => {
    if (url && !/^https?:\/\//.test(url)) return toast.error('El enlace debe empezar por https://');
    if (isPreview || !supabase) return toast.success('Vista previa: estado guardado');
    setBusy(true);
    const { error } = await supabase
      .from('products')
      .update({ affiliation_status: st, affiliate_link: url || null })
      .eq('id', productId);
    setBusy(false);
    if (error) return toast.error('No se pudo guardar', { description: error.message });
    toast.success('Afiliación actualizada');
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-text">Afiliación</p>
        <AffiliationBadge status={st} />
      </div>
      {note ? <p className="text-xs text-text-2">{note}</p> : null}
      {affiliatedAt ? (
        <p className="flex items-center gap-1 text-xs text-text-3">
          <Clock className="size-3.5" aria-hidden />
          Afiliado el {new Date(affiliatedAt).toLocaleDateString('es-CO', { dateStyle: 'medium' })}
        </p>
      ) : null}
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-accent-text hover:underline"
        >
          Enlace de afiliado <ExternalLink className="size-3" aria-hidden />
        </a>
      ) : null}
      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(AFFILIATION) as AffiliationStatus[]).map((k) => (
          <button
            key={k}
            onClick={() => setSt(k)}
            aria-pressed={st === k}
            className={cn(
              'rounded-lg border px-2 py-1.5 text-left text-xs transition-colors',
              st === k ? AFFILIATION[k].cls : 'border-border text-text-2 hover:bg-surface-2',
            )}
          >
            {AFFILIATION[k].label}
          </button>
        ))}
      </div>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="Enlace de afiliado (opcional)"
        className="h-9 w-full rounded-md border border-border bg-surface px-3 text-xs"
      />
      {dirty ? (
        <button
          onClick={() => void save()}
          disabled={busy}
          className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          Guardar
        </button>
      ) : null}
    </div>
  );
}
