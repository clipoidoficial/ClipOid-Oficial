/**
 * Parámetros ajustables de cada agente (lo que se cambia sin reescribir el manual).
 * Los valores con TODO-SOCIOS en los manuales están marcados como pendientes.
 */
import type { AgentName } from '@/lib/labels';

export type Param =
  | {
      id: string;
      label: string;
      help: string;
      kind: 'number';
      value: number;
      unit?: string;
      min?: number;
      max?: number;
    }
  | { id: string; label: string; help: string; kind: 'toggle'; value: boolean }
  | { id: string; label: string; help: string; kind: 'chips'; value: string[] }
  | { id: string; label: string; help: string; kind: 'select'; value: string; options: string[] };

/** Frases que valida GitHub en cada cambio: no se pueden quitar desde el panel. */
export const PROTECTED_RULES = new Set([
  'NUNCA inventar precios, comisiones, reembolsos ni métricas',
  'Sin aprobación de un socio no se avanza',
  'NUNCA activar campañas ni gastar presupuesto',
  'Toda campaña se especifica en estado PAUSED',
  'Sin promesas de ingresos',
  'Respetar las restricciones de tráfico del productor',
]);

export const AGENT_PARAMS: Record<AgentName, Param[]> = {
  cazador: [
    {
      id: 'max_rondas_dia',
      label: 'Rondas automáticas por día',
      help: 'Con la oficina abierta, Hugo empieza una ronda nueva en cuanto termina la anterior, hasta este tope. Cuida la cuota de Claude. 0 = solo cuando le encargues una',
      kind: 'number',
      value: 4,
      min: 0,
      max: 12,
    },
    {
      id: 'pausa_pendientes',
      label: 'Pausa si te esperan productos',
      help: 'Hugo no empieza rondas nuevas cuando este número de productos espera una acción tuya (afiliarte, entrar a un grupo, dar un OK). Así no gasta cuota buscando más candidatos que se quedarían parados. 0 = sin pausa',
      kind: 'number',
      value: 10,
      unit: 'productos',
      min: 0,
      max: 50,
    },
    {
      id: 'revisar_afiliaciones_min',
      label: 'Comprobar tus afiliaciones cada',
      help: 'Mientras la oficina está abierta y hay productos esperando que te afilies, Hugo mira Hotmart → Mis afiliaciones con esta frecuencia y los pasa a afiliado solo. No cuenta como ronda. 0 = solo al empezar cada ronda',
      kind: 'number',
      value: 30,
      unit: 'min',
      min: 0,
      max: 240,
    },
    {
      id: 'cola_iris',
      label: 'Pausa si Iris tiene pendientes',
      help: 'Hugo deja de buscar cuando Iris acumula este número de productos por analizar o esperando tu decisión. Así no se amontona trabajo sin revisar',
      kind: 'number',
      value: 5,
      unit: 'productos',
      min: 1,
      max: 20,
    },
    {
      id: 'fichas',
      label: 'Fichas revisadas por ronda',
      help: 'Máximo de productos que mira en las plataformas. Los candidatos que pasan el filtro rápido se analizan todos, sin tope',
      kind: 'number',
      value: 25,
      min: 5,
      max: 60,
    },
    {
      id: 'afiliacion_1_clic',
      label: 'Afiliación de 1 clic',
      help: 'Hugo se afilia solo a candidatos con aprobación inmediata, sin formularios, grupos ni datos personales. Cada afiliación queda en Decisiones',
      kind: 'toggle',
      value: true,
    },
    {
      id: 'ganancia_minima_usd',
      label: 'Ganancia mínima por venta',
      help: 'Lo que gana el afiliado por venta (con upsells y recurrencia comprobados). Sirve igual en todas las plataformas',
      kind: 'number',
      value: 35,
      unit: 'US$',
      min: 0,
      max: 1000,
    },
    {
      id: 'temperatura_hotmart',
      label: 'Hotmart · temperatura mínima',
      help: 'Qué tan caliente está la venta ahora. Por debajo, la oferta se considera fría',
      kind: 'number',
      value: 15,
      unit: '°',
      min: 0,
      max: 100,
    },
    {
      id: 'gravity_clickbank',
      label: 'ClickBank · gravity mínima',
      help: 'Cuántos afiliados cobraron comisión hace poco. 20 es un punto de partida: se calibra con los resultados',
      kind: 'number',
      value: 20,
      min: 0,
      max: 500,
    },
    {
      id: 'calificacion_whop',
      label: 'Whop · calificación mínima',
      help: 'Promedio de reseñas (de 1 a 5), con reseñas de los últimos 12 meses',
      kind: 'number',
      value: 4,
      min: 1,
      max: 5,
    },
    {
      id: 'mercados',
      label: 'Mercados, en orden de prioridad',
      help: 'El primero se lleva al menos 2/3 de la búsqueda. Estados Unidos: ofertas en inglés (ClickBank, Digistore24, Whop) y en español para hispanos de EE. UU.',
      kind: 'chips',
      value: ['Estados Unidos', 'LatAm'],
    },
    {
      id: 'idiomas',
      label: 'Idiomas de los productos',
      help: 'Busca ofertas en estos idiomas, el primero con prioridad (en inglés suelen estar ClickBank y Whop)',
      kind: 'chips',
      value: ['Inglés', 'Español'],
    },
    {
      id: 'nichos',
      label: 'Nichos prioritarios',
      help: 'Vacío = búsqueda abierta en todas las categorías',
      kind: 'chips',
      value: [],
    },
    {
      id: 'excluidos',
      label: 'Nichos excluidos',
      help: 'Lista única: la usa Hugo y la puerta del sistema',
      kind: 'chips',
      value: [
        'Ganar dinero online',
        'Trading',
        'Apuestas',
        'Citas',
        'Salud o cuerpo con riesgo de políticas',
        'Reventa',
      ],
    },
  ],
  inteligencia_ads: [
    {
      id: 'anuncios',
      label: 'Anuncios de competencia a analizar',
      help: 'Mínimo por nicho',
      kind: 'number',
      value: 15,
      min: 5,
      max: 50,
    },
    {
      id: 'angulos',
      label: 'Ángulos a proponer',
      help: 'Para probar en el micro-test',
      kind: 'number',
      value: 3,
      min: 1,
      max: 5,
    },
    {
      id: 'dias_ganador',
      label: 'Días para considerar longevo un anuncio',
      help: 'Es una señal más: un anuncio no es ganador solo por los días que lleva activo',
      kind: 'number',
      value: 21,
      min: 7,
      max: 60,
    },
    {
      id: 'pais',
      label: 'Mercados',
      help: 'Dónde mirar la Biblioteca de anuncios, el primero con prioridad. Iris mira siempre el mercado de cada producto',
      kind: 'chips',
      value: ['Estados Unidos', 'EE. UU. hispano', 'México', 'Colombia'],
    },
  ],
  landing: [
    {
      id: 'tipo',
      label: 'Tipo de página por defecto',
      help: 'Según el modelo de venta del producto',
      kind: 'select',
      value: 'Según el modelo de venta',
      options: ['Según el modelo de venta', 'Prepágina', 'Captación para lanzamiento'],
    },
    {
      id: 'version',
      label: 'Versión de escritorio además de móvil',
      help: 'Siempre se diseña primero para móvil',
      kind: 'toggle',
      value: true,
    },
  ],
  creativos: [
    {
      id: 'piezas',
      label: 'Piezas por ángulo',
      help: 'Regla del micro-test: 3 por conjunto',
      kind: 'number',
      value: 3,
      min: 1,
      max: 6,
    },
    {
      id: 'formatos',
      label: 'Formatos',
      help: 'Vídeos pesados en Drive (04_Creatividades)',
      kind: 'chips',
      value: ['Publicación', 'Historia', 'Reel'],
    },
    {
      id: 'video',
      label: 'Incluir vídeo',
      help: 'Si no, solo imágenes',
      kind: 'toggle',
      value: true,
    },
  ],
  pauta_meta: [
    {
      id: 'conjuntos',
      label: 'Conjuntos por campaña',
      help: 'Cada uno ≤ 1,5 × break-even',
      kind: 'number',
      value: 2,
      min: 1,
      max: 5,
    },
    {
      id: 'lectura',
      label: 'Lectura de métricas',
      help: 'Frecuencia de la revisión',
      kind: 'select',
      value: 'Diaria',
      options: ['Diaria', 'Cada 12 horas'],
    },
    {
      id: 'escalar',
      label: 'Proponer escalar',
      help: 'Cuando el CPA real está por debajo del objetivo',
      kind: 'toggle',
      value: true,
    },
  ],
};
