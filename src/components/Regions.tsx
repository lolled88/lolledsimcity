'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { REGION_SECTORS, SECTOR_H, SECTOR_W } from '@/game/constants';
import { plotContains, plotOf, plotsOverlap } from '@/lib/plots';
import {
  CITY_TERRAIN_BORDERS, CITY_TERRAIN_CENTERS, DEFAULT_CITY_TERRAIN, DEFAULT_REGION_OPTIONS, encodeRegionSeed,
  generateCityTerrain, hasBuildableTile, previewTerrainDetail, REGION_PRESETS, regionRoutes, sectorTerrainKind, T,
  type CityTerrainOptions, type RegionOptions, type RegionRoutes, type TerrainPreview,
} from '@/game/terrain';
import { City, isRoadCode, isZoneCode, zoneOfCode, type TerrainOp } from '@/game/city';
import { buildingType } from '@/game/buildingTypes';
import type { BuildingKey, ZoneType } from '@/game/types';
import { STARTER_TOWNS, type StarterTownKey } from '@/game/starterTowns';
import { bytesToBase64, encodeCitySave, stateOf } from '@/game/persist';
import { TERRAIN_PRESETS } from '@/game/terrainPresets';
import { lotAt, regionLots, type RegionLot } from '@/game/regionLots';
import {
  DEFAULT_CITY_OPTIONS, DIFFICULTY_INFO, DIFFICULTY_ORDER, INVENTIONS, LOOK_ORDER, LOOKS,
  MAYOR_MAX, YEAR_MAX, YEAR_MIN, inventedBy, nextInvention, parseCityOptions,
} from '@/game/balance';
import type { RegionCitySummary, RegionDetail, RegionSummary } from '@/lib/apiTypes';
import { useEscape } from './useEscape';

// ---------------------------------------------------------------------------
// Lista regioni + vista regione (SECTORS x SECTORS settori, anteprime del terreno continue,
// rilievo ombreggiato, fiumi e collegamenti, città fondate, fondazione di nuove
// città, ingresso nel settore).
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

const SECTORS = REGION_SECTORS;

const TERRAIN_LABEL: Record<number, string> = {
  [T.GRASS]: 'Plains',
  [T.FOREST]: 'Forest',
  [T.ROCK]: 'Rocky hills',
  [T.SAND]: 'Beach',
  [T.WATER]: 'Lake',
  [T.RIVER]: 'River',
  [T.SNOW]: 'Snow',
  [T.TREES]: 'Woods',
};

interface RegionWizard {
  step: 0 | 1;
  name: string;
  options: RegionOptions;
  /** seed base casuale per l'anteprima dal vivo */
  previewBase: string;
  preset: string | null;
}

/** Passi del wizard "Found city" (pp. 28-30, 68-71, 30-33). */
const FOUND_STEPS = ['City name', 'Mayor', 'Difficulty', 'Start year', 'Disasters & budget', 'Graphics', 'Terrain', 'Confirm'] as const;

interface FoundWizard {
  step: number;
  name: string;
  mayor: string;
  difficulty: number;
  startYear: string;
  disasters: boolean;
  autoBudget: boolean;
  look: number;
  terrain: CityTerrainOptions;
  salt: number;
  starter: StarterTownKey | '';
}

const NEW_FOUND: FoundWizard = {
  step: 0,
  name: 'New City',
  mayor: DEFAULT_CITY_OPTIONS.mayor,
  difficulty: Math.max(0, DIFFICULTY_ORDER.indexOf(DEFAULT_CITY_OPTIONS.difficulty)),
  startYear: String(DEFAULT_CITY_OPTIONS.startYear),
  disasters: DEFAULT_CITY_OPTIONS.disasters,
  autoBudget: DEFAULT_CITY_OPTIONS.autoBudget,
  look: Math.max(0, LOOK_ORDER.indexOf(DEFAULT_CITY_OPTIONS.look)),
  terrain: { ...DEFAULT_CITY_TERRAIN },
  salt: 0,
  starter: '',
};

/** Strumenti dell'editor del terreno pre-partita (pp. 30-32). */
const DRAFT_TOOLS: ['raise' | 'lower' | 'level' | 'tree' | 'pond' | 'demolish', string, string][] = [
  ['lower', 'Lower', 'Lower land by one step'],
  ['raise', 'Raise', 'Raise land by one step'],
  ['level', 'Level', 'Level land to the neighbours'],
  ['tree', 'Trees', 'Trees: click again for a giant sequoia'],
  ['pond', 'Water', 'Ponds, lakes and canals with sandy shores'],
  ['demolish', 'Clear', 'Clear trees and drain dug water'],
];

/** Pezza di undo dell'editor: tile e quote prima di una modifica. */
interface DraftPatch {
  tiles: { i: number; t: number; h: number }[];
}

/** Colore del tile nella mini-mappa dell'editor del terreno. */
function draftTileRGB(t: number, h: number): [number, number, number] {
  if (t === T.WATER) return [86, 146, 200];
  if (t === T.RIVER) return [72, 128, 186];
  if (t === T.SAND) return [217, 199, 156];
  if (t === T.SNOW) return [238, 244, 250];
  if (t === T.ROCK) return h > 0.8 ? [216, 210, 196] : [143, 138, 128];
  if (t === T.FOREST) return [47, 94, 64];
  if (t === T.TREES) return [63, 122, 78];
  if (t === T.GIANT_TREE) return [36, 86, 56];
  if (t === T.HIGHWAY) return [200, 194, 180];
  if (t === T.RAIL) return [122, 106, 90];
  const k = Math.max(0, Math.min(1, h));
  return [Math.round(92 + k * 54), Math.round(152 + k * 38), Math.round(84 + k * 28)];
}

const OPTION_SLIDERS: [keyof RegionOptions, string, string, string][] = [
  ['relief', 'Relief', 'Flat plains', 'Mountains'],
  ['water', 'Water', 'Dry', 'Many lakes'],
  ['river', 'River', 'No river', 'Wide river'],
  ['trees', 'Trees', 'Sparse', 'Dense forest'],
  ['snow', 'Snow', 'Rare', 'Snowy peaks'],
  ['sea', 'Sea', 'No sea', 'Sea and islands'],
];

