import { Check, Pencil, Radio, UserCheck } from 'lucide-react';
import { PageHeader } from '@/app/shell';
import { agentHref } from '@/app/route';
import { AgentAvatar } from '@/components/agent-avatar';
import { PipelineFlow } from '@/components/pipeline-flow';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AGENT_PROFILES } from '@/data/agents';

const Ejemplo = () => <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>;

const CHANGE_FLOW = [
  {
    icon: Pencil,
    title: 'Editas',
    detail: 'Cambias un bloque del manual desde la ficha del agente.',
  },
  {
    icon: UserCheck,
    title: 'Tu socio revisa',
    detail: 'Le llega el cambio y lo aprueba o comenta.',
  },
  {
    icon: Check,
    title: 'Se publica',
    detail: 'El sistema comprueba que las reglas críticas siguen ahí.',
  },
  {
    icon: Radio,
    title: 'El agente lo usa',
    detail: 'Desde su siguiente ejecución, con historial de quién cambió qué.',
  },
];

export function AgentesPage() {
  return (
    <>
      <PageHeader
        title="Agentes"
        purpose="Tu equipo: cinco agentes, cada uno con su trabajo, su manual y lo que entrega. Toca uno para ver y editar sus instrucciones."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {AGENT_PROFILES.map((a) => (
          <a
            key={a.slug}
            href={agentHref(a.slug)}
            className="group flex flex-col items-center rounded-2xl border border-border bg-surface p-5 text-center shadow-xs transition-shadow duration-base hover:shadow-md"
          >
            <AgentAvatar
              agent={a.key}
              size={88}
              className="transition-transform duration-base group-hover:scale-105"
            />
            <p className="mt-3 text-lg font-semibold">{a.name}</p>
            <p className="text-sm text-text-2">{a.role}</p>
            <p className="mt-2 text-xs text-text-3">{a.tagline}</p>
            <Badge tone={a.manual === 'probado' ? 'success' : 'warning'} className="mt-3">
              {a.manual === 'probado' ? 'Probado en 6 rondas' : 'Escrito · falta probar'}
            </Badge>
          </a>
        ))}
      </div>

      <h2 className="mt-10 text-lg font-semibold tracking-tight">Cómo trabajan juntos</h2>
      <p className="mb-4 mt-1 text-sm text-text-2">
        Hugo encuentra el producto; Iris estudia el nicho; Lola y Coco preparan página y anuncios a
        la vez; Max arma la campaña. Entre cada paso, apruebas tú.
      </p>
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              Cadena de un producto <Ejemplo />
            </CardTitle>
            <CardDescription>
              Verde: aprobado · morado: trabajando · ámbar: espera tu decisión
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <PipelineFlow
            states={{
              cazador: 'aprobada',
              inteligencia_ads: 'aprobada',
              landing: 'esperando_aprobacion',
              creativos: 'en_curso',
              pauta_meta: 'pendiente',
              resultados: 'pendiente',
            }}
          />
        </CardContent>
      </Card>

      <h2 className="mt-10 text-lg font-semibold tracking-tight">
        Cómo se cambian sus instrucciones
      </h2>
      <p className="mb-4 mt-1 text-sm text-text-2">
        Ningún cambio llega a un agente sin que lo vea el otro socio.
      </p>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CHANGE_FLOW.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center gap-2">
              <span className="tabular flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg">
                {i + 1}
              </span>
              <s.icon className="size-4 text-text-3" aria-hidden />
            </div>
            <p className="mt-3 font-medium">{s.title}</p>
            <p className="mt-1 text-sm text-text-2">{s.detail}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
