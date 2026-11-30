import type { EconomicsSettings } from '@clipoid/economics';
import {
  Activity,
  AlertOctagon,
  Box,
  CircleDollarSign,
  Hourglass,
  Pause,
  Play,
  Rocket,
  Target,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ApprovalCard, PhoneFrame } from '@/components/approval-card';
import { EconomicsWaterfall } from '@/components/charts/economics-waterfall';
import { Funnel } from '@/components/charts/funnel';
import { MetricChart } from '@/components/charts/metric-chart';
import { PipelineFlow } from '@/components/pipeline-flow';
import { Badge, EvidenceBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CommandPalette } from '@/components/ui/command-palette';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Kpi } from '@/components/ui/kpi';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { LiveTimeline, type Step } from '@/components/ui/timeline';
import { tokens, type ColorToken } from '@/design/tokens';
import {
  PRODUCT_STATUS,
  WORK_STATUS,
  type EvidenceTag,
  type ProductStatus,
  type WorkStatus,
} from '@/lib/labels';
import { cn, formatPct, formatUsd } from '@/lib/utils';

// Valores de settings.economics (en el panel real se leen de Supabase)
const ECONOMICS: EconomicsSettings = {
  hotmart_fee_pct: 0.099,
  hotmart_fixed_fee_usd: 0.5,
  withdrawal_cost_per_sale_usd: 0.3,
  default_refund_rate: 0.15,
  target_cpa_ratio: 0.7,
  realistic_cpa_usd: { directa_ticket_bajo: 20, directa_ticket_alto: 60, lanzamiento: 50 },
};

// Economía real de R2-01 (registro del Cazador, informes R5–R6)
const R2_01_FIELDS: {
  field: string;
  value: string;
  tag: EvidenceTag;
  source?: string;
  date?: string;
}[] = [
  {
    field: 'Precio',
    value: '197,00 US$',
    tag: 'C',
    source: 'Checkout B73852939Q',
    date: '2026-11-23',
  },
  {
    field: 'Comisión bruta',
    value: '60% → 106,20 US$',
    tag: 'C',
    source: 'Reglas de afiliación',
    date: '2026-11-19',
  },
  { field: 'Comisión neta', value: '105,90 US$', tag: 'E', source: 'Bruta − 0,30 US$ de retiro' },
  { field: 'Break-even', value: '95,3 / 84,7 US$', tag: 'E', source: 'Reembolso 10% / 20%' },
  { field: 'CPA objetivo', value: '66,7 / 59,3 US$', tag: 'E', source: '70% del break-even' },
  { field: 'Reembolso', value: 'Grupo de afiliados', tag: 'NO_DISPONIBLE' },
  { field: 'Garantía', value: 'No visible en checkout', tag: 'NO_DISPONIBLE' },
  { field: 'Forma de pago', value: 'Fraccionamiento sin verificar', tag: 'NO_DISPONIBLE' },
  {
    field: 'Upsells',
    value: 'Bumps variables',
    tag: 'C',
    source: 'Checkout B73852939Q',
    date: '2026-11-23',
  },
  {
    field: 'Restricciones',
    value: 'Meta/IG/TikTok sí · Google no',
    tag: 'C',
    source: 'Reglas de afiliación',
    date: '2026-11-09',
  },
];

// Datos DEMO deterministas para mostrar los gráficos de campaña
const DEMO_DAYS = Array.from({ length: 10 }, (_, i) => `${i + 1} dic`);
const DEMO_SPEND = [12, 14, 13, 15, 14, 16, 15, 14, 15, 16];
const DEMO_CTR = [0.011, 0.0098, 0.0094, 0.0089, 0.0085, 0.0082, 0.0079, 0.0077, 0.0076, 0.0074];
const cumulative = DEMO_SPEND.reduce<number[]>((acc, v) => [...acc, (acc.at(-1) ?? 0) + v], []);

const SECTIONS = [
  ['color', 'Color'],
  ['tipografia', 'Tipografía'],
  ['botones', 'Botones'],
  ['estados', 'Estados'],
  ['kpis', 'Indicadores'],
  ['cadena', 'Cadena'],
  ['aprobacion', 'Aprobación'],
  ['vivo', 'Agente en vivo'],
  ['economia', 'Economía'],
  ['campanas', 'Campañas'],
  ['vacios', 'Vacíos y carga'],
] as const;

