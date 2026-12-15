import { useEffect, useState } from 'react';

/**
 * Navegación por "#nombre" (funciona igual en Cloudflare y en la vista previa).
 * Rutas: inicio · aprobaciones · productos · producto-r2-01 · agentes · agente-hugo · campanas · ajustes
 */
export type Page =
  | 'inicio'
  | 'aprobaciones'
  | 'productos'
  | 'producto'
  | 'agentes'
  | 'agente'
  | 'oficina'
  | 'campanas'
  | 'ajustes'
  | 'guia'
  | 'chat';

function parse(hash: string): { page: Page; param?: string } {
  const h = hash.replace(/^#/, '') || 'inicio';
  if (h.startsWith('producto-')) return { page: 'producto', param: h.slice(9).toUpperCase() };
  if (h.startsWith('agente-')) return { page: 'agente', param: h.slice(7) };
  if (h.startsWith('guia-')) return { page: 'guia', param: h.slice(5) };
  if (h === 'aprobaciones-historial') return { page: 'aprobaciones', param: 'historial' };
  const known: Page[] = [
    'inicio',
    'aprobaciones',
    'oficina',
    'productos',
    'agentes',
    'campanas',
    'ajustes',
    'guia',
    'chat',
  ];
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
export const agentHref = (slug: string) => `#agente-${slug}`;
