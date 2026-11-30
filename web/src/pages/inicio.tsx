import { ArrowRight, Box, CircleDollarSign, Hourglass, Target, UserRound, Bot } from 'lucide-react';
import { PageHeader } from '@/app/shell';
import { AgentAvatar } from '@/components/agent-avatar';
import type { AgentName } from '@/lib/labels';
import { productHref } from '@/app/route';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Kpi } from '@/components/ui/kpi';
import { useData } from '@/data/store';
import { formatUsd } from '@/lib/utils';

// El flujo real de la cadena: agente trabaja → un socio decide → siguiente paso
const FLOW: { agent: string; faces: AgentName[]; does: string; you: string }[] = [
  {
    agent: 'Hugo · Cazador',
    faces: ['cazador'],
    does: 'Busca productos en Hotmart y Whop y calcula su economía.',
    you: 'Apruebas el brief si el producto pasa la puerta.',
  },
  {
    agent: 'Iris · Inteligencia de Ads',
    faces: ['inteligencia_ads'],
    does: 'Estudia qué anuncios funcionan en ese nicho.',
    you: 'Apruebas el mapa del nicho.',
  },
  {
    agent: 'Lola y Coco · Landing y Creativos',
    faces: ['landing', 'creativos'],
    does: 'Preparan, a la vez, la página y los anuncios.',
    you: 'Apruebas cada pieza (también desde Telegram).',
  },
  {
    agent: 'Max · Pauta Meta',
    faces: ['pauta_meta'],
    does: 'Arma la campaña completa, siempre en pausa.',
    you: 'Apruebas y activas el gasto. Solo tú puedes.',
  },
  {
    agent: 'Max y tú · Resultados',
    faces: ['pauta_meta'],
    does: 'El sistema mide cada día y propone pausar o escalar.',
    you: 'Decides con los números delante.',
  },
];

export function InicioPage() {
  const { products, decisions } = useData();
  const ACTIVE = products.filter((p) => p.status !== 'descartado');
  const investigating = products.filter((p) => p.status === 'en_investigacion').length;
  const pending = products.filter((p) => p.status === 'pendiente_informacion').length;
  const best = ACTIVE.find((p) => p.priority === 'alta');
  return (
    <>
      <PageHeader
        title="Inicio"
        purpose="Qué está pasando y qué necesita tu decisión. Si solo tienes un minuto, mira esta página."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          label="Productos activos"
          value={String(ACTIVE.length)}
          hint={`${investigating} en investigación · ${pending} pendientes de datos`}
          icon={<Box />}
        />
        <Kpi label="Esperan tu decisión" value="0" hint="Bandeja al día" icon={<Hourglass />} />
        <Kpi
          label="Gasto activo"
          value={formatUsd(0)}
          hint="Sin campañas activas"
          icon={<CircleDollarSign />}
        />
        <Kpi
          label="Mejor CPA vs objetivo"
          value="—"
          hint="Aparece con la primera venta"
          icon={<Target />}
        />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <div>
            <CardTitle>Necesita tu atención</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {best ? (
            <a
              href={productHref(best.id)}
              className="group flex flex-col gap-3 rounded-lg sm:flex-row sm:items-center border border-warning/50 bg-warning-soft p-4 hover:border-warning"
            >
              <Hourglass className="size-5 text-warning-text" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-text">
                  Afiliarse a {best.id} · {best.name}
                </p>
                <p className="text-sm text-text-2">
                  Es el único candidato con margen. Sin la afiliación faltan reembolso, garantía y
                  forma de pago, y no puede pasar la puerta.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-accent-text">
                Ver producto{' '}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </a>
          ) : null}
        </CardContent>
      </Card>

      <section className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight">Cómo funciona</h2>
        <p className="mt-1 text-sm text-text-2">
          Cada paso lo hace un agente y no avanza hasta que un socio lo aprueba.
        </p>
        <ol className="mt-5 grid gap-3 md:grid-cols-5">
          {FLOW.map((s, i) => (
            <li
              key={s.agent}
              className="relative flex flex-col rounded-xl border border-border bg-surface p-4"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="tabular flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg">
                  {i + 1}
                </span>
                <span className="flex -space-x-2">
                  {s.faces.map((f) => (
                    <AgentAvatar key={f} agent={f} size={36} ring />
                  ))}
                </span>
              </div>
              <p className="font-semibold">{s.agent}</p>
              <p className="mt-2 flex gap-2 text-sm text-text-2">
                <Bot className="mt-0.5 size-4 shrink-0 text-text-3" aria-label="Agente" />
                {s.does}
              </p>
              <p className="mt-2 flex gap-2 border-t border-border pt-2 text-sm font-medium text-text">
                <UserRound className="mt-0.5 size-4 shrink-0 text-accent-text" aria-label="Tú" />
                {s.you}
              </p>
              {i < FLOW.length - 1 ? (
                <ArrowRight
                  className="absolute -right-3 top-1/2 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-canvas text-text-3 md:block"
                  aria-hidden
                />
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Productos activos</CardTitle>
            <a href="#productos" className="text-sm text-accent-text hover:underline">
              Ver todos
            </a>
          </CardHeader>
          <CardContent className="p-0 pt-3">
            <ul className="divide-y divide-border">
              {ACTIVE.map((p) => (
                <li key={p.id}>
                  <a
                    href={productHref(p.id)}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"
                  >
                    <span className="tabular w-12 text-xs text-text-3">{p.id}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                    <StatusBadge status={p.status} kind="product" />
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Últimas decisiones</CardTitle>
            <Badge>Registro histórico</Badge>
          </CardHeader>
          <CardContent className="p-0 pt-3">
            <ul className="divide-y divide-border">
              {[...decisions].reverse().map((d) => (
                <li key={d.decided_on + d.decision} className="px-5 py-3">
                  <p className="text-sm">{d.decision}</p>
                  <p className="tabular mt-0.5 text-xs text-text-3">
                    {d.decided_on} · {d.who_label} · {d.reason}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