export function DesignReference() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 border-b border-border bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Logo />
          <div className="mr-auto leading-tight">
            <p className="text-sm font-semibold">ClipOid · Agentes</p>
            <p className="text-xs text-text-3">Sistema de diseño v0.1</p>
          </div>
          <CommandPalette
            items={[
              {
                id: 'p1',
                group: 'Productos',
                label: 'R2-01 · Máster El ABC del Buttercream 5.0',
                hint: 'En investigación',
                onSelect: () => toast('Abriría la ficha de R2-01'),
              },
              {
                id: 'p2',
                group: 'Productos',
                label: 'R2-06 · Manicurista Profesional Premium',
                hint: 'Pendiente de información',
                onSelect: () => toast('Abriría la ficha de R2-06'),
              },
              {
                id: 'a1',
                group: 'Agentes',
                label: 'Cazador de Oportunidades',
                onSelect: () => toast('Abriría el agente Cazador'),
              },
              {
                id: 'a2',
                group: 'Agentes',
                label: 'Pauta Meta',
                onSelect: () => toast('Abriría el agente Pauta Meta'),
              },
              {
                id: 'e1',
                group: 'Entregas',
                label: 'Informe R6 · Oficios',
                hint: 'Aprobada',
                onSelect: () => toast('Abriría la entrega'),
              },
            ]}
          />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[180px_1fr]">
        <nav aria-label="Secciones" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="block rounded-md px-2 py-1.5 text-text-2 hover:bg-surface-2 hover:text-text"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 space-y-16">
          <section>
            <Badge tone="accent">Fase 2 · para aprobación</Badge>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-display">
              Sobrio, claro y rápido de decidir.
            </h1>
            <p className="mt-3 max-w-2xl text-md text-text-2">
              Esta página reúne los colores, componentes y gráficos con los que se construirá el
              panel. Todo sale de un único archivo de tokens: cambiar la marca es cambiar ese
              archivo. Los datos de economía son reales (R2-01); los de campañas y agentes en vivo
              están marcados como <strong>DEMO</strong>.
            </p>
          </section>

          <ColorSection />
          <TypeSection />
          <ButtonSection />
          <StatusSection />
          <KpiSection />
          <ChainSection />
          <ApprovalSection />
          <LiveSection />
          <EconomicsSection />
          <CampaignSection />
          <EmptySection />
        </main>
      </div>
    </div>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mb-5 mt-1 max-w-2xl text-sm text-text-2">{description}</p>
      {children}
    </section>
  );
}

const DemoTag = () => (
  <Badge tone="neutral" className="h-5 px-2 text-[11px] uppercase tracking-wide">
    Demo
  </Badge>
);

