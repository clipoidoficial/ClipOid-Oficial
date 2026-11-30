import { AlertOctagon, Pause, Play, Rocket } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { Funnel } from '@/components/charts/funnel';
import { MetricChart } from '@/components/charts/metric-chart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { formatPct, formatUsd } from '@/lib/utils';

const DAYS = Array.from({ length: 10 }, (_, i) => `${i + 1} dic`);
const SPEND = [12, 14, 13, 15, 14, 16, 15, 14, 15, 16];
const CTR = [0.011, 0.0098, 0.0094, 0.0089, 0.0085, 0.0082, 0.0079, 0.0077, 0.0076, 0.0074];
const CUM = SPEND.reduce<number[]>((a, v) => [...a, (a.at(-1) ?? 0) + v], []);
const BE = 90.01;
const Ejemplo = () => <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>;

export function CampanasPage() {
  return (
    <>
      <PageHeader
        title="Campañas"
        purpose="Cuánto se gasta, qué resultados da y cuándo hay que parar. El gasto solo se activa aquí, con confirmación."
      />
      <Card className="mb-10">
        <EmptyState
          title="Aún no hay campañas"
          description="La primera aparecerá cuando apruebes la especificación del agente Pauta Meta para un producto."
        />
      </Card>

      <h2 className="text-lg font-semibold tracking-tight">Así funcionará</h2>
      <p className="mb-4 mt-1 text-sm text-text-2">
        Ejemplo con datos ficticios, para que veas cada pieza.
      </p>
      <div className="space-y-4">
        <Activation />
        <div
          role="alert"
          className="flex flex-wrap items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-4 text-danger-text"
        >
          <AlertOctagon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              Regla de parada cumplida · conjunto A <Ejemplo />
            </p>
            <p>
              Gasto de {formatUsd(CUM.at(-1) ?? 0)} sin ventas (≥ 1,5 × break-even) y CTR{' '}
              {formatPct(CTR.at(-1) ?? 0, 2)}, por debajo del 0,80%. El agente recomienda pausar.
            </p>
          </div>
          <Button variant="danger" size="sm">
            <Pause aria-hidden />
            Pausar ya
          </Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  Gasto acumulado <Ejemplo />
                </CardTitle>
                <CardDescription>Las líneas marcan cuándo parar si no hay ventas</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <MetricChart
                label="Gasto acumulado"
                data={DAYS.map((d, i) => ({ day: d, value: CUM[i] ?? null }))}
                format={(v) => `${Math.round(v)}`}
                refs={[
                  { y: BE, label: '1 × break-even' },
                  { y: 1.5 * BE, label: '1,5 × break-even', tone: 'danger' },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  CTR diario <Ejemplo />
                </CardTitle>
                <CardDescription>Por debajo de 0,80% el anuncio no engancha</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <MetricChart
                label="CTR diario"
                data={DAYS.map((d, i) => ({ day: d, value: CTR[i] ?? null }))}
                format={(v) => formatPct(v, 1)}
                refs={[{ y: 0.008, label: 'Umbral 0,80%', tone: 'danger' }]}
              />
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Embudo <Ejemplo />
              </CardTitle>
              <CardDescription>
                De cuántas personas vieron el anuncio a cuántas compraron
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Funnel
              stages={[
                { label: 'Impresiones', value: 18650 },
                { label: 'Clics', value: 162 },
                { label: 'Registros', value: 41 },
                { label: 'Ventas', value: 0 },
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Activation() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'borrador' | 'pausa' | 'activa'>('borrador');
  const steps = [
    ['borrador', 'Borrador aprobado'],
    ['pausa', 'Creada en Meta, en pausa'],
    ['activa', 'Activa, gastando'],
  ] as const;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Encender el gasto <Ejemplo />
          </CardTitle>
          <CardDescription>Tres pasos, cada uno con un botón. Pruébalo.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="flex flex-wrap gap-2 text-sm">
          {steps.map(([k, l], i) => (
            <li key={k} className="flex items-center gap-2">
              <Badge tone={state === k ? (k === 'activa' ? 'success' : 'accent') : 'neutral'}>
                {i + 1}. {l}
              </Badge>
            </li>
          ))}
        </ol>
        {state === 'borrador' ? (
          <Button
            variant="secondary"
            onClick={() => {
              setState('pausa');
              toast.success('Campaña creada en Meta, en pausa');
            }}
          >
            <Rocket aria-hidden />
            Crear en Meta (en pausa)
          </Button>
        ) : null}
        {state === 'pausa' ? (
          <Button onClick={() => setOpen(true)}>
            <Play aria-hidden />
            Activar
          </Button>
        ) : null}
        {state === 'activa' ? (
          <Button
            variant="danger"
            onClick={() => {
              setState('pausa');
              toast('Campaña pausada');
            }}
          >
            <Pause aria-hidden />
            Pausar ya
          </Button>
        ) : null}
      </CardContent>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="¿Activar el gasto?"
        description="Esta acción empieza a gastar dinero real en Meta."
      >
        <dl className="space-y-2 rounded-lg bg-surface-2 p-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-text-2">Producto</dt>
            <dd className="font-medium">R2-01 · Buttercream</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-2">Presupuesto aprobado</dt>
            <dd className="tabular text-lg font-semibold">{formatUsd(270)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-text-2">Máximo por conjunto</dt>
            <dd className="tabular">{formatUsd(135)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-2">Aprobaciones</dt>
            <dd>1 de 1</dd>
          </div>
        </dl>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            size="lg"
            onClick={() => {
              setOpen(false);
              setState('activa');
              toast.success('Campaña activa');
            }}
          >
            Activar {formatUsd(270)}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
