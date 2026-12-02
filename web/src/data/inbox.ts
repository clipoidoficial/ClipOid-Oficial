/**
 * Bandeja de aprobación: entregas de los agentes que esperan la decisión de un socio.
 * Producción: tabla `deliverables` en tiempo real. Vista previa: dos entregas DEMO.
 */
import { useCallback, useEffect, useState } from 'react';
import { isPreview, supabase } from '@/lib/supabase';

export type DeliverableType =
  | 'brief'
  | 'mapa_nicho'
  | 'landing'
  | 'creativo'
  | 'spec_campana'
  | 'reporte'
  | 'informe_ronda'
  | 'documento';

export const DELIVERABLE_LABEL: Record<DeliverableType, string> = {
  informe_ronda: 'Informe de ronda',
  brief: 'Brief de producto',
  mapa_nicho: 'Mapa del nicho',
  landing: 'Landing',
  creativo: 'Creativos',
  spec_campana: 'Especificación de campaña',
  reporte: 'Reporte de campaña',
  documento: 'Documento',
};

/** Las campañas y reportes solo se deciden en el panel; el resto también por Telegram. */
export const PANEL_ONLY: DeliverableType[] = ['spec_campana', 'reporte'];

export interface PolicyCheck {
  rule: string;
  status: 'ok' | 'revisar' | 'falla';
  note?: string;
}
export interface InboxItem {
  id: string;
  type: DeliverableType;
  version: number;
  title: string | null;
  content: Record<string, unknown>;
  content_md: string | null;
  files: { name?: string; url?: string }[];
  policy_checklist: PolicyCheck[] | null;
  created_at: string;
  product_id: string | null;
  is_demo: boolean;
  agent: string;
  task_title: string;
  product_name: string | null;
  rejections: { comment: string; created_at: string }[];
}

const PREVIEW: InboxItem[] = [
  {
    id: 'demo-1',
    type: 'brief',
    version: 1,
    title: 'Brief · Producto de ejemplo',
    content: {},
    content_md:
      '## Resumen\nProducto de ejemplo para ver cómo se revisa una entrega.\n\n- **Precio:** 247,00 US$ [C]\n- **Comisión:** 50 % [C]\n- **CPA objetivo:** 79,09 US$ frente a 50,00 US$ realista\n\n## Siguiente acción\nAprobar el brief para que Iris estudie el nicho.',
    files: [],
    policy_checklist: [
      { rule: 'CPA objetivo ≥ CPA realista', status: 'ok' },
      { rule: 'Precio y comisión comprobados', status: 'ok' },
      {
        rule: 'Reembolso comprobado',
        status: 'revisar',
        note: 'Falta confirmarlo con el productor',
      },
    ],
    created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
    product_id: 'R0-01',
    is_demo: true,
    agent: 'cazador',
    task_title: 'Ronda de búsqueda',
    product_name: 'Producto de ejemplo',
    rejections: [],
  },
  {
    id: 'demo-2',
    type: 'mapa_nicho',
    version: 2,
    title: 'Mapa del nicho · Oficio de ejemplo',
    content: {},
    content_md:
      '## Ángulos\n1. Identidad: «vive de tu oficio».\n2. Dolor: «sueldo que no alcanza».\n\n## Competencia\n3 anunciantes con anuncios activos más de 30 días.',
    files: [],
    policy_checklist: null,
    created_at: new Date(Date.now() - 95 * 60_000).toISOString(),
    product_id: 'R0-01',
    is_demo: true,
    agent: 'inteligencia_ads',
    task_title: 'Mapa del nicho',
    product_name: 'Producto de ejemplo',
    rejections: [{ comment: 'Faltan anuncios de TikTok.', created_at: new Date().toISOString() }],
  },
];

interface Row extends Omit<InboxItem, 'agent' | 'task_title' | 'product_name' | 'rejections'> {
  task_id: string;
  task: { agent: string; title: string } | null;
  product: { name: string } | null;
}

