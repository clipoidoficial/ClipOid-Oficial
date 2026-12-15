import { ArrowRight, Bot, UserRound } from 'lucide-react';
import { PageHeader } from '@/app/shell';
import { AgentAvatar } from '@/components/agent-avatar';
import type { AgentName } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { ApprovalsGuide } from './aprobaciones';
import { Estados } from './ajustes';
import { CampaignsGuide } from './campanas';

const TABS = [
  ['equipo', 'Cómo trabaja el equipo'],
  ['aprobaciones', 'Qué apruebas'],
  ['campanas', 'Campañas'],
  ['estados', 'Qué significa cada estado'],
] as const;
type Tab = (typeof TABS)[number][0];

// El flujo de la cadena: agente trabaja → un socio decide → siguiente paso
const FLOW: { agent: string; faces: AgentName[]; does: string; you: string }[] = [
  {
    agent: 'Hugo · Cazador',
    faces: ['cazador'],
    does: 'Busca productos en todas sus plataformas y calcula su economía.',
    you: 'Nada: su brief pasa directo a Iris mientras la oficina está abierta.',
  },
  {
    agent: 'Iris · Inteligencia de Ads',
    faces: ['inteligencia_ads'],
    does: 'Estudia qué anuncios funcionan en ese nicho.',
    you: 'Decides sobre su veredicto: avanzar, devolver a Hugo o descartar.',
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

export function GuiaPage({ initialTab }: { initialTab?: string }) {
  const tab: Tab = (TABS.find(([k]) => k === initialTab)?.[0] ?? 'equipo') as Tab;
  return (
    <>
      <PageHeader
        title="Guía"
        purpose="Cómo funciona ClipOid, en un solo lugar. Las demás páginas muestran solo el trabajo real."
      />
      <div
        role="tablist"
        aria-label="Secciones de la guía"
        className="mb-8 flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map(([k, l]) => (
          <a
            key={k}
            role="tab"
            href={`#guia-${k}`}
            aria-selected={tab === k}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm text-text-2 hover:text-text',
              tab === k && 'border-accent font-medium text-text',
            )}
          >
            {l}
          </a>
        ))}
      </div>
      {tab === 'equipo' ? <Flow /> : null}
      {tab === 'aprobaciones' ? <ApprovalsGuide /> : null}
      {tab === 'campanas' ? <CampaignsGuide /> : null}
      {tab === 'estados' ? <Estados /> : null}
    </>
  );
}

function Flow() {
  return (
    <section>
      <p className="text-sm text-text-2">
        Cada paso lo hace un agente y no avanza hasta que un socio lo aprueba. Los agentes trabajan
        solo cuando están listos (Oficina → ficha → Preparación).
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
  );
}
