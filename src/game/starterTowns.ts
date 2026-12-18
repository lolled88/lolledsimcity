// ---------------------------------------------------------------------------
// Città di partenza (Starter Town, pp. 32-33): piante originali di strade,
// zone e servizi, applicate come Op[] su una bozza prima di fondare. Sono
// gratuite e non toccano il terreno: si appoggiano solo su terra libera e gli
// edifici non ancora inventati nell'anno scelto vengono saltati.
// ---------------------------------------------------------------------------
import type { BuildingKey, ZoneType } from './types';
import type { Op } from './city';
import { inventionYear } from './balance';

export type StarterTownKey = 'hamlet' | 'crossroads' | 'grid' | 'station';

export interface StarterTown {
  key: StarterTownKey;
  name: string;
  desc: string;
}

export const STARTER_TOWNS: StarterTown[] = [
  { key: 'hamlet', name: 'Hamlet', desc: 'A road cross with homes and shops, a power plant, a water tower and a small park.' },
  { key: 'crossroads', name: 'Crossroads', desc: 'An avenue and a road meeting in the middle: homes, shops, industry, a school, a police station and a park.' },
  { key: 'grid', name: 'Town grid', desc: 'A 3×3 street grid with residential, commercial and industrial blocks, a coal plant, a water tower, a school and a park.' },
  { key: 'station', name: 'Station square', desc: 'An avenue with shops in the middle, homes on the sides, a plaza, a train station, a coal plant, a school and a park.' },
];

export function starterTownFor(key: string): StarterTown | null {
  return STARTER_TOWNS.find((s) => s.key === key) ?? null;
}

type BuildingKind = Exclude<BuildingKey, ZoneType>;
type RoadKind = 'road' | 'street' | 'avenue';

/** Op[] di una città di partenza: prima gli edifici, poi strade e zone. */
export function starterTownOps(key: StarterTownKey, w: number, h: number, year = 9999): Op[] {
  const ops: Op[] = [];
  const cr = Math.floor(h / 2);
  const cc = Math.floor(w / 2);
  const half = Math.max(8, Math.min(16, Math.floor(Math.min(w, h) * 0.07)));
  const snapv = (v: number, n: number) => Math.floor(v / n) * n;
  const inMap = (row: number, col: number) => row >= 0 && col >= 0 && row < h && col < w;
  const build = (k: BuildingKind, row: number, col: number) => {
    const inv = inventionYear(k);
    if (inv !== null && year < inv) return;
    if (!inMap(row, col)) return;
    ops.push({ type: 'build', key: k, row, col });
  };
  const road = (type: RoadKind, row: number, col: number) => {
    if (!inMap(row, col)) return;
    ops.push({ type, row, col });
  };
  const hline = (type: RoadKind, row: number, c0: number, c1: number) => {
    for (let c = c0; c <= c1; c++) road(type, row, c);
  };
  const vline = (type: RoadKind, col: number, r0: number, r1: number) => {
    for (let r = r0; r <= r1; r++) road(type, r, col);
  };
  const zone = (z: ZoneType, r0: number, r1: number, c0: number, c1: number) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!inMap(r, c)) continue;
      ops.push({ type: 'zone', zone: z, row: r, col: c });
    }
  };

  if (key === 'hamlet') {
    build('coal', snapv(cr - half - 3, 3), snapv(cc + 2, 3));
    build('water', cr - 2, cc + 2);
    build('park', snapv(cr + 2, 2), snapv(cc + 2, 2));
    hline('road', cr, cc - half, cc + half);
    vline('road', cc, cr - half, cr + half);
    zone('r', cr + 2, cr + half - 1, cc - half + 1, cc - 1);
    zone('c', cr - half + 1, cr - 2, cc + 2, cc + half - 1);
    return ops;
  }
  if (key === 'crossroads') {
    build('coal', snapv(cr + 2, 3), snapv(cc + 2, 3));
    build('water', cr + 2, cc - 2);
    build('school', snapv(cr - 6, 2), snapv(cc - 6, 2));
    build('police', snapv(cr - 6, 2), snapv(cc + 2, 2));
    build('park', snapv(cr + 4, 2), snapv(cc - 6, 2));
    vline('avenue', cc, cr - half, cr + half);
    hline('road', cr, cc - half, cc + half);
    zone('r', cr - half + 1, cr - 2, cc - half + 1, cc - 1);
    zone('c', cr + 2, cr + half - 1, cc + 2, cc + half - 1);
    zone('i', cr + 2, cr + half - 1, cc - half + 1, cc - 1);
    return ops;
  }
  if (key === 'grid') {
    build('coal', snapv(cr - half - 4, 3), snapv(cc - half - 2, 3));
    build('school', snapv(cr - half - 2, 2), snapv(cc + 4, 2));
    build('water', cr + half + 2, cc - 4);
    build('park', snapv(cr + half + 2, 2), snapv(cc + 4, 2));
    for (const row of [cr - half, cr, cr + half]) hline('street', row, cc - half, cc + half);
    for (const col of [cc - half, cc, cc + half]) vline('street', col, cr - half, cr + half);
    zone('r', cr - half + 1, cr - 1, cc - half + 1, cc - 1);
    zone('r', cr - half + 1, cr - 1, cc + 1, cc + half - 1);
    zone('c', cr + 1, cr + half - 1, cc - half + 1, cc - 1);
    zone('i', cr + 1, cr + half - 1, cc + 1, cc + half - 1);
    return ops;
  }
  if (key === 'station') {
    build('coal', snapv(cr - half - 4, 3), snapv(cc + half - 4, 3));
    build('plaza', snapv(cr - 2, 2), snapv(cc - 2, 2));
    build('rail', snapv(cr + 2, 2), snapv(cc + 2, 2));
    build('school', snapv(cr - half - 2, 2), snapv(cc - 4, 2));
    build('water', cr + 2, cc + 6);
    build('park', snapv(cr + 2, 2), snapv(cc - half + 2, 2));
    hline('avenue', cr, cc - half, cc + half);
    vline('street', cc - half, cr - half, cr + half);
    vline('street', cc + half, cr - half, cr + half);
    zone('c', cr - half + 1, cr - 1, cc - half + 1, cc + half - 1);
    zone('c', cr + 1, cr + half - 1, cc - half + 1, cc + half - 1);
    zone('r', cr - half + 1, cr + half - 1, cc - half - 5, cc - half - 1);
    zone('r', cr - half + 1, cr + half - 1, cc + half + 1, cc + half + 5);
    return ops;
  }
  return ops;
}
