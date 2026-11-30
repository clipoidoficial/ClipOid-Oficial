import type { EconomicsSettings } from '@clipoid/economics';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isPreview, supabase } from '@/lib/supabase';
import { DEFAULT_ECONOMICS, type Decision, type Learning, type Product } from './model';

interface Data {
  products: Product[];
  decisions: Decision[];
  learnings: Learning[];
  economics: EconomicsSettings;
  loading: boolean;
  error: string | null;
  isPreview: boolean;
}

const Ctx = createContext<Data | null>(null);

/** Fuente única de datos del panel: Supabase en producción, registro estático en la vista previa. */
export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>({
    products: [],
    decisions: [],
    learnings: [],
    economics: DEFAULT_ECONOMICS,
    loading: true,
    error: null,
    isPreview,
  });

  const load = useCallback(async () => {
    if (isPreview) {
      // Rama eliminada del build de producción: el registro no viaja a internet
      const r = await import('./registro');
      setData((d) => ({
        ...d,
        products: r.PRODUCTS,
        decisions: r.DECISIONS,
        learnings: r.LEARNINGS,
        loading: false,
      }));
      return;
    }
    if (!supabase) return;
    const [p, d, l, s] = await Promise.all([
      supabase.from('products').select('*').order('id'),
      supabase
        .from('decisions')
        .select('decided_on, who_label, decision, reason, product_ids')
        .eq('is_demo', false)
        .order('decided_on'),
      supabase
        .from('learnings')
        .select('learned_on, topic, learning, evidence')
        .eq('is_demo', false)
        .order('learned_on'),
      supabase.from('settings').select('value').eq('key', 'economics').maybeSingle(),
    ]);
    const error = p.error ?? d.error ?? l.error ?? s.error;
    setData((prev) => ({
      ...prev,
      products: ((p.data ?? []) as Product[]).filter(
        (x) => !(x as Product & { is_demo?: boolean }).is_demo,
      ),
      decisions: (d.data ?? []) as Decision[],
      learnings: (l.data ?? []) as Learning[],
      economics: (s.data?.value as EconomicsSettings | undefined) ?? DEFAULT_ECONOMICS,
      loading: false,
      error: error ? 'No se pudieron cargar los datos. Revisa tu conexión y recarga.' : null,
    }));
  }, []);

  useEffect(() => {
    void load();
    if (isPreview || !supabase) return;
    // Tiempo real: cualquier cambio en productos, decisiones o ajustes recarga los datos
    const client = supabase;
    const ch = client
      .channel('panel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => void load(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => void load())
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [load]);

  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData fuera de DataProvider');
  return v;
}
