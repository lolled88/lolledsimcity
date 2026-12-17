'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { REGION_SECTORS, SECTOR_H, SECTOR_W } from '@/game/constants';
import { plotContains, plotOf, plotsOverlap } from '@/lib/plots';
import { hash2i } from '@/game/rng';
import {
  previewTerrainDetail, regionRiverPaths, sectorTerrainKind, T, type TerrainPreview,
} from '@/game/terrain';
import { lotAt, regionLots, type RegionLot } from '@/game/regionLots';
import type { RegionCitySummary, RegionDetail, RegionSummary } from '@/lib/apiTypes';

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

  async function create() {
    const n = name.trim();
    if (pending || n.length < 2) { setError('Give the region a name (2-50 characters).'); return; }
    setPending(true);
    setError(null);
    try {
      const res = await fetch('/api/regions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: n }),
      });
      const data = (await res.json().catch(() => ({}))) as { region?: RegionSummary; error?: string };
      if (!res.ok || !data.region) throw new Error(data.error ?? 'Creation failed.');
      setName('');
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
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') create(); }}
            maxLength={50}
            placeholder="New region name…"
            className="w-56 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
          />
          <button
            onClick={create}
            disabled={pending}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-900/40 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {pending ? 'Creating…' : '+ New region'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
      )}

      {regions === null ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading regions…</div>
      ) : regions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
          <div className="mb-2 text-4xl">🗺️</div>
          <p className="text-slate-300">No regions yet.</p>
          <p className="mt-1 text-sm text-slate-500">Type a name above and create your first region: you can found cities in any sector.</p>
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
                  <div className="mt-1 text-xs text-slate-500">seed {r.seed} · {new Date(r.created_at).toLocaleDateString('en-US')}</div>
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
    </div>
  );
}

/** Anteprima mini-mappa di una regione per le schede della lista. */
function RegionThumb({ seed }: { seed: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const base = buildRegionBitmap(seed, 4, false);
    if (!base) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base, 0, 0, cv.width, cv.height);
    // fiumi regionali come traccia sottile
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const path of regionRiverPaths(seed, 64)) {
      ctx.beginPath();
      path.forEach((p, i) => {
        const x = p.x * cv.width;
        const y = p.y * cv.height;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = '#6db4e8';
      ctx.lineWidth = Math.max(1.4, cv.width / 90);
      ctx.stroke();
    }
    ctx.restore();
  }, [seed]);

  return (
    <canvas
      ref={ref}
      width={256}
      height={256}
      className="aspect-square w-full rounded-xl border border-white/10 shadow-inner"
    />
  );
}

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/**
 * Costruisce l'immagine del terreno dell'intera regione (32×32 settori):
 * colore per tipo di terreno e quota, spiagge e acque basse lungo le rive,
 * rilievo con luce da nord-ovest. `samples` è il numero di campioni per settore.
 */
