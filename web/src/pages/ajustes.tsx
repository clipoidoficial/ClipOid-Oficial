import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/shell';
import { CpaMemory } from '@/components/cpa-memory';
import { Badge, EvidenceBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { tokens, type ColorToken } from '@/design/tokens';
import { useData } from '@/data/store';
import { type ProductStatus, type WorkStatus } from '@/lib/labels';
import { isPreview, supabase } from '@/lib/supabase';
import { cn, formatPct, formatUsd } from '@/lib/utils';

type Tab = 'cuenta' | 'reglas' | 'marca' | 'componentes';
// Marca y Componentes son herramientas de diseño: solo en la vista previa
const TABS: [Tab, string][] = [
  ['cuenta', 'Mi cuenta'],
  ['reglas', 'Reglas del negocio'],
  ...(isPreview
    ? ([
        ['marca', 'Marca'],
        ['componentes', 'Componentes'],
      ] as [Tab, string][])
    : []),
];

export function AjustesPage() {
  const [tab, setTab] = useState<Tab>('cuenta');
  return (
    <>
      <PageHeader
        title="Ajustes"
        purpose="Tu cuenta y las reglas del negocio con las que trabajan los agentes."
      />
      <div
        role="tablist"
        aria-label="Secciones"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm text-text-2 hover:text-text',
              tab === k && 'border-accent font-medium text-text',
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'cuenta' ? (
        <Cuenta />
      ) : tab === 'reglas' ? (
        <Reglas />
      ) : tab === 'marca' ? (
        <Marca />
      ) : (
        <Componentes />
      )}
    </>
  );
}

function Row({ k, v, note }: { k: string; v: React.ReactNode; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3">
      <dt className="text-sm text-text-2">
        {k}
        {note ? <span className="block text-xs text-text-3">{note}</span> : null}
      </dt>
      <dd className="tabular text-sm font-medium">{v}</dd>
    </div>
  );
}

