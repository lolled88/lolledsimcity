'use client';

import { useMemo, useState, type FormEvent } from 'react';
import type { AuthUser } from '@/lib/apiTypes';
import Logo from './Logo';

// ---------------------------------------------------------------------------
// Accesso e registrazione: layout a due colonne con presentazione del gioco,
// logo, campi con icone, mostra/nascondi password, errori inline e stato
// di attesa. Tutto il testo visibile è in inglese.
// ---------------------------------------------------------------------------

const FEATURES: [string, string, string][] = [
  ['🗺️', '32 × 32 sectors in 3D', 'One continuous landscape divided into ready-made city lots, from small towns to rectangular metropolises.'],
  ['⚡', 'Living simulation', 'Power, water, traffic, pollution and land value.'],
  ['🚧', 'Neighbor deals', 'Sell power and water, trade and connect your cities.'],
  ['💾', 'Cloud saves', 'Pick up your region from any browser.'],
];

function MailIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
      <rect x="2.5" y="4.5" width="15" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.2 6l6.8 5 6.8-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
      <rect x="4.5" y="8.5" width="11" height="8" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 8.5V6.8a3 3 0 0 1 6 0v1.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="10" cy="12.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
      <circle cx="10" cy="7" r="3.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4.2 16.2c.7-2.7 3-4.2 5.8-4.2s5.1 1.5 5.8 4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
      <path d="M2.2 10S5 5.2 10 5.2 17.8 10 17.8 10 15 14.8 10 14.8 2.2 10 2.2 10Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      {off && <path d="M3.5 16.5l13-13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
    </svg>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
      aria-hidden="true"
    />
  );
}

