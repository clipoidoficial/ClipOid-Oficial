import { ArrowRight, Box, Hourglass, Inbox, UsersRound, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageHeader } from '@/app/shell';
import { productHref } from '@/app/route';
import { useReadinessMap } from '@/components/agent-readiness';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Kpi } from '@/components/ui/kpi';
import { useAgents } from '@/data/agents-registry';
import { useInbox } from '@/data/inbox';
import { useData } from '@/data/store';

export function InicioPage() {
  const { products, decisions } = useData();
  const { items } = useInbox();
  const { agents } = useAgents();
  const ready = useReadinessMap(agents.map((a) => a.key));
  const active = products.filter((p) => p.status !== 'descartado');
  const readyCount = agents.filter((a) => ready[a.key]).length;
  const notReady = agents.filter((a) => a.key in ready && !ready[a.key]);
  const withNext = active.filter((p) => p.next_step);

  // Lo que necesita a un socio, en orden de urgencia
  const attention: { icon: ReactNode; title: string; detail: string; href: string; cta: string }[] =
    [];
  if (items.length)
    attention.push({
      icon: <Inbox className="size-5 text-warning-text" aria-hidden />,
      title: `${items.length} ${items.length === 1 ? 'entrega espera' : 'entregas esperan'} tu decisión`,
      detail: 'Mientras no decidas, la cadena de ese producto está detenida.',
      href: '#aprobaciones',
      cta: 'Revisar',
    });
  if (notReady.length)
    attention.push({
      icon: <Wrench className="size-5 text-warning-text" aria-hidden />,
      title: `${notReady.length} ${notReady.length === 1 ? 'agente sin preparar' : 'agentes sin preparar'}`,
      detail: `${notReady.map((a) => a.name).join(', ')}: no reciben trabajo hasta completar su preparación.`,
      href: '#oficina',
      cta: 'Preparar',
    });

  return (
    <>
      <PageHeader
        title="Inicio"
        purpose="Qué necesita tu decisión hoy. Si solo tienes un minuto, mira esta página."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <a
          href="#aprobaciones"
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Kpi
            label="Esperan tu decisión"
            value={String(items.length)}
            hint={items.length ? 'Ver la bandeja' : 'Bandeja al día'}
            icon={<Hourglass />}
          />
        </a>
        <a
          href="#oficina"
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Kpi
            label="Agentes listos"
            value={`${readyCount} de ${agents.length}`}
            hint={
              readyCount === agents.length
                ? 'Todo el equipo puede trabajar'
                : 'Completa su preparación en la Oficina'
            }
            icon={<UsersRound />}
          />
        </a>
        <a
          href="#productos"
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Kpi
            label="Productos activos"
            value={String(active.length)}
            hint={`${products.length - active.length} descartados`}
            icon={<Box />}
          />
        </a>
      </div>

      {attention.length ? (
        <section className="mt-8 space-y-3" aria-label="Necesita tu atención">
          {attention.map((a) => (
            <a
              key={a.title}
              href={a.href}
              className="group flex items-center gap-4 rounded-xl border border-warning/40 bg-warning-soft/60 px-5 py-4 hover:border-warning"
            >
              {a.icon}
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-text">{a.title}</span>
                <span className="block text-sm text-text-2">{a.detail}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-accent-text">
                {a.cta}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </a>
          ))}
        </section>
      ) : null}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Próximo paso de cada producto</CardTitle>
            <a href="#productos" className="text-sm text-accent-text hover:underline">
              Todos los productos
            </a>
          </CardHeader>
          <CardContent className="p-0 pt-2">
            {withNext.length ? (
              <ul className="divide-y divide-border">
                {withNext.map((p) => (
                  <li key={p.id}>
                    <a href={productHref(p.id)} className="block px-5 py-3.5 hover:bg-surface-2">
                      <span className="flex items-center gap-2">
                        <span className="tabular text-xs text-text-3">{p.id}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {p.name}
                        </span>
                        <StatusBadge status={p.status} kind="product" />
                      </span>
                      <span className="mt-1 line-clamp-2 block text-sm text-text-2">
                        {p.next_step}
                      </span>
                      {p.next_step_owner ? (
                        <span className="mt-0.5 block text-xs text-text-3">
                          Responsable: {p.next_step_owner}
                        </span>
                      ) : null}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-text-3">
                Ningún producto tiene un paso pendiente.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Últimas decisiones</CardTitle>
            <a href="#aprobaciones-historial" className="text-sm text-accent-text hover:underline">
              Historial completo
            </a>
          </CardHeader>
          <CardContent className="p-0 pt-2">
            <ul className="divide-y divide-border">
              {[...decisions]
                .reverse()
                .slice(0, 6)
                .map((d) => (
                  <li key={d.decided_on + d.decision} className="px-5 py-3">
                    <p className="text-sm">{d.decision}</p>
                    <p className="tabular mt-0.5 text-xs text-text-3">
                      {d.decided_on} · {d.who_label}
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