export function RegionsList({ onOpen }: { onOpen: (id: number) => void }) {
  const [regions, setRegions] = useState<RegionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [wizard, setWizard] = useState<RegionWizard | null>(null);
  // Esc chiude il Region builder (se non c'è una creazione in corso)
  useEscape(wizard !== null, () => { if (!pending) setWizard(null); });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/regions');
        const data = (await res.json().catch(() => ({}))) as { regions?: RegionSummary[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? 'Could not load regions.');
        if (!alive) return;
        setRegions(data.regions ?? []);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Could not load regions.');
        setRegions((r) => r ?? []);
      }
    })();
    return () => { alive = false; };
  }, []);

  /** Apre il wizard di creazione: prima il nome, poi il terreno con anteprima. */
  function openWizard() {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const previewBase = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setWizard({ step: 0, name: '', options: { ...REGION_PRESETS[1].options }, previewBase, preset: REGION_PRESETS[1].id });
    setError(null);
  }

  function setOption(k: keyof RegionOptions, v: number) {
    setWizard((w) => (w ? { ...w, options: { ...w.options, [k]: v }, preset: null } : w));
  }

  async function create() {
    const w = wizard;
    if (!w || pending) return;
    const n = w.name.trim();
    if (n.length < 2 || n.length > 50) {
      setError('Give the region a name (2-50 characters).');
      setWizard({ ...w, step: 0 });
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch('/api/regions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: n, options: w.options }),
      });
      const data = (await res.json().catch(() => ({}))) as { region?: RegionSummary; error?: string };
      if (!res.ok || !data.region) throw new Error(data.error ?? 'Creation failed.');
      setWizard(null);
      onOpen(data.region.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Creation failed.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto h-full min-h-0 w-full max-w-5xl overflow-y-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-white">Your regions</h2>
          <p className="mt-1 text-sm text-slate-400">Every region is a continuous world of {SECTORS}×{SECTORS} sectors ({SECTORS * SECTORS} city plots linked together).</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openWizard}
            disabled={pending}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-900/40 transition hover:bg-sky-400 disabled:opacity-50"
          >
            + New region
          </button>
        </div>
      </div>

      {error && !wizard && (
        <div className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
      )}

      {regions === null ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading regions…</div>
      ) : regions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
          <div className="mb-2 text-4xl">🗺️</div>
          <p className="text-slate-300">No regions yet.</p>
          <p className="mt-1 text-sm text-slate-500">Click + New region: the region builder asks for a name, relief, water, rivers, trees and snow, with a live preview.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {regions.map((r) => (
            <button
              key={r.id}
              onClick={() => onOpen(r.id)}
              className="group rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-left transition hover:border-sky-400/50 hover:bg-slate-900"
            >
              <RegionThumb seed={r.seed} />
              <div className="mt-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold text-white">{r.name}</div>
                  <div className="mt-1 text-xs text-slate-500">seed {r.seed.split('-')[0]} · {new Date(r.created_at).toLocaleDateString('en-US')}</div>
                </div>
                <span className="shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 transition group-hover:bg-sky-500 group-hover:text-white">Enter →</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-black/25 px-3 py-2">
                  <div className="text-xs text-slate-500">Cities</div>
                  <div className="font-semibold text-white">{r.cities}</div>
                </div>
                <div className="rounded-xl bg-black/25 px-3 py-2">
                  <div className="text-xs text-slate-500">Population</div>
                  <div className="font-semibold text-white">{Number(r.population ?? 0).toLocaleString('en-US')}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {wizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Region builder">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wide text-sky-300">Region builder · {wizard.step + 1} of 2</div>
                <h3 className="mt-0.5 text-xl font-semibold text-white">{wizard.step === 0 ? 'Name your region' : 'Shape the land'}</h3>
              </div>
              <button
                onClick={() => { if (!pending) setWizard(null); }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-slate-300 transition hover:bg-white/10"
              >
                Close
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
            )}

            {wizard.step === 0 ? (
              <div>
                <p className="text-sm text-slate-400">
                  Every region is a continuous world of {SECTORS}×{SECTORS} sectors ({SECTORS * SECTORS} city plots linked together),
                  with straight regional highways (90° corners at sector borders), railways, two rivers and lots of different sizes.
                </p>
                <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">Region name</label>
                <input
                  value={wizard.name}
                  onChange={(e) => setWizard({ ...wizard, name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const n = wizard.name.trim();
                    if (n.length >= 2) { setError(null); setWizard({ ...wizard, step: 1 }); }
                    else setError('Give the region a name (2-50 characters).');
                  }}
                  maxLength={50}
                  placeholder="New region name…"
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                />
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button onClick={() => setWizard(null)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10">
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      const n = wizard.name.trim();
                      if (n.length < 2) { setError('Give the region a name (2-50 characters).'); return; }
                      setError(null);
                      setWizard({ ...wizard, step: 1 });
                    }}
                    className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-400"
                  >
                    Next: shape the land →
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Terrain presets</div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {REGION_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setWizard({ ...wizard, options: { ...p.options }, preset: p.id })}
                        className={`rounded-xl border px-3 py-2 text-left transition ${wizard.preset === p.id ? 'border-sky-400 bg-sky-500/20' : 'border-white/10 bg-white/[0.04] hover:border-sky-400/40 hover:bg-white/[0.08]'}`}
                      >
                        <div className="text-sm font-semibold text-white">{p.name}</div>
                        <div className="text-[11px] leading-tight text-slate-400">{p.hint}</div>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Real city terrains</div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {TERRAIN_PRESETS.map((t) => (
                        <button
                          key={t.id}
                          title={t.hint}
                          onClick={() => setWizard({ ...wizard, options: { ...t.options }, preset: null, previewBase: t.base })}
                          className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-left transition hover:border-sky-400/40 hover:bg-white/[0.08]"
                        >
                          <div className="text-xs font-semibold text-white">{t.name}</div>
                          <div className="text-[10px] leading-tight text-slate-400">{t.hint}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    {OPTION_SLIDERS.map(([k, label, low, high]) => (
                      <label key={k} className="block">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-200">{label}</span>
                          <span className="text-slate-400">{Math.round(wizard.options[k] * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={wizard.options[k]}
                          onChange={(e) => setOption(k, Number(e.target.value))}
                          className="mt-1 w-full accent-sky-400"
                        />
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span>{low}</span>
                          <span>{high}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Live preview</div>
                  <div className="mt-2">
                    <RegionThumb seed={encodeRegionSeed(wizard.previewBase, wizard.options)} />
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-400">
                    Rivers, straight highways with 90° corners, railways and the sea are drawn on the preview. The same seed drives the region and its cities (64×64 sectors, drag to pan and scroll to zoom in the region view).
                  </p>
                  <button
                    onClick={() => setWizard({ ...wizard, options: { ...DEFAULT_REGION_OPTIONS }, preset: null })}
                    className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-slate-300 transition hover:bg-white/10"
                  >
                    Reset to balanced
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 sm:col-span-2">
                  <button
                    onClick={() => setWizard({ ...wizard, step: 0 })}
                    disabled={pending}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                  >
                    ← Back
                  </button>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setWizard(null)} disabled={pending} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-50">
                      Cancel
                    </button>
                    <button
                      onClick={() => void create()}
                      disabled={pending}
                      className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 disabled:opacity-50"
                    >
                      {pending ? 'Creating region…' : 'Create region'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

// ---------------------------------------------------------------------------
// Griglia di anteprima della regione: campiona i settori a S campioni per
// settore (S=4 per le miniature, S=12 per la mappa e il rilievo 3D), liscia le
// quote e ricava i colori del terreno. Mappa 2D, rilievo 3D e miniature usano
// gli stessi colori e gli stessi tracciati di fiumi, autostrade e ferrovie.
// ---------------------------------------------------------------------------
interface RegionGrid {
  S: number;
  N: number;
  tiles: Uint8Array;
  heights: Float32Array;
}

function smoothHeights(h: Float32Array, N: number, passes: number) {
  let src = h;
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(N - 1, y + 1);
      for (let x = 0; x < N; x++) {
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(N - 1, x + 1);
        let sum = 0;
        let cnt = 0;
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { sum += src[yy * N + xx]; cnt++; }
        dst[y * N + x] = sum / cnt;
      }
    }
    src = dst;
  }
  if (src !== h) h.set(src);
}

/**
 * Elimina i laghi di una sola cella e i buchi nell'acqua: l'anteprima della
 * regione (e il rilievo 3D) resta con laghi e coste morbide, senza puntini.
 */
function cleanRegionTiles(tiles: Uint8Array, N: number, S = 9) {
  const src = tiles.slice();
  // soglie scalate con la risoluzione (area delle celle): a 64 settori le celle
  // sono più grandi, così le miniature non perdono i laghi
  const k = Math.max(0.12, (S * S) / 81);
  const keep1 = Math.max(1, Math.round(5 * k));
  const keep2 = Math.max(1, Math.round(12 * k));
  const around = (x: number, y: number, rad: number) => {
    let wet = 0;
    let total = 0;
    for (let oy = -rad; oy <= rad; oy++) for (let ox = -rad; ox <= rad; ox++) {
      if (ox * ox + oy * oy > rad * rad + 1) continue;
      const yy = y + oy;
      const xx = x + ox;
      total++;
      if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
      if (src[yy * N + xx] === T.WATER) wet++;
    }
    return { wet, total };
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const t = src[i];
      if (t === T.RIVER) {
        // i fiumi sono disegnati come tracciati vettoriali morbidi
        tiles[i] = T.GRASS;
        continue;
      }
      const c1 = around(x, y, 1);
      const c2 = around(x, y, 2);
      if (t === T.WATER) {
        // laghi e coste morbide: via gli stagni piccoli e i buchi nell'acqua
        if (c1.wet <= keep1 || c2.wet < keep2) tiles[i] = T.GRASS;
      } else if (c1.wet >= c1.total - 1 || c2.wet >= c2.total - Math.max(1, Math.round(5 * k))) {
        tiles[i] = T.WATER;
      }
    }
  }
}

function assembleRegionGrid(previews: TerrainPreview[], S: number): RegionGrid {
  const N = SECTORS * S;
  const tiles = new Uint8Array(N * N);
  const heights = new Float32Array(N * N);
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) {
      const p = previews[sy * SECTORS + sx];
      for (let y = 0; y < S; y++) {
        const dst = (sy * S + y) * N + sx * S;
        tiles.set(p.tiles.subarray(y * S, (y + 1) * S), dst);
        heights.set(p.height.subarray(y * S, (y + 1) * S), dst);
      }
    }
  }
  smoothHeights(heights, N, 6);
  cleanRegionTiles(tiles, N, S);
  return { S, N, tiles, heights };
}

function buildRegionGrid(seed: string, S: number): RegionGrid {
  const previews: TerrainPreview[] = [];
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) previews.push(previewTerrainDetail(seed, sx, sy, S));
  }
  return assembleRegionGrid(previews, S);
}

const REGION_LOW: RGB = [104, 156, 90];
const REGION_HILL: RGB = [84, 134, 82];
const REGION_PEAK: RGB = [140, 132, 118];
const REGION_SNOW: RGB = [236, 242, 248];
const REGION_WATER: RGB[] = [[112, 174, 216], [72, 134, 188], [42, 92, 146]];

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Luce da nord-ovest: gradiente delle quote normalizzato per la dimensione della cella. */
function regionLum(grid: RegionGrid, x: number, y: number): number {
  const N = grid.N;
  const h = grid.heights;
  const at = (xx: number, yy: number) => h[Math.min(N - 1, Math.max(0, yy)) * N + Math.min(N - 1, Math.max(0, xx))];
  // media 3×3 del gradiente: ombreggiatura morbida, senza scaglie per cella
  let sum = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const xx = x + ox;
      const yy = y + oy;
      sum += (at(xx + 1, yy) - at(xx - 1, yy)) + (at(xx, yy + 1) - at(xx, yy - 1));
    }
  }
  const g = (sum / 9) * (grid.S / 3.4);
  return Math.max(-1, Math.min(1, g));
}

function regionColor(grid: RegionGrid, x: number, y: number): RGB {
  const N = grid.N;
  const i = y * N + x;
  const t = grid.tiles[i];
  const h = grid.heights[i];
  if (t === T.WATER) {
    // profondità dell'acqua: più chiara vicino alla terraferma
    let ring = 3;
    for (let rad = 1; rad <= 2 && ring === 3; rad++) {
      let near = false;
      for (let oy = -rad; oy <= rad && !near; oy++) {
        for (let ox = -rad; ox <= rad && !near; ox++) {
          if (Math.max(Math.abs(ox), Math.abs(oy)) !== rad) continue;
          const xx = x + ox;
          const yy = y + oy;
          if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          if (grid.tiles[yy * N + xx] !== T.WATER) near = true;
        }
      }
      if (near) ring = rad;
    }
    const cc = REGION_WATER[ring - 1];
    const m = 1 + regionLum(grid, x, y) * 0.14;
    return [cc[0] * m, cc[1] * m, cc[2] * m];
  }
  // colori continui per quota: prato, collina, roccia, neve
  let col: RGB;
  if (h < 0.42) col = mixRGB(REGION_LOW, REGION_HILL, h / 0.42);
  else if (h < 0.70) col = REGION_HILL;
  else if (h < 0.86) col = mixRGB(REGION_HILL, REGION_PEAK, (h - 0.70) / 0.16);
  else col = mixRGB(REGION_PEAK, REGION_SNOW, Math.min(1, (h - 0.86) / 0.14));
  const m = 1 + regionLum(grid, x, y) * 0.34;
  return [col[0] * m, col[1] * m, col[2] * m];
}

function regionGridBitmap(grid: RegionGrid): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const N = grid.N;
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(N, N);
  const data = img.data;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = regionColor(grid, x, y);
      const o = (y * N + x) * 4;
      data[o] = clampByte(c[0]);
      data[o + 1] = clampByte(c[1]);
      data[o + 2] = clampByte(c[2]);
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function traceRoute(ctx: CanvasRenderingContext2D, path: { x: number; y: number }[], C: number) {
  ctx.beginPath();
  path.forEach((p, i) => {
    const x = p.x * C;
    const y = p.y * C;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  });
}

/** Fiumi, ferrovie e autostrade regionali (autostrade dritte con angoli ad arco, ferrovie morbide), anche in miniatura. */
function drawRegionRoutes(ctx: CanvasRenderingContext2D, routes: RegionRoutes, C: number, mini = false) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // fiumi: sponde di sabbia, acqua e riflesso
  for (const path of routes.rivers) {
    traceRoute(ctx, path, C);
    ctx.strokeStyle = mini ? 'rgba(210, 196, 150, 0.62)' : 'rgba(214, 198, 152, 0.8)';
    ctx.lineWidth = Math.max(mini ? 1.6 : 2.2, C * 0.0042);
    ctx.stroke();
  }
  for (const path of routes.rivers) {
    traceRoute(ctx, path, C);
    ctx.strokeStyle = mini ? '#4f97d2' : '#3f86c4';
    ctx.lineWidth = Math.max(mini ? 1 : 1.2, C * 0.0022);
    ctx.stroke();
  }
  if (!mini) {
    for (const path of routes.rivers) {
      traceRoute(ctx, path, C);
      ctx.strokeStyle = 'rgba(160, 214, 246, 0.4)';
      ctx.lineWidth = Math.max(0.6, C * 0.0007);
      ctx.stroke();
    }
  }
  // ferrovie: linea scura tratteggiata
  ctx.setLineDash([Math.max(2.5, C * 0.0058), Math.max(2, C * 0.0042)]);
  for (const path of routes.rails) {
    traceRoute(ctx, path, C);
    ctx.strokeStyle = mini ? 'rgba(70, 54, 40, 0.7)' : 'rgba(84, 62, 46, 0.88)';
    ctx.lineWidth = Math.max(mini ? 0.8 : 1.3, C * (mini ? 0.0046 : 0.0014));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // autostrade: bordo scuro e carreggiata chiara
  for (const path of routes.highways) {
    traceRoute(ctx, path, C);
    ctx.strokeStyle = mini ? 'rgba(36, 42, 50, 0.65)' : 'rgba(34, 40, 48, 0.85)';
    ctx.lineWidth = Math.max(mini ? 1.2 : 2, C * (mini ? 0.006 : 0.0028));
    ctx.stroke();
  }
  for (const path of routes.highways) {
    traceRoute(ctx, path, C);
    ctx.strokeStyle = mini ? 'rgba(240, 226, 180, 0.8)' : 'rgba(238, 224, 178, 0.95)';
    ctx.lineWidth = Math.max(mini ? 0.7 : 1.1, C * (mini ? 0.0034 : 0.0017));
    ctx.stroke();
  }
  ctx.restore();
}

/** Anteprima mini-mappa di una regione per le schede della lista e il wizard. */
function RegionThumb({ seed }: { seed: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const grid = buildRegionGrid(seed, THUMB_SAMPLES);
    const base = regionGridBitmap(grid);
    if (!base) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base, 0, 0, cv.width, cv.height);
    drawRegionRoutes(ctx, regionRoutes(seed, 256), cv.width, true);
  }, [seed]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      width={256}
      height={256}
      className="aspect-square w-full rounded-xl border border-white/10 shadow-inner"
    />
  );
}

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Fiumi, autostrade (dritte con angoli ad arco) e ferrovie regionali, rosa dei venti e scala. */
function drawRegionOverlays(ctx: CanvasRenderingContext2D, routes: RegionRoutes, C: number) {
  drawRegionRoutes(ctx, routes, C, false);
  ctx.save();

  // --- scala: 5 km (625 tile da 8 m)
  const barW = (C * 625) / (SECTORS * 256);
  const bx = 28;
  const by = C - 30;
  ctx.fillStyle = 'rgba(8, 13, 23, 0.55)';
  roundRectPath(ctx, bx - 10, by - 30, barW + 96, 44, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, by); ctx.lineTo(bx + barW, by);
  for (const tx of [bx, bx + barW / 2, bx + barW]) {
    ctx.moveTo(tx, by - 7); ctx.lineTo(tx, by);
  }
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('5 km', bx + barW + 12, by - 3);

  // --- rosa dei venti (in basso a destra, lontano dai pulsanti Map / 3D)
  const cx = C - 46;
  const cy = C - 52;
  ctx.fillStyle = 'rgba(8, 13, 23, 0.55)';
  ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(248,250,252,0.4)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20); ctx.lineTo(cx - 7, cy + 4); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20); ctx.lineTo(cx + 7, cy + 4); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('N', cx, cy + 26);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Vista 3D della regione: rilievo isometrico con fianchi delle colline,
// illuminazione da nord-ovest, fiumi, autostrade e ferrovie che seguono il
// terreno, confini dei lotti più grandi e città. La griglia è campionata 6
// volte per settore (192×192 celle) e la base è in cache.
// ---------------------------------------------------------------------------
const R3_S = Math.max(1, Math.round(192 / SECTORS)); // 3 a 64 settori (griglia 192×192)
const R3_N = SECTORS * R3_S;
const R3_CANVAS = 1024;
const R3_HA = R3_CANVAS / (2 * R3_N);
const R3_HB = R3_HA / 2;
const R3_CX = R3_CANVAS / 2;
const R3_CY = 230;
const R3_ELEV = 48;

interface Region3Grid {
  tiles: Uint8Array;
  heights: Float32Array;
  elev: Float32Array;
  /** quote ancora più lisce, solo per l'ombreggiatura del rilievo */
  shade: RegionGrid;
}

function buildRegion3Grid(src: RegionGrid): Region3Grid {
  const N = R3_N;
  const blk = Math.max(1, Math.floor(src.S / R3_S));
  const tiles = new Uint8Array(N * N);
  const raw = new Float32Array(N * N);
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) {
      for (let by = 0; by < R3_S; by++) {
        for (let bx = 0; bx < R3_S; bx++) {
          let water = 0;
          let land = 0;
          let sumH = 0;
          const y0 = (sy * R3_S + by) * blk;
          const x0 = (sx * R3_S + bx) * blk;
          for (let yy = y0; yy < Math.min(src.N, y0 + blk); yy++) {
            for (let xx = x0; xx < Math.min(src.N, x0 + blk); xx++) {
              const k = yy * src.N + xx;
              const tt = src.tiles[k];
              if (tt === T.WATER) water++;
              else { land++; sumH += src.heights[k]; }
            }
          }
          const total = Math.max(1, blk * blk);
          const R = sy * R3_S + by;
          const C = sx * R3_S + bx;
          const i = R * N + C;
          if (water >= total * 0.5) {
            tiles[i] = T.WATER;
            raw[i] = 0;
          } else {
            tiles[i] = T.GRASS;
            raw[i] = land > 0 ? sumH / land : 0;
          }
        }
      }
    }
  }
  // lisciatura del rilievo: colline morbide senza rumore a un tile. L'acqua
  // resta ai margini: la terra vicino ai laghi non viene trascinata in basso
  // (niente ombre a strisce attorno ai laghi).
  let cur = raw;
  for (let pass = 0; pass < 12; pass++) {
    const dst = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(N - 1, y + 1);
      for (let x = 0; x < N; x++) {
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(N - 1, x + 1);
        const i = y * N + x;
        if (tiles[i] === T.WATER) { dst[i] = 0; continue; }
        let sum = 0;
        let cnt = 0;
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            const j = yy * N + xx;
            if (tiles[j] === T.WATER) continue;
            sum += cur[j];
            cnt++;
          }
        }
        dst[i] = cnt > 0 ? sum / cnt : 0;
      }
    }
    cur = dst;
  }
  const heights = cur;
  // livello dell'acqua: poco sotto le rive (lago piatto, non una buca)
  let shore = 0;
  let shoreN = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (tiles[i] === T.WATER) continue;
      let nearWater = false;
      if (x > 0 && tiles[i - 1] === T.WATER) nearWater = true;
      if (x < N - 1 && tiles[i + 1] === T.WATER) nearWater = true;
      if (y > 0 && tiles[i - N] === T.WATER) nearWater = true;
      if (y < N - 1 && tiles[i + N] === T.WATER) nearWater = true;
      if (!nearWater) continue;
      shore += heights[i];
      shoreN++;
    }
  }
  const waterH = shoreN > 0 ? shore / shoreN * 0.84 : 0.28;
  const elev = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    elev[i] = (tiles[i] === T.WATER ? waterH : heights[i]) * R3_ELEV;
  }
  // ombreggiatura morbida: gradiente calcolato su quote ancora più lisce
  const shadeH = heights.slice();
  smoothHeights(shadeH, N, 8);
  return { tiles, heights, elev, shade: { S: R3_S, N, tiles, heights: shadeH } };
}

