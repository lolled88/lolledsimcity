'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { previewTerrain, T } from '@/game/terrain';
import type { RegionCitySummary, RegionDetail, RegionSummary } from '@/lib/apiTypes';

// ---------------------------------------------------------------------------
// Lista regioni + vista regione 16x16 settori (anteprime del terreno continue,
// città fondate, fondazione di nuove città, ingresso nel settore).
// ---------------------------------------------------------------------------

export function RegionsList({ onOpen }: { onOpen: (id: number) => void }) {
  const [regions, setRegions] = useState<RegionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/regions');
        const data = (await res.json().catch(() => ({}))) as { regions?: RegionSummary[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? 'Impossibile caricare le regioni.');
        if (!alive) return;
        setRegions(data.regions ?? []);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Impossibile caricare le regioni.');
        setRegions((r) => r ?? []);
      }
    })();
    return () => { alive = false; };
  }, []);

  async function create() {
    const n = name.trim();
    if (pending || n.length < 2) { setError('Dai un nome alla regione (2-50 caratteri).'); return; }
    setPending(true);
    setError(null);
    try {
      const res = await fetch('/api/regions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: n }),
      });
      const data = (await res.json().catch(() => ({}))) as { region?: RegionSummary; error?: string };
      if (!res.ok || !data.region) throw new Error(data.error ?? 'Creazione non riuscita.');
      setName('');
      onOpen(data.region.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Creazione non riuscita.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto h-full min-h-0 w-full max-w-5xl overflow-y-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-white">Le tue regioni</h2>
          <p className="mt-1 text-sm text-slate-400">Ogni regione è un mondo continuo di 16×16 settori (256 città collegate tra loro).</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') create(); }}
            maxLength={50}
            placeholder="Nome nuova regione…"
            className="w-56 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
          />
          <button
            onClick={create}
            disabled={pending}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-900/40 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {pending ? 'Creo…' : '+ Nuova regione'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
      )}

      {regions === null ? (
        <div className="py-16 text-center text-sm text-slate-400">Caricamento delle regioni…</div>
      ) : regions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
          <div className="mb-2 text-4xl">🗺️</div>
          <p className="text-slate-300">Nessuna regione per ora.</p>
          <p className="mt-1 text-sm text-slate-500">Scrivi un nome qui sopra e crea la tua prima regione: potrai fondare città in qualsiasi settore.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {regions.map((r) => (
            <button
              key={r.id}
              onClick={() => onOpen(r.id)}
              className="group rounded-2xl border border-white/10 bg-slate-900/70 p-5 text-left transition hover:border-sky-400/50 hover:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold text-white">{r.name}</div>
                  <div className="mt-1 text-xs text-slate-500">seed {r.seed} · {new Date(r.created_at).toLocaleDateString('it-IT')}</div>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 transition group-hover:bg-sky-500 group-hover:text-white">Entra →</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-black/25 px-3 py-2">
                  <div className="text-xs text-slate-500">Città</div>
                  <div className="font-semibold text-white">{r.cities}</div>
                </div>
                <div className="rounded-xl bg-black/25 px-3 py-2">
                  <div className="text-xs text-slate-500">Popolazione</div>
                  <div className="font-semibold text-white">{Number(r.population ?? 0).toLocaleString('it-IT')}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function terrainCss(t: number, i: number) {
  switch (t) {
    case T.WATER: return '#275a8a';
    case T.RIVER: return '#3b82bd';
    case T.ROCK: return i % 2 ? '#7c838b' : '#80878f';
    case T.SAND: return '#b9a97c';
    case 9: return '#e6eef6';
    case T.FOREST: return i % 2 ? '#3a6344' : '#3d6847';
    default: return i % 2 ? '#5e8f58' : '#618f5b';
  }
}

function RegionCanvas({ seed, cities, selected, onSelect }: {
  seed: string;
  cities: RegionCitySummary[];
  selected: { x: number; y: number } | null;
  onSelect: (sx: number, sy: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const previews = useMemo(() => {
    const arr: Uint8Array[] = [];
    for (let sy = 0; sy < 16; sy++) for (let sx = 0; sx < 16; sx++) arr.push(previewTerrain(seed, sx, sy, 16));
    return arr;
  }, [seed]);
  const baseRef = useRef<{ key: Uint8Array[]; canvas: HTMLCanvasElement } | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const SIZE = 512;
    const SP = SIZE / 16; // 32 px per settore
    const CELL = SP / 16; // 2 px per campione

    // disegna il terreno una volta sola in un canvas fuori schermo
    if (!baseRef.current || baseRef.current.key !== previews) {
      const base = document.createElement('canvas');
      base.width = SIZE;
      base.height = SIZE;
      const bctx = base.getContext('2d');
      if (!bctx) return;
      bctx.fillStyle = '#0b1220';
      bctx.fillRect(0, 0, SIZE, SIZE);
      for (let sy = 0; sy < 16; sy++) {
        for (let sx = 0; sx < 16; sx++) {
          const p = previews[sy * 16 + sx];
          for (let y = 0; y < 16; y++) {
            for (let x = 0; x < 16; x++) {
              const idx = y * 16 + x;
              bctx.fillStyle = terrainCss(p[idx], idx);
              bctx.fillRect(sx * SP + x * CELL, sy * SP + y * CELL, CELL, CELL);
            }
          }
          // autostrade e ferrovie regionali
          if (sy % 2 === 1) { bctx.fillStyle = 'rgba(35, 39, 47, 0.92)'; bctx.fillRect(sx * SP, sy * SP + SP / 2 - 1, SP, 2); }
          if (sx % 2 === 1) { bctx.fillStyle = 'rgba(35, 39, 47, 0.92)'; bctx.fillRect(sx * SP + SP / 2 - 1, sy * SP, 2, SP); }
          if (sy % 4 === 0) { bctx.fillStyle = 'rgba(113, 86, 60, 0.95)'; bctx.fillRect(sx * SP, sy * SP + SP / 4 - 0.5, SP, 1.5); }
          if (sx % 4 === 0) { bctx.fillStyle = 'rgba(113, 86, 60, 0.95)'; bctx.fillRect(sx * SP + (SP * 3) / 4 - 0.5, sy * SP, 1.5, SP); }
        }
      }
      baseRef.current = { key: previews, canvas: base };
    }

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(baseRef.current.canvas, 0, 0);

    // griglia dei settori
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let k = 1; k < 16; k++) {
      ctx.beginPath();
      ctx.moveTo(k * SP + 0.5, 0); ctx.lineTo(k * SP + 0.5, SIZE);
      ctx.moveTo(0, k * SP + 0.5); ctx.lineTo(SIZE, k * SP + 0.5);
      ctx.stroke();
    }
    // città fondate
    for (const c of cities) {
      ctx.fillStyle = 'rgba(8, 13, 23, 0.35)';
      ctx.fillRect(c.sector_x * SP + 1, c.sector_y * SP + 1, SP - 2, SP - 2);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.sector_x * SP + 1.5, c.sector_y * SP + 1.5, SP - 3, SP - 3);
    }
    if (hover) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hover.x * SP + 0.75, hover.y * SP + 0.75, SP - 1.5, SP - 1.5);
    }
    if (selected) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.strokeRect(selected.x * SP + 1.5, selected.y * SP + 1.5, SP - 3, SP - 3);
    }
  }, [previews, cities, selected, hover]);

  function sectorAt(e: MouseEvent<HTMLCanvasElement>) {
    const cv = e.currentTarget;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 16;
    const y = ((e.clientY - rect.top) / rect.height) * 16;
    return {
      x: Math.max(0, Math.min(15, Math.floor(x))),
      y: Math.max(0, Math.min(15, Math.floor(y))),
    };
  }

  return (
    <canvas
      ref={canvasRef}
      width={512}
      height={512}
      onMouseMove={(e) => {
        const s = sectorAt(e);
        setHover((h) => (h && h.x === s.x && h.y === s.y ? h : s));
      }}
      onMouseLeave={() => setHover(null)}
      onClick={(e) => { const s = sectorAt(e); onSelect(s.x, s.y); }}
      className="aspect-square w-full cursor-pointer rounded-xl border border-white/10 shadow-2xl"
    />
  );
}

