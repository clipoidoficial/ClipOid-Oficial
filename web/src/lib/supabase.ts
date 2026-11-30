import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Cliente del navegador: solo la clave pública. Los datos los protege RLS. */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url as string, key as string, {
      auth: { persistSession: true, detectSessionInUrl: true },
    })
  : null;

export const isPreview = import.meta.env.MODE === 'single';
