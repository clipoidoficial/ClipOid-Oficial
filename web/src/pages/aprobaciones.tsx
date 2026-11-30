import { Monitor, Play, Send, UserRound } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/app/shell';
import { AgentAvatar } from '@/components/agent-avatar';
import { ApprovalCard, PhoneFrame, type PolicyItem } from '@/components/approval-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { AgentName } from '@/lib/labels';
import { cn, formatUsd } from '@/lib/utils';

interface Kind {
  id: string;
  what: string;
  agent: AgentName | null;
  who: string;
  check: string;
  where: 'Panel o Telegram' | 'Solo panel';
}

// Todo lo que pasa por tu aprobación, en el orden en que llega
const KINDS: Kind[] = [
  {
    id: 'informe',
    what: 'Informe de ronda',
    agent: 'cazador',
    who: 'Hugo',
    check: 'Qué se revisó, qué se descartó y si la recomendación tiene sentido.',
    where: 'Panel o Telegram',
  },
  {
    id: 'brief',
    what: 'Brief de producto',
    agent: 'cazador',
    who: 'Hugo',
    check:
      'Que el producto pasa la puerta: números y datos comprobados. Aprobarlo arranca la cadena.',
    where: 'Panel o Telegram',
  },
  {
    id: 'mapa',
    what: 'Mapa del nicho',
    agent: 'inteligencia_ads',
    who: 'Iris',
    check: 'Los ángulos y ganchos propuestos y la competencia encontrada.',
    where: 'Panel o Telegram',
  },
  {
    id: 'landing',
    what: 'Landing',
    agent: 'landing',
    who: 'Lola',
    check: 'Cómo se ve en móvil, que no prometa ingresos y respete al productor.',
    where: 'Panel o Telegram',
  },
  {
    id: 'creativos',
    what: 'Creativos',
    agent: 'creativos',
    who: 'Coco',
    check: 'Cada anuncio en su formato y su semáforo de políticas.',
    where: 'Panel o Telegram',
  },
  {
    id: 'campana',
    what: 'Especificación de campaña',
    agent: 'pauta_meta',
    who: 'Max',
    check: 'Presupuesto, conjuntos y anuncios. Se crea en Meta en pausa.',
    where: 'Solo panel',
  },
  {
    id: 'reporte',
    what: 'Propuesta de pausar o escalar',
    agent: 'pauta_meta',
    who: 'Max',
    check: 'Los números del día frente a las reglas de parada.',
    where: 'Solo panel',
  },
  {
    id: 'activar',
    what: 'Activar el gasto',
    agent: null,
    who: 'Tú',
    check: 'No es una entrega: es el botón que empieza a gastar. Muestra el presupuesto antes.',
    where: 'Solo panel',
  },
];

const EXAMPLES = ['brief', 'mapa', 'landing', 'creativos', 'campana'] as const;
type Example = (typeof EXAMPLES)[number];