export function RegionView({ regionId, refreshKey, onBack, onOpenCity }: {
  regionId: number;
  refreshKey: number;
  onBack: () => void;
  onOpenCity: (id: string) => void;
}) {
  const [detail, setDetail] = useState<RegionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ x: number; y: number } | null>(null);
  const [cityName, setCityName] = useState('Città Nuova');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/regions/${regionId}`);
        const data = (await res.json().catch(() => ({}))) as Partial<RegionDetail> & { error?: string };
        if (!res.ok || !data.region) throw new Error(data.error ?? 'Regione non trovata.');
        if (!alive) return;
        setDetail({ region: data.region, cities: data.cities ?? [] });
        setError(null);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Regione non trovata.');
      }
    })();
    return () => { alive = false; };
  }, [regionId, refreshKey]);

  const selectedCity = useMemo(
    () => detail?.cities.find((c) => c.sector_x === selected?.x && c.sector_y === selected?.y) ?? null,
    [detail, selected],
  );

  async function foundCity() {
    if (!selected || pending) return;
    const n = cityName.trim();
    if (n.length < 1) { setError('Dai un nome alla città.'); return; }
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/regions/${regionId}/cities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: n, sector_x: selected.x, sector_y: selected.y }),
      });
      const data = (await res.json().catch(() => ({}))) as { city?: { id: string }; error?: string };
      if (!res.ok || !data.city) throw new Error(data.error ?? 'Fondazione non riuscita.');
      onOpenCity(data.city.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fondazione non riuscita.');
    } finally {
      setPending(false);
    }
  }

  const legend = [
    ['#5e8f58', 'Pianura'], ['#3a6344', 'Bosco'], ['#7c838b', 'Roccia'], ['#b9a97c', 'Spiaggia'], ['#275a8a', 'Lago'], ['#3b82bd', 'Fiume'],
  ];

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col gap-5 overflow-y-auto px-4 py-6 lg:flex-row">
      <div className="min-w-0 flex-1 lg:max-w-[min(100%,calc(100dvh-10rem))]">
        <div className="mb-3 flex items-center gap-3">
          <button onClick={onBack} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-white/10">← Regioni</button>
          <h2 className="truncate text-xl font-semibold text-white">{detail?.region.name ?? 'Regione'}</h2>
          {detail && <span className="hidden text-xs text-slate-500 sm:inline">seed {detail.region.seed}</span>}
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
        )}

        {detail ? (
          <div className="relative">
            <RegionCanvas
              seed={detail.region.seed}
              cities={detail.cities}
              selected={selected}
              onSelect={(x, y) => { setSelected({ x, y }); setError(null); }}
            />
            {detail.cities.map((c) => (
              <div
                key={c.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 shadow"
                style={{ left: `${((c.sector_x + 0.5) / 16) * 100}%`, top: `${((c.sector_y + 0.5) / 16) * 100}%` }}
              >
                <span className="block max-w-[72px] truncate">{c.name}</span>
              </div>
            ))}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
              {legend.map(([color, label]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                  {label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-amber-300" />
                Città fondata
              </span>
            </div>
          </div>
        ) : !error ? (
          <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-white/10 bg-slate-900/50 text-sm text-slate-400">
            Genero l&apos;anteprima della regione…
          </div>
        ) : null}
      </div>

      <aside className="w-full shrink-0 lg:w-80 lg:self-start">
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
          {selected ? (
            <>
              <div className="text-xs uppercase tracking-wide text-slate-500">Settore selezionato</div>
              <div className="mt-0.5 text-lg font-semibold text-white">({selected.x}, {selected.y})</div>
              {selectedCity ? (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="text-sm font-semibold text-amber-200">{selectedCity.name}</div>
                    <div className="text-xs text-slate-400">
                      {selectedCity.month + 1}/{selectedCity.year} · {selectedCity.population.toLocaleString('it-IT')} abitanti
                    </div>
                    <div className="text-xs text-slate-500">Fondi: § {selectedCity.funds.toLocaleString('it-IT', { maximumFractionDigits: 0 })}</div>
                  </div>
                  <button
                    onClick={() => onOpenCity(selectedCity.id)}
                    className="w-full rounded-lg bg-amber-400 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300"
                  >
                    Gioca in questa città →
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  <p className="text-xs text-slate-400">Settore libero: fonda qui una nuova città. Il suo terreno, il fiume e le autostrade si collegheranno ai settori vicini.</p>
                  <input
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') foundCity(); }}
                    maxLength={40}
                    placeholder="Nome della città"
                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                  />
                  <button
                    onClick={foundCity}
                    disabled={pending}
                    className="w-full rounded-lg bg-sky-500 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    {pending ? 'Fondo…' : 'Fonda la città'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">Clicca su un settore della mappa per vedere chi c&apos;è o per fondare una nuova città.</p>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
          <div className="mb-2 text-xs uppercase tracking-wide text-slate-500">Città della regione</div>
          {detail && detail.cities.length > 0 ? (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {detail.cities.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setSelected({ x: c.sector_x, y: c.sector_y })}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-200 transition hover:bg-white/5"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">({c.sector_x},{c.sector_y}) · {c.population.toLocaleString('it-IT')}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">Ancora nessuna città: seleziona un settore e fondala.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
