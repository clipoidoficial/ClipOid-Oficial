import {
  ArrowLeft,
  BookOpen,
  Check,
  GitPullRequest,
  History,
  Lock,
  Package,
  Pencil,
  Radio,
  Send,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { agentHref } from '@/app/route';
import { AgentAvatar } from '@/components/agent-avatar';
import { PipelineFlow } from '@/components/pipeline-flow';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LiveTimeline } from '@/components/ui/timeline';
import { AGENT_PROFILES, agentBySlug, type AgentProfile } from '@/data/agents';
import { cn } from '@/lib/utils';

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
            <Badge tone={a.manual === 'activo' ? 'success' : 'neutral'} className="mt-3">
              {a.manual === 'activo' ? 'Manual activo' : 'Manual en borrador'}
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

export function AgentePage({ slug }: { slug: string }) {
  const a = agentBySlug(slug);
  const [editing, setEditing] = useState(false);
  if (!a)
    return (
      <Card>
        <EmptyState
          title="Agente no encontrado"
          description="Vuelve al equipo y elige uno."
          action={
            <a href="#agentes" className="text-sm text-accent-text">
              Ver agentes
            </a>
          }
        />
      </Card>
    );
  return (
    <>
      <a
        href="#agentes"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Agentes
      </a>

      <div className="mb-8 flex flex-wrap items-center gap-5">
        <AgentAvatar agent={a.key} size={96} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-text-3">Paso {a.step} de la cadena</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {a.name} · {a.role}
          </h1>
          <p className="mt-1 text-text-2">{a.tagline}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={a.manual === 'activo' ? 'success' : 'neutral'}>
            {a.manual === 'activo' ? 'Manual activo' : 'Manual en borrador'}
          </Badge>
          <Button onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            Editar instrucciones
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <Block icon={BookOpen} title="Misión">
            <p className="text-md">{a.mission}</p>
          </Block>
          <Block icon={Package} title="Lo que lee">
            <ul className="flex flex-wrap gap-2">
              {a.reads.map((r) => (
                <li key={r}>
                  <Badge tone="info" className="h-7 px-3 text-sm">
                    {r}
                  </Badge>
                </li>
              ))}
            </ul>
          </Block>
          <Block icon={Radio} title="Cómo trabaja">
            <ol className="space-y-3">
              {a.process.map((p, i) => (
                <li key={p.title} className="flex gap-3">
                  <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold">
                    {i + 1}
                  </span>
                  <span>
                    <span className="font-medium">{p.title}.</span>{' '}
                    <span className="text-text-2">{p.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Block>
          <Block icon={Send} title="Lo que entrega (y tú apruebas)">
            <ul className="divide-y divide-border">
              {a.delivers.map((d) => (
                <li
                  key={d.type}
                  className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{d.type}</span>
                    <span className="block text-sm text-text-2">{d.what}</span>
                  </span>
                  <Badge tone={d.approvedIn === 'Solo panel' ? 'warning' : 'neutral'}>
                    {d.approvedIn}
                  </Badge>
                </li>
              ))}
            </ul>
          </Block>
          <Block icon={Lock} title="Reglas que nunca rompe" tone="danger">
            <ul className="space-y-2">
              {a.rules.map((r) => (
                <li key={r} className="flex gap-2 text-sm">
                  <Lock className="mt-0.5 size-4 shrink-0 text-danger-text" aria-hidden />
                  {r}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-text-3">
              Estas frases están protegidas: si un cambio las quita, el sistema no lo publica.
            </p>
          </Block>
        </div>
        <div className="space-y-6">
          <LiveExample a={a} />
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-text-3" aria-hidden />
                Historial del manual
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 pt-3">
              <ul className="divide-y divide-border">
                {a.history.map((h) => (
                  <li key={h.date + h.change} className="px-5 py-3">
                    <p className="text-sm">{h.change}</p>
                    <p className="tabular mt-0.5 text-xs text-text-3">
                      {h.date} · {h.who}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
      <Editor a={a} open={editing} onOpenChange={setEditing} />
    </>
  );
}

function Block({
  icon: Icon,
  title,
  tone,
  children,
}: {
  icon: typeof Lock;
  title: string;
  tone?: 'danger';
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(tone === 'danger' && 'border-danger/30')}>
      <CardContent>
        <h2 className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-text-3">
          <Icon className="size-4" aria-hidden />
          {title}
        </h2>
        {children}
      </CardContent>
    </Card>
  );
}

function LiveExample({ a }: { a: AgentProfile }) {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= a.liveSteps.length ? 1 : x + 1)), 1800);
    return () => clearInterval(t);
  }, [a.liveSteps.length]);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Así lo verás trabajar <Ejemplo />
          </CardTitle>
          <CardDescription>Cada paso aparece en vivo</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <LiveTimeline
          steps={a.liveSteps
            .slice(0, n)
            .map((m, i) => ({
              id: String(i),
              message: m,
              at: `10:${String(14 + i * 3).padStart(2, '0')}`,
              done: i < n - 1 || n === a.liveSteps.length,
            }))}
        />
      </CardContent>
    </Card>
  );
}

function Editor({
  a,
  open,
  onOpenChange,
}: {
  a: AgentProfile;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [mission, setMission] = useState(a.mission);
  const [process, setProcess] = useState(
    a.process.map((p) => `${p.title}: ${p.detail}`).join('\n'),
  );
  const [why, setWhy] = useState('');
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Editar a ${a.name}`}
      description="Cambia lo que necesites. Tu socio lo revisará antes de que llegue al agente."
    >
      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Misión</span>
          <textarea
            id="edit-mission"
            value={mission}
            onChange={(e) => setMission(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-border bg-surface-2 p-3 text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            Cómo trabaja <span className="font-normal text-text-3">(un paso por línea)</span>
          </span>
          <textarea
            id="edit-process"
            value={process}
            onChange={(e) => setProcess(e.target.value)}
            rows={6}
            className="w-full rounded-lg border border-border bg-surface-2 p-3 text-sm outline-none focus:border-accent"
          />
        </label>
        <div className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger-text">
          <p className="flex items-center gap-2 font-medium">
            <Lock className="size-4" aria-hidden />
            Reglas protegidas
          </p>
          <p className="mt-1">
            Las reglas críticas no se editan aquí. Están bloqueadas para que nadie las quite por
            error.
          </p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">¿Por qué el cambio?</span>
          <input
            id="edit-why"
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            placeholder="Ej.: después de R6, priorizar oficios con lanzamiento"
            className="h-10 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
          />
        </label>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button
          size="lg"
          disabled={why.trim().length < 5}
          onClick={() => {
            onOpenChange(false);
            toast.success('Cambio enviado a revisión', {
              description: 'Tu socio recibirá un aviso para aprobarlo.',
            });
          }}
        >
          <GitPullRequest aria-hidden />
          Enviar a revisión
        </Button>
      </div>
    </Dialog>
  );
}
