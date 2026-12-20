'use client';

import { useCallback, useRef, useState } from 'react';
import type { AuthUser } from '@/lib/apiTypes';
import CityGame from './CityGame';
import Exchange from './Exchange';
import HelpPanel from './HelpPanel';
import Logo from './Logo';
import { RegionsList, RegionView } from './Regions';
import { useEscape } from './useEscape';

export default function Workspace({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [regionId, setRegionId] = useState<number | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // Esc chiude le finestre del guscio (Exchange e Help)
  useEscape(exchangeOpen || helpOpen, () => { setExchangeOpen(false); setHelpOpen(false); });
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);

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
          <Logo size={28} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <div className="relative">
            <button
              onClick={() => setExchangeOpen(true)}
              title="Exchange: share and download cities, scenarios and buildings"
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 transition hover:bg-white/10"
            >
              🌐 Exchange
            </button>
            {exchangeOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setExchangeOpen(false)} role="dialog" aria-modal="true" aria-label="Exchange">
                <div className="flex max-h-[90%] w-[min(96%,46rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                    <span className="text-sm font-bold text-white">🌐 Exchange</span>
                    <button onClick={() => setExchangeOpen(false)} aria-label="Close exchange" className="text-[#cfe4f6] hover:text-white">✕</button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    <Exchange
                      onClose={() => setExchangeOpen(false)}
                      onNotice={showNotice}
                      onRegionChanged={() => setRefreshKey((k) => k + 1)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setHelpOpen(true)}
            title="Help: controls, glossary and FAQ"
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 transition hover:bg-white/10"
          >
            ❓ Help
          </button>
          <span className="hidden text-slate-400 sm:inline">{user.name}</span>
          <button
            onClick={onLogout}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200 transition hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </header>
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setHelpOpen(false)} role="dialog" aria-modal="true" aria-label="Help: controls, glossary and FAQ">
          <div className="flex max-h-[86%] w-[min(92%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
              <span className="text-sm font-semibold text-white">Help · controls, glossary and FAQ</span>
              <button onClick={() => setHelpOpen(false)} aria-label="Close help" className="text-[#cfe4f6] hover:text-white">✕</button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col p-3">
              <HelpPanel />
            </div>
          </div>
        </div>
      )}
      {notice && (
        <div className="fixed left-1/2 top-14 z-[60] -translate-x-1/2 rounded-lg border border-amber-300/40 bg-slate-950/90 px-3 py-1.5 text-xs text-amber-100 shadow-xl">
          {notice}
        </div>
      )}
      <main className="min-h-0 flex-1 overflow-hidden">
        {regionId === null ? (
          <RegionsList key={refreshKey} onOpen={(id) => setRegionId(id)} />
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
