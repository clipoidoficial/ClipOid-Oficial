import { Monitor, Send } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/app/shell';
import { ApprovalCard, PhoneFrame } from '@/components/approval-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

export function AprobacionesPage() {
  return (
    <>
      <PageHeader
        title="Aprobaciones"
        purpose="Lo que los agentes entregaron y espera tu sí o tu no. Ningún paso avanza sin una aprobación."
      />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <EmptyState
              title="Bandeja al día"
              description="No hay entregas esperando tu decisión. Cuando un agente entregue algo te llegará un aviso por Telegram y por correo."
            />
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Dónde se aprueba cada cosa</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex gap-3">
                <Send className="mt-0.5 size-4 shrink-0 text-text-3" aria-hidden />
                <span>
                  <strong>Panel o Telegram:</strong> brief, mapa del nicho, landing y creativos.
                </span>
              </p>
              <p className="flex gap-3">
                <Monitor className="mt-0.5 size-4 shrink-0 text-text-3" aria-hidden />
                <span>
                  <strong>Solo en el panel:</strong> campañas y activación de gasto, con tu sesión
                  iniciada.
                </span>
              </p>
              <p className="text-text-2">
                Si rechazas, escribes qué debe cambiar y el agente lo recibe como instrucción para
                la siguiente versión.
              </p>
            </CardContent>
          </Card>
        </div>
        <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-medium">
            Así se verá en tu móvil{' '}
            <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>
          </p>
          <PhoneFrame className="w-full max-w-[340px]">
            <ApprovalCard
              title="Creativos · Buttercream"
              subtitle="R2-01 · Agente Creativos · hace 4 min"
              version={2}
              policy={[
                { rule: 'Sin promesas de ingresos', status: 'ok' },
                { rule: 'Sin antes/después ni atributos personales', status: 'ok' },
                {
                  rule: 'Sin rostro ni logo de la productora',
                  status: 'revisar',
                  note: 'La pieza 2 muestra un logo de fondo',
                },
                { rule: 'Respetar las restricciones de tráfico del productor', status: 'ok' },
              ]}
            >
              <AdPreview />
            </ApprovalCard>
          </PhoneFrame>
        </div>
      </div>
    </>
  );
}

function AdPreview() {
  const [format, setFormat] = useState<'feed' | 'historia' | 'reel'>('feed');
  return (
    <div>
      <div
        role="tablist"
        aria-label="Formato"
        className="mb-2 inline-flex rounded-lg bg-surface-2 p-0.5 text-xs"
      >
        {(['feed', 'historia', 'reel'] as const).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={format === f}
            onClick={() => setFormat(f)}
            className={cn(
              'rounded-md px-3 py-1 capitalize text-text-2',
              format === f && 'bg-surface font-medium text-text shadow-xs',
            )}
          >
            {f}
          </button>
        ))}
      </div>
      <div
        className={cn(
          'relative overflow-hidden rounded-xl border border-border bg-surface-2',
          format === 'feed' ? 'aspect-square' : 'aspect-[9/12]',
        )}
      >
        <div
          className="absolute inset-0 bg-gradient-to-br from-accent/25 via-warning/15 to-info/20"
          aria-hidden
        />
        <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3">
          <span className="size-7 rounded-full bg-surface" aria-hidden />
          <span className="text-xs font-medium">Tu marca · Publicidad</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
          <p className="text-sm font-semibold text-white">Del horno de casa a tu primer pedido</p>
          <p className="text-xs text-white/80">
            Clase gratuita · Técnica de buttercream paso a paso
          </p>
          <span className="mt-2 inline-block rounded-md bg-white px-3 py-1 text-xs font-semibold text-black">
            Más información
          </span>
        </div>
      </div>
    </div>
  );
}
