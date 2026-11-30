import type { AgentName } from '@/lib/labels';
import { cn } from '@/lib/utils';

/**
 * Rostros ilustrados de los agentes (SVG propio, sin imágenes externas).
 * Cada personaje tiene color, peinado y un accesorio que recuerda su trabajo.
 */
const LOOK: Record<AgentName, { bg: string; skin: string; shirt: string }> = {
  cazador: { bg: '#f6d9a8', skin: '#e0a878', shirt: '#7c4a1e' },
  inteligencia_ads: { bg: '#b9ebe4', skin: '#8d5a3b', shirt: '#0f766e' },
  landing: { bg: '#fbd0da', skin: '#f1c7a3', shirt: '#be123c' },
  creativos: { bg: '#ddd3fb', skin: '#c68642', shirt: '#6d28d9' },
  pauta_meta: { bg: '#cfe0fb', skin: '#f5d0b0', shirt: '#1d4ed8' },
};

export function AgentAvatar({
  agent,
  size = 48,
  className,
  ring,
}: {
  agent: AgentName;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const l = LOOK[agent];
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden
      className={cn('shrink-0 rounded-full', ring && 'ring-2 ring-surface', className)}
    >
      <clipPath id={`c-${agent}`}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#c-${agent})`}>
        <rect width="64" height="64" fill={l.bg} />
        {/* Pelo largo de Iris, por detrás */}
        {agent === 'inteligencia_ads' ? (
          <path d="M17 30 Q16 13 32 13 Q48 13 47 30 L48 50 L16 50 Z" fill="#1f1a17" />
        ) : null}
        {/* Hombros y cuello */}
        <path d="M10 64 Q12 47 32 47 Q52 47 54 64 Z" fill={l.shirt} />
        <rect x="28" y="40" width="8" height="9" rx="3" fill={l.skin} />
        {/* Cabeza */}
        <circle cx="32" cy="30" r="13" fill={l.skin} />
        <Hair agent={agent} />
        {/* Cara */}
        <circle cx="27.3" cy="30.5" r="1.7" fill="#1f2937" />
        <circle cx="36.7" cy="30.5" r="1.7" fill="#1f2937" />
        <path
          d="M27.5 35.5 Q32 39 36.5 35.5"
          fill="none"
          stroke="#1f2937"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="34.5" r="1.8" fill="#f87171" opacity="0.25" />
        <circle cx="39.5" cy="34.5" r="1.8" fill="#f87171" opacity="0.25" />
        <Accessory agent={agent} />
      </g>
    </svg>
  );
}

function Hair({ agent }: { agent: AgentName }) {
  switch (agent) {
    case 'inteligencia_ads':
      return (
        <path d="M19 28 Q19 16 32 16 Q45 16 45 28 Q39 21 32 22 Q24 22 19 28 Z" fill="#1f1a17" />
      );
    case 'landing':
      return (
        <>
          <circle cx="32" cy="14" r="5.5" fill="#7a3e1d" />
          <path
            d="M19 29 Q18 16 32 16 Q46 16 45 29 Q42 21 35 21 Q31 24 24 23 Q21 25 19 29 Z"
            fill="#7a3e1d"
          />
        </>
      );
    case 'creativos':
      return (
        <path
          d="M19.5 28 Q19 18 32 18 Q45 18 44.5 28 Q40 22 32 22.5 Q24 22 19.5 28 Z"
          fill="#2b1d14"
        />
      );
    case 'pauta_meta':
      return <path d="M19.5 29 Q19 20 32 20 Q45 20 44.5 29 Z" fill="#a16207" />;
    default:
      return <path d="M19.5 29 Q20 21 32 21 Q44 21 44.5 29 Z" fill="#3f2a1d" />;
  }
}

function Accessory({ agent }: { agent: AgentName }) {
  switch (agent) {
    case 'cazador': // Sombrero de explorador
      return (
        <>
          <ellipse cx="32" cy="20" rx="19" ry="3.6" fill="#7c4a1e" />
          <path d="M22 20 Q22 9 32 9 Q42 9 42 20 Z" fill="#92400e" />
          <rect x="22.4" y="16.5" width="19.2" height="2.6" fill="#451a03" />
        </>
      );
    case 'inteligencia_ads': // Gafas de analista
      return (
        <g fill="none" stroke="#111827" strokeWidth="1.6">
          <circle cx="27.3" cy="30.5" r="4.2" />
          <circle cx="36.7" cy="30.5" r="4.2" />
          <path d="M31.5 30.2 L32.5 30.2" />
        </g>
      );
    case 'landing': // Lápiz en la oreja
      return <path d="M44 25 L50 19" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" />;
    case 'creativos': // Boina de artista
      return (
        <>
          <ellipse
            cx="30"
            cy="18.5"
            rx="14.5"
            ry="5"
            fill="#be123c"
            transform="rotate(-8 30 18.5)"
          />
          <circle cx="29" cy="12.8" r="1.6" fill="#be123c" />
        </>
      );
    case 'pauta_meta': // Auriculares de controlador
      return (
        <>
          <path
            d="M18 31 Q18 14 32 14 Q46 14 46 31"
            fill="none"
            stroke="#111827"
            strokeWidth="2.4"
          />
          <rect x="15.5" y="27" width="5" height="9" rx="2.5" fill="#111827" />
          <rect x="43.5" y="27" width="5" height="9" rx="2.5" fill="#111827" />
          <path d="M45 35 Q44 41 37 41" fill="none" stroke="#111827" strokeWidth="1.4" />
          <circle cx="36.5" cy="41" r="1.3" fill="#111827" />
        </>
      );
  }
}