function Reglas() {
  const { economics: S } = useData();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <CpaMemory />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Economía</CardTitle>
            <CardDescription>Cómo se calcula cuánto puedes pagar por venta</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 pt-3">
          <dl className="divide-y divide-border">
            <Row
              k="Tarifa de Hotmart"
              v={`${formatPct(S.hotmart_fee_pct)} + ${formatUsd(S.hotmart_fixed_fee_usd)}`}
              note="Se descuenta del precio"
            />
            <Row k="Coste de retiro por venta" v={formatUsd(S.withdrawal_cost_per_sale_usd ?? 0)} />
            <Row
              k="Reembolso prudente"
              v={formatPct(S.default_refund_rate, 0)}
              note="Si no hay dato real"
            />
            <Row k="CPA objetivo" v={`${formatPct(S.target_cpa_ratio, 0)} del break-even`} />
            <Row
              k="Supuesto inicial (Latinoamérica) · directa ticket bajo"
              v={formatUsd(S.realistic_cpa_usd.directa_ticket_bajo)}
            />
            <Row
              k="Supuesto inicial (Latinoamérica) · directa ticket alto"
              v={formatUsd(S.realistic_cpa_usd.directa_ticket_alto)}
            />
            <Row
              k="Supuesto inicial (Latinoamérica) · lanzamiento"
              v={formatUsd(S.realistic_cpa_usd.lanzamiento)}
            />
          </dl>
        </CardContent>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Puerta del producto</CardTitle>
              <CardDescription>Para pasar a anuncios</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              CPA objetivo ≥ CPA realista <strong>y</strong> estos datos comprobados [C]:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                'Precio',
                'Comisión',
                'Reembolso',
                'Garantía',
                'Forma de pago',
                'Restricciones de anuncios',
              ].map((x) => (
                <Badge key={x} tone="success">
                  {x}
                </Badge>
              ))}
            </div>
            <p className="text-text-2">
              Criterios del modelo: ganancia por venta ≥ 35 US$ · demanda mínima por plataforma
              (Hotmart: temperatura · ClickBank: gravity · Whop: calificación) · reseñas de menos de
              12 meses · comisión completa · afiliación en 1 mes como máximo · Meta/TikTok
              permitidos.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Micro-test y aprobaciones</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-0 pt-3">
            <dl className="divide-y divide-border">
              <Row k="Presupuesto por conjunto" v="≤ 1,5 × break-even" note="Con 3 creatividades" />
              <Row k="Parar si no hay ventas" v="1 × BE y CTR < 0,8% · o 1,5 × BE" />
              <Row
                k="Parar en lanzamiento por CPL"
                v="Sin activar"
                note="Se activará con el CPL real de la primera campaña"
              />
              <Row
                k="Doble aprobación de gasto"
                v="Desactivada"
                note="Basta un socio para cualquier presupuesto"
              />
              <Row
                k="Cambios en los manuales"
                v="Los aplica quien los hace"
                note="Las reglas protegidas no se pueden quitar; todo queda en el historial"
              />
              <Row k="Tareas por ejecución de agentes" v="Máximo 3" />
              <Row k="Socios" v="juanp31.inversiones@ · aristyc7@" />
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const WORK_HELP: Record<WorkStatus, string> = {
  pendiente: 'Espera a que se apruebe el paso anterior.',
  lista: 'Puede empezar en la próxima ejecución de agentes.',
  en_curso: 'Un agente está trabajando en ella ahora.',
  esperando_aprobacion: 'El agente entregó: te toca aprobar o rechazar.',
  aprobada: 'Aprobada por un socio. La cadena sigue.',
  rechazada: 'Vuelve al agente con tu comentario.',
  fallida: 'Falló 3 veces. Un socio debe revisarla.',
  cancelada: 'El producto se descartó.',
};
const PRODUCT_HELP: Record<ProductStatus, string> = {
  nuevo: 'Detectado, sin analizar.',
  en_investigacion: 'Analizando oferta y economía.',
  pendiente_informacion: 'Faltan datos para decidir.',
  aprobado_analisis_publicitario: 'Pasó la puerta: los agentes preparan anuncios.',
  en_pruebas: 'Campaña activa con presupuesto.',
  rentable_validado: 'Ganador con ventas reales: escalar.',
  descartado: 'No apto, con su motivo.',
};