function ColorSection() {
  const groups: [string, ColorToken[]][] = [
    ['Superficies', ['canvas', 'surface', 'surface-2', 'surface-3', 'border', 'border-strong']],
    ['Texto', ['text', 'text-2', 'text-3']],
    ['Marca', ['accent', 'accent-hover', 'accent-soft', 'accent-text']],
    [
      'Estados',
      [
        'success',
        'success-soft',
        'warning',
        'warning-soft',
        'danger',
        'danger-soft',
        'info',
        'info-soft',
      ],
    ],
    ['Gráficos', ['chart-1', 'chart-2', 'chart-3', 'chart-grid']],
  ];
  return (
    <Section
      id="color"
      title="Color"
      description="Neutros cálidos, un único acento índigo y una paleta semántica reservada para estados. Todos los pares de texto cumplen AA (comprobado en pruebas automáticas) en claro y en oscuro."
    >
      <div className="space-y-6">
        {groups.map(([g, list]) => (
          <div key={g}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-3">{g}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {list.map((t) => (
                <div key={t} className="overflow-hidden rounded-lg border border-border bg-surface">
                  <div
                    className="h-14 border-b border-border"
                    style={{ background: `rgb(var(--${t}))` }}
                  />
                  <div className="px-2.5 py-2">
                    <p className="truncate text-xs font-medium">{t}</p>
                    <p className="tabular text-[11px] text-text-3">
                      {tokens.color.light[t]} · {tokens.color.dark[t]}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function TypeSection() {
  const scale: [keyof typeof tokens.text, string][] = [
    ['display', 'Mejor CPA: 47,20 US$'],
    ['3xl', 'Centro de mando'],
    ['2xl', 'Bandeja de aprobación'],
    ['xl', 'Economía del producto'],
    ['lg', 'Creativos v2 · Buttercream'],
    ['md', 'Texto de lectura principal del panel.'],
    ['base', 'Texto de interfaz por defecto, tablas y formularios.'],
    ['sm', 'Descripciones y metadatos.'],
    ['xs', 'Etiquetas, ejes y notas.'],
  ];
  return (
    <Section
      id="tipografia"
      title="Tipografía"
      description="Inter, con cifras tabulares para que los números no bailen al actualizarse en tiempo real."
    >
      <Card>
        <CardContent className="divide-y divide-border p-0">
          {scale.map(([k, sample]) => (
            <div
              key={k}
              className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:gap-6"
            >
              <span className="tabular w-28 shrink-0 text-xs text-text-3">
                {k} · {tokens.text[k][0]}
              </span>
              <span
                className={cn(
                  'tracking-tight',
                  `text-${k}`,
                  k === 'display' || k.includes('xl') ? 'font-semibold' : '',
                )}
              >
                {sample}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </Section>
  );
}

function ButtonSection() {
  const [loading, setLoading] = useState(false);
  return (
    <Section
      id="botones"
      title="Botones"
      description="Una acción principal por pantalla. Aprobar y Rechazar tienen tamaño de pulgar (56 px) en móvil."
    >
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Principal</Button>
            <Button variant="secondary">Secundario</Button>
            <Button variant="ghost">Discreto</Button>
            <Button variant="danger">
              <Pause aria-hidden />
              Pausar ya
            </Button>
            <Button
              loading={loading}
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 1500);
              }}
            >
              {loading ? 'Guardando…' : 'Con carga'}
            </Button>
            <Button disabled>Desactivado</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary">
              Pequeño
            </Button>
            <Button size="md" variant="secondary">
              Mediano
            </Button>
            <Button size="lg" variant="secondary">
              Grande
            </Button>
          </div>
          <div className="grid max-w-sm grid-cols-2 gap-3">
            <Button variant="reject" size="thumb">
              Rechazar
            </Button>
            <Button variant="approve" size="thumb">
              Aprobar
            </Button>
          </div>
        </CardContent>
      </Card>
    </Section>
  );
}

function StatusSection() {
  return (
    <Section
      id="estados"
      title="Estados"
      description="Cada estado lleva icono y texto: el color nunca comunica solo. Pasa el cursor por las insignias C, E y N/D para ver la fuente y la fecha."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tareas y entregas</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(Object.keys(WORK_STATUS) as WorkStatus[]).map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Productos</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(Object.keys(PRODUCT_STATUS) as ProductStatus[]).map((s) => (
              <StatusBadge key={s} status={s} kind="product" />
            ))}
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Evidencia</CardTitle>
            <CardDescription>Etiqueta de cada dato de la economía</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-6 text-sm">
            <span className="flex items-center gap-2">
              <EvidenceBadge tag="C" source="Checkout B73852939Q" date="2026-11-23" />
              Comprobado
            </span>
            <span className="flex items-center gap-2">
              <EvidenceBadge tag="E" source="70% del break-even" />
              Estimado
            </span>
            <span className="flex items-center gap-2">
              <EvidenceBadge tag="NO_DISPONIBLE" />
              No disponible
            </span>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}

function KpiSection() {
  return (
    <Section
      id="kpis"
      title="Indicadores"
      description="Cifras protagonistas del Centro de mando, con datos reales de hoy: aún no hay campañas, y el panel lo dice en lugar de inventar."
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Productos en cadena"
          value="4"
          hint="1 en investigación · 3 pendientes de información"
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
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Gasto últimos 10 días"
          value={formatUsd(144)}
          delta={{ value: '+8%', good: false, up: true }}
          hint="vs. 10 días previos"
          spark={DEMO_SPEND}
          icon={<Activity />}
        />
        <div className="flex items-center text-xs text-text-3 sm:col-span-1 xl:col-span-3">
          <DemoTag />
          <span className="ml-2">Variante con tendencia (datos de ejemplo).</span>
        </div>
      </div>
    </Section>
  );
}

function ChainSection() {
  return (
    <Section
      id="cadena"
      title="Cadena"
      description="Estado de cada agente para un producto. El paso activo se anima; las conexiones aprobadas se rellenan. En móvil se convierte en lista."
    >
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            R2-01 · Buttercream <DemoTag />
          </CardTitle>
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
    </Section>
  );
}

function ApprovalSection() {
  const [format, setFormat] = useState<'feed' | 'historia' | 'reel'>('feed');
  return (
    <Section
      id="aprobacion"
      title="Aprobación móvil"
      description="Diseñada primero para el teléfono: vista previa del anuncio en su formato real, semáforo de políticas y botones al alcance del pulgar. Rechazar exige un comentario que vuelve al agente. Pruébala."
    >
      <div className="grid items-start gap-8 lg:grid-cols-[340px_1fr]">
        <PhoneFrame>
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
              <AdPreview format={format} />
            </div>
          </ApprovalCard>
        </PhoneFrame>
        <div className="space-y-4 text-sm text-text-2">
          <Card>
            <CardContent className="space-y-2">
              <p className="font-medium text-text">Reglas de esta pantalla</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Aprobar y Rechazar siempre visibles abajo, a 56 px de alto.</li>
                <li>Rechazar abre el comentario; no se envía vacío.</li>
                <li>El semáforo resume las políticas antes de mirar el detalle.</li>
                <li>Campañas y activación de gasto: solo en el panel, nunca desde Telegram.</li>
              </ul>
            </CardContent>
          </Card>
          <ActivationDemo />
        </div>
      </div>
    </Section>
  );
}

function AdPreview({ format }: { format: 'feed' | 'historia' | 'reel' }) {
  const tall = format !== 'feed';
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border border-border bg-surface-2 transition-[aspect-ratio] duration-slow',
        tall ? 'aspect-[9/12]' : 'aspect-square',
      )}
    >
      <div
        className="absolute inset-0 bg-gradient-to-br from-accent/25 via-warning/15 to-info/20"
        aria-hidden
      />
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3">
        <span className="size-7 rounded-full bg-surface" aria-hidden />
        <span className="text-xs font-medium text-text">Tu marca · Publicidad</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
        <p className="text-sm font-semibold text-white">Del horno de casa a tu primer pedido</p>
        <p className="text-xs text-white/80">Clase gratuita · Técnica de buttercream paso a paso</p>
        <span className="mt-2 inline-block rounded-md bg-white px-3 py-1 text-xs font-semibold text-black">
          Más información
        </span>
      </div>
      <span className="absolute right-2 top-2">
        <DemoTag />
      </span>
    </div>
  );
}

function ActivationDemo() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'borrador' | 'pausa' | 'activa'>('borrador');
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Gasto: siempre con confirmación <DemoTag />
          </CardTitle>
          <CardDescription>
            Crear en Meta (en pausa) → Activar con presupuesto visible → Pausar ya.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Badge tone={state === 'activa' ? 'success' : state === 'pausa' ? 'warning' : 'neutral'}>
          {state === 'activa' ? 'Activa' : state === 'pausa' ? 'Creada en pausa' : 'Borrador'}
        </Badge>
        {state === 'borrador' ? (
          <Button
            variant="secondary"
            onClick={() => {
              setState('pausa');
              toast.success('Campaña creada en Meta en PAUSA');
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
          <div className="flex justify-between">
            <dt className="text-text-2">Por conjunto (máx. 1,5 × break-even)</dt>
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
              toast.success('Campaña activa', {
                description: 'Puedes pausarla en cualquier momento.',
              });
            }}
          >
            Activar {formatUsd(270)}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}

const SCRIPT: string[] = [
  'Ejecución iniciada',
  'Manual del Creativos verificado (hash ok)',
  'Leyendo mapa del nicho aprobado (v2)',
  'Escribiendo 3 guiones · ángulo «oficio rentable desde casa»',
  'Generando imágenes: 2 de 3',
  'Revisando políticas de Meta pieza por pieza',
  'Entrega lista para tu aprobación',
];

function LiveSection() {
  const [n, setN] = useState(2);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= SCRIPT.length ? 2 : x + 1)), 1800);
    return () => clearInterval(t);
  }, []);
  const steps: Step[] = useMemo(
    () =>
      SCRIPT.slice(0, n).map((m, i) => ({
        id: String(i),
        message: m,
        at: `10:${String(14 + i * 2).padStart(2, '0')}`,
        done: i < n - 1 || n === SCRIPT.length,
      })),
    [n],
  );
  return (
    <Section
      id="vivo"
      title="Agente en vivo"
      description="Lo que está haciendo cada agente, paso a paso, sin recargar la página (Supabase Realtime en el panel real)."
    >
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              Creativos · R2-01 <DemoTag />
            </CardTitle>
            <CardDescription>Ejecución del despachador de las 10:14</CardDescription>
          </div>
          <StatusBadge status={n === SCRIPT.length ? 'esperando_aprobacion' : 'en_curso'} />
        </CardHeader>
        <CardContent className="space-y-5">
          <Progress value={(n / SCRIPT.length) * 100} label="Progreso de la ejecución" />
          <LiveTimeline steps={steps} />
        </CardContent>
      </Card>
    </Section>
  );
}

