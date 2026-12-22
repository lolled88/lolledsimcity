import { MAP_H, MAP_W } from './constants';
import { CODE_BUILDING, capacityFor, isRoadCode, isZoneCode, zoneOfCode, type City } from './city';
import { buildingType } from './buildingTypes';
import type { ZoneType } from './types';

// ---------------------------------------------------------------------------
// Traffico e pedoni legati all'edificato: auto e persone compaiono sulle strade
// solo in prossimità di case, negozi, fabbriche o edifici, in proporzione
// all'attività del quartiere (residenti + posti di lavoro).
// ---------------------------------------------------------------------------

/** Peso di attività del singolo tile: residenti (zone abitate) o posti di lavoro (zone ed edifici). */
export function tileActivity(city: City, i: number): number {
  const code = city.types[i];
  if (isZoneCode(code)) {
    const lvl = city.levelOf(i);
    if (lvl <= 0) return 0; // zona ancora vuota: nessuna casa
    const z = zoneOfCode(code) as ZoneType;
    return z === 'r' ? capacityFor('r', lvl) : capacityFor(z, lvl) * 0.8;
  }
  if (code < 7) return 0;
  const key = CODE_BUILDING.get(code);
  if (!key) return 0;
  const bt = buildingType(key);
  if (bt.jobs) return bt.jobs * 0.3;
  if (key === 'park' || key === 'plaza' || key.startsWith('piazza_') || key.startsWith('plaza_')) return 10;
  return 6;
}

/** Attività locale attorno al tile: 0 se nel raggio non ci sono abitazioni o edifici. */
export function localActivity(city: City, r: number, c: number, radius = 3): number {
  let total = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const rr = r + dy;
    if (rr < 0 || rr >= MAP_H) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const cc = c + dx;
      if (cc < 0 || cc >= MAP_W) continue;
      const i = rr * MAP_W + cc;
      const code = city.types[i];
      if (code === 0 || isRoadCode(code)) continue;
      const w = tileActivity(city, i);
      if (w > 0) total += w * (1 - Math.max(Math.abs(dy), Math.abs(dx)) / (radius + 1));
    }
  }
  return total;
}

const sat = (v: number, k: number) => (v <= 0 ? 0 : v / (v + k));

/** Quota di tratti di strada (0..1) con auto: attività vicina + traffico e abitanti della città. */
export function carShare(city: City, activity: number): number {
  if (activity <= 0) return 0;
  const s = city.stats;
  const traffic = Math.max(0, Math.min(1, s.traffic / 100));
  const size = Math.min(1, (s.population * 0.8 + s.jobs * 0.6) / 8000);
  return sat(activity, 20) * (0.22 + 0.36 * traffic) * (0.7 + 0.3 * size);
}

/** Quota di tratti di strada (0..1) con pedoni: solo dove ci sono case o edifici. */
export function pedShare(city: City, activity: number): number {
  if (activity <= 0) return 0;
  const s = city.stats;
  const size = Math.min(1, (s.population + s.jobs * 0.5) / 4000);
  return sat(activity, 14) * 0.55 * (0.7 + 0.3 * size);
}
