import {
  BookMarked,
  MessagesSquare,
  ExternalLink,
  FlaskConical,
  LayoutTemplate,
  Plus,
  Send,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useData } from '@/data/store';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type Kind = 'referente' | 'plantilla' | 'aprendizaje';
const AGENT_NAMES: Record<string, string> = {
  cazador: 'Hugo',
  inteligencia_ads: 'Iris',
  landing: 'Lola',
  creativos: 'Coco',
  pauta_meta: 'Max',
};
interface Item {
  id: string;
  kind: Kind | 'feedback';
  from_agent?: string | null;
  product_id?: string | null;
  title: string;
  url: string | null;
  notes: string | null;
  evidence: string | null;
  source: 'socio' | 'agente';
  created_at: string;
}

const KINDS: {
  id: Kind;
  label: string;
  icon: typeof BookMarked;
  help: string;
  example: { title: string; url: string; notes: string; evidence: string };
}[] = [
  {
    id: 'referente',
    label: 'Referente',
    icon: BookMarked,
    help: 'Un ejemplo que funciona y por qué. El agente lo estudia antes de trabajar.',
    example: {
      title: 'Página de captación de la competencia',
      url: 'https://…',
      notes: 'Titular con la transformación, vídeo corto arriba, un solo botón',
      evidence: '34 días con anuncios activos',
    },
  },
  {
    id: 'plantilla',
    label: 'Plantilla',
    icon: LayoutTemplate,
    help: 'Una estructura aprobada que el agente rellena en lugar de inventar.',
    example: {
      title: 'Captación para lanzamiento · versión 1',
      url: '',
      notes: 'Titular · promesa de la clase · 3 aprendizajes · formulario · aviso legal',
      evidence: '',
    },
  },
  {
    id: 'aprendizaje',
    label: 'Aprendizaje',
    icon: FlaskConical,
    help: 'Lo que ya probasteis y qué pasó, con números.',
    example: {
      title: 'El gancho de identidad superó al de dolor',
      url: '',
      notes: 'Usarlo como primera opción en oficios',
      evidence: 'CTR del gancho A frente al B (producto, mes)',
    },
  },
];

const SAMPLE: Item[] = [
  {
    id: 's1',
    kind: 'referente',
    title: 'DEMO · Captación de clase gratuita (competidor del nicho)',
    url: 'https://ejemplo.com/clase',
    notes: 'Titular con la transformación; formulario de un campo',
    evidence: 'DEMO · días con anuncios activos',
    source: 'agente',
    created_at: new Date().toISOString(),
  },
];

const field =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none placeholder:text-text-3 focus:border-accent focus:ring-2 focus:ring-accent/15';

