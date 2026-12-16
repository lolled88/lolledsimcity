'use client';

import { useEffect, useState } from 'react';
import type { AuthUser } from '@/lib/apiTypes';
import AuthForm from './AuthForm';
import Workspace from './Workspace';

export default function AppShell() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((j: { user?: AuthUser | null; warning?: string }) => {
        if (!alive) return;
        setUser(j.user ?? null);
        setWarning(j.warning ?? null);
      })
      .catch(() => { if (alive) setUser(null); });
    return () => { alive = false; };
  }, []);

  if (user === undefined) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#080d17] text-slate-400">
        <div className="animate-pulse text-sm">Caricamento…</div>
      </div>
    );
  }
  if (!user) {
    return <AuthForm warning={warning} onDone={(u) => { setUser(u); setWarning(null); }} />;
  }
  return <Workspace user={user} onLogout={async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    setUser(null);
  }} />;
}