interface RouteSeg {
  kind: 0 | 1 | 2;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Tratti di fiumi, ferrovie e autostrade proiettati sul rilievo, divisi per diagonale. */
function buildRegion3Routes(seed: string, grid: Region3Grid): RouteSeg[][] {
  const N = R3_N;
  const buckets: RouteSeg[][] = Array.from({ length: 2 * N + 2 }, () => []);
  const elevF = (R: number, C: number) => {
    const r = Math.max(0, Math.min(N - 1, R));
    const c = Math.max(0, Math.min(N - 1, C));
    const r0 = Math.floor(r);
    const c0 = Math.floor(c);
    const r1 = Math.min(N - 1, r0 + 1);
    const c1 = Math.min(N - 1, c0 + 1);
    const fr = r - r0;
    const fc = c - c0;
    const e00 = grid.elev[r0 * N + c0];
    const e10 = grid.elev[r1 * N + c0];
    const e01 = grid.elev[r0 * N + c1];
    const e11 = grid.elev[r1 * N + c1];
    return (e00 * (1 - fr) + e10 * fr) * (1 - fc) + (e01 * (1 - fr) + e11 * fr) * fc;
  };
  const proj = (R: number, C: number, e: number) => ({
    x: R3_CX + (C - R) * R3_HA,
    y: R3_CY + (C + R) * R3_HB - e,
  });
  const routes = regionRoutes(seed, 480);
  const addPath = (path: { x: number; y: number }[], kind: 0 | 1 | 2) => {
    for (let i = 1; i < path.length; i++) {
      const r0 = path[i - 1].y * N;
      const c0 = path[i - 1].x * N;
      const r1 = path[i].y * N;
      const c1 = path[i].x * N;
      const p0 = proj(r0, c0, elevF(r0, c0));
      const p1 = proj(r1, c1, elevF(r1, c1));
      // il tratto sta sopra la cella che lo contiene: si disegna dopo quella
      // cella (e prima delle celle più vicine), così non viene coperto da sé
      const mr = (r0 + r1) / 2;
      const mc = (c0 + c1) / 2;
      const d = Math.floor(mr) + Math.floor(mc);
      buckets[Math.max(0, Math.min(buckets.length - 1, d))].push({ kind, x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y });
    }
  };
  for (const p of routes.rivers) addPath(p, 0);
  for (const p of routes.rails) addPath(p, 1);
  for (const p of routes.highways) addPath(p, 2);
  return buckets;
}

/** Disegna i tratti di rotta del diagonale corrente (fiumi, ferrovie, autostrade). */
function drawRouteSegments(ctx: CanvasRenderingContext2D, segs: RouteSeg[]) {
  if (!segs.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  const pass = (kind: 0 | 1 | 2, style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    for (const s of segs) {
      if (s.kind !== kind) continue;
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1, s.y1);
      ctx.stroke();
    }
  };
  // fiumi: sponda di sabbia, acqua e riflesso
  pass(0, 'rgba(214, 198, 152, 0.8)', 3);
  pass(0, '#3f86c4', 1.8);
  pass(0, 'rgba(170, 220, 250, 0.5)', 0.7);
  // ferrovie: linea scura tratteggiata
  for (const s of segs) {
    if (s.kind !== 1) continue;
    if (Math.round(s.x0 + s.y0) % 3 === 0) continue;
    ctx.strokeStyle = 'rgba(66, 50, 38, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(s.x0, s.y0);
    ctx.lineTo(s.x1, s.y1);
    ctx.stroke();
  }
  // autostrade: bordo scuro e carreggiata chiara
  pass(2, 'rgba(30, 36, 44, 0.9)', 2.7);
  pass(2, 'rgba(244, 230, 182, 0.98)', 1.3);
  ctx.restore();
}

function buildRegion3Base(seed: string, lots: RegionLot[], src: RegionGrid): { canvas: HTMLCanvasElement; grid: Region3Grid; routes: RouteSeg[][] } | null {
  if (typeof document === 'undefined') return null;
  const N = R3_N;
  const grid = buildRegion3Grid(src);
  const canvas = document.createElement('canvas');
  canvas.width = R3_CANVAS;
  canvas.height = R3_CANVAS;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, R3_CANVAS);
  bg.addColorStop(0, '#101e36');
  bg.addColorStop(0.55, '#0a1426');
  bg.addColorStop(1, '#060c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, R3_CANVAS, R3_CANVAS);
  const view = grid.shade;
  const elevAt = (R: number, C: number) => (R < 0 || C < 0 || R >= N || C >= N ? 0 : grid.elev[R * N + C]);
  const proj = (R: number, C: number, e: number) => ({ x: R3_CX + (C - R) * R3_HA, y: R3_CY + (C + R) * R3_HB - e });
  const buckets = buildRegion3Routes(seed, grid);
  // celle in ordine di profondità (R+C crescente), con le rotte inserite
  // nello stesso ordine così colline e valli nascondono i tratti dietro
  for (let s = 0; s <= 2 * N - 2; s++) {
    const rMin = Math.max(0, s - (N - 1));
    const rMax = Math.min(N - 1, s);
    for (let R = rMin; R <= rMax; R++) {
      const C = s - R;
      const i = R * N + C;
      const e = grid.elev[i];
      const p = proj(R, C, e);
      const x = p.x;
      const y = p.y;
      const t = grid.tiles[i];
      const col = regionColor(view, C, R);
      // fianchi verticali tra celle a quote diverse: riempiono le fessure del
      // rilievo, con lo stesso colore del terreno più scuro (ombre morbide)
      const wet = t === T.WATER;
      const ks = wet ? 0.6 : 0.8;
      const eR = elevAt(R + 1, C);
      const eC = elevAt(R, C + 1);
      const side = wet
        ? `rgb(${clampByte(col[0] * ks)},${clampByte(col[1] * ks)},${clampByte(col[2] * ks + 14)})`
        : `rgb(${clampByte(col[0] * ks)},${clampByte(col[1] * ks)},${clampByte(col[2] * ks)})`;
      if (R + 1 < N && e - eR > 0.05) {
        ctx.fillStyle = side;
        ctx.beginPath();
        ctx.moveTo(x - R3_HA, y);
        ctx.lineTo(x, y + R3_HB);
        ctx.lineTo(x, y + R3_HB + (e - eR));
        ctx.lineTo(x - R3_HA, y + (e - eR));
        ctx.closePath();
        ctx.fill();
      }
      if (C + 1 < N && e - eC > 0.05) {
        ctx.fillStyle = side;
        ctx.beginPath();
        ctx.moveTo(x, y + R3_HB);
        ctx.lineTo(x + R3_HA, y);
        ctx.lineTo(x + R3_HA, y + (e - eC));
        ctx.lineTo(x, y + R3_HB + (e - eC));
        ctx.closePath();
        ctx.fill();
      }
      // diamante leggermente più grande della cella: niente fessure scure
      // (sfondo) tra celle vicine che sembrano trama/corallo
      ctx.fillStyle = `rgb(${clampByte(col[0])},${clampByte(col[1])},${clampByte(col[2])})`;
      ctx.beginPath();
      ctx.moveTo(x, y - R3_HB - 0.35);
      ctx.lineTo(x + R3_HA + 0.6, y);
      ctx.lineTo(x, y + R3_HB + 0.35);
      ctx.lineTo(x - R3_HA - 0.6, y);
      ctx.closePath();
      ctx.fill();
    }
    const segs = buckets[s];
    if (segs && segs.length) drawRouteSegments(ctx, segs);
  }
  return { canvas, grid, routes: buckets };
}

const MAP_SAMPLES = Math.max(2, Math.round(576 / SECTORS)); // 9 a 64 settori (576×576)
const MAP_CANVAS = 1024; // risoluzione interna del canvas della vista regione
const THUMB_SAMPLES = Math.max(4, Math.round(256 / SECTORS)); // 4 a 64 settori (256×256)

export interface RegionViewState {
  zoom: number;
  x: number;
  y: number;
}

const MAX_REGION_ZOOM = 5;

/** Limiti della vista: si può scorrire tutta la regione senza uscire dai bordi. */
export function clampRegionView(v: RegionViewState, C = 1024): RegionViewState {
  const zoom = Math.max(1, Math.min(MAX_REGION_ZOOM, v.zoom));
  const lim = (C / 2) * (zoom - 1);
  return {
    zoom,
    x: Math.max(-lim, Math.min(lim, v.x)),
    y: Math.max(-lim, Math.min(lim, v.y)),
  };
}

function applyCanvasView(ctx: CanvasRenderingContext2D, C: number, v: RegionViewState) {
  ctx.translate(C / 2 + v.x, C / 2 + v.y);
  ctx.scale(v.zoom, v.zoom);
  ctx.translate(-C / 2, -C / 2);
}

function RegionCanvas({ seed, cities, selected, selectedLot, selectedCity, lots, mode, view, onView, onSelect }: {
  seed: string;
  cities: RegionCitySummary[];
  selected: { x: number; y: number } | null;
  selectedLot: RegionLot | null;
  selectedCity: RegionCitySummary | null;
  lots: RegionLot[];
  mode: 'map' | '3d';
  view: RegionViewState;
  onView: (v: RegionViewState) => void;
  onSelect: (sx: number, sy: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);
  const dragRef = useRef<{ id: number; mx: number; my: number; vx: number; vy: number; moved: boolean } | null>(null);

  const previews = useMemo(() => {
    const arr: TerrainPreview[] = [];
    for (let sy = 0; sy < SECTORS; sy++) {
      for (let sx = 0; sx < SECTORS; sx++) arr.push(previewTerrainDetail(seed, sx, sy, MAP_SAMPLES));
    }
    return arr;
  }, [seed]);

  // tipo di terreno dominante di ogni settore (etichetta al passaggio del mouse)
  const sectorKinds = useMemo(() => {
    const kinds = new Uint8Array(SECTORS * SECTORS);
    for (let k = 0; k < kinds.length; k++) {
      const t = previews[k].tiles;
      const counts = new Map<number, number>();
      for (let i = 0; i < t.length; i++) counts.set(t[i], (counts.get(t[i]) ?? 0) + 1);
      let best: number = T.GRASS;
      let bestScore = -1;
      counts.forEach((n, kind) => {
        const score = n * (kind === T.WATER || kind === T.RIVER ? 0.8 : 1);
        if (score > bestScore) { bestScore = score; best = kind; }
      });
      kinds[k] = best;
    }
    return kinds;
  }, [previews]);

  const grid2 = useMemo(() => assembleRegionGrid(previews, MAP_SAMPLES), [previews]);
  const baseRef = useRef<{ key: string; canvas: HTMLCanvasElement; routes: RegionRoutes } | null>(null);
  const cache3Ref = useRef<{ key: string; canvas: HTMLCanvasElement; grid: Region3Grid; routes: RouteSeg[][] } | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (mode === '3d') {
      let c3 = cache3Ref.current;
      if (!c3 || c3.key !== seed) {
        const built = buildRegion3Base(seed, lots, grid2);
        if (!built) return;
        c3 = { key: seed, ...built };
        cache3Ref.current = c3;
      }
      const grid = c3.grid;
      const NN = R3_N;
      const elevAt = (R: number, C: number) => (R < 0 || C < 0 || R >= NN || C >= NN ? 0 : grid.elev[R * NN + C]);
      const proj3 = (Rc: number, Cc: number, e: number) => ({
        x: R3_CX + (Cc - Rc) * R3_HA,
        y: R3_CY + (Cc + Rc) * R3_HB - e,
      });
      const lotPoly = (lot: RegionLot) => {
        const R0 = lot.y * R3_S;
        const R1 = (lot.y + lot.h) * R3_S;
        const C0 = lot.x * R3_S;
        const C1 = (lot.x + lot.w) * R3_S;
        const e = elevAt(Math.floor((R0 + R1) / 2), Math.floor((C0 + C1) / 2));
        return [proj3(R0, C0, e), proj3(R0, C1, e), proj3(R1, C1, e), proj3(R1, C0, e)];
      };
      ctx.clearRect(0, 0, R3_CANVAS, R3_CANVAS);
      ctx.save();
      applyCanvasView(ctx, R3_CANVAS, view);
      ctx.drawImage(c3.canvas, 0, 0);
      const paintLot = (lot: RegionLot, fill: string, stroke: string, width: number, dash?: number[]) => {
        const pts = lotPoly(lot);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        if (dash) ctx.setLineDash(dash);
        ctx.stroke();
        ctx.restore();
      };
      if (hover) {
        const hovLot = lotAt(lots, hover.x, hover.y);
        if (hovLot) {
          const cityHere = cities.find((c) => plotsOverlap(plotOf(c), hovLot));
          paintLot(hovLot, cityHere ? 'rgba(253, 224, 71, 0.16)' : 'rgba(56, 189, 248, 0.24)', cityHere ? '#fde047' : '#38bdf8', 2.4);
        }
      }
      if (selectedLot) paintLot(selectedLot, 'rgba(253, 224, 71, 0.22)', '#fde047', 3);
      if (selectedCity) paintLot(plotOf(selectedCity), 'rgba(253, 224, 71, 0.12)', '#fde047', 3, [5, 4]);
      const placedLabels: [number, number, number, number][] = [];
      for (const c of cities) {
        const pr = plotOf(c);
        const cr = Math.floor((pr.y + pr.h / 2) * R3_S);
        const cc = Math.floor((pr.x + pr.w / 2) * R3_S);
        const p = proj3(cr, cc, elevAt(cr, cc));
        ctx.save();
        const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 24);
        glow.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
        glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(10, 17, 30, 0.92)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(p.x - 4.6, p.y + 1.2, 2.2, 3.6);
        ctx.fillRect(p.x - 1.5, p.y - 3.6, 2.4, 8.4);
        ctx.fillRect(p.x + 1.7, p.y - 0.9, 2.2, 5.8);
        ctx.restore();
      }
      for (const c of cities) {
        const pr = plotOf(c);
        const cr = Math.floor((pr.y + pr.h / 2) * R3_S);
        const cc = Math.floor((pr.x + pr.w / 2) * R3_S);
        const p = proj3(cr, cc, elevAt(cr, cc));
        const text = c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = Math.min(132, Math.max(36, ctx.measureText(text).width + 12));
        const bx = p.x - tw / 2;
        let by = p.y + 15;
        // etichette vicine: si spostano in basso per non sovrapporsi
        for (let tries = 0; tries < 8; tries++) {
          const clash = placedLabels.some(([lx, ly, lw, lh]) =>
            bx < lx + lw && lx < bx + tw && by < ly + lh && ly < by + 16);
          if (!clash) break;
          by += 18;
        }
        placedLabels.push([bx, by, tw, 16]);
        ctx.save();
        roundRectPath(ctx, bx, by, tw, 16, 6);
        ctx.fillStyle = 'rgba(8, 14, 26, 0.86)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#fdecc0';
        ctx.fillText(text, p.x, by + 8.5, tw - 8);
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    if (!baseRef.current || baseRef.current.key !== seed) {
      const base = regionGridBitmap(grid2);
      if (!base) return;
      baseRef.current = { key: seed, canvas: base, routes: regionRoutes(seed, 1024) };
    }
    const base = baseRef.current;
    const C = MAP_CANVAS;
    const SP = C / SECTORS;

    ctx.clearRect(0, 0, C, C);
    ctx.save();
    applyCanvasView(ctx, C, view);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.canvas, 0, 0, C, C);
    drawRegionOverlays(ctx, base.routes, C);
    // i lotti di città non disegnano cornici sulla mappa (niente griglia):
    // il lotto si vede al passaggio del mouse, selezionandolo o nella lista

    // --- città fondate: lotto (anche grande o rettangolare) e medaglione skyline
    for (const c of cities) {
      const pr = plotOf(c);
      const rx = pr.x * SP;
      const ry = pr.y * SP;
      const rw = pr.w * SP;
      const rh = pr.h * SP;
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
      roundRectPath(ctx, rx + 2, ry + 2, rw - 4, rh - 4, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      roundRectPath(ctx, rx + 2, ry + 2, rw - 4, rh - 4, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      const x = (c.sector_x + pr.w / 2) * SP;
      const y = (c.sector_y + pr.h / 2) * SP;
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 30);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(10, 17, 30, 0.92)';
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x - 5.6, y + 1.4, 2.6, 4.4);
      ctx.fillRect(x - 1.8, y - 4.4, 2.8, 10.2);
      ctx.fillRect(x + 2, y - 1.2, 2.6, 7);
    }

    // --- settore selezionato e sotto il mouse
    if (selected) {
      const x = selected.x * SP;
      const y = selected.y * SP;
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.10)';
      roundRectPath(ctx, x + 2, y + 2, SP - 4, SP - 4, 9);
      ctx.fill();
      ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      roundRectPath(ctx, x + 2.5, y + 2.5, SP - 5, SP - 5, 9);
      ctx.stroke();
      ctx.restore();
    }
    if (hover) {
      const hovLot = lotAt(lots, hover.x, hover.y);
      if (hovLot) {
        const cityHere = cities.find((c) => plotsOverlap(plotOf(c), hovLot));
        ctx.save();
        ctx.fillStyle = cityHere ? 'rgba(253, 224, 71, 0.14)' : 'rgba(56, 189, 248, 0.22)';
        roundRectPath(ctx, hovLot.x * SP + 2, hovLot.y * SP + 2, hovLot.w * SP - 4, hovLot.h * SP - 4, 7);
        ctx.fill();
        ctx.strokeStyle = cityHere ? '#fde047' : '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
    }
    // lotto selezionato (o città selezionata)
    if (selectedLot) {
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.20)';
      roundRectPath(ctx, selectedLot.x * SP + 2, selectedLot.y * SP + 2, selectedLot.w * SP - 4, selectedLot.h * SP - 4, 7);
      ctx.fill();
      ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    if (selectedCity) {
      const pr = plotOf(selectedCity);
      const x = pr.x * SP;
      const y = pr.y * SP;
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.10)';
      roundRectPath(ctx, x + 2, y + 2, pr.w * SP - 4, pr.h * SP - 4, 9);
      ctx.fill();
      ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      roundRectPath(ctx, x + 2.5, y + 2.5, pr.w * SP - 5, pr.h * SP - 5, 9);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }, [seed, grid2, cities, selected, selectedLot, selectedCity, lots, hover, mode, view]);

