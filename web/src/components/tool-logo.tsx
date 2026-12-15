/**
 * Logos de las herramientas. Los que existen en Simple Icons son el logo oficial (SVG local,
 * sin cargar nada de internet). Hotmart, Whop, ClickBank y otras no tienen logo libre:
 * se muestra una insignia con sus iniciales y un color parecido al de la marca.
 */
import { Globe, Search } from 'lucide-react';
import {
  siCanva,
  siCloudflare,
  siGoogle,
  siGooglechrome,
  siMeta,
  siTiktok,
  type SimpleIcon,
} from 'simple-icons';
import { cn } from '@/lib/utils';

const OFFICIAL: Record<string, SimpleIcon> = {
  canva: siCanva,
  meta_ads_library: siMeta,
  meta_api: siMeta,
  chrome_agentes: siGooglechrome,
  tiktok_creative_center: siTiktok,
  landings: siCloudflare,
  busqueda_web: siGoogle,
};

// Insignias aproximadas (no son el logo oficial)
const BADGE: Record<string, { text: string; bg: string }> = {
  hotmart: { text: 'H', bg: '#f04e23' },
  whop: { text: 'W', bg: '#ff6243' },
  clickbank: { text: 'CB', bg: '#1f2a44' },
  digistore24: { text: 'D24', bg: '#0b5cad' },
  partnerstack: { text: 'PS', bg: '#2c2c54' },
  impact: { text: 'i', bg: '#ff5a1f' },
  kiwify: { text: 'K', bg: '#1db954' },
  eduzz: { text: 'E', bg: '#0d2772' },
  monetizze: { text: 'M', bg: '#3c1e8c' },
};

export function ToolLogo({
  toolKey,
  name,
  size = 44,
  className,
}: {
  toolKey: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const box = cn(
    'flex shrink-0 items-center justify-center rounded-xl border border-border',
    className,
  );
  const icon = OFFICIAL[toolKey];
  if (icon)
    return (
      <span className={cn(box, 'bg-white')} style={{ width: size, height: size }} title={name}>
        <svg
          viewBox="0 0 24 24"
          width={size * 0.55}
          height={size * 0.55}
          aria-label={name}
          role="img"
        >
          <path d={icon.path} fill={`#${icon.hex}`} />
        </svg>
      </span>
    );
  const b = BADGE[toolKey];
  if (b)
    return (
      <span
        className={cn(box, 'border-transparent font-bold text-white')}
        style={{
          width: size,
          height: size,
          background: b.bg,
          fontSize: size * (b.text.length > 2 ? 0.26 : 0.36),
        }}
        role="img"
        aria-label={name}
        title={name}
      >
        {b.text}
      </span>
    );
  const Fallback = toolKey === 'programas_saas' ? Globe : Search;
  return (
    <span
      className={cn(box, 'bg-surface-2 text-text-2')}
      style={{ width: size, height: size }}
      title={name}
    >
      {toolKey.length ? <Fallback className="size-1/2" aria-label={name} /> : null}
    </span>
  );
}
