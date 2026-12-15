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
      '## Resumen\nProducto de ejemplo para ver cómo se revisa una entrega.\n\n- **Precio:** 247,00 US$ [C]\n- **Comisión:** 50 % [C]\n- **CPA objetivo:** 79,09 US$ frente a 50,00 US$ realista\n\n## Siguiente acción\nEl brief pasa directo a Iris, que estudia el nicho.',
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
    title: 'Mapa del nicho · Oficio de ejemplo · Pasa con condiciones',
    content: {
      product_id: 'R0-01',
      markets: ['CO', 'MX'],
      verdict: {
        decision: 'avanzar_con_condiciones',
        confidence: 'media',
        reasons: [
          'El anuncio de identidad gana con 4 señales (no solo días) y nadie usa el de autoridad',
          'El nicho se calienta: 6 anuncios nuevos esta semana',
        ],
        conditions: ['Evitar el antes y después: riesgo de políticas'],
      },
      prediction: { ctr_pct: [0.9, 1.6], cpa_usd: [45, 70], basis: 'Lanzamientos en LatAm' },
      hugo_check: {
        claims_checked: 3,
        contradicted: 1,
        items: [
          {
            claim: 'Precio del checkout',
            hugo: '247 US$',
            iris: '197 US$ en vista Colombia',
            status: 'contradicho',
            impact: 'alto',
          },
          {
            claim: 'Meta permitido por el productor',
            hugo: 'Sí, sin rostro del productor',
            status: 'confirmado',
          },
          { claim: 'Garantía', hugo: '7 días', status: 'no_verificable' },
        ],
      },
      ads_analyzed: 18,
      ads: [
        {
          advertiser: 'Escuela del Oficio',
          is_producer: true,
          days_active: 41,
          variants: 3,
          format: 'reel',
          hook: 'Dejé la oficina y hoy vivo de mi taller',
          angle_type: 'identidad',
          verdict: 'ganador',
          winner_score: 85,
          winner_signals: ['longevidad', 'variantes', 'creativo_replicado', 'interaccion'],
          verdict_why:
            '3 versiones activas, 2 afiliados copian el gancho y los comentarios preguntan cómo inscribirse',
        },
        {
          advertiser: 'Afiliado A',
          is_producer: false,
          days_active: 26,
          format: 'carrusel',
          hook: '5 errores que te hacen cobrar poco',
          angle_type: 'dolor',
          verdict: 'prometedor',
          winner_score: 55,
          winner_signals: ['longevidad', 'escala_anunciante'],
          verdict_why: 'Lleva 26 días, pero sin versiones nuevas: hay que volver a mirarlo',
        },
        {
          advertiser: 'Afiliado B',
          is_producer: false,
          days_active: 4,
          format: 'imagen',
          hook: 'Gana 3.000 US$ al mes',
          angle_type: 'deseo',
          verdict: 'perdedor',
          winner_score: 10,
          verdict_why: 'Se apagó a los 4 días y no volvió a salir',
        },
      ],
      deep_dives: [
        {
          advertiser: 'Escuela del Oficio',
          landing_url: 'https://example.com/clase-gratis',
          page_type: 'captación para clase gratuita',
          headline: 'En 3 clases aprendes el oficio y consigues tu primer cliente',
          key_words: ['vive de tu oficio', 'sin experiencia', 'primer cliente'],
          media: ['video con rostro', 'testimonios en video'],
          video_seconds: 420,
          proof: ['12 alumnos con nombre y rostro', 'garantía de 7 días visible'],
          cta: 'Reserva tu lugar (aparece 4 veces)',
          price_shown: false,
          coherent_with_ad: true,
          why_it_works:
            'Repite las palabras del cliente y muestra alumnos reales en los primeros 30 segundos',
        },
      ],
      content_patterns: {
        winning_formats: ['Reel con rostro 20–35 s', 'Carrusel educativo'],
        losing_formats: ['Imagen con cifras de ingresos'],
        reading:
          'En este nicho venden las personas reales: los creativos con rostro duran el triple.',
      },
      timing: {
        winners: 1,
        quick_deaths: 1,
        new_last_7_days: 6,
        reading: 'Nicho caliente: 6 anuncios nuevos esta semana, coincide con el carrito abierto.',
      },
      offer_score: {
        total: 13,
        criteria: [
          { name: 'Promesa', score: 2, evidence: 'Clara y anunciable' },
          { name: 'Prueba', score: 0, evidence: 'Testimonios sin nombre ni rostro' },
          { name: 'Precio y forma de pago', score: 2, evidence: '12 cuotas y precio en COP' },
          { name: 'Garantía y riesgo', score: 1, evidence: '7 días, sin datos de reembolso' },
        ],
      },
      targeting: {
        countries: ['CO', 'MX'],
        age: '25-50',
        approach: 'amplio',
        tag: 'E',
        why: 'Los ganadores hablan a adultos con empleo que buscan un oficio propio.',
      },
      recommendation: [
        {
          priority: 1,
          angle: 'Del empleado al dueño de su taller',
          format: 'reel',
          hook_example: 'A los 35 dejé de pedir permiso para salir temprano',
          why: 'Es el ángulo de los 3 anuncios más longevos',
        },
        {
          priority: 2,
          angle: 'Cobra lo que vale tu trabajo',
          format: 'carrusel',
          why: 'Dolor con 26 días activo en un afiliado',
        },
        {
          priority: 3,
          angle: 'El maestro que nadie te presentó',
          format: 'reel',
          why: 'Hueco: nadie usa la autoridad del productor',
        },
      ],
      handoff: {
        lola: {
          promise: 'Aprende el oficio y consigue tus primeros clientes',
          objections: ['¿Sirve sin experiencia?', '¿Cuánto cuestan los materiales?'],
          page_type: 'Captación para clase gratuita',
        },
        coco: {
          winning_hooks: ['Dejé la oficina…', '5 errores que…'],
          formats: ['Reel 20–35 s'],
          gap: 'Autoridad del productor',
          do_not_say: ['Cifras de ingresos', 'Antes y después'],
        },
        max: {
          countries: ['CO', 'MX'],
          age: '25-50',
          approach: 'amplio',
          test_order: ['Identidad', 'Dolor', 'Autoridad'],
          expected_cpa_usd: [45, 70],
        },
      },
      policy_risks: ['Antes y después del taller puede leerse como promesa de resultados'],
    },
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
    content: {
      round_id: 'R0',
      niche: 'Abierta (todas las categorías) · DEMO',
      reviewed: 25,
      candidates: [
        {
          id: 'R0-01',
          why: 'DEMO · Oficio con demanda estable, 96 reseñas recientes y comisión alta: deja margen incluso con un CPA conservador.',
          signals: 'Hotmart 81° · 4,9★ (96)',
          ad_angle: 'DEMO · Aprender un oficio desde casa con resultados visibles en semanas.',
          risks: ['DEMO · Promesa de ingresos a vigilar en los anuncios'],
        },
      ],
      passed_gate: [],
      pending_partner_ok: [
        {
          action: 'Afiliarse a R0-01 (1 clic)',
          why: 'DEMO · Desbloquea reembolsos, garantía y forma de pago',
        },
      ],
      next_actions: [
        { owner: 'Socio', action: 'Afiliarse a R0-01' },
        { owner: 'Cazador', action: 'Completar R0-01 y entregar su brief si pasa' },
      ],
      allocation: [
        {
          platform: 'hotmart',
          explored: 4,
          deep: 10,
          why: 'DEMO · Mejores señales en el ranking «Más calientes»',
        },
        {
          platform: 'clickbank',
          explored: 4,
          deep: 3,
          why: 'DEMO · Gravity alta pero ganancia por venta baja',
        },
        {
          platform: 'whop',
          explored: 4,
          deep: 0,
          why: 'DEMO · Sin ofertas digitales en nichos permitidos',
        },
      ],
      self_review: {
        funnel: { reviewed: 25, passed_quick_filter: 6, analyzed: 3, passed_gate: 0 },
        changed_from_last_round: 'DEMO · Dejé mascotas fuera por el cero de la ronda anterior.',
        next_time: 'DEMO · Empezar por ClickBank en inglés.',
      },
      limitations: ['DEMO · Reembolsos y garantía solo se ven tras afiliarse'],
      discarded: [{ name: 'Producto X (DEMO)', reason: 'Reseñas de hace más de 12 meses' }],
      recommendation:
        'DEMO · Afiliarse primero a R0-01: margen estimado de 24,8 US$ sobre el CPA realista.',
    },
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
