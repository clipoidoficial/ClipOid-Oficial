import type { Session } from '@supabase/supabase-js';
import { Mail } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { isPreview, supabase, supabaseConfigured } from '@/lib/supabase';
import { Logo } from './shell';

/** Solo los socios entran. Sin sesión, nada de datos. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(isPreview ? null : undefined);
  // Al volver de un enlace de invitación o de recuperación, se pide crear la contraseña
  const [needsPassword, setNeedsPassword] = useState(() =>
    /type=(invite|recovery)/.test(window.location.hash),
  );
  useEffect(() => {
    if (isPreview || !supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true);
      setSession(s);
    });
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
  if (needsPassword) return <SetPassword onDone={() => setNeedsPassword(false)} />;
  return <>{children}</>;
}

type Mode = 'password' | 'link' | 'reset';

const field =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-md outline-none focus:border-accent focus:ring-2 focus:ring-accent/15';

function explain(message: string): string {
  if (/signup|not allowed/i.test(message))
    return 'Tu cuenta aún no está activada. Abre el correo de invitación de Supabase y pulsa «Accept the invite»; después vuelve aquí.';
  if (/invalid login|invalid credentials/i.test(message))
    return 'Correo o contraseña incorrectos. Si es tu primera vez, usa «Crear o recuperar contraseña».';
  if (/not confirmed/i.test(message))
    return 'Tu cuenta aún no está activada. Abre el correo de invitación de Supabase y pulsa «Accept the invite».';
  if (/rate|seconds|too many/i.test(message))
    return 'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.';
  return 'No se pudo completar. Inténtalo de nuevo en un momento.';
}

function Login() {
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMsg('');
    const mail = email.trim().toLowerCase();
    const { error } =
      mode === 'password'
        ? await supabase.auth.signInWithPassword({ email: mail, password })
        : mode === 'link'
          ? await supabase.auth.signInWithOtp({
              email: mail,
              options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
            })
          : await supabase.auth.resetPasswordForEmail(mail, { redirectTo: window.location.origin });
    setBusy(false);
    if (error) setMsg(explain(error.message));
    else if (mode !== 'password') setSent(true);
  };

  const titles: Record<Mode, [string, string, string]> = {
    password: ['Entrar al panel', 'Con tu correo y contraseña.', 'Entrar'],
    link: [
      'Entrar con un enlace',
      'Te enviamos un enlace de acceso a tu correo.',
      'Enviarme el enlace',
    ],
    reset: [
      'Crear o recuperar contraseña',
      'Te enviamos un enlace para crear tu contraseña.',
      'Enviarme el enlace',
    ],
  };
  const [title, subtitle, cta] = titles[mode];

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-7 shadow-md">
        <div className="mb-6 flex items-center gap-2.5">
          <Logo />
          <span className="font-semibold">ClipOid · Agentes</span>
        </div>
        {sent ? (
          <div className="text-center">
            <Mail className="mx-auto mb-3 size-10 text-accent-text" aria-hidden />
            <h1 className="text-lg font-semibold">Revisa tu correo</h1>
            <p className="mt-1 text-sm text-text-2">
              Te enviamos un enlace a <strong>{email}</strong>. Ábrelo en este dispositivo
              {mode === 'reset' ? ' y crea tu contraseña.' : ' para entrar.'}
            </p>
            <Button
              variant="ghost"
              className="mt-4"
              onClick={() => {
                setSent(false);
                setMode('password');
              }}
            >
              Volver
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h1 className="text-lg font-semibold">{title}</h1>
              <p className="mt-1 text-sm text-text-2">{subtitle}</p>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Correo</span>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
            </label>
            {mode === 'password' ? (
              <label className="block">
                <span className="mb-1 block text-sm font-medium">Contraseña</span>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={field}
                />
              </label>
            ) : null}
            {msg ? (
              <p
                role="alert"
                className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text"
              >
                {msg}
              </p>
            ) : null}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {cta}
            </Button>
            <div className="flex flex-col items-center gap-1 pt-1 text-sm">
              {mode !== 'reset' ? (
                <button
                  type="button"
                  className="text-accent-text hover:underline"
                  onClick={() => {
                    setMode('reset');
                    setMsg('');
                  }}
                >
                  Crear o recuperar contraseña
                </button>
              ) : null}
              <button
                type="button"
                className="text-text-2 hover:underline"
                onClick={() => {
                  setMode(mode === 'password' ? 'link' : 'password');
                  setMsg('');
                }}
              >
                {mode === 'password' ? 'Entrar con un enlace por correo' : 'Entrar con contraseña'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function SetPassword({ onDone }: { onDone: () => void }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const weak = p1.length > 0 && p1.length < 10;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (p1.length < 10) return setMsg('Usa al menos 10 caracteres.');
    if (p1 !== p2) return setMsg('Las dos contraseñas no coinciden.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    if (error) return setMsg(explain(error.message));
    window.history.replaceState(null, '', window.location.pathname);
    onDone();
  };
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-7 shadow-md"
      >
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="font-semibold">ClipOid · Agentes</span>
        </div>
        <div>
          <h1 className="text-lg font-semibold">Crea tu contraseña</h1>
          <p className="mt-1 text-sm text-text-2">
            La usarás para entrar sin esperar enlaces. Mínimo 10 caracteres.
          </p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Nueva contraseña</span>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            className={field}
          />
          {weak ? (
            <span className="mt-1 block text-xs text-warning-text">Aún es corta.</span>
          ) : null}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Repítela</span>
          <input
            id="new-password-2"
            type="password"
            autoComplete="new-password"
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            className={field}
          />
        </label>
        {msg ? (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text">
            {msg}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Guardar y entrar
        </Button>
      </form>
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