/** Conocimiento del agente: lo que necesita saber para hacer bien su trabajo. */
export function AgentKnowledge({ agentKey, agentName }: { agentKey: string; agentName: string }) {
  const [items, setItems] = useState<Item[]>(isPreview ? SAMPLE : []);
  const [kind, setKind] = useState<Kind>('referente');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: '', url: '', notes: '', evidence: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('agent_knowledge')
      .select('*')
      .eq('agent', agentKey)
      .eq('active', true)
      .order('created_at', { ascending: false });
    setItems((data ?? []) as Item[]);
  }, [agentKey]);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const row = {
      agent: agentKey,
      kind,
      title: form.title.trim(),
      url: form.url.trim() || null,
      notes: form.notes.trim() || null,
      evidence: form.evidence.trim() || null,
    };
    if (isPreview || !supabase) {
      setItems((xs) => [
        { ...row, id: String(Date.now()), source: 'socio', created_at: new Date().toISOString() },
        ...xs,
      ]);
    } else {
      setBusy(true);
      const { error } = await supabase.from('agent_knowledge').insert(row);
      setBusy(false);
      if (error)
        return toast.error('No se pudo guardar', {
          description: /check/.test(error.message)
            ? 'El enlace debe empezar por https://'
            : error.message,
        });
      void load();
    }
    toast.success(`${agentName} lo tendrá en cuenta desde su próxima tarea`);
    setForm({ title: '', url: '', notes: '', evidence: '' });
    setAdding(false);
  };
  const archive = async (id: string) => {
    if (isPreview || !supabase) return setItems((xs) => xs.filter((x) => x.id !== id));
    await supabase.from('agent_knowledge').update({ active: false }).eq('id', id);
    void load();
  };

  const k = KINDS.find((x) => x.id === kind) ?? KINDS[0];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-sm">
        <span className="text-text-2">
          Un manual dice <strong className="text-text">cómo</strong> trabajar; esto le dice a{' '}
          {agentName} <strong className="text-text">qué funciona</strong>. Lo lee antes de cada
          tarea.
        </span>
        {!adding ? (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Añadir
          </Button>
        ) : null}
      </div>

      {adding && k ? (
        <Card className="border-accent/40">
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {KINDS.map((x) => (
                <button
                  key={x.id}
                  onClick={() => setKind(x.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm',
                    kind === x.id
                      ? 'border-accent bg-accent-soft font-medium text-accent-text'
                      : 'border-border text-text-2',
                  )}
                >
                  <x.icon className="size-4" aria-hidden />
                  {x.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-text-2">{k.help}</p>
            <input
              id="k-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={`Título · ej.: ${k.example.title}`}
              className={cn(field, 'h-10')}
            />
            {kind !== 'aprendizaje' ? (
              <input
                id="k-url"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="Enlace (https://…)"
                className={cn(field, 'h-10')}
              />
            ) : null}
            <textarea
              id="k-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
              placeholder={`${kind === 'plantilla' ? 'Estructura' : 'Por qué funciona / qué copiar'} · ej.: ${k.example.notes}`}
              className={cn(field, 'py-2.5')}
            />
            {kind !== 'plantilla' ? (
              <input
                id="k-evidence"
                value={form.evidence}
                onChange={(e) => setForm({ ...form, evidence: e.target.value })}
                placeholder={`Dato que lo respalda · ej.: ${k.example.evidence}`}
                className={cn(field, 'h-10')}
              />
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Cancelar
              </Button>
              <Button
                loading={busy}
                disabled={form.title.trim().length < 3}
                onClick={() => void save()}
              >
                <Send aria-hidden />
                Guardar
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {items.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((it) => {
            const meta = KINDS.find((x) => x.id === it.kind);
            const Icon = it.kind === 'feedback' ? MessagesSquare : (meta?.icon ?? BookMarked);
            const from = it.from_agent ? (AGENT_NAMES[it.from_agent] ?? it.from_agent) : null;
            return (
              <Card key={it.id}>
                <CardContent className="space-y-2">
                  <div className="flex items-start gap-2">
                    <Icon className="mt-0.5 size-4 shrink-0 text-text-3" aria-hidden />
                    <p className="flex-1 text-sm font-medium">{it.title}</p>
                    <Badge
                      tone={
                        it.kind === 'aprendizaje'
                          ? 'success'
                          : it.kind === 'plantilla'
                            ? 'accent'
                            : 'info'
                      }
                    >
                      {it.kind === 'feedback' ? `De ${from ?? 'un agente'}` : meta?.label}
                    </Badge>
                  </div>
                  {it.notes ? <p className="text-sm text-text-2">{it.notes}</p> : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-3">
                    {it.evidence ? <span>Dato: {it.evidence}</span> : null}
                    {it.url ? (
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-accent-text hover:underline"
                      >
                        Abrir
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ) : null}
                    {it.product_id ? <span>{it.product_id}</span> : null}
                    <span>
                      {it.kind === 'feedback'
                        ? `Retroalimentación de ${from ?? 'un agente'}`
                        : it.source === 'agente'
                          ? 'Lo encontró un agente'
                          : 'Lo añadió un socio'}
                    </span>
                    <button
                      onClick={() => void archive(it.id)}
                      className="ml-auto hover:text-danger-text"
                    >
                      Archivar
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : !adding ? (
        <Card>
          <EmptyState
            title={`${agentName} aún no tiene conocimiento`}
            description="Añade ejemplos que funcionan, plantillas aprobadas o aprendizajes con datos. Iris también irá guardando lo que encuentre en la competencia."
            action={
              <Button onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                Añadir el primero
              </Button>
            }
          />
        </Card>
      ) : null}
    </div>
  );
}

/** Encargar una tarea a un agente: entra en su cola y la hará en su próxima ejecución. */
export function TaskForm({ agentKey, agentName }: { agentKey: string; agentName: string }) {
  const { products } = useData();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [product, setProduct] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (isPreview || !supabase) {
      toast.success(`Vista previa: ${agentName} recibiría la tarea`);
      return;
    }
    setBusy(true);
    const { error } = await supabase.from('tasks').insert({
      agent: agentKey,
      title: title.trim(),
      extra_instructions: notes.trim() || null,
      product_id: product || null,
      priority: urgent ? 85 : 50,
      status: 'lista',
    });
    setBusy(false);
    if (error) return toast.error('No se pudo encargar', { description: error.message });
    toast.success(`Tarea encargada a ${agentName}`, {
      description: 'La hará en su próxima ejecución.',
    });
    setTitle('');
    setNotes('');
  };
  return (
    <Card>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-2">
          La tarea entra en la cola de {agentName}. Cuando termine, verás la entrega en
          Aprobaciones.
        </p>
        <input
          id="t-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Qué quieres que haga · ej.: Ronda nueva en nichos de oficios con lanzamiento"
          className={cn(field, 'h-10')}
        />
        <textarea
          id="t-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Instrucciones o contexto (opcional)"
          className={cn(field, 'py-2.5')}
        />
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Producto"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className={cn(field, 'h-10 w-auto')}
          >
            <option value="">Sin producto concreto</option>
            {products
              .filter((p) => p.status !== 'descartado')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.name}
                </option>
              ))}
          </select>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
            Prioridad alta
          </label>
          <Button
            className="ml-auto"
            loading={busy}
            disabled={title.trim().length < 5}
            onClick={() => void send()}
          >
            <Send aria-hidden />
            Encargar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