export function AprobacionesPage() {
  const [ex, setEx] = useState<Example>('brief');
  return (
    <>
      <PageHeader
        title="Aprobaciones"
        purpose="Todo lo que los agentes entregan pasa por aquí. Nada avanza sin tu sí, y si dices no, el agente recibe tu comentario."
      />
      <Card className="mb-8">
        <EmptyState
          title="Bandeja al día"
          description="No hay entregas esperando tu decisión. Te avisaremos por Telegram y por correo cuando llegue la próxima."
        />
      </Card>

      <h2 className="text-lg font-semibold tracking-tight">Qué tendrás que aprobar</h2>
      <p className="mb-4 mt-1 text-sm text-text-2">
        Siete tipos de entrega y una acción, en el orden en que llegan.
      </p>
      <Card className="mb-10 overflow-hidden">
        <ul className="divide-y divide-border">
          {KINDS.map((k, i) => (
            <li
              key={k.id}
              className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-5 py-4 sm:grid-cols-[auto_1fr_auto]"
            >
              <div className="flex items-center gap-3">
                <span className="tabular w-4 text-sm text-text-3">{i + 1}</span>
                {k.agent ? (
                  <AgentAvatar agent={k.agent} size={40} />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-fg">
                    <UserRound className="size-5" aria-hidden />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="font-medium">
                  {k.what} <span className="font-normal text-text-3">· {k.who}</span>
                </p>
                <p className="text-sm text-text-2">{k.check}</p>
              </div>
              <Badge
                tone={k.where === 'Solo panel' ? 'warning' : 'neutral'}
                className="col-start-2 justify-self-start sm:col-start-3 sm:justify-self-end"
              >
                {k.where === 'Solo panel' ? (
                  <Monitor className="size-3.5" aria-hidden />
                ) : (
                  <Send className="size-3.5" aria-hidden />
                )}
                {k.where}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Así se ve en tu móvil</h2>
          <p className="mb-4 mt-1 text-sm text-text-2">
            Elige un tipo para ver el ejemplo. Prueba aprobar y rechazar.
          </p>
          <div role="tablist" aria-label="Ejemplo" className="flex flex-wrap gap-2">
            {EXAMPLES.map((e) => {
              const k = KINDS.find((x) => x.id === e);
              return (
                <button
                  key={e}
                  role="tab"
                  aria-selected={ex === e}
                  onClick={() => setEx(e)}
                  className={cn(
                    'flex items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1 pr-3 text-sm text-text-2 hover:bg-surface-2',
                    ex === e &&
                      'border-accent bg-accent-soft font-medium text-accent-text hover:bg-accent-soft',
                  )}
                >
                  {k?.agent ? <AgentAvatar agent={k.agent} size={24} /> : null}
                  {k?.what}
                </button>
              );
            })}
          </div>
          <Card className="mt-6">
            <CardHeader>
              <div>
                <CardTitle>Qué mirar</CardTitle>
                <CardDescription>{KINDS.find((k) => k.id === ex)?.check}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="text-sm text-text-2">
              {ex === 'campana'
                ? 'Las campañas solo se aprueban en el panel, con tu sesión iniciada. Después, la activación del gasto es un segundo paso con su propio botón.'
                : 'Se puede aprobar desde el panel o desde el botón del aviso de Telegram. Si rechazas, escribe qué debe cambiar: el agente lo recibe como instrucción.'}
            </CardContent>
          </Card>
        </div>
        <PhoneFrame className="w-full max-w-[340px]">
          <ExampleCard key={ex} ex={ex} />
        </PhoneFrame>
      </div>
    </>
  );
}

const ok = (rule: string): PolicyItem => ({ rule, status: 'ok' });

function ExampleCard({ ex }: { ex: Example }) {
  const agentOf: Record<Example, AgentName> = {
    brief: 'cazador',
    mapa: 'inteligencia_ads',
    landing: 'landing',
    creativos: 'creativos',
    campana: 'pauta_meta',
  };
  const av = <AgentAvatar agent={agentOf[ex]} size={24} />;
  switch (ex) {
    case 'brief':
      return (
        <ApprovalCard
          avatar={av}
          title="Brief · Buttercream"
          subtitle="R2-01 · Hugo · hace 2 min"
          version={1}
          checklistTitle="Puerta del producto"
          policy={[
            ok('CPA objetivo 63,01 US$ ≥ realista 50,00 US$'),
            ok('Precio y comisión comprobados'),
            {
              rule: 'Reembolso comprobado',
              status: 'revisar',
              note: 'Ejemplo: aún falta en el caso real',
            },
            ok('Meta e Instagram permitidos'),
          ]}
        >
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Precio', formatUsd(197)],
              ['Ganas', formatUsd(105.9)],
              ['Puedes pagar', formatUsd(63.01)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-surface-2 p-2">
                <p className="text-[11px] text-text-3">{l}</p>
                <p className="tabular text-sm font-semibold">{v}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-text-2">
            Mujeres de 25 a 50 años que hacen tortas en casa y quieren venderlas. Se vende con
            lanzamiento mensual.
          </p>
        </ApprovalCard>
      );
    case 'mapa':
      return (
        <ApprovalCard
          avatar={av}
          title="Mapa del nicho · Repostería"
          subtitle="R2-01 · Iris · hace 10 min"
          version={1}
          checklistTitle="Calidad del análisis"
          policy={[
            ok('14 anuncios de competidores analizados'),
            ok('Fuentes con fecha'),
            ok('Sin datos inventados'),
          ]}
        >
          <ol className="space-y-2 text-sm">
            {[
              'Del horno de casa a tu primer pedido',
              'La técnica que separa una torta casera de una profesional',
              'Cuánto cobrar por una torta (sin promesas de ingresos)',
            ].map((a, i) => (
              <li key={a} className="flex gap-2 rounded-lg bg-surface-2 p-2.5">
                <span className="tabular font-semibold text-accent-text">{i + 1}</span>
                {a}
              </li>
            ))}
          </ol>
        </ApprovalCard>
      );
    case 'landing':
      return (
        <ApprovalCard
          avatar={av}
          title="Landing · Clase gratuita"
          subtitle="R2-01 · Lola · hace 1 h"
          version={2}
          policy={[
            ok('Sin promesas de ingresos'),
            ok('Respeta las restricciones del productor'),
            ok('Aviso legal y privacidad'),
          ]}
        >
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="bg-gradient-to-br from-accent/20 to-info/20 p-4">
              <p className="text-xs font-medium text-accent-text">Clase gratuita · en vivo</p>
              <p className="mt-1 text-base font-semibold leading-snug">
                Aprende el buttercream que piden las pastelerías
              </p>
            </div>
            <div className="space-y-2 p-4">
              <div className="h-8 rounded-md border border-border bg-surface-2 px-2 text-xs leading-8 text-text-3">
                Tu correo
              </div>
              <div className="h-8 rounded-md bg-accent text-center text-xs font-semibold leading-8 text-accent-fg">
                Quiero mi lugar
              </div>
            </div>
          </div>
        </ApprovalCard>
      );
    case 'creativos':
      return (
        <ApprovalCard
          avatar={av}
          title="Creativos · Buttercream"
          subtitle="R2-01 · Coco · hace 4 min"
          version={2}
          policy={[
            ok('Sin promesas de ingresos'),
            ok('Sin antes/después'),
            {
              rule: 'Sin rostro ni logo de la productora',
              status: 'revisar',
              note: 'La pieza 2 muestra un logo de fondo',
            },
          ]}
        >
          <div className="relative aspect-square overflow-hidden rounded-xl border border-border">
            <div
              className="absolute inset-0 bg-gradient-to-br from-accent/25 via-warning/15 to-info/20"
              aria-hidden
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
              <p className="text-sm font-semibold text-white">
                Del horno de casa a tu primer pedido
              </p>
              <span className="mt-2 inline-block rounded-md bg-white px-3 py-1 text-xs font-semibold text-black">
                Más información
              </span>
            </div>
          </div>
        </ApprovalCard>
      );
    case 'campana':
      return (
        <ApprovalCard
          avatar={av}
          title="Campaña · micro-test"
          subtitle="R2-01 · Max · hace 20 min"
          version={1}
          checklistTitle="Reglas del micro-test"
          policy={[
            ok('Se crea en pausa'),
            ok('Cada conjunto ≤ 1,5 × break-even (135,02 US$)'),
            ok('3 creatividades por conjunto'),
          ]}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg bg-surface-2 p-3">
              <span className="text-sm text-text-2">Presupuesto total</span>
              <span className="tabular text-lg font-semibold">{formatUsd(270)}</span>
            </div>
            {[
              ['Conjunto A · mujeres 25–50', 135],
              ['Conjunto B · intereses repostería', 135],
            ].map(([n, v]) => (
              <div
                key={n}
                className="flex items-center justify-between rounded-lg border border-border p-3 text-sm"
              >
                <span>{n}</span>
                <span className="tabular">{formatUsd(v as number)}</span>
              </div>
            ))}
            <p className="flex items-center gap-1.5 text-xs text-text-3">
              <Play className="size-3.5" aria-hidden />
              Activar el gasto es un paso aparte, solo en el panel.
            </p>
          </div>
        </ApprovalCard>
      );
  }
}
