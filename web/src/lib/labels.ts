/** Etiquetas en español de los valores internos (inglés/snake_case) de la base de datos. */
import type { LucideIcon } from 'lucide-react';
import {
  Ban,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  Clock3,
  FlaskConical,
  Hourglass,
  Loader2,
  OctagonX,
  Search,
  Sparkles,
  Trophy,
  XCircle,
  FileQuestion,
} from 'lucide-react';

export type Tone = 'neutral' | 'info' | 'accent' | 'warning' | 'success' | 'danger';

export type WorkStatus =
  | 'pendiente'
  | 'lista'
  | 'en_curso'
  | 'esperando_aprobacion'
  | 'aprobada'
  | 'rechazada'
  | 'fallida'
  | 'cancelada';

export type ProductStatus =
  | 'nuevo'
  | 'en_investigacion'
  | 'pendiente_informacion'
  | 'aprobado_analisis_publicitario'
  | 'en_pruebas'
  | 'rentable_validado'
  | 'descartado';

export type EvidenceTag = 'C' | 'E' | 'NO_DISPONIBLE';

interface Meta {
  label: string;
  tone: Tone;
  icon: LucideIcon;
  live?: boolean;
}

export const WORK_STATUS: Record<WorkStatus, Meta> = {
  pendiente: { label: 'Pendiente', tone: 'neutral', icon: CircleDashed },
  lista: { label: 'Lista', tone: 'info', icon: CircleDot },
  en_curso: { label: 'En curso', tone: 'accent', icon: Loader2, live: true },
  esperando_aprobacion: { label: 'Espera tu decisión', tone: 'warning', icon: Hourglass },
  aprobada: { label: 'Aprobada', tone: 'success', icon: CheckCircle2 },
  rechazada: { label: 'Rechazada', tone: 'danger', icon: XCircle },
  fallida: { label: 'Fallida', tone: 'danger', icon: OctagonX },
  cancelada: { label: 'Cancelada', tone: 'neutral', icon: Ban },
};

export const PRODUCT_STATUS: Record<ProductStatus, Meta> = {
  nuevo: { label: 'Nuevo', tone: 'info', icon: Sparkles },
  en_investigacion: { label: 'En investigación', tone: 'accent', icon: Search },
  pendiente_informacion: { label: 'Pendiente de información', tone: 'warning', icon: FileQuestion },
  aprobado_analisis_publicitario: {
    label: 'Aprobado para análisis publicitario',
    tone: 'success',
    icon: CheckCircle2,
  },
  en_pruebas: { label: 'En pruebas', tone: 'accent', icon: FlaskConical, live: true },
  rentable_validado: { label: 'Rentable validado', tone: 'success', icon: Trophy },
  descartado: { label: 'Descartado', tone: 'neutral', icon: Ban },
};

export const EVIDENCE: Record<
  EvidenceTag,
  { label: string; short: string; tone: Tone; help: string }
> = {
  C: { label: 'Comprobado', short: 'C', tone: 'success', help: 'Visto en una fuente primaria' },
  E: { label: 'Estimado', short: 'E', tone: 'warning', help: 'Cálculo o fuente secundaria' },
  NO_DISPONIBLE: {
    label: 'No disponible',
    short: 'N/D',
    tone: 'neutral',
    help: 'No se pudo verificar',
  },
};

export const AGENTS = {
  cazador: 'Cazador',
  inteligencia_ads: 'Inteligencia de Ads',
  landing: 'Landing',
  creativos: 'Creativos',
  pauta_meta: 'Pauta Meta',
} as const;
export type AgentName = keyof typeof AGENTS;

export { Clock3 };
