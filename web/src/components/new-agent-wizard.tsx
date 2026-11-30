import DOMPurify from 'dompurify';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { keyFromName } from '@/data/agents-registry';
import { guideFor } from '@/data/manual-guide';
import { joinSections, splitSections } from '@/data/manuals';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { HAIR_STYLES, NEW_AGENT_LOOK, SHIRT_COLORS, type Look } from '@/office/model';

const field =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none transition-colors placeholder:text-text-3 focus:border-accent focus:ring-2 focus:ring-accent/15';

interface Draft {
  name: string;
  role: string;
  tagline: string;
  profile: string;
  look: Look;
  mission: string;
  kpis: { label: string; target: string }[];
  sources: string[];
  steps: { title: string; detail: string }[];
  deliverable: 'documento' | 'reporte';
  fields: string[];
  approval: 'panel_o_telegram' | 'solo_panel';
  quality: string[];
  escalate: string[];
  rules: string[];
}

// Ejemplo completo para no empezar de cero: un agente de atención a compradores
const START: Draft = {
  name: '',
  role: '',
  tagline: '',
  profile: '',
  look: NEW_AGENT_LOOK,
  mission: '',
  kpis: [{ label: '', target: '' }],
  sources: [],
  steps: [
    { title: '', detail: '' },
    { title: '', detail: '' },
    { title: '', detail: '' },
  ],
  deliverable: 'documento',
  fields: [],
  approval: 'panel_o_telegram',
  quality: ['', '', ''],
  escalate: [''],
  rules: [''],
};

const EXAMPLE: Draft = {
  name: 'Sofía',
  role: 'Atención a compradores',
  tagline: 'Responde las dudas de quien está a punto de comprar.',
  profile:
    'Especialista en atención al cliente de infoproductos. Responde con claridad y empatía, sin prometer lo que el curso no garantiza. Sabe cuándo una duda es en realidad una objeción de compra.',
  look: {
    hair: 'largo',
    hairColor: '#6b3f25',
    skin: '#f1c7a3',
    shirt: '#0891b2',
    accessory: 'ninguno',
  },
  mission: 'Convertir las dudas de los interesados en respuestas claras que les ayuden a decidir.',
  kpis: [
    { label: 'Dudas respondidas', target: '100% en menos de 24 h' },
    { label: 'Respuestas con información verificada', target: '100%' },
  ],
  sources: [
    'Brief aprobado del producto',
    'Preguntas recibidas de interesados',
    'Página de venta del productor',
  ],
  steps: [
    {
      title: 'Leer las preguntas',
      detail: 'Agrupa las preguntas por tema (precio, contenido, acceso, garantía).',
    },
    {
      title: 'Buscar la respuesta',
      detail:
        'Usa solo el brief y la página del productor; si no está, márcalo como no disponible.',
    },
    {
      title: 'Redactar',
      detail: 'Respuestas cortas, en segunda persona, sin promesas de resultados.',
    },
  ],
  deliverable: 'documento',
  fields: ['pregunta', 'respuesta', 'fuente'],
  approval: 'panel_o_telegram',
  quality: [
    'Cada respuesta cita su fuente',
    'Ninguna respuesta promete ingresos',
    'Se entiende en 30 segundos',
  ],
  escalate: ['La pregunta pide un dato que no está en ninguna fuente'],
  rules: ['No responder sobre reembolsos sin confirmar la política del productor'],
};

const STEPS = [
  'Personaje',
  'Misión',
  'Fuentes',
  'Proceso',
  'Entrega',
  'Reglas',
  'Revisar',
] as const;

const clean = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);