function buildRegionBitmap(seed: string, samples: number, shade: boolean, previews?: TerrainPreview[]): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const S = samples;
  const G = SECTORS * S;
  const tiles = new Uint8Array(G * G);
  const heights = new Float32Array(G * G);
  let k = 0;
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) {
      const p = previews ? previews[k++] : previewTerrainDetail(seed, sx, sy, S);
      for (let y = 0; y < S; y++) {
        const dst = (sy * S + y) * G + sx * S;
        tiles.set(p.tiles.subarray(y * S, (y + 1) * S), dst);
        heights.set(p.height.subarray(y * S, (y + 1) * S), dst);
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = G;
  canvas.height = G;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(G, G);
  const data = img.data;
  const isWet = (t: number) => t === T.WATER || t === T.RIVER;
  const landAt = (x: number, y: number) => x >= 0 && y >= 0 && x < G && y < G && !isWet(tiles[y * G + x]);
  const heightAt = (x: number, y: number) => heights[
    Math.min(G - 1, Math.max(0, y)) * G + Math.min(G - 1, Math.max(0, x))
  ];
  const gain = S / 8;
  const WET_SAND: RGB = [182, 165, 121];
  const DRY_SAND: RGB = [212, 196, 150];
  const RIVER_COLS: RGB[] = [[116, 180, 224], [88, 154, 208], [62, 122, 180]];
  const WATER_COLS: RGB[] = [[96, 162, 208], [60, 122, 176], [32, 80, 132]];

  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const i = gy * G + gx;
      const t = tiles[i];
      const h = heights[i];
      const grain = hash2i(gx, gy, 97) - 0.5;
      let r: number;
      let g: number;
      let b: number;
      if (isWet(t)) {
        // profondità dell'acqua: più chiara vicino alla terraferma
        let ring = 3;
        for (let rad = 1; rad <= 2 && ring === 3; rad++) {
          let near = false;
          for (let oy = -rad; oy <= rad && !near; oy++) {
            for (let ox = -rad; ox <= rad && !near; ox++) {
              if (Math.max(Math.abs(ox), Math.abs(oy)) !== rad) continue;
              if (landAt(gx + ox, gy + oy)) near = true;
            }
          }
          if (near) ring = rad;
        }
        const cc = (t === T.RIVER ? RIVER_COLS : WATER_COLS)[ring - 1];
        r = cc[0] + grain * 7;
        g = cc[1] + grain * 7;
        b = cc[2] + grain * 7;
      } else {
        if (t === T.FOREST) {
          const m = 0.82 + h * 0.34;
          r = 42 * m; g = 90 * m; b = 58 * m;
        } else if (t === T.ROCK) {
          const m = 0.8 + h * 0.38;
          r = 130 * m; g = 123 * m; b = 108 * m;
        } else if (t === T.SNOW) {
          r = 232; g = 240; b = 248;
        } else if (t === T.SAND) {
          let wet = false;
          for (let oy = -1; oy <= 1 && !wet; oy++) {
            for (let ox = -1; ox <= 1 && !wet; ox++) {
              if (!ox && !oy) continue;
              const nx = gx + ox;
              const ny = gy + oy;
              if (nx >= 0 && ny >= 0 && nx < G && ny < G && isWet(tiles[ny * G + nx])) wet = true;
            }
          }
          const cc = wet ? WET_SAND : DRY_SAND;
          r = cc[0]; g = cc[1]; b = cc[2];
        } else {
          // prato: più chiaro e giallastro in quota
          r = 68 + h * 50; g = 118 + h * 42; b = 64 + h * 24;
        }
        r += grain * 12;
        g += grain * 12;
        b += grain * 10;
        if (shade) {
          // luce da nord-ovest: più chiaro dove il terreno sale verso est/sud
          const lum = Math.max(-1, Math.min(1, (
            (heightAt(gx + 1, gy) - heightAt(gx - 1, gy)) +
            (heightAt(gx, gy + 1) - heightAt(gx, gy - 1))
          ) * gain));
          const m = 1 + lum * (t === T.SNOW ? 0.22 : 0.44);
          r *= m; g *= m; b *= m;
        }
      }
      const o = i * 4;
      data[o] = clampByte(r);
      data[o + 1] = clampByte(g);
      data[o + 2] = clampByte(b);
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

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

/** Fiumi, autostrade e ferrovie regionali, griglia dei settori, rosa dei venti e scala. */
function drawRegionOverlays(ctx: CanvasRenderingContext2D, rivers: { x: number; y: number }[][], C: number) {
  const SP = C / SECTORS;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // --- sponde di sabbia e acqua dei due fiumi
  const traceRiver = (path: { x: number; y: number }[]) => {
    ctx.beginPath();
    path.forEach((p, i) => {
      const x = p.x * C;
      const y = p.y * C;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
  };
  for (const path of rivers) {
    traceRiver(path);
    ctx.strokeStyle = 'rgba(210, 194, 149, 0.9)';
    ctx.lineWidth = Math.max(3, C * 0.0062);
    ctx.stroke();
  }
  for (const path of rivers) {
    traceRiver(path);
    ctx.strokeStyle = '#3d84c2';
    ctx.lineWidth = Math.max(2, C * 0.0034);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(146, 204, 240, 0.5)';
    ctx.lineWidth = Math.max(1, C * 0.0011);
    ctx.stroke();
  }

  // --- autostrade: una orizzontale sulle righe dispari di settori e una verticale
  // sulle colonne dispari, come in mappa (collegano tutti i settori)
  const links: [number, number, number, number][] = [];
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) {
      if (sy % 2 === 1) links.push([sx * SP, (sy + 0.5) * SP, (sx + 1) * SP, (sy + 0.5) * SP]);
      if (sx % 2 === 1) links.push([(sx + 0.5) * SP, sy * SP, (sx + 0.5) * SP, (sy + 1) * SP]);
    }
  }
  const strokeLinks = (style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    for (const [x0, y0, x1, y1] of links) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  };
  strokeLinks('rgba(38, 44, 52, 0.82)', Math.max(2, C * 0.0036));
  strokeLinks('rgba(226, 212, 172, 0.95)', Math.max(1, C * 0.0015));

  // --- ferrovie: corsia singola sulle bande multiple di 4
  ctx.setLineDash([Math.max(3, C * 0.0052), Math.max(2, C * 0.0038)]);
  ctx.strokeStyle = 'rgba(92, 68, 50, 0.9)';
  ctx.lineWidth = Math.max(1.2, C * 0.0017);
  for (let sy = 0; sy < SECTORS; sy++) {
    if (sy % 4 !== 0) continue;
    for (let sx = 0; sx < SECTORS; sx++) {
      ctx.beginPath();
      ctx.moveTo(sx * SP, (sy + 0.25) * SP);
      ctx.lineTo((sx + 1) * SP, (sy + 0.25) * SP);
      ctx.stroke();
    }
  }
  for (let sx = 0; sx < SECTORS; sx++) {
    if (sx % 4 !== 0) continue;
    for (let sy = 0; sy < SECTORS; sy++) {
      ctx.beginPath();
      ctx.moveTo((sx + 0.75) * SP, sy * SP);
      ctx.lineTo((sx + 0.75) * SP, (sy + 1) * SP);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // --- griglia dei settori
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 1; k < SECTORS; k++) {
    ctx.moveTo(k * SP + 0.5, 0); ctx.lineTo(k * SP + 0.5, C);
    ctx.moveTo(0, k * SP + 0.5); ctx.lineTo(C, k * SP + 0.5);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let k = 4; k < SECTORS; k += 4) {
    ctx.moveTo(k * SP + 0.5, 0); ctx.lineTo(k * SP + 0.5, C);
    ctx.moveTo(0, k * SP + 0.5); ctx.lineTo(C, k * SP + 0.5);
  }
  ctx.stroke();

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

  // --- rosa dei venti
  const cx = C - 46;
  const cy = 48;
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
// illuminazione da nord-ovest, confini dei lotti e città. La griglia è
// campionata 4 volte per settore (128×128 celle) e la base è in cache.
// ---------------------------------------------------------------------------
const R3_S = 6;
const R3_N = SECTORS * R3_S;
const R3_CANVAS = 1024;
const R3_HA = R3_CANVAS / (2 * R3_N);
const R3_HB = R3_HA / 2;
const R3_CX = R3_CANVAS / 2;
const R3_CY = 230;
const R3_ELEV = 58;

interface Region3Grid {
  tiles: Uint8Array;
  heights: Float32Array;
  elev: Float32Array;
}

function buildRegion3Grid(previews: TerrainPreview[]): Region3Grid {
  const N = R3_N;
  const tiles = new Uint8Array(N * N);
  const raw = new Float32Array(N * N);
  const S = MAP_SAMPLES;
  const blk = Math.max(1, Math.round(S / R3_S));
  for (let sy = 0; sy < SECTORS; sy++) {
    for (let sx = 0; sx < SECTORS; sx++) {
      const p = previews[sy * SECTORS + sx];
      for (let by = 0; by < R3_S; by++) {
        for (let bx = 0; bx < R3_S; bx++) {
          let water = 0, river = 0, land = 0, sumH = 0;
          for (let yy = by * blk; yy < Math.min(S, (by + 1) * blk); yy++) {
            for (let xx = bx * blk; xx < Math.min(S, (bx + 1) * blk); xx++) {
              const k = yy * S + xx;
              const tt = p.tiles[k];
              if (tt === T.WATER) water++;
              else if (tt === T.RIVER) river++;
              else { land++; if (tt !== T.SAND) sumH += p.height[k]; }
            }
          }
          const total = Math.max(1, blk * blk);
          const R = sy * R3_S + by;
          const C = sx * R3_S + bx;
          const i = R * N + C;
          if (water >= total * 0.42) {
            tiles[i] = T.WATER;
            raw[i] = 0;
          } else if (river >= total * 0.42) {
            tiles[i] = T.RIVER;
            raw[i] = 0;
          } else {
            tiles[i] = T.GRASS;
            raw[i] = land > 0 ? sumH / land : 0;
          }
        }
      }
    }
  }
  // lisciatura del rilievo: colline morbide senza rumore a un tile
  let src = raw;
  for (let pass = 0; pass < 6; pass++) {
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
  const elev = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const t = tiles[i];
    elev[i] = t === T.WATER || t === T.RIVER ? 0 : src[i] * R3_ELEV;
  }
  return { tiles, heights: src, elev };
}

function buildRegion3Base(seed: string, lots: RegionLot[], previews: TerrainPreview[]): { canvas: HTMLCanvasElement; grid: Region3Grid } | null {
  if (typeof document === 'undefined') return null;
  const N = R3_N;
  const grid = buildRegion3Grid(previews);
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
  const elevAt = (R: number, C: number) => (R < 0 || C < 0 || R >= N || C >= N ? 0 : grid.elev[R * N + C]);
  const heightAt = (R: number, C: number) => (R < 0 || C < 0 || R >= N || C >= N ? 0 : grid.heights[R * N + C]);
  const proj = (R: number, C: number, e: number) => ({ x: R3_CX + (C - R) * R3_HA, y: R3_CY + (C + R) * R3_HB - e });
  const mix3 = (a: number[], b: number[], t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const lowC = [104, 156, 90];
  const hillC = [84, 134, 82];
  const rockC = [140, 132, 118];
  const snowC = [240, 246, 252];
  const colorAt = (R: number, C: number): string => {
    const i = R * N + C;
    const t = grid.tiles[i];
    const h = grid.heights[i];
    const lum = Math.max(-1, Math.min(1, ((heightAt(R - 1, C) - heightAt(R + 1, C)) + (heightAt(R, C - 1) - heightAt(R, C + 1))) * 12));
    let col: [number, number, number];
    if (t === T.WATER) {
      col = [40 + h * 40, 96 + h * 46, 152 + h * 50];
      const m = 1 + lum * 0.12;
      col = [col[0] * m, col[1] * m, col[2] * m];
    } else if (t === T.RIVER) {
      col = [68 + h * 30, 136 + h * 32, 196 + h * 30];
      const m = 1 + lum * 0.12;
      col = [col[0] * m, col[1] * m, col[2] * m];
    } else {
      if (h < 0.36) col = mix3(lowC, hillC, h / 0.36);
      else if (h < 0.64) col = [hillC[0], hillC[1], hillC[2]];
      else if (h < 0.82) col = mix3(hillC, rockC, (h - 0.64) / 0.18);
      else col = mix3(rockC, snowC, Math.min(1, (h - 0.82) / 0.14));
      const m = 1 + lum * 0.36;
      col = [col[0] * m, col[1] * m, col[2] * m];
    }
    return `rgb(${clampByte(col[0])},${clampByte(col[1])},${clampByte(col[2])})`;
  };
  // celle in ordine di profondità (R+C crescente)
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
      const hRaw = grid.heights[i];
      const side = (t === T.WATER || t === T.RIVER) ? '#1c426e'
        : hRaw > 0.82 ? '#b8c4d0' : hRaw > 0.64 ? '#6a6458' : '#5c523c';
      const eR = elevAt(R + 1, C);
      const eC = elevAt(R, C + 1);
      if (e - eR > 0.6) {
        ctx.fillStyle = side;
        ctx.beginPath();
        ctx.moveTo(x - R3_HA, y);
        ctx.lineTo(x, y + R3_HB);
        ctx.lineTo(x, y + R3_HB + (e - eR));
        ctx.lineTo(x - R3_HA, y + (e - eR));
        ctx.closePath();
        ctx.fill();
      }
      if (e - eC > 0.6) {
        ctx.fillStyle = side;
        ctx.beginPath();
        ctx.moveTo(x, y + R3_HB);
        ctx.lineTo(x + R3_HA, y);
        ctx.lineTo(x + R3_HA, y + (e - eC));
        ctx.lineTo(x, y + R3_HB + (e - eC));
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = colorAt(R, C);
      ctx.beginPath();
      ctx.moveTo(x, y - R3_HB);
      ctx.lineTo(x + R3_HA, y);
      ctx.lineTo(x, y + R3_HB);
      ctx.lineTo(x - R3_HA, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // confini dei lotti disegnati sul terreno 3D
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const lot of lots) {
    const big = lot.w * lot.h > 1;
    ctx.strokeStyle = big ? 'rgba(253, 230, 138, 0.24)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = big ? 1.05 : 0.55;
    ctx.beginPath();
    const R0 = lot.y * R3_S;
    const R1 = (lot.y + lot.h) * R3_S;
    const C0 = lot.x * R3_S;
    const C1 = (lot.x + lot.w) * R3_S;
    const edge = (fixedR: boolean, pos: number, a0: number, a1: number) => {
      for (let u = a0; u < a1; u++) {
        const ei1 = fixedR ? (elevAt(pos - 1, u) + elevAt(pos, u)) / 2 : (elevAt(u, pos - 1) + elevAt(u, pos)) / 2;
        const ei2 = fixedR ? (elevAt(pos - 1, u + 1) + elevAt(pos, u + 1)) / 2 : (elevAt(u + 1, pos - 1) + elevAt(u + 1, pos)) / 2;
        const pa = fixedR ? proj(pos - 0.5, u, ei1) : proj(u, pos - 0.5, ei1);
        const pb = fixedR ? proj(pos - 0.5, u + 1, ei2) : proj(u + 1, pos - 0.5, ei2);
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
    };
    edge(true, R0, C0, C1);
    edge(true, R1, C0, C1);
    edge(false, C0, R0, R1);
    edge(false, C1, R0, R1);
    ctx.stroke();
  }
  ctx.restore();
  return { canvas, grid };
}

const MAP_SAMPLES = 24; // campioni per settore della mappa di sfondo (768×768 a 32 settori)
const MAP_CANVAS = 1024; // risoluzione interna del canvas della vista regione

function RegionCanvas({ seed, cities, selected, selectedLot, selectedCity, lots, mode, onSelect }: {
  seed: string;
  cities: RegionCitySummary[];
  selected: { x: number; y: number } | null;
  selectedLot: RegionLot | null;
  selectedCity: RegionCitySummary | null;
  lots: RegionLot[];
  mode: 'map' | '3d';
  onSelect: (sx: number, sy: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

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

  const baseRef = useRef<{ key: string; canvas: HTMLCanvasElement; rivers: { x: number; y: number }[][] } | null>(null);
  const cache3Ref = useRef<{ key: string; canvas: HTMLCanvasElement; grid: Region3Grid } | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (mode === '3d') {
      let c3 = cache3Ref.current;
      if (!c3 || c3.key !== seed) {
        const built = buildRegion3Base(seed, lots, previews);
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
      return;
    }
    if (!baseRef.current || baseRef.current.key !== seed) {
      const base = buildRegionBitmap(seed, MAP_SAMPLES, true, previews);
      if (!base) return;
      baseRef.current = { key: seed, canvas: base, rivers: regionRiverPaths(seed) };
    }
    const base = baseRef.current;
    const C = MAP_CANVAS;
    const SP = C / SECTORS;

    ctx.clearRect(0, 0, C, C);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.canvas, 0, 0, C, C);
    drawRegionOverlays(ctx, base.rivers, C);
    // lotti di città già disegnati sulla regione
    ctx.save();
    for (const lot of lots) {
      const lx = lot.x * SP;
      const ly = lot.y * SP;
      const lw = lot.w * SP;
      const lh = lot.h * SP;
      const big = lot.w * lot.h > 1;
      ctx.fillStyle = big ? 'rgba(253, 230, 138, 0.045)' : 'rgba(255,255,255,0.015)';
      ctx.fillRect(lx + 1, ly + 1, lw - 2, lh - 2);
      ctx.strokeStyle = big ? 'rgba(253, 230, 138, 0.36)' : 'rgba(255,255,255,0.15)';
      ctx.lineWidth = big ? 1.3 : 1;
      ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
    }
    ctx.restore();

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
  }, [seed, previews, cities, selected, selectedLot, selectedCity, lots, hover, mode]);

  function sectorAt(e: MouseEvent<HTMLCanvasElement>) {
    const cv = e.currentTarget;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SECTORS;
    const y = ((e.clientY - rect.top) / rect.height) * SECTORS;
    return {
      x: Math.max(0, Math.min(SECTORS - 1, Math.floor(x))),
      y: Math.max(0, Math.min(SECTORS - 1, Math.floor(y))),
    };
  }

  /** Settore sotto il puntatore nella vista 3D (proiezione isometrica inversa). */
  function sectorAt3D(e: MouseEvent<HTMLCanvasElement>) {
    const cv = e.currentTarget;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * R3_CANVAS;
    const y = ((e.clientY - rect.top) / rect.height) * R3_CANVAS;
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

  const hoverKind = hover ? sectorKinds[hover.y * SECTORS + hover.x] : null;
  const hoverPlot = hover ? cities.find((c) => plotContains(plotOf(c), hover.x, hover.y)) : undefined;
  const hoverCity = !!hoverPlot;
  const hoverLot = hover ? lotAt(lots, hover.x, hover.y) : null;

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={MAP_CANVAS}
        height={MAP_CANVAS}
        onMouseMove={(e) => {
          const s = mode === '3d' ? sectorAt3D(e) : sectorAt(e);
          setHover((h) => (h && h.x === s.x && h.y === s.y ? h : s));
        }}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => { const s = mode === '3d' ? sectorAt3D(e) : sectorAt(e); onSelect(s.x, s.y); }}
        className="aspect-square w-full cursor-pointer rounded-xl border border-white/10 shadow-2xl"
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
  const [cityName, setCityName] = useState('New City');
  const [pending, setPending] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | '3d'>('3d');
  const [localKey, setLocalKey] = useState(0);
  const [confirm, setConfirm] = useState<null | 'reset' | 'deleteCity' | 'deleteRegion'>(null);
  const [busy, setBusy] = useState(false);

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

  async function foundCity() {
    if (!selected || pending) return;
    const n = cityName.trim();
    const lot = selectedLot ?? lotAt(lots, selected.x, selected.y);
    if (n.length < 1) { setError('Give the city a name.'); return; }
    if (!lot) { setError('Choose a city lot on the map.'); return; }
    if (selectedLotConflict) {
      setError(`This lot is already used by ${selectedLotConflict.name}: choose another lot.`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/regions/${regionId}/cities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: n, sector_x: lot.x, sector_y: lot.y, plot_w: lot.w, plot_h: lot.h }),
      });
      const data = (await res.json().catch(() => ({}))) as { city?: { id: string }; error?: string };
      if (!res.ok || !data.city) throw new Error(data.error ?? 'Founding failed.');
      onOpenCity(data.city.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Founding failed.');
    } finally {
      setPending(false);
    }
  }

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
          <div className="relative">
            <div className="absolute right-3 top-3 z-10 flex overflow-hidden rounded-lg border border-white/15 bg-slate-950/70 text-[11px] shadow-lg backdrop-blur">
              <button
                onClick={() => setViewMode('map')}
                className={`px-2.5 py-1.5 font-semibold transition ${viewMode === 'map' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/10'}`}
              >
                Map
              </button>
              <button
                onClick={() => setViewMode('3d')}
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
              onSelect={(x, y) => { setSelected({ x, y }); setError(null); setConfirm(null); }}
            />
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
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              {legend.map(([color, label]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                  {label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[3px] w-4 rounded bg-[#e2d4ac]" />
                Highway
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-4 rounded bg-[#5c4432]" />
                Railway
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-amber-300 bg-slate-900" />
                Founded cities
              </span>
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
                  <input
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') foundCity(); }}
                    maxLength={40}
                    placeholder="City name"
                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400"
                  />
                  <button
                    onClick={foundCity}
                    disabled={pending}
                    className="w-full rounded-lg bg-sky-500 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    {pending ? 'Founding…' : 'Found city'}
                  </button>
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
    </div>
  );
}