export function useInbox() {
  const [items, setItems] = useState<InboxItem[]>(isPreview ? PREVIEW : []);
  const [loading, setLoading] = useState(!isPreview);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('deliverables')
      .select(
        'id,type,version,title,content,content_md,files,policy_checklist,created_at,product_id,is_demo,task_id,task:tasks(agent,title),product:products(name)',
      )
      .eq('status', 'esperando_aprobacion')
      .order('created_at');
    const rows = (data ?? []) as unknown as Row[];
    // Comentarios de rechazos anteriores de la misma tarea (lo que se pidió cambiar)
    const taskIds = [...new Set(rows.map((r) => r.task_id))];
    const rej: Record<string, { comment: string; created_at: string }[]> = {};
    if (taskIds.length) {
      const { data: prev } = await supabase
        .from('deliverables')
        .select('task_id, approvals(decision, comment, created_at)')
        .in('task_id', taskIds)
        .eq('status', 'rechazada');
      for (const d of (prev ?? []) as {
        task_id: string;
        approvals: { decision: string; comment: string; created_at: string }[];
      }[])
        for (const a of d.approvals)
          if (a.decision === 'rechazada')
            (rej[d.task_id] ??= []).push({ comment: a.comment, created_at: a.created_at });
    }
    setItems(
      rows.map((r) => ({
        ...r,
        files: Array.isArray(r.files) ? r.files : [],
        agent: r.task?.agent ?? '',
        task_title: r.task?.title ?? '',
        product_name: r.product?.name ?? null,
        rejections: rej[r.task_id] ?? [],
      })),
    );
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`bandeja-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deliverables' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);

  const decide = async (id: string, decision: 'aprobada' | 'rechazada', comment?: string) => {
    if (isPreview || !supabase) {
      setItems((xs) => xs.filter((x) => x.id !== id));
      return null;
    }
    const { error } = await supabase
      .from('approvals')
      .insert({ deliverable_id: id, decision, comment: comment?.trim() || null, channel: 'panel' });
    if (error) return error.message;
    await load();
    return null;
  };

  return { items, loading, decide, reload: load };
}

// ---------------------------------------------------------------------------
// Historial: todo lo que ya se decidió, con quién, cuándo y por qué
export interface Decision {
  decision: 'aprobada' | 'rechazada';
  comment: string | null;
  channel: 'panel' | 'telegram';
  at: string;
  by: string;
}
export interface HistoryItem extends InboxItem {
  status: 'aprobada' | 'rechazada' | 'cancelada';
  decided_at: string | null;
  decision: Decision | null;
}

const PREVIEW_HISTORY: HistoryItem[] = [
  {
    ...(PREVIEW[0] as InboxItem),
    id: 'demo-h1',
    type: 'informe_ronda',
    title: 'R0 · Informe de ronda de ejemplo',
    product_id: null,
    product_name: null,
    task_title: 'Ronda de prueba',
    content_md:
      '## Resumen\nRonda de ejemplo: 5 productos revisados, ninguno pasa la puerta.\n\n## Recomendación\nCambiar de nicho en la próxima ronda.',
    policy_checklist: null,
    status: 'aprobada',
    decided_at: new Date(Date.now() - 26 * 3600_000).toISOString(),
    decision: {
      decision: 'aprobada',
      comment: null,
      channel: 'panel',
      at: new Date(Date.now() - 26 * 3600_000).toISOString(),
      by: 'Socio (DEMO)',
    },
  },
  {
    ...(PREVIEW[1] as InboxItem),
    id: 'demo-h2',
    version: 1,
    rejections: [],
    status: 'rechazada',
    decided_at: new Date(Date.now() - 50 * 3600_000).toISOString(),
    decision: {
      decision: 'rechazada',
      comment: 'Faltan anuncios de TikTok.',
      channel: 'panel',
      at: new Date(Date.now() - 50 * 3600_000).toISOString(),
      by: 'Socio (DEMO)',
    },
  },
];

interface HistoryRow extends Row {
  status: HistoryItem['status'];
  decided_at: string | null;
  approvals: {
    decision: Decision['decision'];
    comment: string | null;
    channel: Decision['channel'];
    created_at: string;
    approver: { full_name: string | null; email: string } | null;
  }[];
}

export function useHistory(limit = 200) {
  const [items, setItems] = useState<HistoryItem[]>(isPreview ? PREVIEW_HISTORY : []);
  const [loading, setLoading] = useState(!isPreview);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('deliverables')
      .select(
        'id,type,version,title,content,content_md,files,policy_checklist,created_at,decided_at,status,product_id,is_demo,task_id,task:tasks(agent,title),product:products(name),approvals(decision,comment,channel,created_at,approver:profiles(full_name,email))',
      )
      .in('status', ['aprobada', 'rechazada', 'cancelada'])
      .order('decided_at', { ascending: false, nullsFirst: false })
      .limit(limit);
    setItems(
      ((data ?? []) as unknown as HistoryRow[]).map((r) => {
        const a = [...(r.approvals ?? [])].sort((x, y) =>
          y.created_at.localeCompare(x.created_at),
        )[0];
        return {
          ...r,
          files: Array.isArray(r.files) ? r.files : [],
          agent: r.task?.agent ?? '',
          task_title: r.task?.title ?? '',
          product_name: r.product?.name ?? null,
          rejections: [],
          decision: a
            ? {
                decision: a.decision,
                comment: a.comment,
                channel: a.channel,
                at: a.created_at,
                by: a.approver?.full_name || a.approver?.email || 'un socio',
              }
            : null,
        };
      }),
    );
    setLoading(false);
  }, [limit]);
  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    const client = supabase;
    const ch = client
      .channel(`historial-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'deliverables' },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);
  return { items, loading, reload: load };
}