export function buildManual(d: Draft): string {
  const deliverableJson = JSON.stringify(
    Object.fromEntries(clean(d.fields).map((f) => [f.replace(/\s+/g, '_').toLowerCase(), '…'])),
    null,
    2,
  );
  const kpis = d.kpis.filter((k) => k.label.trim());
  return `# Agente · ${d.name.trim()} — ${d.role.trim()}

> Lee primero \`_protocolo.md\`. Si algo de este manual lo contradice, manda el protocolo.

## Perfil

${d.profile.trim()}

## Misión

${d.mission.trim()}

### Resultado que se espera

| Indicador | Objetivo |
| --- | --- |
${kpis.map((k) => `| ${k.label.trim()} | ${k.target.trim() || 'Por definir'} |`).join('\n')}

## Entradas

${clean(d.sources)
  .map((s) => `- ${s}`)
  .join('\n')}
- \`task.extra_instructions\`: lo que pidió un socio al encargar la tarea.

## Proceso

${d.steps
  .filter((s) => s.title.trim())
  .map((s, i) => `${i + 1}. **${s.title.trim()}.** ${s.detail.trim()}`)
  .join('\n')}

## Pasos de progreso

| Paso | Ejemplo de mensaje |
| --- | --- |
${d.steps
  .filter((s) => s.title.trim())
  .map((s, i) => `| \`paso_${i + 1}\` | «${s.title.trim()}» |`)
  .join('\n')}
| \`entrega\` | «${d.deliverable === 'reporte' ? 'Reporte' : 'Documento'} entregado para aprobación» |

## Entregable: \`${d.deliverable}\`

\`agent_submit_deliverable(run_id, task_id, '${d.deliverable}', '<título>', <contenido>, <markdown>)\`

Se aprueba ${d.approval === 'solo_panel' ? 'solo en el panel' : 'en el panel o en Telegram'}.

\`\`\`json
${deliverableJson}
\`\`\`

## Criterios de calidad

${clean(d.quality)
  .map((q) => `- ${q}`)
  .join('\n')}

## Escala a un socio cuando

${
  clean(d.escalate)
    .map((q) => `- ${q}`)
    .join('\n') || '- La tarea no se puede completar con la información disponible.'
}

## Prohibiciones

- NUNCA inventar precios, comisiones, reembolsos ni métricas.
- Sin aprobación de un socio no se avanza.
${clean(d.rules)
  .map((q) => `- ${q}`)
  .join('\n')}
`;
}

