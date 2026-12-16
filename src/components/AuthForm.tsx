'use client';

import { useState, type FormEvent } from 'react';
import type { AuthUser } from '@/lib/apiTypes';

export default function AuthForm({ onDone, warning }: { onDone: (user: AuthUser) => void; warning?: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'register' ? { name, email, password } : { email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error ?? 'Accesso non riuscito.');
        return;
      }
      onDone(data.user);
    } catch {
      setError('Rete non raggiungibile. Riprova.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#16243d,_#080d17_65%)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <div className="mb-2 text-4xl">🏙️</div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Metropoli 3000</h1>
          <p className="mt-1 text-sm text-slate-400">Costruisci una regione. Una città alla volta, settore dopo settore.</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 shadow-2xl backdrop-blur">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`rounded-lg py-2 transition ${mode === 'login' ? 'bg-sky-500 text-white shadow' : 'text-slate-300 hover:text-white'}`}
            >
              Accedi
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); }}
              className={`rounded-lg py-2 transition ${mode === 'register' ? 'bg-sky-500 text-white shadow' : 'text-slate-300 hover:text-white'}`}
            >
              Registrati
            </button>
          </div>

          {warning && (
            <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              {warning}
            </div>
          )}

          <form onSubmit={submit} className="space-y-3">
            {mode === 'register' && (
              <label className="block text-sm">
                <span className="mb-1 block text-slate-300">Nome</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={40}
                  autoComplete="name"
                  placeholder="Sindaco"
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                />
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-1 block text-slate-300">Email</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                type="email"
                autoComplete="email"
                placeholder="nome@esempio.it"
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-slate-300">Password</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                placeholder="Almeno 8 caratteri"
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
              />
            </label>

            {error && (
              <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
            )}

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-white shadow-lg shadow-sky-900/40 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {pending ? 'Attendere…' : mode === 'login' ? 'Entra in città' : 'Crea account'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-500">
            L&apos;accesso è riservato a utenti registrati. Le tue regioni sono private.
          </p>
        </div>
      </div>
    </div>
  );
}
