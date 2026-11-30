import { useEffect, useState } from 'react';

/**
 * Navegación por "#nombre" (funciona igual en Cloudflare y en la vista previa).
 * Rutas: inicio · aprobaciones · productos · producto-r2-01 · agentes · campanas · ajustes
 */
export type Page =
  'inicio' | 'aprobaciones' | 'productos' | 'producto' | 'agentes' | 'campanas' | 'ajustes';

function parse(hash: string): { page: Page; param?: string } {
  const h = hash.replace(/^#/, '') || 'inicio';
  if (h.startsWith('producto-'))
    return { page: 'producto', param: h.slice('producto-'.length).toUpperCase() };
  const known: Page[] = ['inicio', 'aprobaciones', 'productos', 'agentes', 'campanas', 'ajustes'];
  return { page: (known as string[]).includes(h) ? (h as Page) : 'inicio' };
}

export function useRoute() {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const productHref = (id: string) => `#producto-${id.toLowerCase()}`;