export function NewAgentWizard({
  takenKeys,
  takenNames,
  onClose,
  onCreated,
}: {
  takenKeys: string[];
  takenNames: string[];
  onClose: () => void;
  onCreated: (key: string, d: Draft) => void;
}) {
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(START);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const manual = useMemo(() => buildManual(d), [d]);
  const quality = useMemo(
    () =>
      splitSections(manual)
        .sections.map((s) => ({ g: guideFor(s.title), s }))
        .filter((x) => x.g?.check)
        .map(({ g, s }) => ({ label: g?.check?.label ?? '', ok: g?.check?.test(s.body) ?? true })),
    [manual],
  );
  const nameTaken = takenNames.some((n) => n.toLowerCase() === d.name.trim().toLowerCase());

  const canNext = [
    d.name.trim().length >= 2 &&
      d.role.trim().length >= 3 &&
      d.profile.trim().length >= 20 &&
      !nameTaken,
    d.mission.trim().length >= 10 && d.kpis.some((k) => k.label.trim()),
    clean(d.sources).length >= 1,
    d.steps.filter((s) => s.title.trim()).length >= 3,
    clean(d.fields).length >= 1 && clean(d.quality).length >= 3,
    true,
    quality.every((q) => q.ok),
  ][step];

  const create = async () => {
    const key = keyFromName(d.name, takenKeys);
    if (isPreview || !supabase) {
      toast.success(`Vista previa: ${d.name} se crearía con su manual`);
      return onCreated(key, d);
    }
    setBusy(true);
    const { error } = await supabase.rpc('create_agent', {
      p_key: key,
      p_name: d.name.trim(),
      p_role: d.role.trim(),
      p_tagline: d.tagline.trim(),
      p_manual: joinSections(splitSections(manual).preamble, splitSections(manual).sections),
      p_deliverable: d.deliverable,
      p_approval_channel: d.approval,
      p_look: d.look,
    });
    setBusy(false);
    if (error) return toast.error('No se pudo crear el agente', { description: error.message });
    toast.success(`${d.name} se incorporó a la oficina`, {
      description: 'Su manual ya está activo. Encárgale su primera tarea.',
    });
    onCreated(key, d);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-label="Nuevo agente"
    >
      <div className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-lg sm:rounded-2xl">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Nuevo agente</h2>
            <p className="text-xs text-text-3">
              Paso {step + 1} de {STEPS.length} · {STEPS[step]}
            </p>
          </div>
          {step === 0 ? (
            <Button size="sm" variant="secondary" onClick={() => setD(EXAMPLE)}>
              <Sparkles aria-hidden />
              Rellenar con un ejemplo
            </Button>
          ) : null}
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-md p-1 text-text-3 hover:bg-surface-2"
          >
            <X className="size-5" />
          </button>
        </div>
        <ol className="flex gap-1 px-5 pt-3" aria-hidden>
          {STEPS.map((s, i) => (
            <li
              key={s}
              className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-3')}
            />
          ))}
        </ol>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {step === 0 ? (
            <>
              <Hint>
                Como si contrataras a una persona: cómo se llama, qué puesto ocupa y cómo trabaja.
              </Hint>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Nombre del personaje"
                  error={nameTaken ? 'Ya hay un agente con ese nombre' : undefined}
                >
                  <input
                    id="w-name"
                    value={d.name}
                    onChange={(e) => set('name', e.target.value)}
                    placeholder="Ej.: Sofía"
                    maxLength={30}
                    className={cn(field, 'h-10')}
                  />
                </Field>
                <Field label="Puesto">
                  <input
                    id="w-role"
                    value={d.role}
                    onChange={(e) => set('role', e.target.value)}
                    placeholder="Ej.: Atención a compradores"
                    className={cn(field, 'h-10')}
                  />
                </Field>
              </div>
              <Field label="Frase que lo resume">
                <input
                  id="w-tag"
                  value={d.tagline}
                  onChange={(e) => set('tagline', e.target.value)}
                  placeholder="Ej.: Responde las dudas de quien está a punto de comprar."
                  className={cn(field, 'h-10')}
                />
              </Field>
              <Field
                label="Perfil profesional"
                hint="Experiencia y forma de pensar, en 2 o 3 frases."
              >
                <textarea
                  id="w-profile"
                  value={d.profile}
                  onChange={(e) => set('profile', e.target.value)}
                  rows={3}
                  className={cn(field, 'py-2.5')}
                  placeholder="Ej.: Especialista en atención al cliente de infoproductos. Responde con claridad y sin prometer resultados."
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Peinado">
                  <div className="flex flex-wrap gap-1">
                    {HAIR_STYLES.map((h) => (
                      <Pill
                        key={h}
                        on={d.look.hair === h}
                        onClick={() => set('look', { ...d.look, hair: h })}
                      >
                        {h}
                      </Pill>
                    ))}
                  </div>
                </Field>
                <Field label="Color de ropa">
                  <div className="flex flex-wrap gap-1">
                    {SHIRT_COLORS.map((c) => (
                      <button
                        key={c}
                        aria-label={`Ropa ${c}`}
                        onClick={() => set('look', { ...d.look, shirt: c })}
                        className={cn(
                          'size-6 rounded-sm border-2',
                          d.look.shirt === c ? 'border-accent' : 'border-transparent',
                        )}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </Field>
              </div>
            </>
          ) : step === 1 ? (
            <>
              <Hint>Qué resultado entrega y cómo sabrás que lo hace bien. Usa cifras.</Hint>
              <Field label="Misión">
                <textarea
                  id="w-mission"
                  value={d.mission}
                  onChange={(e) => set('mission', e.target.value)}
                  rows={2}
                  className={cn(field, 'py-2.5')}
                  placeholder="Ej.: Convertir las dudas de los interesados en respuestas claras."
                />
              </Field>
              <Field label="Indicadores">
                <div className="space-y-2">
                  {d.kpis.map((k, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        aria-label={`Indicador ${i + 1}`}
                        value={k.label}
                        onChange={(e) =>
                          set(
                            'kpis',
                            d.kpis.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                          )
                        }
                        placeholder="Indicador"
                        className={cn(field, 'h-9')}
                      />
                      <input
                        aria-label={`Objetivo ${i + 1}`}
                        value={k.target}
                        onChange={(e) =>
                          set(
                            'kpis',
                            d.kpis.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)),
                          )
                        }
                        placeholder="Objetivo (ej.: ≥ 15)"
                        className={cn(field, 'h-9 w-48')}
                      />
                      <Del
                        onClick={() =>
                          set(
                            'kpis',
                            d.kpis.filter((_, j) => j !== i),
                          )
                        }
                      />
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => set('kpis', [...d.kpis, { label: '', target: '' }])}
                  >
                    <Plus aria-hidden />
                    Añadir indicador
                  </Button>
                </div>
              </Field>
            </>
          ) : step === 2 ? (
            <>
              <Hint>
                Qué información lee antes de trabajar. Si no está en la lista, el agente no la usa.
              </Hint>
              <ListEditor
                items={d.sources}
                onChange={(v) => set('sources', v)}
                placeholder="Ej.: Brief aprobado del producto"
                addLabel="Añadir fuente"
              />
              <Suggest
                options={[
                  'Brief aprobado del producto',
                  'Economía del producto',
                  'Mapa del nicho aprobado',
                  'Métricas diarias de campañas',
                  'Instrucciones del socio en la tarea',
                ]}
                onPick={(o) => !d.sources.includes(o) && set('sources', [...clean(d.sources), o])}
              />
            </>
          ) : step === 3 ? (
            <>
              <Hint>Los pasos en orden. Cada uno empieza con un verbo. Mínimo 3.</Hint>
              {d.steps.map((s, i) => (
                <div
                  key={i}
                  className="flex gap-3 rounded-xl border border-border bg-surface-2/60 p-3"
                >
                  <span className="tabular mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg">
                    {i + 1}
                  </span>
                  <div className="flex-1 space-y-2">
                    <input
                      aria-label={`Paso ${i + 1}`}
                      value={s.title}
                      onChange={(e) =>
                        set(
                          'steps',
                          d.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)),
                        )
                      }
                      placeholder="Ej.: Leer las preguntas"
                      className={cn(field, 'h-9 font-medium')}
                    />
                    <input
                      aria-label={`Detalle del paso ${i + 1}`}
                      value={s.detail}
                      onChange={(e) =>
                        set(
                          'steps',
                          d.steps.map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)),
                        )
                      }
                      placeholder="Qué hace exactamente y cuándo está terminado"
                      className={cn(field, 'h-9')}
                    />
                  </div>
                  <Del
                    onClick={() =>
                      set(
                        'steps',
                        d.steps.filter((_, j) => j !== i),
                      )
                    }
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => set('steps', [...d.steps, { title: '', detail: '' }])}
              >
                <Plus aria-hidden />
                Añadir paso
              </Button>
            </>
          ) : step === 4 ? (
            <>
              <Hint>
                Qué te entrega para aprobar. Definir sus campos hace que todas las entregas salgan
                iguales.
              </Hint>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tipo de entrega">
                  <div className="flex gap-1">
                    <Pill
                      on={d.deliverable === 'documento'}
                      onClick={() => set('deliverable', 'documento')}
                    >
                      Documento
                    </Pill>
                    <Pill
                      on={d.deliverable === 'reporte'}
                      onClick={() => set('deliverable', 'reporte')}
                    >
                      Reporte
                    </Pill>
                  </div>
                </Field>
                <Field label="Se aprueba en">
                  <div className="flex gap-1">
                    <Pill
                      on={d.approval === 'panel_o_telegram'}
                      onClick={() => set('approval', 'panel_o_telegram')}
                    >
                      Panel o Telegram
                    </Pill>
                    <Pill
                      on={d.approval === 'solo_panel'}
                      onClick={() => set('approval', 'solo_panel')}
                    >
                      Solo panel
                    </Pill>
                  </div>
                </Field>
              </div>
              <Field label="Qué contiene cada entrega" hint="Los campos que siempre debe traer.">
                <ListEditor
                  items={d.fields}
                  onChange={(v) => set('fields', v)}
                  placeholder="Ej.: pregunta"
                  addLabel="Añadir campo"
                />
              </Field>
              <Field label="Cómo sabes que está bien (mínimo 3)">
                <ListEditor
                  items={d.quality}
                  onChange={(v) => set('quality', v)}
                  placeholder="Ej.: Cada respuesta cita su fuente"
                  addLabel="Añadir criterio"
                />
              </Field>
            </>
          ) : step === 5 ? (
            <>
              <Hint>
                Las dos reglas de la empresa se añaden solas y no se pueden quitar: no inventar
                datos y no avanzar sin aprobación.
              </Hint>
              <Field label="Cuándo debe parar y preguntarte">
                <ListEditor
                  items={d.escalate}
                  onChange={(v) => set('escalate', v)}
                  placeholder="Ej.: Falta un dato que no está en ninguna fuente"
                  addLabel="Añadir caso"
                />
              </Field>
              <Field label="Qué no debe hacer nunca">
                <ListEditor
                  items={d.rules}
                  onChange={(v) => set('rules', v)}
                  placeholder="Ej.: No prometer resultados"
                  addLabel="Añadir regla"
                />
              </Field>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-border p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">Calidad del manual</p>
                  <Badge tone={quality.every((q) => q.ok) ? 'success' : 'warning'}>
                    {quality.filter((q) => q.ok).length} de {quality.length}
                  </Badge>
                </div>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {quality.map((q) => (
                    <li key={q.label} className="flex gap-2 text-sm">
                      {q.ok ? (
                        <CheckCircle2
                          className="mt-0.5 size-4 shrink-0 text-success-text"
                          aria-label="Bien"
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 size-4 shrink-0 text-warning-text"
                          aria-label="Revisar"
                        />
                      )}
                      {q.label}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-sm text-text-2">
                Este es el manual que usará <strong>{d.name}</strong>. Podrás editarlo cuando
                quieras desde su ficha.
              </p>
              <div
                className="md max-h-80 overflow-y-auto rounded-xl border border-border bg-surface-2/50 p-4"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(marked.parse(manual, { async: false })),
                }}
              />
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
          <Button variant="ghost" onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>
            <ArrowLeft aria-hidden />
            {step === 0 ? 'Cancelar' : 'Atrás'}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
              Siguiente
              <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button loading={busy} disabled={!canNext} onClick={() => void create()}>
              <Sparkles aria-hidden />
              Crear a {d.name || 'mi agente'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-info-soft px-3 py-2.5 text-sm text-info-text">{children}</p>;
}
function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium">
        {label}
        {hint ? <span className="ml-1 font-normal text-text-3">· {hint}</span> : null}
      </p>
      {children}
      {error ? <p className="mt-1 text-xs text-danger-text">{error}</p> : null}
    </div>
  );
}
function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-md border px-2.5 py-1 text-sm capitalize',
        on
          ? 'border-accent bg-accent-soft font-medium text-accent-text'
          : 'border-border text-text-2 hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  );
}
function Del({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Eliminar"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-text-3 hover:bg-danger-soft hover:text-danger-text"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
function ListEditor({
  items,
  onChange,
  placeholder,
  addLabel,
}: {
  items: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  addLabel: string;
}) {
  const list = items.length ? items : [''];
  return (
    <div className="space-y-2">
      {list.map((it, i) => (
        <div key={i} className="flex gap-2">
          <input
            aria-label={`${placeholder} ${i + 1}`}
            value={it}
            onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))}
            placeholder={placeholder}
            className={cn(field, 'h-9')}
          />
          <Del onClick={() => onChange(list.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Button size="sm" variant="secondary" onClick={() => onChange([...list, ''])}>
        <Plus aria-hidden />
        {addLabel}
      </Button>
    </div>
  );
}
function Suggest({ options, onPick }: { options: string[]; onPick: (o: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-text-3">Sugerencias:</span>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onPick(o)}
          className="rounded-full border border-dashed border-border px-2 py-0.5 text-text-2 hover:border-accent hover:text-accent-text"
        >
          + {o}
        </button>
      ))}
    </div>
  );
}