function EconomicsSection() {
  return (
    <Section
      id="economia"
      title="Economía del producto"
      description="Cascada calculada con la misma fórmula de la base de datos. Datos reales de R2-01 (Buttercream) con el reembolso prudente del 15%, porque el real aún no está disponible."
    >
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>R2-01 · Máster El ABC del Buttercream 5.0</CardTitle>
              <CardDescription>Lanzamiento · comisión 60%</CardDescription>
            </div>
            <StatusBadge status="en_investigacion" kind="product" />
          </CardHeader>
          <CardContent>
            <EconomicsWaterfall
              price={197}
              commissionPct={0.6}
              refundRate={null}
              saleModel="lanzamiento"
              settings={ECONOMICS}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Los 10 campos</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {R2_01_FIELDS.map((f) => (
                <li key={f.field} className="flex items-center gap-3 px-5 py-2.5">
                  <EvidenceBadge tag={f.tag} source={f.source} date={f.date} />
                  <span className="text-sm text-text-2">{f.field}</span>
                  <span className="ml-auto text-right text-sm font-medium">{f.value}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}

function CampaignSection() {
  const be = 90.01;
  return (
    <Section
      id="campanas"
      title="Campañas"
      description="Una métrica por gráfico (nunca dos ejes), con las líneas de break-even y CPA objetivo. Cuando se cumple una regla de parada, el panel lo dice arriba, en texto."
    >
      <div
        role="alert"
        className="mb-4 flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-4 text-danger-text"
      >
        <AlertOctagon className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">
            Regla de parada cumplida · conjunto A <DemoTag />
          </p>
          <p>
            Gasto de {formatUsd(cumulative.at(-1) ?? 0)} sin ventas (≥ 1,5 × break-even) y CTR{' '}
            {formatPct(DEMO_CTR.at(-1) ?? 0, 2)} &lt; 0,80%. Recomendación del agente: pausar.
          </p>
        </div>
        <Button variant="danger" size="sm" className="ml-auto">
          <Pause aria-hidden />
          Pausar ya
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Gasto acumulado <DemoTag />
              </CardTitle>
              <CardDescription>Con las dos reglas de parada</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MetricChart
              label="Gasto acumulado"
              data={DEMO_DAYS.map((d, i) => ({ day: d, value: cumulative[i] ?? null }))}
              format={(v) => `${Math.round(v)}`}
              refs={[
                { y: be, label: '1 × break-even' },
                { y: 1.5 * be, label: '1,5 × break-even', tone: 'danger' },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                CTR diario <DemoTag />
              </CardTitle>
              <CardDescription>Umbral de la regla de parada: 0,80%</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <MetricChart
              label="CTR diario"
              data={DEMO_DAYS.map((d, i) => ({ day: d, value: DEMO_CTR[i] ?? null }))}
              format={(v) => formatPct(v, 1)}
              refs={[{ y: 0.008, label: 'Umbral 0,80%', tone: 'danger' }]}
            />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Embudo <DemoTag />
              </CardTitle>
              <CardDescription>Impresiones → clics → registros → ventas</CardDescription>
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
    </Section>
  );
}

function EmptySection() {
  return (
    <Section
      id="vacios"
      title="Vacíos y carga"
      description="Ninguna pantalla queda en blanco: los estados vacíos explican qué pasa y ofrecen la siguiente acción; mientras carga, esqueletos con la forma del contenido."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <EmptyState
            title="Bandeja al día"
            description="No hay entregas esperando tu decisión. Te avisaremos por Telegram y correo cuando llegue la próxima."
            action={
              <Button
                variant="secondary"
                onClick={() => toast('Se pediría una nueva ronda al Cazador')}
              >
                Pedir una ronda al Cazador
              </Button>
            }
          />
        </Card>
        <Card>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <Skeleton className="h-24 w-full" />
            <div className="flex gap-3">
              <Skeleton className="h-9 flex-1" />
              <Skeleton className="h-9 flex-1" />
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => toast.success('Entrega aprobada')}
              >
                Toast de éxito
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  toast.error('No se pudo conectar con Meta', {
                    description: 'Reintentaremos en 1 minuto (intento 1 de 3).',
                  })
                }
              >
                Toast de error
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <path
        d="M9 20.5 14 11l4 7 2.5-4L24 20.5"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
