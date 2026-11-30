import { BarChart3, Crosshair, LayoutTemplate, Megaphone, Palette, Bot } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/app/shell';
import { PipelineFlow } from '@/components/pipeline-flow';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { LiveTimeline } from '@/components/ui/timeline';

const AGENTS: {
  name: string;
  icon: LucideIcon;
  does: string;
  reads: string;
  delivers: string;
  manual: 'listo' | 'borrador';
}[] = [
  {
    name: 'Cazador',
    icon: Crosshair,
    does: 'Encuentra productos y calcula si dan dinero.',
    reads: 'Panel de Hotmart y Whop, pendientes y aprendizajes',
    delivers: 'Informe de ronda y brief por producto',
    manual: 'listo',
  },
  {
    name: 'Inteligencia de Ads',
    icon: Bot,
    does: 'Investiga qué anuncios funcionan en el nicho.',
    reads: 'Brief aprobado, Biblioteca de anuncios de Meta',
    delivers: 'Mapa del nicho: ángulos, ganchos, formatos',
    manual: 'borrador',
  },
  {
    name: 'Landing',
    icon: LayoutTemplate,
    does: 'Crea la página previa o de captación.',
    reads: 'Brief y mapa del nicho',
    delivers: 'Landing con checklist de políticas',
    manual: 'borrador',
  },
  {
    name: 'Creativos',
    icon: Palette,
    does: 'Escribe guiones y prepara imágenes y vídeos.',
    reads: 'Brief y mapa del nicho',
    delivers: 'Piezas de anuncio con checklist de políticas',
    manual: 'borrador',
  },
  {
    name: 'Pauta Meta',
    icon: Megaphone,
    does: 'Arma la campaña y luego lee sus resultados.',
    reads: 'Todo lo aprobado + métricas diarias',
    delivers: 'Especificación de campaña (en pausa) y reportes',
    manual: 'borrador',
  },
];

const SCRIPT = [
  'Ejecución iniciada',
  'Manual de Creativos verificado',
  'Leyendo el mapa del nicho aprobado (v2)',
  'Escribiendo 3 guiones · ángulo «oficio rentable desde casa»',
  'Generando imágenes: 2 de 3',
  'Revisando políticas de Meta pieza por pieza',
  'Entrega lista para tu aprobación',
];

export function AgentesPage() {
  const [n, setN] = useState(2);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= SCRIPT.length ? 2 : x + 1)), 1800);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      <PageHeader
        title="Agentes"
        purpose="Quién hace qué y en qué está trabajando ahora. Los agentes trabajan 2–3 veces al día en el ordenador del socio principal."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AGENTS.map((a, i) => (
          <Card key={a.name} className="flex flex-col p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-surface-2 text-text-2">
                <a.icon className="size-4" aria-hidden />
              </span>
              <div className="flex-1">
                <p className="text-xs text-text-3">Paso {i + 1}</p>
                <p className="font-semibold">{a.name}</p>
              </div>
              <Badge tone={a.manual === 'listo' ? 'success' : 'neutral'}>
                {a.manual === 'listo' ? 'Manual listo' : 'Manual en borrador'}
              </Badge>
            </div>
            <p className="mt-3 text-sm">{a.does}</p>
            <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
              <div>
                <dt className="inline text-text-3">Lee: </dt>
                <dd className="inline text-text-2">{a.reads}</dd>
              </div>
              <div>
                <dt className="inline text-text-3">Entrega: </dt>
                <dd className="inline text-text-2">{a.delivers}</dd>
              </div>
            </dl>
          </Card>
        ))}
        <Card className="flex flex-col justify-center p-5 text-sm text-text-2">
          <BarChart3 className="mb-2 size-5 text-text-3" aria-hidden />
          <p>
            <strong className="text-text">Ninguno puede gastar dinero.</strong> Las campañas se
            crean en pausa y solo un socio las activa desde el panel.
          </p>
        </Card>
      </div>

      <h2 className="mt-10 text-lg font-semibold tracking-tight">Ahora mismo</h2>
      <p className="mb-4 mt-1 text-sm text-text-2">
        Todavía no hay ejecuciones. Cuando empiecen, verás aquí cada paso en vivo. Así se verá:
      </p>
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Cadena de un producto{' '}
                <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>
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
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Creativos · R2-01 <Badge className="h-5 px-2 text-[11px] uppercase">Ejemplo</Badge>
              </CardTitle>
              <CardDescription>Ejecución de las 10:14</CardDescription>
            </div>
            <StatusBadge status={n === SCRIPT.length ? 'esperando_aprobacion' : 'en_curso'} />
          </CardHeader>
          <CardContent className="space-y-5">
            <Progress value={(n / SCRIPT.length) * 100} label="Progreso" />
            <LiveTimeline
              steps={SCRIPT.slice(0, n).map((m, i) => ({
                id: String(i),
                message: m,
                at: `10:${String(14 + i * 2).padStart(2, '0')}`,
                done: i < n - 1 || n === SCRIPT.length,
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