export function Estados() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Productos</CardTitle>
            <CardDescription>En qué punto está cada oportunidad</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 pt-3">
          <ul className="divide-y divide-border">
            {(Object.keys(PRODUCT_HELP) as ProductStatus[]).map((s) => (
              <li key={s} className="flex items-center gap-4 px-5 py-3">
                <span className="w-56 shrink-0">
                  <StatusBadge status={s} kind="product" />
                </span>
                <span className="text-sm text-text-2">{PRODUCT_HELP[s]}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Trabajo de los agentes</CardTitle>
              <CardDescription>Tareas y entregas</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0 pt-3">
            <ul className="divide-y divide-border">
              {(Object.keys(WORK_HELP) as WorkStatus[]).map((s) => (
                <li key={s} className="flex items-center gap-4 px-5 py-3">
                  <span className="w-44 shrink-0">
                    <StatusBadge status={s} />
                  </span>
                  <span className="text-sm text-text-2">{WORK_HELP[s]}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Etiquetas de los datos</CardTitle>
              <CardDescription>Toca cada etiqueta para ver su fuente</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="flex items-center gap-3">
              <EvidenceBadge tag="C" source="Checkout del producto" date="2026-11-23" />
              Comprobado: visto en una fuente primaria.
            </p>
            <p className="flex items-center gap-3">
              <EvidenceBadge tag="E" source="70% del break-even" />
              Estimado: cálculo o fuente secundaria.
            </p>
            <p className="flex items-center gap-3">
              <EvidenceBadge tag="NO_DISPONIBLE" />
              No disponible: no se pudo verificar.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Marca() {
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
  const scale: [keyof typeof tokens.text, string][] = [
    ['3xl', 'Centro de mando'],
    ['xl', 'Economía del producto'],
    ['md', 'Texto de lectura principal.'],
    ['sm', 'Descripciones y metadatos.'],
    ['xs', 'Etiquetas, ejes y notas.'],
  ];
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Colores</CardTitle>
            <CardDescription>
              Neutros, un acento índigo y colores reservados para estados. Contraste AA comprobado
              en claro y oscuro.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {groups.map(([g, list]) => (
            <div key={g}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-3">{g}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {list.map((t) => (
                  <div key={t} className="overflow-hidden rounded-lg border border-border">
                    <div
                      className="h-12 border-b border-border"
                      style={{ background: `rgb(var(--${t}))` }}
                    />
                    <p className="truncate px-2.5 pt-1.5 text-xs font-medium">{t}</p>
                    <p className="tabular px-2.5 pb-1.5 text-[11px] text-text-3">
                      {tokens.color.light[t]} · {tokens.color.dark[t]}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Tipografía</CardTitle>
            <CardDescription>Inter, con cifras que no bailan al actualizarse</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0 pt-3">
          {scale.map(([k, t]) => (
            <div key={k} className="flex items-baseline gap-6 px-5 py-3">
              <span className="tabular w-24 shrink-0 text-xs text-text-3">{tokens.text[k][0]}</span>
              <span className={cn(`text-${k}`, k.includes('xl') && 'font-semibold tracking-tight')}>
                {t}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Componentes() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Botones</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button>Principal</Button>
            <Button variant="secondary">Secundario</Button>
            <Button variant="ghost">Discreto</Button>
            <Button variant="danger">Pausar ya</Button>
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
      <Card>
        <CardHeader>
          <CardTitle>Avisos y carga</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => toast.success('Entrega aprobada')}>
              Aviso de éxito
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
              Aviso de error
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const pwField =
  'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15';

/** Mi cuenta: elegir contraseña sin correos y cerrar sesión. */
function Cuenta() {
  const [email, setEmail] = useState<string | null>(null);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (isPreview) return setEmail('socio@ejemplo.com');
    void supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (p1.length < 10) return setMsg({ ok: false, text: 'Usa al menos 10 caracteres.' });
    if (p1 !== p2) return setMsg({ ok: false, text: 'Las dos contraseñas no coinciden.' });
    if (isPreview || !supabase)
      return setMsg({ ok: true, text: 'Vista previa: en el panel real se guardaría.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    if (error)
      return setMsg({
        ok: false,
        text: 'No se pudo guardar. Si llevas mucho tiempo con la sesión abierta, sal y vuelve a entrar.',
      });
    setP1('');
    setP2('');
    setMsg({
      ok: true,
      text: 'Contraseña guardada. La próxima vez entra con tu correo y esta contraseña.',
    });
    toast.success('Contraseña guardada');
  };
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Contraseña</CardTitle>
            <CardDescription>Elígela una vez y entra siempre sin esperar correos.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Nueva contraseña</span>
              <input
                id="acc-pass"
                type="password"
                autoComplete="new-password"
                value={p1}
                onChange={(e) => setP1(e.target.value)}
                className={pwField}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Repítela</span>
              <input
                id="acc-pass-2"
                type="password"
                autoComplete="new-password"
                value={p2}
                onChange={(e) => setP2(e.target.value)}
                className={pwField}
              />
            </label>
            {msg ? (
              <p
                role="status"
                className={cn(
                  'rounded-lg px-3 py-2 text-sm',
                  msg.ok ? 'bg-success-soft text-success-text' : 'bg-danger-soft text-danger-text',
                )}
              >
                {msg.text}
              </p>
            ) : null}
            <Button type="submit" loading={busy}>
              Guardar contraseña
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Sesión</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-text-2">
            Has entrado como <strong className="text-text">{email ?? '…'}</strong>.
          </p>
          <Button variant="secondary" onClick={() => void supabase?.auth.signOut()}>
            Cerrar sesión
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