  /** Punto del canvas (1024) sotto il puntatore, già tolto zoom e spostamento. */
  function pointerCanvas(e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }, C: number) {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * C;
    const my = ((e.clientY - rect.top) / rect.height) * C;
    const v = viewRef.current;
    return {
      x: (mx - C / 2 - v.x) / v.zoom + C / 2,
      y: (my - C / 2 - v.y) / v.zoom + C / 2,
    };
  }

  function sectorAt(e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) {
    const p = pointerCanvas(e, MAP_CANVAS);
    const x = (p.x / MAP_CANVAS) * SECTORS;
    const y = (p.y / MAP_CANVAS) * SECTORS;
    return {
      x: Math.max(0, Math.min(SECTORS - 1, Math.floor(x))),
      y: Math.max(0, Math.min(SECTORS - 1, Math.floor(y))),
    };
  }

  /** Settore sotto il puntatore nella vista 3D (proiezione isometrica inversa). */
  function sectorAt3D(e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) {
    const p = pointerCanvas(e, R3_CANVAS);
    const x = p.x;
    const y = p.y;
    const c3 = cache3Ref.current;
    if (!c3) return { x: 0, y: 0 };
    const grid = c3.grid;
    let Rc = 0;
    let Cc = 0;
    for (let it = 0; it < 6; it++) {
      const Ri = Math.max(0, Math.min(R3_N - 1, Math.round(Rc)));
      const Ci = Math.max(0, Math.min(R3_N - 1, Math.round(Cc)));
      const elev = grid.elev[Ri * R3_N + Ci];
      const u = (x - R3_CX) / R3_HA;
      const v = (y - R3_CY + elev) / R3_HB;
      Rc = (v - u) / 2;
      Cc = (v + u) / 2;
    }
    return {
      x: Math.max(0, Math.min(SECTORS - 1, Math.floor(Cc / R3_S))),
      y: Math.max(0, Math.min(SECTORS - 1, Math.floor(Rc / R3_S))),
    };
  }

  /** Zoom con la rotella centrato sul puntatore (in basso a destra i pulsanti +/−/Fit). */
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      const rect = cv.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * MAP_CANVAS;
      const my = ((e.clientY - rect.top) / rect.height) * MAP_CANVAS;
      const z2 = Math.max(1, Math.min(MAX_REGION_ZOOM, v.zoom * (e.deltaY < 0 ? 1.18 : 1 / 1.18)));
      if (Math.abs(z2 - v.zoom) < 1e-6) return;
      const wx = (mx - MAP_CANVAS / 2 - v.x) / v.zoom + MAP_CANVAS / 2;
      const wy = (my - MAP_CANVAS / 2 - v.y) / v.zoom + MAP_CANVAS / 2;
      const nx = mx - MAP_CANVAS / 2 - (wx - MAP_CANVAS / 2) * z2;
      const ny = my - MAP_CANVAS / 2 - (wy - MAP_CANVAS / 2) * z2;
      onView(clampRegionView({ zoom: z2, x: nx, y: ny }, MAP_CANVAS));
    };
    cv.addEventListener('wheel', onWheel, { passive: false });
    return () => cv.removeEventListener('wheel', onWheel);
  }, [onView]);

  const hoverKind = hover ? sectorKinds[hover.y * SECTORS + hover.x] : null;
  const hoverPlot = hover ? cities.find((c) => plotContains(plotOf(c), hover.x, hover.y)) : undefined;
  const hoverCity = !!hoverPlot;
  const hoverLot = hover ? lotAt(lots, hover.x, hover.y) : null;

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        aria-label="Region map: click a sector, drag to pan, scroll to zoom"
        width={MAP_CANVAS}
        height={MAP_CANVAS}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const mx = ((e.clientX - rect.left) / rect.width) * MAP_CANVAS;
          const my = ((e.clientY - rect.top) / rect.height) * MAP_CANVAS;
          dragRef.current = { id: e.pointerId, mx, my, vx: viewRef.current.x, vy: viewRef.current.y, moved: false };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* puntatore non attivo */ }
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current;
          if (drag && drag.id === e.pointerId) {
            const rect = e.currentTarget.getBoundingClientRect();
            const mx = ((e.clientX - rect.left) / rect.width) * MAP_CANVAS;
            const my = ((e.clientY - rect.top) / rect.height) * MAP_CANVAS;
            const dx = mx - drag.mx;
            const dy = my - drag.my;
            if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
            if (drag.moved) {
              onView(clampRegionView({ zoom: viewRef.current.zoom, x: drag.vx + dx, y: drag.vy + dy }, MAP_CANVAS));
              setHover(null);
            }
            return;
          }
          const s = mode === '3d' ? sectorAt3D(e) : sectorAt(e);
          setHover((h) => (h && h.x === s.x && h.y === s.y ? h : s));
        }}
        onPointerUp={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== e.pointerId) return;
          dragRef.current = null;
          try {
            if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          } catch { /* puntatore non attivo */ }
          if (!drag.moved) {
            const s = mode === '3d' ? sectorAt3D(e) : sectorAt(e);
            onSelect(s.x, s.y);
          }
        }}
        onPointerCancel={() => { dragRef.current = null; }}
        onPointerLeave={() => { if (!dragRef.current) setHover(null); }}
        className="aspect-square w-full cursor-grab touch-none rounded-xl border border-white/10 shadow-2xl active:cursor-grabbing"
      />
      {hover && (
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur">
          <span className="font-semibold">Sector ({hover.x}, {hover.y})</span>
          {hoverLot && !hoverCity && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300">Lot {hoverLot.w}×{hoverLot.h}</span>
            </>
          )}
          {hoverKind !== null && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">{TERRAIN_LABEL[hoverKind] ?? 'Land'}</span>
            </>
          )}
          {hoverCity && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-amber-300">{hoverPlot?.name ?? 'City'}{hoverPlot && (plotOf(hoverPlot).w > 1 || plotOf(hoverPlot).h > 1) ? ` (${plotOf(hoverPlot).w}×${plotOf(hoverPlot).h})` : ''}</span>
            </>
          )}
        </div>
      )}
    </div>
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
  const [found, setFound] = useState<FoundWizard | null>(null);
  const draftRef = useRef<City | null>(null);
  const [draftShape, setDraftShape] = useState<{ w: number; h: number } | null>(null);
  const [draftVersion, setDraftVersion] = useState(0);
  const [draftTool, setDraftTool] = useState<TerrainOp | 'demolish'>('raise');
  const [draftPatches, setDraftPatches] = useState<DraftPatch[]>([]);
  const [draftEdited, setDraftEdited] = useState(false);
  /** edifici della città di partenza senza posto libero (avviso nel riquadro rosso e in Confirm) */
  const [starterMissing, setStarterMissing] = useState<Exclude<BuildingKey, ZoneType>[]>([]);
  const [foundedId, setFoundedId] = useState<string | null>(null);
  const draftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftDragRef = useRef(false);
  const draftLastRef = useRef<{ row: number; col: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | '3d'>('3d');
  const [view, setView] = useState<RegionViewState>({ zoom: 1, x: 0, y: 0 });
  const [localKey, setLocalKey] = useState(0);
  const [confirm, setConfirm] = useState<null | 'reset' | 'deleteCity' | 'deleteRegion'>(null);
  const [busy, setBusy] = useState(false);

  const zoomView = useCallback((factor: number) => {
    setView((v) => {
      const zoom = Math.max(1, Math.min(MAX_REGION_ZOOM, v.zoom * factor));
      const k = zoom / v.zoom;
      return clampRegionView({ zoom, x: v.x * k, y: v.y * k }, MAP_CANVAS);
    });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/regions/${regionId}`);
        const data = (await res.json().catch(() => ({}))) as Partial<RegionDetail> & { error?: string };
        if (!res.ok || !data.region) throw new Error(data.error ?? 'Region not found.');
        if (!alive) return;
        setDetail({ region: data.region, cities: data.cities ?? [] });
        setError(null);
        setConfirm(null);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Region not found.');
      }
    })();
    return () => { alive = false; };
  }, [regionId, refreshKey, localKey]);

  // i lotti della regione sono già disegnati (deterministici dal seed)
  const lots = useMemo(() => (detail ? regionLots(detail.region.seed) : []), [detail]);
  // la città selezionata è quella il cui lotto contiene il settore cliccato,
  // oppure quella il cui lotto (vecchio) occupa il lotto della regione cliccato
  const selectedCity = useMemo(() => {
    if (!detail || !selected) return null;
    const direct = detail.cities.find((c) => plotContains(plotOf(c), selected.x, selected.y));
    if (direct) return direct;
    const lot = lotAt(lots, selected.x, selected.y);
    if (!lot) return null;
    return detail.cities.find((c) => plotsOverlap(plotOf(c), lot)) ?? null;
  }, [detail, selected, lots]);
  const selectedLot = useMemo(() => {
    if (!selected || selectedCity) return null;
    return lotAt(lots, selected.x, selected.y);
  }, [selected, selectedCity, lots]);
  const selectedLotConflict = useMemo(() => {
    if (!selectedLot || !detail) return null;
    return detail.cities.find((c) => plotsOverlap(plotOf(c), selectedLot)) ?? null;
  }, [selectedLot, detail]);
  const selectedTerrain = useMemo(() => {
    if (!detail || !selected) return null;
    return TERRAIN_LABEL[sectorTerrainKind(detail.region.seed, selected.x, selected.y)] ?? 'Land';
  }, [detail, selected]);

  /** Apre il wizard "Found city" (nome, sindaco, difficoltà, anno, opzioni, grafica, terreno). */
  function openFound() {
    if (!selected) return;
    setError(null);
    draftRef.current = null;
    setDraftShape(null);
    setDraftPatches([]);
    setDraftEdited(false);
    setStarterMissing([]);
    setFoundedId(null);
    setFound({ ...NEW_FOUND });
  }
  function closeFound() {
    if (pending) return;
    setFound(null);
    draftRef.current = null;
    setDraftShape(null);
    setDraftPatches([]);
    setStarterMissing([]);
    setFoundedId(null);
  }
  // Esc chiude il wizard «Found city» o la conferma in sospeso
  useEscape(found !== null || confirm !== null, () => {
    if (found) { closeFound(); return; }
    setConfirm(null);
  });

  /** Passo avanti del wizard: controlla il campo del passo corrente. */
  function foundNext() {
    if (!found) return;
    const w = found;
    if (w.step === 0) {
      const n = w.name.trim();
      if (n.length < 1 || n.length > 40) { setError('Give the city a name (1-40 characters).'); return; }
      setError(null);
      setFound({ ...w, name: n, step: 1 });
      return;
    }
    if (w.step === 1) {
      const m = w.mayor.trim();
      if (m.length < 1 || m.length > MAYOR_MAX) { setError(`Give the mayor a name (1-${MAYOR_MAX} characters).`); return; }
      setError(null);
      setFound({ ...w, mayor: m, step: 2 });
      return;
    }
    if (w.step === 3) {
      const y = Number(w.startYear);
      if (!Number.isInteger(y) || y < YEAR_MIN || y > YEAR_MAX) {
        setError(`Start year must be ${YEAR_MIN}-${YEAR_MAX}.`);
        return;
      }
      setError(null);
      setFound({ ...w, startYear: String(y), step: 4 });
      return;
    }
    if (w.step === 5) {
      // passo "Terrain": nasce la bozza della città per l'editor pre-partita
      const lot = selectedLot ?? (selected ? lotAt(lots, selected.x, selected.y) : null);
      if (!lot || !detail) { setError('Choose a city lot on the map.'); return; }
      const parsed = parseCityOptions({
        mayor: w.mayor,
        difficulty: w.difficulty,
        startYear: Number(w.startYear),
        disasters: w.disasters,
        autoBudget: w.autoBudget,
        look: w.look,
      });
      if (!parsed.ok) { setError(parsed.error); return; }
      setError(null);
      const c = new City(detail.region.seed, lot.x, lot.y, undefined, undefined, lot.w, lot.h, parsed.options);
      // lotto senza terra edificabile (tutta acqua, roccia o neve): isola subito
      let edited = false;
      if (!hasBuildableTile(c.terrain)) {
        const gen = generateCityTerrain(detail.region.seed, lot.x, lot.y, lot.w, lot.h, w.terrain, 0);
        edited = c.terrainRegenerate(gen);
      }
      draftRef.current = c;
      setDraftShape({ w: c.w, h: c.h });
      setDraftPatches([]);
      setDraftEdited(edited);
      setStarterMissing([]);
      setFoundedId(null);
      setFound({ ...w, step: 6 });
      setDraftVersion((v) => v + 1);
      return;
    }
    if (w.step < FOUND_STEPS.length - 1) {
      setError(null);
      setFound({ ...w, step: w.step + 1 });
    }
  }

  async function foundCity() {
    if (!found || !selected || pending) return;
    const lot = selectedLot ?? lotAt(lots, selected.x, selected.y);
    if (!lot) { setError('Choose a city lot on the map.'); return; }
    if (selectedLotConflict) {
      setError(`This lot is already used by ${selectedLotConflict.name}: choose another lot.`);
      return;
    }
    const parsed = parseCityOptions({
      mayor: found.mayor,
      difficulty: found.difficulty,
      startYear: Number(found.startYear),
      disasters: found.disasters,
      autoBudget: found.autoBudget,
      look: found.look,
    });
    if (!parsed.ok) { setError(parsed.error); return; }
    const n = found.name.trim();
    if (n.length < 1 || n.length > 40) { setError('Give the city a name (1-40 characters).'); return; }
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/regions/${regionId}/cities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: n, sector_x: lot.x, sector_y: lot.y, plot_w: lot.w, plot_h: lot.h, options: parsed.options,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { city?: { id: string }; error?: string };
      if (!res.ok || !data.city) throw new Error(data.error ?? 'Founding failed.');
      const id = data.city.id;
      setFoundedId(id);
      const dc = draftRef.current;
      if (dc) {
        // il terreno (e la città di partenza) modificati prima di fondare si salvano subito
        const bytes = await encodeCitySave(dc);
        const put = await fetch(`/api/cities/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: bytesToBase64(bytes), state: stateOf(dc) }),
        });
        if (!put.ok) {
          const j = (await put.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error ?? 'Saving the new terrain failed.');
        }
      }
      onOpenCity(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Founding failed.');
    } finally {
      setPending(false);
    }
  }

  // ------------------------------------------------ editor del terreno pre-partita
  function draftTileAt(e: ReactPointerEvent<HTMLCanvasElement>) {
    const dc = draftRef.current;
    if (!dc) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - r.left) / Math.max(1, r.width);
    const fy = (e.clientY - r.top) / Math.max(1, r.height);
    if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return null;
    return {
      row: Math.max(0, Math.min(dc.h - 1, Math.floor(fy * dc.h))),
      col: Math.max(0, Math.min(dc.w - 1, Math.floor(fx * dc.w))),
    };
  }
  function draftApplyAt(row: number, col: number) {
    const dc = draftRef.current;
    if (!dc) return;
    const patch: DraftPatch = { tiles: [] };
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const rr = row + dy, cc = col + dx;
      if (rr < 0 || cc < 0 || rr >= dc.h || cc >= dc.w) continue;
      const i = rr * dc.w + cc;
      patch.tiles.push({ i, t: dc.terrain.tiles[i], h: dc.terrain.height[i] });
    }
    const res = dc.terrainDraft(draftTool, row, col);
    if (!res.changed) return;
    setDraftPatches((p) => [...p.slice(-39), patch]);
    setDraftEdited(true);
    setDraftVersion((v) => v + 1);
  }
  function draftDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    const t = draftTileAt(e);
    if (!t) return;
    draftDragRef.current = true;
    draftLastRef.current = t;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* puntatore non attivo */ }
    draftApplyAt(t.row, t.col);
  }
  function draftMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!draftDragRef.current) return;
    const t = draftTileAt(e);
    if (!t) return;
    const last = draftLastRef.current;
    if (last && last.row === t.row && last.col === t.col) return;
    draftLastRef.current = t;
    draftApplyAt(t.row, t.col);
  }
  function draftUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    draftDragRef.current = false;
    draftLastRef.current = null;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* puntatore non attivo */ }
  }
  function undoDraft() {
    const dc = draftRef.current;
    if (!dc || !draftPatches.length) return;
    const patch = draftPatches[draftPatches.length - 1];
    for (const t of patch.tiles) {
      dc.terrain.tiles[t.i] = t.t;
      dc.terrain.height[t.i] = t.h;
    }
    dc.rebuild();
    setDraftPatches((p) => p.slice(0, -1));
    setDraftVersion((v) => v + 1);
  }
  /** Re-generate: nuovo terreno dal seed, dal lotto, dai cursori e dal sale. */
  function regenerateDraft() {
    const dc = draftRef.current;
    if (!dc || !detail || !selected || !found) return;
    const lot = selectedLot ?? lotAt(lots, selected.x, selected.y);
    if (!lot) return;
    const salt = found.salt + 1;
    const gen = generateCityTerrain(detail.region.seed, lot.x, lot.y, lot.w, lot.h, found.terrain, salt);
    dc.terrainRegenerate(gen);
    setFound({ ...found, salt });
    setDraftPatches([]);
    setDraftEdited(true);
    setStarterMissing([]);
    setDraftVersion((v) => v + 1);
  }
  /** Pianta la città di partenza scelta sulla bozza (gratis, solo su terra libera). */
  function plantStarter() {
    const dc = draftRef.current;
    if (!dc || !found || !found.starter) return;
    const res = dc.applyStarterTown(found.starter);
    setStarterMissing(res.missing);
    if (res.changed) {
      setDraftPatches([]);
      setDraftEdited(true);
      setDraftVersion((v) => v + 1);
    }
    if (res.missing.length > 0) {
      const names = res.missing.map((k) => buildingType(k).label).join(', ');
      setError(res.changed
        ? `Starter town planted without ${names}: no free land. Build them before you start.`
        : `Starter town without ${names}: ${res.message ?? 'no room for this starter town'}`);
    } else if (!res.changed && res.message) {
      setError(res.message);
    } else {
      setError(null);
    }
  }
  // disegna la mini-mappa del terreno della bozza
  useEffect(() => {
    const cv = draftCanvasRef.current;
    const dc = draftRef.current;
    if (!cv || !dc || !found || found.step !== 6) return;
    const maxSide = 512;
    const scale = Math.max(1, Math.round(Math.max(dc.w, dc.h) / maxSide));
    const tw = Math.max(1, Math.floor(dc.w / scale));
    const th = Math.max(1, Math.floor(dc.h / scale));
    cv.width = tw;
    cv.height = th;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(tw, th);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const i = (y * scale) * dc.w + x * scale;
        let [r, g, b] = draftTileRGB(dc.terrain.tiles[i], dc.terrain.height[i]);
        // strade, zone ed edifici della bozza (città di partenza e lavori) sopra il terreno
        const ty = dc.types[i];
        if (ty !== 0) {
          if (isRoadCode(ty)) { r = 62; g = 66; b = 74; }
          else if (isZoneCode(ty)) {
            const z = zoneOfCode(ty);
            if (z === 'r') { r = 126; g = 206; b = 96; }
            else if (z === 'c') { r = 104; g = 180; b = 232; }
            else { r = 232; g = 202; b = 92; }
          } else if (ty >= 7) { r = 226; g = 228; b = 232; }
        }
        const o = (y * tw + x) * 4;
        img.data[o] = r;
        img.data[o + 1] = g;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [draftShape, draftVersion, found]);

  /** Reset della città: mappa e stato ripartono da zero, nome e lotto restano. */
  async function resetCity(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cities/${id}/reset`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Reset failed.');
      setLocalKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  }

  /** Elimina la città: il suo lotto torna libero nella regione. */
  async function deleteCity(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cities/${id}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Delete failed.');
      setSelected(null);
      setLocalKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  }

  /** Elimina l'intera regione (con tutte le sue città). */
  async function deleteRegion() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/regions/${regionId}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Delete failed.');
      onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed.');
      setBusy(false);
    }
  }

  // invenzioni disponibili all'anno scelto nel wizard
  const fwYear = found ? Number(found.startYear) : 0;
  const fwYearOk = found !== null && Number.isFinite(fwYear);
  const fwInventions = fwYearOk ? inventedBy(fwYear) : [];
  const fwNext = fwYearOk ? nextInvention(fwYear) : null;
  const fwUpcoming = fwYearOk
    ? (Object.keys(INVENTIONS) as (keyof typeof INVENTIONS)[])
        .filter((k) => INVENTIONS[k] > fwYear)
        .sort((a, b) => INVENTIONS[a] - INVENTIONS[b])
        .slice(0, 5)
    : [];
  const fwDiff = DIFFICULTY_INFO[DIFFICULTY_ORDER[found?.difficulty ?? 1]];
  const fwLook = LOOKS[LOOK_ORDER[found?.look ?? 0]];

  const legend: [string, string][] = [
    ['#58884e', 'Plains'], ['#2a5a3a', 'Forest'], ['#7e7868', 'Rocky hills'], ['#d3c397', 'Beach'],
    ['#3a78ae', 'Lake'], ['#5094cd', 'River'], ['#e8f0f8', 'Snow'],
  ];

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col gap-5 overflow-y-auto px-4 py-6 lg:flex-row">
      <div className="min-w-0 flex-1 lg:max-w-[min(100%,calc(100dvh-10rem))]">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <button onClick={onBack} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-white/10">← Regions</button>
          <h2 className="truncate text-xl font-semibold text-white">{detail?.region.name ?? 'Region'}</h2>
          {detail && <span className="hidden text-xs text-slate-500 sm:inline">seed {detail.region.seed} · {SECTORS}×{SECTORS} sectors</span>}
          <div className="ml-auto flex items-center gap-2">
            {confirm === 'deleteRegion' ? (
              <>
                <span className="text-xs text-rose-200">Delete the whole region and its cities?</span>
                <button
                  onClick={() => void deleteRegion()}
                  disabled={busy}
                  className="rounded-lg border border-rose-400/40 bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/40 disabled:opacity-50"
                >
                  {busy ? 'Deleting…' : 'Yes, delete region'}
                </button>
                <button onClick={() => setConfirm(null)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10">
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setConfirm('deleteRegion')}
                className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/20"
              >
                Delete region
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
        )}

        {detail ? (
          <div>
            <div className="relative">
            <div className="absolute right-3 top-3 z-10 flex overflow-hidden rounded-lg border border-white/15 bg-slate-950/70 text-[11px] shadow-lg backdrop-blur">
              <button
                onClick={() => setViewMode('map')}
                aria-pressed={viewMode === 'map'}
                className={`px-2.5 py-1.5 font-semibold transition ${viewMode === 'map' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/10'}`}
              >
                Map
              </button>
              <button
                onClick={() => setViewMode('3d')}
                aria-pressed={viewMode === '3d'}
                className={`px-2.5 py-1.5 font-semibold transition ${viewMode === '3d' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/10'}`}
              >
                3D relief
              </button>
            </div>
            <RegionCanvas
              seed={detail.region.seed}
              cities={detail.cities}
              selected={selected}
              selectedLot={selectedLot}
              selectedCity={selectedCity}
              lots={lots}
              mode={viewMode}
              view={view}
              onView={setView}
              onSelect={(x, y) => { setSelected({ x, y }); setError(null); setConfirm(null); }}
            />
            <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-lg border border-white/15 bg-slate-950/70 text-sm font-semibold text-slate-200 shadow-lg backdrop-blur">
              <button onClick={() => zoomView(1.35)} title="Zoom in" aria-label="Zoom in" className="px-2.5 py-1.5 transition hover:bg-white/10">+</button>
              <button onClick={() => zoomView(1 / 1.35)} title="Zoom out" aria-label="Zoom out" className="border-t border-white/10 px-2.5 py-1.5 transition hover:bg-white/10">−</button>
              <button onClick={() => setView({ zoom: 1, x: 0, y: 0 })} title="Fit the whole region" aria-label="Reset view" className="border-t border-white/10 px-2.5 py-1.5 text-[10px] font-medium text-slate-300 transition hover:bg-white/10">Fit</button>
            </div>
            {viewMode === 'map' && detail.cities.map((c) => (
              <div
                key={c.id}
                className="pointer-events-none absolute rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 shadow"
                style={{
                  left: `${((c.sector_x + (c.plot_w ?? 1) / 2) / SECTORS) * 100}%`,
                  top: `${((c.sector_y + (c.plot_h ?? 1) / 2) / SECTORS) * 100}%`,
                  transform: 'translate(-50%, 14px)',
                }}
              >
                <span className="block max-w-[72px] truncate">{c.name}</span>
              </div>
            ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              {legend.map(([color, label]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                  {label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[3px] w-4 rounded bg-[#e2d4ac] ring-1 ring-[#222830]/70" />
                Highway
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-4 rounded bg-[#543e2e]" />
                Railway
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-amber-300 bg-slate-900" />
                Founded cities
              </span>
              <span className="inline-flex items-center gap-1.5">Drag to pan · scroll to zoom · {Math.round(view.zoom * 100)}%</span>
            </div>
          </div>
        ) : !error ? (
          <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-white/10 bg-slate-900/50 text-sm text-slate-400">
            Generating the region preview…
          </div>
        ) : null}
      </div>

      <aside className="w-full shrink-0 lg:w-80 lg:self-start">
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
          {selected ? (
            <>
              <div className="text-xs uppercase tracking-wide text-slate-500">Selected sector</div>
              <div className="mt-0.5 text-lg font-semibold text-white">({selected.x}, {selected.y})</div>
              {selectedTerrain && <div className="text-xs text-slate-400">Terrain: {selectedTerrain}</div>}
              {selectedCity ? (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="text-sm font-semibold text-amber-200">{selectedCity.name}</div>
                    <div className="text-xs text-slate-400">
                      {selectedCity.month + 1}/{selectedCity.year} · {selectedCity.population.toLocaleString('en-US')} residents
                    </div>
                    <div className="text-xs text-slate-500">Funds: § {selectedCity.funds.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Lot: {(selectedCity.plot_w ?? 1)}×{(selectedCity.plot_h ?? 1)} sectors · {((selectedCity.plot_w ?? 1) * SECTOR_W)}×{((selectedCity.plot_h ?? 1) * SECTOR_H)} tiles
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenCity(selectedCity.id)}
                    className="w-full rounded-lg bg-amber-400 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300"
                  >
                    Play in this city →
                  </button>
                  {confirm === 'reset' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void resetCity(selectedCity.id)}
                        disabled={busy}
                        className="flex-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30 disabled:opacity-50"
                      >
                        {busy ? 'Resetting…' : 'Yes, reset city'}
                      </button>
                      <button onClick={() => setConfirm(null)} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-slate-200 hover:bg-white/10">Cancel</button>
                    </div>
                  ) : confirm === 'deleteCity' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void deleteCity(selectedCity.id)}
                        disabled={busy}
                        className="flex-1 rounded-lg border border-rose-400/40 bg-rose-500/25 px-2 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/40 disabled:opacity-50"
                      >
                        {busy ? 'Deleting…' : 'Yes, delete city'}
                      </button>
                      <button onClick={() => setConfirm(null)} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-slate-200 hover:bg-white/10">Cancel</button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setConfirm('reset')}
                        className="flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
                      >
                        Reset city
                      </button>
                      <button
                        onClick={() => setConfirm('deleteCity')}
                        className="flex-1 rounded-lg border border-rose-400/25 bg-rose-500/10 px-2 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/20"
                      >
                        Delete city
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  <p className="text-xs text-slate-400">Free sector: found a new city here. Its land, river and highways will connect to the neighboring sectors.</p>
                  {selectedLot && (
                    <div className={`rounded-lg border px-3 py-2 text-[11px] ${selectedLotConflict ? 'border-rose-400/30 bg-rose-500/10 text-rose-100' : 'border-sky-400/30 bg-sky-500/10 text-sky-100'}`}>
                      <div className="font-semibold">
                        Lot {selectedLot.w}×{selectedLot.h} sectors · {selectedLot.w * SECTOR_W}×{selectedLot.h * SECTOR_H} tiles
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-300">
                        {selectedLotConflict
                          ? `This lot is already used by ${selectedLotConflict.name}. Choose another lot.`
                          : 'The lot size comes from the region layout: just name the city.'}
                      </div>
                    </div>
                  )}
                  <button
                    onClick={openFound}
                    disabled={pending || !!selectedLotConflict}
                    className="w-full rounded-lg bg-sky-500 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    Found city… →
                  </button>
                  <p className="text-[10px] leading-snug text-slate-500">
                    The wizard asks for the city name, the mayor, the difficulty, the start year, disasters &amp; auto budget and the graphics look.
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">Click a sector on the map to see who is there or to found a new city.</p>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
          <div className="mb-2 text-xs uppercase tracking-wide text-slate-500">Cities in the region</div>
          {detail && detail.cities.length > 0 ? (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {detail.cities.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setSelected({ x: c.sector_x, y: c.sector_y })}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-200 transition hover:bg-white/5"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">({c.sector_x},{c.sector_y}){(c.plot_w ?? 1) > 1 || (c.plot_h ?? 1) > 1 ? ` ${c.plot_w ?? 1}×${c.plot_h ?? 1}` : ''} · {c.population.toLocaleString('en-US')}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No cities yet: select a sector and found one.</p>
          )}
        </div>
      </aside>

      {found && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Found city">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wide text-sky-300">
                  Found city · {found.step + 1} of {FOUND_STEPS.length} · {FOUND_STEPS[found.step]}
                </div>
                <h3 className="mt-0.5 text-xl font-semibold text-white">{found.name.trim() || 'New city'}</h3>
              </div>
              <button
                onClick={closeFound}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-slate-300 transition hover:bg-white/10"
              >
                Close
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
            )}

            {found.step === 0 && (
              <div>
                <p className="text-sm text-slate-400">
                  Name the city. The lot comes from the region layout: its size and the terrain decide where the city grows.
                </p>
                <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">City name</label>
                <input
                  value={found.name}
                  onChange={(e) => setFound({ ...found, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') foundNext(); }}
                  maxLength={40}
                  autoFocus
                  placeholder="City name"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                />
                {selectedLot && (
                  <div className={`mt-3 rounded-lg border px-3 py-2 text-[11px] ${selectedLotConflict ? 'border-rose-400/30 bg-rose-500/10 text-rose-100' : 'border-sky-400/30 bg-sky-500/10 text-sky-100'}`}>
                    <div className="font-semibold">
                      Lot {selectedLot.w}×{selectedLot.h} sectors · {selectedLot.w * SECTOR_W}×{selectedLot.h * SECTOR_H} tiles
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-300">
                      {selectedTerrain ? `Terrain: ${selectedTerrain}. ` : ''}
                      {selectedLotConflict
                        ? `This lot is already used by ${selectedLotConflict.name}. Choose another lot.`
                        : 'The lot size comes from the region layout.'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {found.step === 1 && (
              <div>
                <p className="text-sm text-slate-400">
                  Who is the mayor? The name appears in dialogs, city news, snapshots and scenario results.
                </p>
                <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">Mayor name</label>
                <input
                  value={found.mayor}
                  onChange={(e) => setFound({ ...found, mayor: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') foundNext(); }}
                  maxLength={MAYOR_MAX}
                  autoFocus
                  placeholder="Mayor name"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                />
                <div className="mt-1 text-[10px] text-slate-500">{found.mayor.trim().length}/{MAYOR_MAX} characters</div>
              </div>
            )}

            {found.step === 2 && (
              <div>
                <p className="text-sm text-slate-400">
                  Difficulty sets the starting funds, the demand for land, the citizens&apos; approval and how often events happen.
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  {DIFFICULTY_ORDER.map((d, i) => {
                    const info = DIFFICULTY_INFO[d];
                    const sel = found.difficulty === i;
                    return (
                      <button
                        key={d}
                        onClick={() => setFound({ ...found, difficulty: i })}
                        className={`rounded-xl border px-3 py-2.5 text-left transition ${sel ? 'border-sky-400 bg-sky-500/20' : 'border-white/10 bg-white/[0.04] hover:border-sky-400/40 hover:bg-white/[0.08]'}`}
                      >
                        <div className="text-sm font-semibold text-white">{info.label}</div>
                        <div className="mt-1 text-[11px] text-slate-200">Starting funds: § {info.funds.toLocaleString('en-US')}</div>
                        <div className="text-[11px] text-slate-400">Demand ×{info.demandMul.toFixed(2)}</div>
                        <div className="text-[11px] text-slate-400">Approval {info.approvalBias > 0 ? '+' : ''}{info.approvalBias}</div>
                        <div className="text-[11px] text-slate-400">Events ×{info.eventRate.toFixed(1)}</div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Changing difficulty later keeps the treasury and changes demand, approval and random events from the next day.
                </p>
              </div>
            )}

            {found.step === 3 && (
              <div>
                <p className="text-sm text-slate-400">
                  The start year decides which buildings have already been invented: coal and oil plants arrive in 1900, the subway in 1912,
                  gas in 1955, nuclear in 1965, wind in 1980, solar in 1990 and fusion in 2050.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min={YEAR_MIN}
                    max={YEAR_MAX}
                    value={found.startYear}
                    onChange={(e) => setFound({ ...found, startYear: e.target.value })}
                    className="w-28 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
                  />
                  <input
                    type="range"
                    min={YEAR_MIN}
                    max={YEAR_MAX}
                    step={1}
                    value={Math.max(YEAR_MIN, Math.min(YEAR_MAX, Number.isFinite(fwYear) ? fwYear : YEAR_MIN))}
                    onChange={(e) => setFound({ ...found, startYear: e.target.value })}
                    className="min-w-[12rem] flex-1 accent-sky-400"
                  />
                  <span className="text-sm font-semibold tabular-nums text-white">{found.startYear}</span>
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                  <span>{YEAR_MIN}</span><span>{YEAR_MAX}</span>
                </div>
                <div className="mt-3 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100">
                  <div className="font-semibold">
                    Inventions available: {fwInventions.length} of {Object.keys(INVENTIONS).length}
                    {fwNext ? ` · next: ${fwNext.key.replace(/_/g, ' ')} in ${fwNext.year}` : ' · every invention is available'}
                  </div>
                  {fwInventions.length > 0 && (
                    <div className="mt-1 text-[10px] text-sky-200">
                      Available now: {fwInventions.map((k) => k.replace(/_/g, ' ')).join(', ')}
                    </div>
                  )}
                  {fwUpcoming.length > 0 && (
                    <div className="mt-0.5 text-[10px] text-slate-300">
                      Later: {fwUpcoming.map((k) => `${k.replace(/_/g, ' ')} ${INVENTIONS[k]}`).join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {found.step === 4 && (
              <div className="space-y-2">
                <p className="text-sm text-slate-400">Two choices from City Options (pp. 68-71); you can change them in game later.</p>
                <label className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={found.disasters}
                    onChange={(e) => setFound({ ...found, disasters: e.target.checked })}
                    className="mt-1 accent-sky-400"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-white">Random disasters</span>
                    <span className="block text-[11px] text-slate-400">
                      Tornadoes, fires, earthquakes, riots, UFOs and meltdowns. Disasters started by scenarios still run.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={found.autoBudget}
                    onChange={(e) => setFound({ ...found, autoBudget: e.target.checked })}
                    className="mt-1 accent-sky-400"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-white">Auto budget</span>
                    <span className="block text-[11px] text-slate-400">
                      The financial advisor keeps the budgets from year to year and opens the Budget window at the end of a year only when the treasury is in the red.
                    </span>
                  </span>
                </label>
              </div>
            )}

            {found.step === 5 && (
              <div>
                <p className="text-sm text-slate-400">
                  Graphics preference: the tone of grass and trees for every season. It can be changed in City options later.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {LOOK_ORDER.map((l, i) => {
                    const info = LOOKS[l];
                    const sel = found.look === i;
                    const sw = `rgb(${Math.max(0, Math.min(255, 120 + info.tint[0]))}, ${Math.max(0, Math.min(255, 176 + info.tint[1]))}, ${Math.max(0, Math.min(255, 116 + info.tint[2]))})`;
                    return (
                      <button
                        key={l}
                        onClick={() => setFound({ ...found, look: i })}
                        className={`rounded-xl border px-3 py-2 text-left transition ${sel ? 'border-sky-400 bg-sky-500/20' : 'border-white/10 bg-white/[0.04] hover:border-sky-400/40 hover:bg-white/[0.08]'}`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-4 w-4 rounded border border-white/20" style={{ backgroundColor: sw }} />
                          <span className="text-sm font-semibold text-white">{info.label}</span>
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-tight text-slate-400">{info.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {found.step === 6 && draftShape && (
              <div>
                <p className="text-sm text-slate-400">
                  Terrain editor: drag on the map with a tool. Changes are free before founding and the terrain is saved with the city.
                  The lot comes from the region layout; with <span className="text-slate-300">Region edges</span> the border stays the land of the regions.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_210px]">
                  <div className="min-w-0">
                    <div className="grid grid-cols-3 gap-1">
                      {DRAFT_TOOLS.map(([k, label, hint]) => (
                        <button
                          key={k}
                          onClick={() => setDraftTool(k)}
                          title={hint}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${draftTool === k ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-sky-400/40 hover:bg-white/[0.08]'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <canvas
                      ref={draftCanvasRef}
                      onPointerDown={draftDown}
                      onPointerMove={draftMove}
                      onPointerUp={draftUp}
                      onPointerCancel={draftUp}
                      onPointerLeave={draftUp}
                      aria-label="Terrain editor map: drag to use the selected tool"
                      className="mt-2 w-full cursor-crosshair touch-none select-none rounded-lg border border-white/10 bg-black/40"
                      style={{ aspectRatio: `${draftShape.w} / ${draftShape.h}` }}
                    />
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span>
                        Lot {draftShape.w}×{draftShape.h} tiles · {draftEdited ? 'terrain edited' : 'region terrain'}
                        {draftPatches.length > 0 ? ` · ${draftPatches.length} undo step${draftPatches.length === 1 ? '' : 's'}` : ''}
                      </span>
                      <button
                        onClick={undoDraft}
                        disabled={draftPatches.length === 0}
                        className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                      >
                        Undo
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Re-generate</div>
                      {([['relief', 'Relief', 'Flat plains', 'Hills'], ['water', 'Water', 'Dry', 'Many ponds and lakes'], ['trees', 'Trees', 'Sparse', 'Dense woods']] as const).map(([k, label, low, high]) => (
                        <label key={k} className="mt-1.5 block">
                          <span className="flex items-center justify-between text-[10px]">
                            <span className="text-slate-300">{label}</span>
                            <span className="text-slate-400">{Math.round(found.terrain[k] * 100)}%</span>
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={found.terrain[k]}
                            onChange={(e) => setFound({ ...found, terrain: { ...found.terrain, [k]: Number(e.target.value) } })}
                            className="w-full accent-sky-400"
                          />
                          <span className="flex justify-between text-[9px] text-slate-500"><span>{low}</span><span>{high}</span></span>
                        </label>
                      ))}
                      <label className="mt-1.5 block text-[10px] text-slate-300">
                        Border
                        <select
                          value={found.terrain.border}
                          onChange={(e) => setFound({ ...found, terrain: { ...found.terrain, border: e.target.value as CityTerrainOptions['border'] } })}
                          className="mt-0.5 w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-white outline-none focus:border-sky-400"
                        >
                          {CITY_TERRAIN_BORDERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                        </select>
                      </label>
                      <label className="mt-1.5 block text-[10px] text-slate-300">
                        Centre
                        <select
                          value={found.terrain.center}
                          onChange={(e) => setFound({ ...found, terrain: { ...found.terrain, center: e.target.value as CityTerrainOptions['center'] } })}
                          className="mt-0.5 w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-white outline-none focus:border-sky-400"
                        >
                          {CITY_TERRAIN_CENTERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                        </select>
                      </label>
                      <button
                        onClick={regenerateDraft}
                        className="mt-2 w-full rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1.5 text-[11px] font-semibold text-sky-100 transition hover:bg-sky-500/30"
                      >
                        Re-generate terrain
                      </button>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Starter town</div>
                      <select
                        value={found.starter}
                        onChange={(e) => { setFound({ ...found, starter: e.target.value as StarterTownKey | '' }); setStarterMissing([]); }}
                        className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-white outline-none focus:border-sky-400"
                      >
                        <option value="">None</option>
                        {STARTER_TOWNS.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                      </select>
                      {found.starter && (
                        <p className="mt-1 text-[10px] leading-snug text-slate-400">
                          {STARTER_TOWNS.find((t) => t.key === found.starter)?.desc}
                        </p>
                      )}
                      <button
                        onClick={plantStarter}
                        disabled={!found.starter}
                        className="mt-2 w-full rounded-lg border border-amber-400/40 bg-amber-400/20 px-2 py-1.5 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-400/30 disabled:opacity-40"
                      >
                        Plant starter town
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {found.step === 7 && (
              <div>
                <p className="text-sm text-slate-400">Check the choices and found the city. The lot comes from the region layout.</p>
                <dl className="mt-3 space-y-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">City</dt>
                    <dd className="truncate font-semibold text-white">{found.name.trim() || 'New city'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Lot</dt>
                    <dd className="text-right text-slate-200">
                      {selectedLot
                        ? `${selectedLot.x},${selectedLot.y} · ${selectedLot.w}×${selectedLot.h} sectors · ${selectedLot.w * SECTOR_W}×${selectedLot.h * SECTOR_H} tiles`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Mayor</dt>
                    <dd className="truncate text-slate-200">{found.mayor}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Difficulty</dt>
                    <dd className="text-right text-slate-200">
                      {fwDiff.label} · § {fwDiff.funds.toLocaleString('en-US')} at the start · demand ×{fwDiff.demandMul.toFixed(2)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Start year</dt>
                    <dd className="text-slate-200">{found.startYear} · {fwInventions.length} of {Object.keys(INVENTIONS).length} inventions</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Random disasters</dt>
                    <dd className="text-slate-200">{found.disasters ? 'On' : 'Off'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Auto budget</dt>
                    <dd className="text-slate-200">{found.autoBudget ? 'On' : 'Off'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Graphics</dt>
                    <dd className="text-slate-200">{fwLook.label}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Terrain</dt>
                    <dd className="text-slate-200">{draftEdited ? 'Edited in the terrain editor' : 'Region terrain'}</dd>
                  </div>
                  {starterMissing.length > 0 && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Starter town</dt>
                      <dd className="text-right text-rose-300">
                        Without {starterMissing.map((k) => buildingType(k).label).join(', ')}: no free land
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                onClick={() => { setError(null); setFound({ ...found, step: Math.max(0, found.step - 1) }); }}
                disabled={found.step === 0 || pending}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
              >
                ← Back
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={closeFound}
                  disabled={pending}
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                >
                  Cancel
                </button>
                {foundedId ? (
                  <button
                    onClick={() => onOpenCity(foundedId)}
                    className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300"
                  >
                    Open city →
                  </button>
                ) : found.step < FOUND_STEPS.length - 1 ? (
                  <button
                    onClick={foundNext}
                    disabled={pending}
                    className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    Next →
                  </button>
                ) : (
                  <button
                    onClick={() => void foundCity()}
                    disabled={pending || !!selectedLotConflict}
                    className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 disabled:opacity-50"
                  >
                    {pending ? 'Founding…' : 'Found city'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
