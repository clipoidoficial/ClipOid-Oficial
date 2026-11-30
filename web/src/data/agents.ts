/**
 * Personajes y manuales de los agentes, organizados por bloques.
 * Fuente del contenido: agentes/*.md del repositorio (Hugo = cazador.md real;
 * el resto, borradores pendientes de diseñar con los socios).
 */
import type { AgentName } from '@/lib/labels';

export interface AgentProfile {
  key: AgentName;
  name: string;
  role: string;
  slug: string;
  tagline: string;
  step: number;
  /** probado: ya trabajó con este manual · escrito: manual completo, falta la prueba DEMO */
  manual: 'probado' | 'escrito';
  mission: string;
  reads: string[];
  process: { title: string; detail: string }[];
  delivers: { type: string; what: string; approvedIn: 'Panel o Telegram' | 'Solo panel' }[];
  rules: string[];
  liveSteps: string[];
  history: { date: string; who: string; change: string }[];
}

const COMMON_RULES = [
  'NUNCA inventar precios, comisiones, reembolsos ni métricas',
  'Sin aprobación de un socio no se avanza',
];

export const AGENT_PROFILES: AgentProfile[] = [
  {
    key: 'cazador',
    name: 'Hugo',
    role: 'Cazador de Oportunidades',
    slug: 'hugo',
    step: 1,
    manual: 'probado',
    tagline: 'Sale a buscar productos y solo trae los que dan dinero.',
    mission:
      'Encontrar productos de afiliación en Hotmart y Whop, aplicar el filtro del modelo y calcular la economía del producto. Solo pasa lo que supera la puerta.',
    reads: [
      'Panel de afiliado de Hotmart (con sesión)',
      'Marketplace de Whop',
      'Productos pendientes de rondas anteriores',
      'Aprendizajes registrados',
      'Criterios del modelo y fórmulas (Ajustes)',
    ],
    process: [
      {
        title: 'Prevuelo',
        detail:
          'Comprueba que hay sesión de Hotmart. Si no la hay, para y avisa (no gasta la ronda).',
      },
      {
        title: 'Abre la ronda',
        detail: 'Crea la siguiente ronda (R7, R8…) con su nicho y una tesis.',
      },
      {
        title: 'Pendientes primero',
        detail:
          'Completa los datos que faltan de los productos abiertos, empezando por prioridad alta.',
      },
      {
        title: 'Búsqueda nueva',
        detail:
          'Hasta 15 fichas revisadas y 5 candidatos a fondo. Siempre verifica el precio en el checkout.',
      },
      {
        title: 'Economía',
        detail: 'Rellena los 10 datos con su etiqueta: comprobado, estimado o no disponible.',
      },
      {
        title: 'Puerta',
        detail: 'Pasa si el CPA objetivo supera al realista y los datos clave están comprobados.',
      },
      { title: 'Entrega', detail: 'Un brief por producto que pasa y el informe de la ronda.' },
    ],
    delivers: [
      {
        type: 'Brief',
        what: 'Un producto que pasa la puerta, listo para el resto de agentes',
        approvedIn: 'Panel o Telegram',
      },
      {
        type: 'Informe de ronda',
        what: 'Qué se revisó, qué se descartó y por qué',
        approvedIn: 'Panel o Telegram',
      },
    ],
    rules: [
      ...COMMON_RULES,
      'No afiliarse, no contactar productores, no aceptar términos',
      'No seguir la ronda sin sesión de Hotmart',
    ],
    liveSteps: [
      'Sesión de Hotmart activa',
      'Ronda R7 abierta: oficios de alto ticket',
      'Panel Hotmart: 12 fichas revisadas, 3 candidatos',
      'Economía de R7-02 calculada',
      'Informe R7 entregado para aprobación',
    ],
    history: [
      {
        date: '2026-11-30',
        who: 'Claude (PR #1)',
        change: 'Migrado desde la instrucción vigente, con prevuelo y topes por ronda',
      },
      {
        date: '2026-11-09',
        who: 'Gerente',
        change: 'Criterios del modelo: ticket ≥ 150 US$, temperatura ≥ 15°…',
      },
    ],
  },
  {
    key: 'inteligencia_ads',
    name: 'Iris',
    role: 'Inteligencia de Ads',
    slug: 'iris',
    step: 2,
    manual: 'escrito',
    tagline: 'Observa a la competencia antes de gastar un dólar.',
    mission:
      'Investigar qué anuncios funcionan en el nicho del producto y entregar un mapa con ángulos, ganchos, formatos y segmentación.',
    reads: [
      'Brief aprobado del producto',
      'Biblioteca de anuncios de Meta (pública)',
      'Páginas de competidores',
    ],
    process: [
      {
        title: 'Lee el brief',
        detail: 'Público, promesa, modelo de venta y reglas de tráfico del productor.',
      },
      {
        title: 'Competencia',
        detail: 'Anuncios activos del nicho: cuánto llevan corriendo y en qué formato.',
      },
      { title: 'Patrones', detail: 'Ángulos y ganchos que se repiten; qué evita la competencia.' },
      { title: 'Mapa del nicho', detail: 'Recomendación de 3 ángulos para probar y por qué.' },
    ],
    delivers: [
      {
        type: 'Mapa del nicho',
        what: 'Ángulos, ganchos, formatos, segmentación y modelo de venta',
        approvedIn: 'Panel o Telegram',
      },
    ],
    rules: [...COMMON_RULES],
    liveSteps: [
      'Leyendo el brief aprobado',
      'Biblioteca de anuncios: 14 anuncios analizados',
      'Mapa del nicho entregado',
    ],
    history: [
      {
        date: '2026-11-30',
        who: 'Claude',
        change: 'Manual completo escrito como perfil de puesto (PR #5); falta la prueba DEMO',
      },
    ],
  },
  {
    key: 'landing',
    name: 'Lola',
    role: 'Landing',
    slug: 'lola',
    step: 3,
    manual: 'escrito',
    tagline: 'Construye la página que convierte la visita en registro.',
    mission:
      'Crear la prepágina o la página de captación para lanzamiento (clase gratuita → carrito), respetando las reglas del productor.',
    reads: ['Brief aprobado', 'Mapa del nicho aprobado', 'Reglas de tráfico del productor'],
    process: [
      { title: 'Estructura', detail: 'Elige prepágina o captación según el modelo de venta.' },
      {
        title: 'Textos',
        detail: 'Titular, beneficios y llamada a la acción con el ángulo aprobado.',
      },
      { title: 'Revisión de políticas', detail: 'Checklist pieza por pieza antes de entregar.' },
    ],
    delivers: [
      {
        type: 'Landing',
        what: 'Página lista, vista en móvil y escritorio, con checklist',
        approvedIn: 'Panel o Telegram',
      },
    ],
    rules: [
      ...COMMON_RULES,
      'Sin promesas de ingresos',
      'Respetar las restricciones de tráfico del productor',
    ],
    liveSteps: [
      'Leyendo el mapa del nicho',
      'Escribiendo titular y beneficios',
      'Checklist de políticas: 4 de 4',
      'Landing entregada',
    ],
    history: [
      {
        date: '2026-11-30',
        who: 'Claude',
        change: 'Manual completo escrito como perfil de puesto (PR #5); falta la prueba DEMO',
      },
    ],
  },
  {
    key: 'creativos',
    name: 'Coco',
    role: 'Creativos',
    slug: 'coco',
    step: 3,
    manual: 'escrito',
    tagline: 'Convierte el ángulo ganador en anuncios que se detienen a mirar.',
    mission:
      'Escribir guiones y preparar imágenes y vídeos para los anuncios, con un checklist de políticas de Meta por pieza.',
    reads: ['Brief aprobado', 'Mapa del nicho aprobado'],
    process: [
      { title: 'Guiones', detail: '3 piezas por ángulo, con gancho en los primeros 3 segundos.' },
      {
        title: 'Imágenes y vídeos',
        detail: 'Formatos de publicación, historia y reel. Vídeos pesados en Drive.',
      },
      {
        title: 'Políticas',
        detail: 'Semáforo por pieza: promesas, antes/después, marcas de terceros.',
      },
    ],
    delivers: [
      {
        type: 'Creativos',
        what: 'Piezas por formato con su checklist de políticas',
        approvedIn: 'Panel o Telegram',
      },
    ],
    rules: [
      ...COMMON_RULES,
      'Sin promesas de ingresos',
      'Respetar las restricciones de tráfico del productor',
    ],
    liveSteps: [
      'Leyendo el mapa del nicho (v2)',
      'Escribiendo 3 guiones',
      'Generando imágenes: 2 de 3',
      'Revisando políticas pieza por pieza',
      'Entrega lista para tu aprobación',
    ],
    history: [
      {
        date: '2026-11-30',
        who: 'Claude',
        change: 'Manual completo escrito como perfil de puesto (PR #5); falta la prueba DEMO',
      },
    ],
  },
  {
    key: 'pauta_meta',
    name: 'Max',
    role: 'Pauta Meta',
    slug: 'max',
    step: 4,
    manual: 'escrito',
    tagline: 'Arma la campaña y vigila cada dólar, pero nunca pulsa "activar".',
    mission:
      'Especificar campaña, conjuntos y anuncios; después leer las métricas diarias y proponer pausar o escalar según la regla de micro-test.',
    reads: [
      'Todo lo aprobado del producto',
      'Economía (break-even y CPA objetivo)',
      'Métricas diarias de Meta',
    ],
    process: [
      {
        title: 'Especificación',
        detail: 'Campaña en pausa, conjuntos de máximo 1,5 × break-even, 3 creatividades cada uno.',
      },
      { title: 'Lectura diaria', detail: 'Gasto, CTR, CPL y CPA frente a las reglas de parada.' },
      {
        title: 'Propuesta',
        detail: 'Pausar, mantener o escalar, con los números que lo justifican.',
      },
    ],
    delivers: [
      {
        type: 'Especificación de campaña',
        what: 'Campaña, conjuntos, anuncios y presupuesto',
        approvedIn: 'Solo panel',
      },
      {
        type: 'Reporte y propuesta',
        what: 'Pausar o escalar según las métricas',
        approvedIn: 'Solo panel',
      },
    ],
    rules: [
      ...COMMON_RULES,
      'NUNCA activar campañas ni gastar presupuesto',
      'Toda campaña se especifica en estado PAUSED',
    ],
    liveSteps: [
      'Leyendo economía: break-even 112,99 US$',
      'Armando 2 conjuntos de 165 US$',
      'Especificación entregada (en pausa)',
    ],
    history: [
      {
        date: '2026-11-30',
        who: 'Claude',
        change: 'Manual completo escrito como perfil de puesto (PR #5); falta la prueba DEMO',
      },
    ],
  },
];

export const agentBySlug = (slug: string) => AGENT_PROFILES.find((a) => a.slug === slug);
export const agentByKey = (k: AgentName) => AGENT_PROFILES.find((a) => a.key === k);
