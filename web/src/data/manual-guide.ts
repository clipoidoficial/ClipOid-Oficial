/**
 * Guía para escribir manuales de agentes sin experiencia previa.
 * Cada sección del manual explica qué poner, da un ejemplo y define cómo se
 * comprueba que está bien escrita (lista de calidad del editor).
 */

export interface SectionGuide {
  match: RegExp;
  what: string;
  example: string;
  check?: { label: string; test: (body: string) => boolean };
}

const bullets = (b: string) => (b.match(/^\s*[-*] /gm) ?? []).length;
const numbered = (b: string) =>
  (b.match(/^\s*\d+\. /gm) ?? []).length + (b.match(/^### \d/gm) ?? []).length;

export const SECTION_GUIDES: SectionGuide[] = [
  {
    match: /^(perfil|rol)/i,
    what: 'Quién es el agente, como si describieras a la persona que contratarías: experiencia, forma de pensar y qué la diferencia.',
    example:
      'Analista sénior de performance marketing. Piensa como quien pone su propio dinero: antes de gastar un dólar quiere saber qué ya funciona.',
    check: {
      label: 'El perfil describe experiencia y forma de pensar (2 frases o más)',
      test: (b) => b.split(/[.!?]\s/).filter((x) => x.trim().length > 20).length >= 2,
    },
  },
  {
    match: /^misi[oó]n/i,
    what: 'Qué resultado entrega y cómo se mide. Una frase de misión y una tabla de indicadores con su objetivo.',
    example:
      'Entregar un mapa del nicho que diga qué probar primero y por qué.\n\n| Indicador | Objetivo |\n| --- | --- |\n| Anuncios analizados | ≥ 15 |',
    check: {
      label: 'La misión tiene indicadores medibles (una tabla o cifras)',
      test: (b) => /\|.*\|/.test(b) || /\d/.test(b),
    },
  },
  {
    match: /^entradas/i,
    what: 'Qué información lee antes de trabajar y de dónde sale. Si no está en la lista, el agente no lo usa.',
    example:
      '- Brief aprobado del producto\n- Economía: CPA objetivo y break-even\n- Parámetros del agente en Ajustes',
    check: { label: 'Lista al menos 2 fuentes de información', test: (b) => bullets(b) >= 2 },
  },
  {
    match: /^c[oó]mo se mide/i,
    what: 'Cómo sabe el agente si está acertando: qué mira de su propio rendimiento y cómo lo usa para mejorar en la siguiente tarea.',
    example:
      '- Lee cuántas de sus propuestas aprobaron los socios y por qué rechazaron las demás.\n- Si un canal no rinde en varias rondas, le dedica menos.\n- Cierra cada entrega con una autoevaluación.',
    check: { label: 'Define cómo se mide (al menos 2 puntos)', test: (b) => bullets(b) >= 2 },
  },
  {
    match: /^qu[eé] es un (gran|buen)/i,
    what: 'Cómo reconoce el agente un buen resultado: las condiciones que debe cumplir algo para que valga la pena. Escríbelas como lo explicarías a alguien nuevo en tu equipo.',
    example:
      '1. **Ticket alto:** precio real de 150 US$ o más.\n2. **Oferta viva:** se vende ahora y tiene reseñas recientes.\n3. **Los números dan:** lo que puedes pagar por venta supera lo que cuesta conseguirla.',
    check: {
      label: 'Define al menos 3 condiciones de un buen resultado',
      test: (b) => numbered(b) >= 3 || bullets(b) >= 3,
    },
  },
  {
    match: /^(proceso|plataformas|c[oó]mo trabaja)/i,
    what: 'Los pasos en orden, uno por línea y numerados. Cada paso empieza con un verbo y dice cuándo está terminado.',
    example:
      '1. **Leer el brief.** Anota en una frase quién compra y qué transformación compra.\n2. **Buscar anuncios** en la Biblioteca de Meta con 5 a 10 términos.',
    check: {
      label: 'El proceso tiene al menos 3 pasos numerados',
      test: (b) => numbered(b) >= 3 || bullets(b) >= 3,
    },
  },
  {
    match: /^pasos de progreso/i,
    what: 'Los mensajes que verás en vivo mientras trabaja. Frases cortas con cifras, que entienda cualquiera.',
    example:
      '| Paso | Ejemplo |\n| --- | --- |\n| `busqueda` | «Panel Hotmart: 12 fichas revisadas, 3 candidatos» |',
  },
  {
    match: /^(entregable|esquemas de entrega|qu[eé] te entrega)/i,
    what: 'Exactamente qué te entrega para aprobar: el formato (ejemplo JSON) y qué debe contener. Sin esto, cada entrega sale distinta.',
    example: '```json\n{ "product_id": "R7-02", "summary": "…", "recommendation": "…" }\n```',
    check: {
      label: 'Explica qué entrega y qué debe contener',
      test: (b) => b.includes('```') || bullets(b) >= 2,
    },
  },
  {
    match: /^criterios de calidad/i,
    what: 'Cómo sabes que una entrega está bien. Condiciones que puedas comprobar en un minuto.',
    example:
      '- Cada anuncio citado tiene enlace y fecha.\n- La recomendación sale de lo observado, no de gustos.',
    check: {
      label: 'Tiene al menos 3 criterios de calidad comprobables',
      test: (b) => bullets(b) >= 3,
    },
  },
  {
    match: /^escala/i,
    what: 'Cuándo debe parar y pedirte ayuda en lugar de adivinar.',
    example: '- El productor prohíbe tráfico frío.\n- No hay forma de medir ventas.',
  },
  {
    match: /^(reglas|prohibiciones)/i,
    what: 'Lo que nunca debe hacer. Las reglas con candado las exige el sistema y no se pueden quitar; puedes añadir las tuyas.',
    example: '- Nunca testimonios inventados.\n- No entrar en Ads Manager con ninguna cuenta.',
  },
];

/** La parte técnica del manual la mantiene el sistema: el editor la muestra plegada y bloqueada. */
export const isTechnicalSection = (title: string) => /funcionamiento t[eé]cnico/i.test(title);

export const guideFor = (title: string): SectionGuide | undefined =>
  SECTION_GUIDES.find((g) => g.match.test(title.replace(/[`*]/g, '').trim()));
