/**
 * Preparación de un agente: qué le falta para poder trabajar.
 * Manual y parámetros revisados, herramientas conectadas y (Max) cuentas publicitarias.
 * Nunca se escriben contraseñas ni tokens aquí: solo el estado y qué cuenta se usó.
 */
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDashed,
  Megaphone,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ToolLogo } from '@/components/tool-logo';
import { isPreview, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type ToolKind = 'integrada' | 'publica' | 'sesion' | 'conector' | 'secreto' | 'interna';
type ToolStatus = 'conectada' | 'falta' | 'no_aplica' | 'en_construccion';
export interface Tool {
  key: string;
  name: string;
  purpose: string;
  kind: ToolKind;
  how_to: string;
  account_hint: string | null;
  status: ToolStatus;
  account_label: string | null;
  checked_at: string | null;
  note?: string | null;
  session_verified_at?: string | null;
  category?: 'herramienta' | 'plataforma';
  url?: string | null;
  market?: string | null;
}
interface Check {
  id: string;
  label: string;
  ok: boolean;
  required: boolean;
  detail?: unknown;
}
export interface Readiness {
  ready: boolean;
  checks: Check[];
}

const KIND_LABEL: Record<ToolKind, string> = {
  integrada: 'Incluida',
  publica: 'Pública',
  sesion: 'Requiere sesión',
  conector: 'Conector de Claude',
  secreto: 'Token seguro',
  interna: 'Del sistema',
};
const STATUS: Record<
  ToolStatus,
  { label: string; tone: 'success' | 'warning' | 'neutral' | 'info' }
> = {
  conectada: { label: 'Conectada', tone: 'success' },
  falta: { label: 'Falta', tone: 'warning' },
  no_aplica: { label: 'No aplica', tone: 'neutral' },
  en_construccion: { label: 'En construcción', tone: 'info' },
};

// Vista previa: mismo catálogo que la base, sin conexión real
const C = 'clipoid.oficial@gmail.com';
const PREVIEW_PLATFORMS = ['hotmart', 'whop', 'clickbank'];
const PREVIEW_TOOLS: Tool[] = [
  [
    'busqueda_web',
    'Búsqueda web',
    'Buscar productos, competidores, reseñas y tendencias.',
    'integrada',
    'Viene incluida con Claude. No hay que conectar nada.',
    null,
    'conectada',
  ],
  [
    'hotmart',
    'Hotmart (cuenta de afiliado)',
    'Ver comisiones, temperatura, reglas de afiliación y checkout de cada producto.',
    'sesion',
    '1. Crea la cuenta en hotmart.com con el correo de ClipOid.\n2. Completa el perfil de afiliado.\n3. Inicia sesión en el perfil de Chrome de los agentes.\nLos agentes nunca se afilian solos: eso lo hace un socio.',
    C,
    'falta',
  ],
  [
    'whop',
    'Whop',
    'Buscar programas de afiliados de software y comunidades.',
    'sesion',
    '1. Crea la cuenta en whop.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
    C,
    'falta',
  ],
  [
    'clickbank',
    'ClickBank',
    'Comparar ofertas en inglés (opcional).',
    'sesion',
    '1. Crea la cuenta en clickbank.com con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.',
    C,
    'falta',
  ],
  [
    'chrome_agentes',
    'Perfil de Chrome para agentes',
    'Navegador con las sesiones de ClipOid iniciadas, separado de tus cuentas personales.',
    'sesion',
    '1. En Chrome: tu foto (arriba a la derecha) → Agregar perfil → «ClipOid Agentes».\n2. Inicia sesión con el correo de ClipOid.\n3. Instala la extensión Claude in Chrome en ese perfil.',
    C,
    'falta',
  ],
  [
    'meta_ads_library',
    'Biblioteca de anuncios de Meta',
    'Ver qué anuncios lleva corriendo la competencia y cuánto tiempo.',
    'publica',
    'Es pública: facebook.com/ads/library. No requiere cuenta.',
    null,
    'conectada',
  ],
  [
    'tiktok_creative_center',
    'TikTok Creative Center',
    'Tendencias y anuncios destacados en TikTok (opcional).',
    'publica',
    'Es pública: ads.tiktok.com/business/creativecenter. No requiere cuenta.',
    null,
    'conectada',
  ],
  [
    'canva',
    'Canva',
    'Diseñar imágenes y vídeos de los anuncios y piezas de la landing.',
    'conector',
    '1. Crea la cuenta en canva.com con el correo de ClipOid (plan gratuito).\n2. En Claude: Configuración → Conectores → Canva → Desconectar la cuenta personal.\n3. Vuelve a conectar iniciando sesión con la cuenta de ClipOid.',
    C,
    'falta',
  ],
  [
    'landings',
    'Publicación de landings',
    'Publicar las páginas aprobadas en clipoid-oficial.pages.dev/l/producto.',
    'interna',
    'Se construye en la fase de landings. No requiere acción tuya.',
    null,
    'en_construccion',
  ],
  [
    'meta_api',
    'API de Meta Ads',
    'Crear campañas EN PAUSA en las cuentas publicitarias. Nunca las activa.',
    'secreto',
    '1. Business Manager de ClipOid → Configuración → Usuarios del sistema → crear uno.\n2. Asignarle las cuentas publicitarias.\n3. Generar el token y guardarlo en Supabase → Edge Functions → Secrets como META_TOKEN.\nNunca pegues el token en el chat.',
    'Business Manager de ClipOid',
    'falta',
  ],
].map(([key, name, purpose, kind, how_to, account_hint, status]) => ({
  key: key as string,
  name: name as string,
  purpose: purpose as string,
  kind: kind as ToolKind,
  how_to: how_to as string,
  account_hint: account_hint as string | null,
  status: status as ToolStatus,
  account_label: null,
  checked_at: null,
  category: PREVIEW_PLATFORMS.includes(key as string) ? 'plataforma' : 'herramienta',
}));
PREVIEW_TOOLS.push(
  ...[
    [
      'digistore24',
      'Digistore24',
      'Infoproductos y software; parte del catálogo en español.',
      'Europa y global',
      'https://www.digistore24.com',
    ],
    [
      'partnerstack',
      'PartnerStack',
      'Programas de afiliados de software (SaaS) con comisión recurrente.',
      'Global · software',
      'https://partnerstack.com',
    ],
    [
      'impact',
      'Impact.com',
      'Programas de afiliados de marcas y software.',
      'Global',
      'https://impact.com',
    ],
    [
      'kiwify',
      'Kiwify',
      'Infoproductos del mercado brasileño.',
      'Brasil · portugués',
      'https://kiwify.com.br',
    ],
  ].map(([key, name, purpose, market, url]) => ({
    key: key as string,
    name: name as string,
    purpose: purpose as string,
    kind: 'sesion' as ToolKind,
    how_to: `1. Crea la cuenta de afiliado en ${url} con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.`,
    account_hint: C,
    status: 'falta' as ToolStatus,
    account_label: null,
    checked_at: null,
    category: 'plataforma' as const,
    url,
    market,
  })),
);
const PREVIEW_MAP: Record<string, [string, boolean][]> = {
  cazador: [
    ['busqueda_web', true],
    ['chrome_agentes', true],
    ['hotmart', true],
    ['whop', false],
    ['clickbank', false],
    ['digistore24', false],
    ['partnerstack', false],
  ],
  inteligencia_ads: [
    ['busqueda_web', true],
    ['chrome_agentes', true],
    ['meta_ads_library', true],
    ['tiktok_creative_center', false],
  ],
  landing: [
    ['landings', true],
    ['busqueda_web', false],
    ['canva', false],
  ],
  creativos: [
    ['canva', true],
    ['busqueda_web', false],
  ],
  pauta_meta: [['meta_api', true]],
};

interface AgentTool {
  required: boolean;
  tool: Tool;
}

function previewReadiness(
  tools: AgentTool[],
  confirmed: Record<string, boolean>,
  agentKey: string,
  accounts: number,
): Readiness {
  const checks: Check[] = [
    { id: 'manual_sync', label: 'Manual cargado en el sistema', ok: true, required: true },
    { id: 'manual', label: 'Manual revisado por un socio', ok: !!confirmed.manual, required: true },
    {
      id: 'params',
      label: 'Parámetros revisados por un socio',
      ok: !!confirmed.params,
      required: true,
    },
    ...tools.map((t) => ({
      id: `tool:${t.tool.key}`,
      label: t.tool.name,
      ok: t.tool.status === 'conectada' || t.tool.status === 'no_aplica',
      required: t.required,
    })),
    ...(agentKey === 'pauta_meta'
      ? [
          {
            id: 'ad_accounts',
            label: 'Al menos una cuenta publicitaria activa',
            ok: accounts > 0,
            required: true,
          },
        ]
      : []),
    {
      id: 'knowledge',
      label: 'Conocimiento cargado (referentes o plantillas)',
      ok: agentKey === 'landing',
      required: false,
    },
  ];
  return { ready: checks.every((c) => c.ok || !c.required), checks };
}

/** Estado «listo» de varios agentes (para la lista de la Oficina). */
export function useReadinessMap(keys: string[]) {
  const [map, setMap] = useState<Record<string, boolean>>({});
  const sig = keys.join(',');
  useEffect(() => {
    if (isPreview || !supabase) return;
    const client = supabase;
    let alive = true;
    const load = async () => {
      const entries = await Promise.all(
        sig
          .split(',')
          .filter(Boolean)
          .map(async (k) => {
            const { data } = await client.rpc('agent_readiness', { p_agent: k });
            return [k, !!(data as Readiness | null)?.ready] as const;
          }),
      );
      if (alive) setMap(Object.fromEntries(entries));
    };
    void load();
    const ch = client
      .channel(`preparacion-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tools' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agents' }, () => void load())
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ad_accounts' },
        () => void load(),
      )
      .subscribe();
    return () => {
      alive = false;
      void client.removeChannel(ch);
    };
  }, [sig]);
  return isPreview ? Object.fromEntries(keys.map((k) => [k, false])) : map;
}

export function AgentReadiness({
  agentKey,
  agentName,
  onGoTo,
  view = 'checklist',
}: {
  agentKey: string;
  agentName: string;
  onGoTo?: (tab: string) => void;
  /** checklist = pestaña Preparación · tools = pestaña Herramientas */
  view?: 'checklist' | 'tools';
}) {
  const [openTool, setOpenTool] = useState<string | null>(null);
  const [tools, setTools] = useState<AgentTool[]>([]);
  const [catalog, setCatalog] = useState<Tool[]>([]);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [accountsCount, setAccountsCount] = useState(0);
  const [fees, setFees] = useState<string[]>(['hotmart']);

  const load = useCallback(async () => {
    if (isPreview || !supabase) {
      const t = (PREVIEW_MAP[agentKey] ?? [['busqueda_web', true]]).flatMap(([k, required]) => {
        const tool = PREVIEW_TOOLS.find((x) => x.key === k);
        return tool ? [{ required, tool }] : [];
      });
      setTools((prev) => (prev.length ? prev : t));
      setCatalog(PREVIEW_TOOLS);
      return;
    }
    const [{ data: at }, { data: cat }, { data: r }, { data: eco }] = await Promise.all([
      supabase.from('agent_tools').select('required, tool:tools(*)').eq('agent', agentKey),
      supabase.from('tools').select('*').order('name'),
      supabase.rpc('agent_readiness', { p_agent: agentKey }),
      supabase.from('settings').select('value').eq('key', 'economics').maybeSingle(),
    ]);
    setFees(Object.keys((eco?.value as { platform_fees?: object } | null)?.platform_fees ?? {}));
    setTools(
      ((at ?? []) as unknown as AgentTool[]).sort(
        (a, b) => Number(b.required) - Number(a.required) || a.tool.name.localeCompare(b.tool.name),
      ),
    );
    setCatalog((cat ?? []) as Tool[]);
    setReadiness(r as Readiness);
  }, [agentKey]);
  useEffect(() => {
    void load();
  }, [load]);

  const r =
    isPreview || !supabase
      ? previewReadiness(tools, confirmed, agentKey, accountsCount)
      : readiness;

  const confirm = async (item: 'manual' | 'params', ok: boolean) => {
    if (isPreview || !supabase) {
      setConfirmed((c) => ({ ...c, [item]: ok }));
    } else {
      const { error } = await supabase.rpc('confirm_agent_check', {
        p_agent: agentKey,
        p_item: item,
        p_ok: ok,
      });
      if (error) return toast.error('No se pudo guardar', { description: error.message });
      void load();
    }
    if (ok)
      toast.success(
        item === 'manual' ? 'Manual marcado como revisado' : 'Parámetros marcados como revisados',
      );
  };

  const setToolStatus = async (key: string, status: ToolStatus, account: string | null) => {
    if (isPreview || !supabase) {
      setTools((xs) =>
        xs.map((x) =>
          x.tool.key === key ? { ...x, tool: { ...x.tool, status, account_label: account } } : x,
        ),
      );
    } else {
      const { error } = await supabase
        .from('tools')
        .update({ status, account_label: account })
        .eq('key', key);
      if (error) return toast.error('No se pudo guardar', { description: error.message });
      void load();
    }
    toast.success(
      status === 'conectada' ? 'Herramienta marcada como conectada' : 'Estado actualizado',
    );
  };

  const addTool = async (key: string, required: boolean) => {
    const tool = catalog.find((t) => t.key === key);
    if (!tool) return;
    if (isPreview || !supabase) setTools((xs) => [...xs, { required, tool }]);
    else {
      const { error } = await supabase
        .from('agent_tools')
        .insert({ agent: agentKey, tool: key, required });
      if (error) return toast.error('No se pudo añadir', { description: error.message });
      void load();
    }
  };
  const removeTool = async (key: string) => {
    if (isPreview || !supabase) setTools((xs) => xs.filter((x) => x.tool.key !== key));
    else {
      await supabase.from('agent_tools').delete().eq('agent', agentKey).eq('tool', key);
      void load();
    }
  };

  if (!r) return <p className="text-sm text-text-3">Cargando preparación…</p>;
  const required = r.checks.filter((c) => c.required);
  const done = required.filter((c) => c.ok).length;
  const pct = Math.round((done / Math.max(required.length, 1)) * 100);
  const unused = catalog.filter((t) => !tools.some((x) => x.tool.key === t.key));
  // La lista no repite cada herramienta: un resumen y el detalle va en las tarjetas
  const toolChecks = r.checks.filter((c) => c.id.startsWith('tool:') && c.required);
  const toolsOk = toolChecks.filter((c) => c.ok).length;
  const listed: Check[] = [...r.checks.filter((c) => !c.id.startsWith('tool:'))];
  if (toolChecks.length)
    listed.splice(3, 0, {
      id: 'tools',
      label: `Herramientas obligatorias conectadas: ${toolsOk} de ${toolChecks.length}`,
      ok: toolsOk === toolChecks.length,
      required: true,
    });
  const isPlatform = (t: Tool) => t.category === 'plataforma';
  const platforms = tools.filter((t) => isPlatform(t.tool));
  const others = tools.filter((t) => !isPlatform(t.tool));

  const createPlatform = async (p: NewPlatformData) => {
    const taken = catalog.map((t) => t.key);
    let key =
      p.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/^(\d)/, 'p_$1')
        .slice(0, 30) || 'plataforma';
    if (key.length < 2) key = `${key}_plataforma`;
    const base = key;
    for (let i = 2; taken.includes(key); i++) key = `${base}_${i}`;
    const tool: Tool = {
      key,
      name: p.name.trim(),
      purpose: p.purpose.trim() || 'Plataforma de afiliados.',
      kind: p.session ? 'sesion' : 'publica',
      how_to: p.session
        ? `1. Crea la cuenta de afiliado en ${p.url.trim()} con el correo de ClipOid.\n2. Inicia sesión en el perfil de Chrome de los agentes.`
        : 'Sus páginas son públicas. Para afiliarse a un programa, decide un socio.',
      account_hint: p.session ? C : null,
      status: p.session ? 'falta' : 'conectada',
      account_label: null,
      checked_at: null,
      category: 'plataforma',
      url: p.url.trim(),
      market: p.market.trim() || null,
    };
    if (isPreview || !supabase) {
      setCatalog((c) => [...c, tool]);
      setTools((xs) => [...xs, { required: p.required, tool }]);
    } else {
      const {
        key: k,
        name,
        purpose,
        kind,
        how_to,
        account_hint,
        status,
        category,
        url,
        market,
      } = tool;
      const { error } = await supabase.from('tools').insert({
        key: k,
        name,
        purpose,
        kind,
        how_to,
        account_hint,
        status,
        category,
        url,
        market,
      });
      if (error) return toast.error('No se pudo crear', { description: error.message });
      await supabase.from('agent_tools').insert({ agent: agentKey, tool: k, required: p.required });
      void load();
    }
    toast.success(`${agentName} buscará también en ${p.name.trim()}`);
  };

  if (view === 'tools') {
    const reqTools = tools.filter((t) => t.required);
    const reqOk = reqTools.filter((t) => ['conectada', 'no_aplica'].includes(t.tool.status)).length;
    const grid = (list: AgentTool[], withFees: boolean) => (
      <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => (
            <ToolTile
              key={t.tool.key}
              t={t}
              selected={openTool === t.tool.key}
              feesVerified={withFees ? fees.includes(t.tool.key) : undefined}
              onClick={() => setOpenTool((k) => (k === t.tool.key ? null : t.tool.key))}
            />
          ))}
        </div>
        {list.some((t) => t.tool.key === openTool)
          ? list
              .filter((t) => t.tool.key === openTool)
              .map((t) => (
                <ToolCard
                  key={t.tool.key}
                  t={t}
                  expanded
                  feesVerified={withFees ? fees.includes(t.tool.key) : undefined}
                  onStatus={(st, acc) => void setToolStatus(t.tool.key, st, acc)}
                  onRemove={() => {
                    setOpenTool(null);
                    void removeTool(t.tool.key);
                  }}
                />
              ))
          : null}
      </>
    );
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-text">
              Herramientas necesarias
            </h3>
            <p className="mt-0.5 text-sm text-text-2">
              Lo que {agentName} usa para trabajar. Toca una para ver cómo conectarla.
            </p>
          </div>
          {reqTools.length ? (
            <Badge
              tone={reqOk === reqTools.length ? 'success' : 'warning'}
              className="h-7 px-3 text-sm"
            >
              {reqOk} de {reqTools.length} obligatorias conectadas
            </Badge>
          ) : null}
        </div>

        {platforms.length || agentKey === 'cazador' ? (
          <section className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wide text-text-3">
                Plataformas de productos
              </h4>
              <p className="mt-0.5 text-sm text-text-2">
                Compara los productos de todas en una sola tabla: gana el mejor, venga de donde
                venga.
              </p>
            </div>
            {grid(platforms, true)}
            <div className="flex flex-wrap items-center gap-3">
              {unused.some(isPlatform) ? (
                <AddTool
                  label="Añadir del catálogo:"
                  tools={unused.filter(isPlatform)}
                  onAdd={(k, req) => void addTool(k, req)}
                />
              ) : null}
              <NewPlatform onCreate={(p) => void createPlatform(p)} />
            </div>
          </section>
        ) : null}

        <section className="space-y-3">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-text-3">
            Herramientas de trabajo
          </h4>
          {grid(others, false)}
          {unused.some((t) => !isPlatform(t)) ? (
            <AddTool
              label="Añadir herramienta:"
              tools={unused.filter((t) => !isPlatform(t))}
              onAdd={(k, req) => void addTool(k, req)}
            />
          ) : null}
        </section>

        {agentKey === 'pauta_meta' ? <AdAccounts onCount={setAccountsCount} /> : null}

        <p className="text-xs text-text-3">
          Las herramientas son compartidas: si conectas Hotmart para Hugo, queda conectada para
          todos los agentes que la usen. Nunca se guardan contraseñas aquí, solo qué cuenta se usó.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Resumen */}
      <div
        className={cn(
          'rounded-xl border px-4 py-4',
          r.ready ? 'border-success/40 bg-success-soft/40' : 'border-warning/40 bg-warning-soft/40',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {r.ready ? (
              <ShieldCheck className="size-5 text-success-text" aria-hidden />
            ) : (
              <CircleDashed className="size-5 text-warning-text" aria-hidden />
            )}
            <div>
              <p className="font-medium text-text">
                {r.ready
                  ? `${agentName} está listo para trabajar`
                  : `${agentName} todavía no está listo`}
              </p>
              <p className="text-sm text-text-2">
                {r.ready
                  ? 'El jefe de turno ya puede asignarle tareas.'
                  : 'Mientras falte algo obligatorio, el jefe de turno no le asigna trabajo.'}
              </p>
            </div>
          </div>
          <span className="tabular text-sm font-medium text-text-2">
            {done} de {required.length} obligatorios
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              r.ready ? 'bg-success-text' : 'bg-warning-text',
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Checklist */}
      <Card>
        <CardContent className="divide-y divide-border p-0">
          {listed.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm">
                {c.ok ? (
                  <CheckCircle2 className="size-4 text-success-text" aria-label="Hecho" />
                ) : (
                  <Circle
                    className={cn('size-4', c.required ? 'text-warning-text' : 'text-text-3')}
                    aria-label="Pendiente"
                  />
                )}
                <span className={cn(c.ok ? 'text-text' : 'text-text-2')}>{c.label}</span>
                {!c.required ? <Badge>Recomendado</Badge> : null}
              </div>
              {c.id === 'manual' || c.id === 'params' ? (
                <div className="flex gap-2">
                  {onGoTo && !c.ok ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onGoTo(c.id === 'manual' ? 'manual' : 'parametros')}
                    >
                      Revisar
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant={c.ok ? 'secondary' : 'primary'}
                    onClick={() => void confirm(c.id as 'manual' | 'params', !c.ok)}
                  >
                    {c.ok ? 'Quitar revisión' : 'Confirmo que está bien'}
                  </Button>
                </div>
              ) : c.id === 'tools' && onGoTo ? (
                <Button size="sm" variant="ghost" onClick={() => onGoTo('herramientas')}>
                  Ver herramientas
                </Button>
              ) : c.id === 'knowledge' && !c.ok && onGoTo ? (
                <Button size="sm" variant="ghost" onClick={() => onGoTo('conocimiento')}>
                  Añadir
                </Button>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-text-3">
        El merge es la revisión: si un socio cambia el manual o los parámetros, el agente sigue
        activo. Solo un agente nuevo necesita que lo actives la primera vez.
      </p>
    </div>
  );
}

function ToolTile({
  t,
  selected,
  feesVerified,
  onClick,
}: {
  t: AgentTool;
  selected: boolean;
  feesVerified?: boolean;
  onClick: () => void;
}) {
  const ok = t.tool.status === 'conectada' || t.tool.status === 'no_aplica';
  const s = STATUS[t.tool.status];
  return (
    <button
      onClick={onClick}
      aria-expanded={selected}
      className={cn(
        'flex items-center gap-3 rounded-2xl border bg-surface p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm',
        selected ? 'border-accent ring-2 ring-accent/20' : 'border-border',
      )}
    >
      <ToolLogo toolKey={t.tool.key} name={t.tool.name} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-text">
          {t.tool.name.replace(/ \(.*\)$/, '')}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 text-xs font-medium',
              ok
                ? 'text-success-text'
                : t.tool.status === 'en_construccion'
                  ? 'text-info-text'
                  : 'text-warning-text',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                ok
                  ? 'bg-success-text'
                  : t.tool.status === 'en_construccion'
                    ? 'bg-info-text'
                    : 'bg-warning-text',
              )}
            />
            {s.label}
          </span>
          <span className="text-xs text-text-3">· {t.required ? 'Obligatoria' : 'Opcional'}</span>
        </span>
        {feesVerified !== undefined ? (
          <span className="mt-0.5 block text-[11px] text-text-3">
            {feesVerified ? 'Tarifas verificadas' : 'Tarifas sin verificar'}
          </span>
        ) : t.tool.account_label && ok ? (
          <span className="mt-0.5 block truncate text-[11px] text-text-3">
            {t.tool.account_label}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function ToolCard({
  t,
  feesVerified,
  onStatus,
  onRemove,
  expanded,
}: {
  t: AgentTool;
  feesVerified?: boolean;
  onStatus: (s: ToolStatus, account: string | null) => void;
  onRemove: () => void;
  expanded?: boolean;
}) {
  const [open, setOpen] = useState(expanded ?? (t.required && t.tool.status === 'falta'));
  const [account, setAccount] = useState(t.tool.account_label ?? t.tool.account_hint ?? '');
  const s = STATUS[t.tool.status];
  const actionable = ['sesion', 'conector', 'secreto'].includes(t.tool.kind);
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-text">{t.tool.name}</span>
              <Badge tone={s.tone}>{s.label}</Badge>
              <Badge>{KIND_LABEL[t.tool.kind]}</Badge>
              {t.required ? null : <Badge>Opcional</Badge>}
              {feesVerified === undefined ? null : (
                <Badge tone={feesVerified ? 'success' : 'neutral'}>
                  {feesVerified ? 'Tarifas verificadas' : 'Tarifas sin verificar'}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-text-2">
              {t.tool.purpose}
              {t.tool.market ? <span className="text-text-3"> · {t.tool.market}</span> : null}
              {t.tool.url ? (
                <>
                  {' · '}
                  <a
                    href={t.tool.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent-text hover:underline"
                  >
                    Abrir
                  </a>
                </>
              ) : null}
            </p>
            {t.tool.status === 'conectada' && t.tool.account_label ? (
              <p className="mt-1 text-xs text-text-3">Cuenta: {t.tool.account_label}</p>
            ) : null}
            {t.tool.kind === 'sesion' && t.tool.session_verified_at ? (
              <p className="mt-1 text-xs text-text-3">
                Sesión comprobada por el agente:{' '}
                {new Date(t.tool.session_verified_at).toLocaleString('es-CO', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            ) : null}
            {t.tool.kind === 'sesion' && t.tool.status === 'falta' && t.tool.note ? (
              <p className="mt-1 text-xs text-warning-text">{t.tool.note}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-text-2 hover:bg-surface-2"
              aria-expanded={open}
            >
              Cómo conectarla
              <ChevronDown
                className={cn('size-4 transition-transform', open && 'rotate-180')}
                aria-hidden
              />
            </button>
            <button
              onClick={onRemove}
              aria-label={`Quitar ${t.tool.name} de este agente`}
              className="rounded-md p-1.5 text-text-3 hover:bg-surface-2"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
        {open ? (
          <div className="space-y-3 rounded-lg bg-surface-2/60 px-3 py-3">
            <ol className="space-y-1 text-sm text-text-2">
              {t.tool.how_to.split('\n').map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
            {actionable ? (
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-56 flex-1 text-sm">
                  <span className="mb-1 block text-xs text-text-3">
                    Cuenta usada (correo o nombre, nunca contraseñas)
                  </span>
                  <input
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    className="h-9 w-full rounded-md border border-border bg-surface px-3 text-sm"
                  />
                </label>
                {t.tool.status === 'conectada' ? (
                  <Button size="sm" variant="secondary" onClick={() => onStatus('falta', null)}>
                    Marcar como desconectada
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => onStatus('conectada', account.trim() || null)}>
                    Ya la conecté
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface NewPlatformData {
  name: string;
  url: string;
  market: string;
  purpose: string;
  session: boolean;
  required: boolean;
}
function NewPlatform({ onCreate }: { onCreate: (p: NewPlatformData) => void }) {
  const empty: NewPlatformData = {
    name: '',
    url: 'https://',
    market: '',
    purpose: '',
    session: true,
    required: false,
  };
  const [f, setF] = useState<NewPlatformData | null>(null);
  if (!f)
    return (
      <Button size="sm" variant="secondary" onClick={() => setF(empty)}>
        <Plus aria-hidden />
        Añadir otra plataforma
      </Button>
    );
  const ok = f.name.trim().length >= 2 && /^https:\/\/[^\s.]+\.[^\s]+$/.test(f.url.trim());
  const input = (k: 'name' | 'url' | 'market' | 'purpose', label: string, ph: string) => (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-text-3">{label}</span>
      <input
        value={f[k]}
        placeholder={ph}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
        className="h-9 w-full rounded-md border border-border bg-surface px-3 text-sm"
      />
    </label>
  );
  return (
    <Card className="border-accent/40">
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {input('name', 'Nombre', 'JVZoo')}
          {input('url', 'Página web', 'https://www.jvzoo.com')}
          {input('market', 'Mercado (opcional)', 'EE. UU. · inglés')}
          {input('purpose', 'Qué se encuentra ahí (opcional)', 'Software de marketing digital')}
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-text-2">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={f.session}
              onChange={(e) => setF({ ...f, session: e.target.checked })}
            />
            Necesita cuenta de afiliado con sesión iniciada
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={f.required}
              onChange={(e) => setF({ ...f, required: e.target.checked })}
            />
            Obligatoria para empezar
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setF(null)}>
            Cancelar
          </Button>
          <Button size="sm" disabled={!ok} onClick={() => (onCreate(f), setF(null))}>
            Añadir plataforma
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function AddTool({
  label,
  tools,
  onAdd,
}: {
  label: string;
  tools: Tool[];
  onAdd: (key: string, required: boolean) => void;
}) {
  const [key, setKey] = useState('');
  const [required, setRequired] = useState(true);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border px-4 py-3 text-sm">
      <span className="text-text-2">{label}</span>
      <select
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
        aria-label="Herramienta"
      >
        <option value="">Elegir…</option>
        {tools.map((t) => (
          <option key={t.key} value={t.key}>
            {t.name}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-1.5 text-text-2">
        <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
        Obligatoria
      </label>
      <Button
        size="sm"
        variant="secondary"
        disabled={!key}
        onClick={() => (onAdd(key, required), setKey(''))}
      >
        <Plus aria-hidden />
        Añadir
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cuentas publicitarias de Meta
interface AdAccount {
  id: string;
  name: string;
  meta_account_id: string | null;
  business_name: string | null;
  currency: string;
  timezone: string;
  token_secret: string;
  pixel_id: string | null;
  page_id: string | null;
  daily_cap_usd: number | null;
  status: 'activa' | 'pausada' | 'archivada';
}
const EMPTY = {
  name: '',
  meta_account_id: '',
  business_name: '',
  currency: 'USD',
  timezone: 'America/Bogota',
  token_secret: 'META_TOKEN',
  pixel_id: '',
  page_id: '',
  daily_cap_usd: '',
};

function AdAccounts({ onCount }: { onCount: (n: number) => void }) {
  const [rows, setRows] = useState<AdAccount[]>([]);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const load = useCallback(async () => {
    if (isPreview || !supabase) return;
    const { data } = await supabase
      .from('ad_accounts')
      .select('*')
      .neq('status', 'archivada')
      .order('created_at');
    setRows((data ?? []) as AdAccount[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(
    () => onCount(rows.filter((r) => r.status === 'activa' && r.meta_account_id).length),
    [rows, onCount],
  );

  const save = async () => {
    if (!form) return;
    const row = {
      name: form.name.trim(),
      meta_account_id: form.meta_account_id.trim() || null,
      business_name: form.business_name.trim() || null,
      currency: form.currency.trim().toUpperCase(),
      timezone: form.timezone.trim(),
      token_secret: form.token_secret,
      pixel_id: form.pixel_id.trim() || null,
      page_id: form.page_id.trim() || null,
      daily_cap_usd: form.daily_cap_usd ? Number(form.daily_cap_usd.replace(',', '.')) : null,
    };
    if (row.meta_account_id && !/^act_\d{5,20}$/.test(row.meta_account_id))
      return toast.error('El identificador debe tener la forma act_123456789');
    if (isPreview || !supabase) {
      setRows((xs) => [...xs, { ...row, id: String(Date.now()), status: 'activa' }]);
    } else {
      const { error } = await supabase.from('ad_accounts').insert(row);
      if (error) return toast.error('No se pudo guardar', { description: error.message });
      void load();
    }
    toast.success('Cuenta publicitaria añadida');
    setForm(null);
  };
  const setStatus = async (id: string, status: AdAccount['status']) => {
    if (isPreview || !supabase)
      setRows((xs) => xs.map((x) => (x.id === id ? { ...x, status } : x)));
    else {
      await supabase.from('ad_accounts').update({ status }).eq('id', id);
      void load();
    }
  };

  const field = (k: keyof typeof EMPTY, label: string, hint?: string) => (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-text-3">{label}</span>
      <input
        value={form?.[k] ?? ''}
        placeholder={hint}
        onChange={(e) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f))}
        className="h-9 w-full rounded-md border border-border bg-surface px-3 text-sm"
      />
    </label>
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-md font-semibold text-text">
          <Megaphone className="size-4" aria-hidden />
          Cuentas publicitarias de Meta
        </h3>
        {!form ? (
          <Button size="sm" onClick={() => setForm(EMPTY)}>
            <Plus aria-hidden />
            Añadir cuenta
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-text-2">
        Max trabaja con todas: en cada campaña elige la cuenta (o la que tú indiques) y respeta su
        tope diario. Si varias cuentas están en el mismo Business Manager, comparten el token{' '}
        <code>META_TOKEN</code>; las de otro Business Manager usan <code>META_TOKEN_2</code>,{' '}
        <code>META_TOKEN_3</code>… El token nunca se escribe aquí.
      </p>

      {form ? (
        <Card className="border-accent/40">
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {field('name', 'Nombre interno', 'Cuenta principal')}
              {field('meta_account_id', 'Identificador de la cuenta', 'act_123456789')}
              {field('business_name', 'Business Manager', 'ClipOid')}
              {field('daily_cap_usd', 'Tope de gasto diario (US$)', '50')}
              {field('currency', 'Moneda', 'USD')}
              {field('timezone', 'Zona horaria', 'America/Bogota')}
              {field('pixel_id', 'Píxel / conjunto de datos (opcional)', '1234567890')}
              {field('page_id', 'Página de Facebook (opcional)', '1234567890')}
              <label className="text-sm">
                <span className="mb-1 block text-xs text-text-3">Token que usa</span>
                <select
                  value={form.token_secret}
                  onChange={(e) => setForm({ ...form, token_secret: e.target.value })}
                  className="h-9 w-full rounded-md border border-border bg-surface px-2 text-sm"
                >
                  {['META_TOKEN', 'META_TOKEN_2', 'META_TOKEN_3', 'META_TOKEN_4'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setForm(null)}>
                Cancelar
              </Button>
              <Button size="sm" disabled={form.name.trim().length < 2} onClick={() => void save()}>
                Guardar cuenta
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {rows.length === 0 && !form ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-text-3">
          Aún no hay cuentas. Añade la primera cuando tengas el Business Manager de ClipOid.
        </p>
      ) : null}
      {rows.map((a) => (
        <Card key={a.id}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-text">{a.name}</span>
                <Badge tone={a.status === 'activa' ? 'success' : 'neutral'}>
                  {a.status === 'activa' ? 'Activa' : 'Pausada'}
                </Badge>
              </div>
              <p className="tabular mt-0.5 text-xs text-text-3">
                {a.meta_account_id ?? 'sin identificador'} · {a.currency} · {a.timezone}
                {a.daily_cap_usd != null ? ` · tope ${a.daily_cap_usd} US$/día` : ''} ·{' '}
                {a.token_secret}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void setStatus(a.id, a.status === 'activa' ? 'pausada' : 'activa')}
              >
                {a.status === 'activa' ? 'Pausar' : 'Activar'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void setStatus(a.id, 'archivada')}>
                Archivar
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
