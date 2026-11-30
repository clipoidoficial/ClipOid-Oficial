import { AlertTriangle, Check, CheckCircle2, MessageSquareText, X, XCircle } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

export interface PolicyItem {
  rule: string;
  status: 'ok' | 'revisar' | 'falla';
  note?: string;
}

const POLICY = {
  ok: { Icon: CheckCircle2, cls: 'text-success-text', label: 'Cumple' },
  revisar: { Icon: AlertTriangle, cls: 'text-warning-text', label: 'Revisar' },
  falla: { Icon: XCircle, cls: 'text-danger-text', label: 'No cumple' },
} as const;

/** Tarjeta de aprobación pensada primero para móvil: decidir con el pulgar en segundos. */
export function ApprovalCard({
  title,
  subtitle,
  version,
  policy,
  checklistTitle = 'Políticas de Meta',
  avatar,
  children,
}: {
  title: string;
  subtitle: string;
  version: number;
  policy: PolicyItem[];
  checklistTitle?: string;
  avatar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState<null | 'aprobada' | 'rechazada'>(null);
  const issues = policy.filter((p) => p.status !== 'ok').length;

  if (done) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        {done === 'aprobada' ? (
          <CheckCircle2 className="size-12 text-success-text" aria-hidden />
        ) : (
          <XCircle className="size-12 text-danger-text" aria-hidden />
        )}
        <p className="text-lg font-semibold">
          {done === 'aprobada' ? 'Aprobada' : 'Rechazada con comentario'}
        </p>
        <p className="text-sm text-text-3">
          {done === 'aprobada'
            ? 'Se desbloquea el siguiente paso de la cadena.'
            : 'El agente recibirá tu comentario como instrucción.'}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setDone(null);
            setRejecting(false);
            setComment('');
          }}
        >
          Deshacer (demo)
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <div className="flex items-center gap-2">
            {avatar}
            <Badge tone="warning">Espera tu decisión</Badge>
            <span className="text-xs text-text-3">v{version}</span>
          </div>
          <h3 className="mt-2 text-lg font-semibold leading-snug">{title}</h3>
          <p className="text-sm text-text-3">{subtitle}</p>
        </div>
        {children}
        <section aria-label={checklistTitle}>
          <h4 className="mb-2 flex items-center justify-between text-sm font-medium">
            {checklistTitle}
            <span className={cn('text-xs', issues ? 'text-warning-text' : 'text-success-text')}>
              {issues ? `${issues} por revisar` : 'Todo en orden'}
            </span>
          </h4>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {policy.map((p) => {
              const m = POLICY[p.status];
              return (
                <li key={p.rule} className="flex items-start gap-2.5 px-3 py-2.5">
                  <m.Icon className={cn('mt-0.5 size-4 shrink-0', m.cls)} aria-label={m.label} />
                  <span className="text-sm">
                    {p.rule}
                    {p.note ? <span className="block text-xs text-text-3">{p.note}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        {rejecting ? (
          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
              <MessageSquareText className="size-4" aria-hidden />
              ¿Qué debe cambiar el agente?
            </span>
            <textarea
              autoFocus
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Ej.: el gancho promete resultados; cámbialo por la transformación del oficio"
              className="w-full rounded-lg border border-border bg-surface-2 p-3 text-sm outline-none placeholder:text-text-3 focus:border-accent"
            />
          </label>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-border bg-surface p-4">
        {rejecting ? (
          <>
            <Button variant="secondary" size="thumb" onClick={() => setRejecting(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="thumb"
              disabled={comment.trim().length < 5}
              onClick={() => {
                setDone('rechazada');
                toast('Entrega rechazada', { description: 'El comentario vuelve al agente.' });
              }}
            >
              <X aria-hidden />
              Enviar
            </Button>
          </>
        ) : (
          <>
            <Button variant="reject" size="thumb" onClick={() => setRejecting(true)}>
              <X aria-hidden />
              Rechazar
            </Button>
            <Button
              variant="approve"
              size="thumb"
              onClick={() => {
                setDone('aprobada');
                toast.success('Entrega aprobada', {
                  description: 'Se desbloquea el siguiente paso.',
                });
              }}
            >
              <Check aria-hidden />
              Aprobar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Marco de teléfono para previsualizar en móvil. */
export function PhoneFrame({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto w-[340px] rounded-[44px] border border-border bg-surface-3 p-2.5 shadow-lg',
        className,
      )}
    >
      <div className="relative h-[640px] overflow-hidden rounded-[36px] bg-surface">
        <div
          className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-text/90"
          aria-hidden
        />
        <div className="h-full pt-9">{children}</div>
      </div>
    </div>
  );
}
