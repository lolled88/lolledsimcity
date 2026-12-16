'use client';

import { useState } from 'react';
import type { AuthUser } from '@/lib/apiTypes';
import CityGame from './CityGame';
import { RegionsList, RegionView } from './Regions';

export default function Workspace({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [regionId, setRegionId] = useState<number | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  if (cityId) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <CityGame
          cityId={cityId}
          onLogout={onLogout}
          onExit={() => {
            setCityId(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#080d17]">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 bg-slate-950/70 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="text-lg">🏙️</span>
          <span className="font-semibold tracking-tight text-white">Metropolis 3000</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-slate-400 sm:inline">{user.name}</span>
          <button
            onClick={onLogout}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 transition hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden">
        {regionId === null ? (
          <RegionsList onOpen={(id) => setRegionId(id)} />
        ) : (
          <RegionView
            regionId={regionId}
            refreshKey={refreshKey}
            onBack={() => setRegionId(null)}
            onOpenCity={(id) => setCityId(id)}
          />
        )}
      </main>
    </div>
  );
}