export default function AuthForm({ onDone, warning }: { onDone: (user: AuthUser) => void; warning?: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    setError(null);
    setFieldErrors({});
  }

  function validate() {
    const fe: { name?: string; email?: string; password?: string } = {};
    if (mode === 'register' && name.trim().length < 2) fe.name = 'Enter your mayor name (at least 2 characters).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = 'Enter a valid email address.';
    if (password.length < 8) fe.password = 'Password must be at least 8 characters.';
    setFieldErrors(fe);
    return Object.keys(fe).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    if (!validate()) return;
    setPending(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'register'
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error ?? (mode === 'login'
          ? 'Could not sign in. Check your email and password.'
          : 'Could not create the account. Try again.'));
        return;
      }
      onDone(data.user);
    } catch {
      setError('Network unavailable. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  const strength = useMemo(() => {
    let s = 0;
    if (password.length >= 8) s++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) s++;
    if (/\d/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    return s;
  }, [password]);
  const strengthLabel = strength <= 1 ? 'Weak' : strength === 2 ? 'Fair' : strength === 3 ? 'Good' : 'Strong';
  const strengthColor = strength <= 1 ? 'bg-rose-400' : strength === 2 ? 'bg-amber-400' : strength === 3 ? 'bg-sky-400' : 'bg-emerald-400';

  const inputBase = 'w-full rounded-xl border bg-black/30 py-2.5 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:ring-2';
  const okInput = 'border-white/10 focus:border-sky-400 focus:ring-sky-400/20';
  const badInput = 'border-rose-400/60 focus:border-rose-300 focus:ring-rose-400/20';

  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-[#060b14] px-4 py-10">
      {/* sfondo: bagliori e griglia prospettica */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-32 -top-32 h-[26rem] w-[26rem] rounded-full bg-sky-500/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.055)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.055)_1px,transparent_1px)] bg-[size:46px_46px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]" />
      </div>

      <div className="relative grid w-full max-w-5xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        {/* presentazione */}
        <div className="hidden lg:block">
          <Logo size={64} />
          <h1 className="mt-8 text-4xl font-bold leading-[1.1] tracking-tight text-white">
            Build a region.<br />
            <span className="bg-gradient-to-r from-sky-300 to-amber-200 bg-clip-text text-transparent">One city at a time.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
            Sector by sector, your choices shape a world of connected cities: power, water, traffic, land value
            and the deals you make with your neighbors.
          </p>
          <ul className="mt-8 space-y-3">
            {FEATURES.map(([icon, title, desc]) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-base">
                  {icon}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-100">{title}</span>
                  <span className="block text-xs text-slate-400">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* modulo di accesso */}
        <div className="w-full">
          <div className="mb-6 flex justify-center lg:hidden">
            <Logo size={48} />
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-white">
                {mode === 'login' ? 'Welcome back, Mayor' : 'Found your city'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {mode === 'login'
                  ? 'Sign in to open your regions and keep building.'
                  : 'Create an account to start your first region.'}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/5 bg-black/30 p-1 text-sm font-medium">
              <button
                type="button"
                onClick={() => switchMode('login')}
                aria-pressed={mode === 'login'}
                className={`rounded-lg py-2 transition ${mode === 'login' ? 'bg-sky-500 text-white shadow shadow-sky-900/50' : 'text-slate-300 hover:text-white'}`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                aria-pressed={mode === 'register'}
                className={`rounded-lg py-2 transition ${mode === 'register' ? 'bg-sky-500 text-white shadow shadow-sky-900/50' : 'text-slate-300 hover:text-white'}`}
              >
                Sign up
              </button>
            </div>

            {warning && (
              <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                {warning}
              </div>
            )}

            <form onSubmit={submit} noValidate className="space-y-4">
              {mode === 'register' && (
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                    <span>Name</span>
                    {fieldErrors.name && <span className="font-normal text-rose-300">{fieldErrors.name}</span>}
                  </span>
                  <span className={`relative flex items-center rounded-xl border bg-black/30 transition focus-within:ring-2 ${fieldErrors.name ? badInput : okInput}`}>
                    <span className="pointer-events-none absolute left-3 text-slate-500"><UserIcon /></span>
                    <input
                      value={name}
                      onChange={(e) => { setName(e.target.value); if (fieldErrors.name) setFieldErrors((f) => ({ ...f, name: undefined })); }}
                      required
                      minLength={2}
                      maxLength={40}
                      autoComplete="name"
                      placeholder="Mayor"
                      aria-invalid={!!fieldErrors.name}
                      className={inputBase}
                    />
                  </span>
                </label>
              )}

              <label className="block">
                <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>Email</span>
                  {fieldErrors.email && <span className="font-normal text-rose-300">{fieldErrors.email}</span>}
                </span>
                <span className={`relative flex items-center rounded-xl border bg-black/30 transition focus-within:ring-2 ${fieldErrors.email ? badInput : okInput}`}>
                  <span className="pointer-events-none absolute left-3 text-slate-500"><MailIcon /></span>
                  <input
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (fieldErrors.email) setFieldErrors((f) => ({ ...f, email: undefined })); }}
                    required
                    type="email"
                    autoComplete="email"
                    placeholder="mayor@example.com"
                    aria-invalid={!!fieldErrors.email}
                    className={inputBase}
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>Password</span>
                  {fieldErrors.password && <span className="font-normal text-rose-300">{fieldErrors.password}</span>}
                </span>
                <span className={`relative flex items-center rounded-xl border bg-black/30 transition focus-within:ring-2 ${fieldErrors.password ? badInput : okInput}`}>
                  <span className="pointer-events-none absolute left-3 text-slate-500"><LockIcon /></span>
                  <input
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined })); }}
                    required
                    minLength={8}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    placeholder="At least 8 characters"
                    aria-invalid={!!fieldErrors.password}
                    className={`${inputBase} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                  >
                    <EyeIcon off={showPassword} />
                  </button>
                </span>
                {mode === 'register' && password.length > 0 && (
                  <span className="mt-2 flex items-center gap-2">
                    <span className="flex h-1 flex-1 gap-1">
                      {[0, 1, 2, 3].map((k) => (
                        <span
                          key={k}
                          className={`h-1 flex-1 rounded-full transition ${k < strength ? strengthColor : 'bg-white/10'}`}
                        />
                      ))}
                    </span>
                    <span className="w-12 text-right text-[10px] text-slate-400">{strengthLabel}</span>
                  </span>
                )}
              </label>

              {error && (
                <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={pending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sky-400 to-sky-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-900/50 transition hover:from-sky-300 hover:to-sky-500 disabled:opacity-60"
              >
                {pending && <Spinner />}
                {pending
                  ? (mode === 'login' ? 'Signing in…' : 'Creating account…')
                  : (mode === 'login' ? 'Sign in to the city' : 'Create account')}
              </button>
            </form>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
              Sign in is reserved for registered users. Your regions are private.
            </p>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-600">
            Metropolis 3000 · a city builder inspired by the classics
          </p>
        </div>
      </div>
    </div>
  );
}
