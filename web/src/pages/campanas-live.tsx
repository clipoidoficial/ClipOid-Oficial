import { Megaphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/app/shell';
import { productHref } from '@/app/route';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { isPreview, supabase } from '@/lib/supabase';
import { formatUsd } from '@/lib/utils';

type Status = 'borrador' | 'creada_en_pausa' | 'activa' | 'pausada';
const STATUS: Record<Status, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }> =
  {
    borrador: { label: 'Aprobada · sin crear en Meta', tone: 'neutral' },
    creada_en_pausa: { label: 'En Meta · en pausa', tone: 'info' },
    activa: { label: 'Activa · gastando', tone: 'success' },
    pausada: { label: 'Pausada', tone: 'warning' },
  };

interface Row {
  id: string;
  name: string;
  product_id: string;
  status: Status;
  approved_budget_usd: number;
  is_demo: boolean;
  created_at: string;
  product: { name: string } | null;
  account: { name: string; meta_account_id: string | null } | null;
}

export function CampanasPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(!isPreview);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('campaigns')
      .select(
        'id,name,product_id,status,approved_budget_usd,is_demo,created_at,product:products(name),account:ad_accounts(name,meta_account_id)',
      )
      .order('created_at', { ascending: false });
    setRows((data ?? []) as unknown as Row[]);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel('campanas')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campaigns' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);

  return (
    <>
      <PageHeader
        title="Campañas"
        purpose="Cuánto se gasta, qué resultados da y cuándo hay que parar. El gasto solo lo activa un socio, aquí."
      />
      {!loading && rows.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
              <Megaphone className="size-6" aria-hidden />
            </span>
            <p className="font-medium text-text">Aún no hay campañas</p>
            <p className="mt-1 max-w-md text-sm text-text-2">
              La primera aparece cuando apruebes la especificación de campaña de Max para un
              producto. Se crea siempre en pausa.
            </p>
            <a href="#guia-campanas" className="mt-4 text-sm text-accent-text hover:underline">
              Ver cómo funcionará →
            </a>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-2/60 text-left text-xs text-text-3">
              <tr>
                <th className="px-5 py-3 font-medium">Campaña</th>
                <th className="px-5 py-3 font-medium">Cuenta</th>
                <th className="px-5 py-3 font-medium">Estado</th>
                <th className="px-5 py-3 text-right font-medium">Presupuesto aprobado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-text">
                      {r.name} {r.is_demo ? <Badge tone="info">DEMO</Badge> : null}
                    </p>
                    <a
                      href={productHref(r.product_id)}
                      className="text-xs text-text-3 hover:underline"
                    >
                      {r.product_id} · {r.product?.name}
                    </a>
                  </td>
                  <td className="px-5 py-3 text-text-2">{r.account?.name ?? 'Sin asignar'}</td>
                  <td className="px-5 py-3">
                    <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                  </td>
                  <td className="tabular px-5 py-3 text-right">
                    {formatUsd(r.approved_budget_usd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
