/**
 * Rendimiento del agente: el mismo marcador que lee el agente antes de trabajar.
 * Solo trabajo real (nunca DEMO).
 */
import { MessageSquareWarning } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ToolLogo } from '@/components/tool-logo';
import { Card, CardContent } from '@/components/ui/card';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface Scorecard {
  tasks_done: number;
  tasks_failed: number;
  deliverables: { total: number; approved: number; rejected: number; waiting: number };
  briefs: { total: number; approved: number; returned?: number; discarded?: number };
  reviewed_items: number;
  by_platform: { platform: string; products: number; advanced: number; discarded: number }[] | null;
  recent_rejections: { type: string; title: string | null; comment: string; at: string }[];
  last_task_at: string | null;
}

const PREVIEW: Scorecard = {
  tasks_done: 3,
  tasks_failed: 1,
  deliverables: { total: 5, approved: 3, rejected: 1, waiting: 1 },
  briefs: { total: 2, approved: 1, returned: 0, discarded: 1 },
  reviewed_items: 55,
  by_platform: [
    { platform: 'hotmart', products: 9, advanced: 1, discarded: 7 },
    { platform: 'clickbank', products: 3, advanced: 1, discarded: 1 },
    { platform: 'whop', products: 1, advanced: 0, discarded: 1 },
  ],
  recent_rejections: [
    {
      type: 'brief',
      title: 'Brief DEMO',
      comment: 'DEMO · Falta verificar el checkout en vista Colombia.',
      at: new Date().toISOString(),
    },
  ],
  last_task_at: new Date().toISOString(),
};

const NAMES: Record<string, string> = {
  hotmart: 'Hotmart',
  clickbank: 'ClickBank',
  whop: 'Whop',
  digistore24: 'Digistore24',
  partnerstack: 'PartnerStack',
  impact: 'Impact.com',
};
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—');

export function AgentScorecard({ agentKey, agentName }: { agentKey: string; agentName: string }) {
  const [sc, setSc] = useState<Scorecard | null>(isPreview ? PREVIEW : null);
  useEffect(() => {
    if (isPreview || !supabase) return;
    void supabase
      .rpc('agent_scorecard', { p_agent: agentKey })
      .then(({ data }) => setSc(data as Scorecard));
  }, [agentKey]);
  if (!sc) return <p className="text-sm text-text-3">Cargando rendimiento…</p>;

  const decided = sc.deliverables.approved + sc.deliverables.rejected;
  const kpis = [
    {
      label: 'Tareas hechas',
      value: String(sc.tasks_done),
      hint: `${sc.tasks_failed} sin terminar`,
    },
    {
      label: 'Tasa de aprobación',
      value: pct(sc.deliverables.approved, decided),
      hint: `${sc.deliverables.approved} aprobadas de ${decided} decididas`,
    },
    ...(agentKey === 'cazador'
      ? [
          {
            label: 'Fichas revisadas',
            value: String(sc.reviewed_items),
            hint: 'En todas sus rondas',
          },
          {
            label: 'Pasaron el filtro de Iris',
            value: `${sc.briefs.approved} de ${sc.briefs.total}`,
            hint: `Iris le devolvió ${sc.briefs.returned ?? 0} y descartó ${sc.briefs.discarded ?? 0}`,
          },
        ]
      : []),
  ];
  const maxP = Math.max(1, ...(sc.by_platform ?? []).map((p) => p.products));

  return (
    <div className="space-y-6">
      <p className="rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-sm text-text-2">
        Este es el marcador que {agentName} lee antes de cada tarea para decidir qué hacer distinto.
        Solo cuenta trabajo real.
        {isPreview ? ' En la vista previa los datos son DEMO.' : ''}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4">
              <p className="text-xs text-text-3">{k.label}</p>
              <p className="tabular mt-1 text-2xl font-semibold text-text">{k.value}</p>
              <p className="mt-0.5 text-xs text-text-3">{k.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {sc.by_platform?.length ? (
        <section className="space-y-3">
          <h3 className="text-md font-semibold text-text">Rendimiento por plataforma</h3>
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {sc.by_platform.map((p) => (
                <div key={p.platform} className="flex items-center gap-3 px-4 py-3">
                  <ToolLogo toolKey={p.platform} name={NAMES[p.platform] ?? p.platform} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-text">
                        {NAMES[p.platform] ?? p.platform}
                      </span>
                      <span className="tabular text-xs text-text-3">
                        {p.products} productos · {p.advanced} avanzaron · {p.discarded} descartados
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="bg-success-text"
                        style={{ width: `${(p.advanced / maxP) * 100}%` }}
                        title="Avanzaron"
                      />
                      <div
                        className="bg-text-3/40"
                        style={{ width: `${(p.discarded / maxP) * 100}%` }}
                        title="Descartados"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <p className="text-xs text-text-3">
            «Avanzaron» = productos que pasaron la puerta o están en campaña. Así ve {agentName}{' '}
            dónde le conviene invertir más tiempo.
          </p>
        </section>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-md font-semibold text-text">Lo que le pidieron cambiar</h3>
        {sc.recent_rejections.length ? (
          <ul className="space-y-2">
            {sc.recent_rejections.map((r) => (
              <li
                key={r.at + r.comment}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-surface px-4 py-3 text-sm"
              >
                <MessageSquareWarning
                  className="mt-0.5 size-4 shrink-0 text-warning-text"
                  aria-hidden
                />
                <span>
                  <span className="text-text">«{r.comment}»</span>
                  <span className={cn('mt-0.5 block text-xs text-text-3')}>
                    {r.title ?? r.type} ·{' '}
                    {new Date(r.at).toLocaleDateString('es-CO', { dateStyle: 'medium' })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-text-3">
            Aún no le han rechazado nada.
          </p>
        )}
      </section>
    </div>
  );
}
