/**
 * Datos del registro del Cazador para la VISTA PREVIA (modo 'single').
 * En producción no se incluye: el panel lee de Supabase tras iniciar sesión.
 */
import registro from '../../../scripts/data/registro.json';
import type { Decision, Learning, Product } from './model';

export const PRODUCTS = registro.products as unknown as Product[];
export const DECISIONS = registro.decisions as Decision[];
export const LEARNINGS = registro.learnings as Learning[];
