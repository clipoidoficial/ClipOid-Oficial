import type { Session } from '@supabase/supabase-js';
import { Mail } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { isPreview, supabase, supabaseConfigured } from '@/lib/supabase';
import { Logo } from './shell';

/** Solo los socios entran. Sin sesión, nada de datos. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(isPreview ? null : undefined);
  useEffect(() => {
    if (isPreview || !supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (isPreview) return <>{children}</>;
  if (!supabaseConfigured)
    return (
      <Screen
        title="Falta configuración"
        text="El panel no tiene las claves públicas de Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY). Añádelas en Cloudflare Pages y vuelve a desplegar."
      />
    );
  if (session === undefined) return <Screen title="Cargando…" text="Comprobando tu sesión." />;
  if (!session) return <Login />;
  return <>{children}</>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setState('sending');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    if (error) {
      setState('error');
      setMsg(
        /not allowed|not found|signups/i.test(error.message)
          ? 'Este correo no tiene acceso. Pide a tu socio que te invite desde Supabase.'
          : /rate|seconds/i.test(error.message)
            ? 'Has pedido demasiados enlaces seguidos. Espera un minuto e inténtalo de nuevo.'
            : 'No se pudo enviar el enlace. Inténtalo de nuevo en un momento.',
      );
    } else setState('sent');
  };
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-7 shadow-md">
        <div className="mb-6 flex items-center gap-2.5">
          <Logo />
          <span className="font-semibold">ClipOid · Agentes</span>
        </div>
        {state === 'sent' ? (
          <div className="text-center">
            <Mail className="mx-auto mb-3 size-10 text-accent-text" aria-hidden />
            <h1 className="text-lg font-semibold">Revisa tu correo</h1>
            <p className="mt-1 text-sm text-text-2">
              Te enviamos un enlace a <strong>{email}</strong>. Ábrelo en este dispositivo para
              entrar.
            </p>
            <Button variant="ghost" className="mt-4" onClick={() => setState('idle')}>
              Usar otro correo
            </Button>
          </div>
        ) : (
          <form onSubmit={send} className="space-y-4">
            <div>
              <h1 className="text-lg font-semibold">Entrar al panel</h1>
              <p className="mt-1 text-sm text-text-2">
                Te enviamos un enlace de acceso, sin contraseña.
              </p>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Tu correo</span>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-md outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
              />
            </label>
            {state === 'error' ? (
              <p
                role="alert"
                className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text"
              >
                {msg}
              </p>
            ) : null}
            <Button type="submit" size="lg" className="w-full" loading={state === 'sending'}>
              Enviarme el enlace
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

function Screen({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="max-w-sm text-center">
        <Logo />
        <h1 className="mt-4 text-lg font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-text-2">{text}</p>
      </div>
    </div>
  );
}
