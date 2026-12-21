import type { ZoneType } from './types';

// ---------------------------------------------------------------------------
// Forme dei lotti di zona (in tile, [larghezza, altezza]) ordinate dalla più
// grande alla più piccola. Le case residenziali di livello 1 restano piccole:
// al massimo 1×2 o 2×1.
// Le forme dipendono solo da zona, livello (fino a 4) e dal verso del sorteggio
// (rnd in 7 classi): si preparano una volta e si riusano a ogni disegno.
// ---------------------------------------------------------------------------

const candidateCache = new Map<string, [number, number][]>();

export function lotCandidates(lvl: number, rnd: number, zone: ZoneType = 'c'): [number, number][] {
  const flip = Math.floor(rnd * 7);
  const key = `${zone}:${Math.min(lvl, 4)}:${flip}`;
  const hit = candidateCache.get(key);
  if (hit) return hit;
  // case residenziali di basso livello: lotti piccoli, al massimo 1×2 o 2×1
  const smallRes = zone === 'r' && lvl <= 1;
  const maxDim = lvl >= 3 ? 4 : lvl === 2 ? 3 : 2;
  const maxArea = smallRes ? 2 : lvl >= 4 ? 16 : lvl === 3 ? 12 : lvl === 2 ? 9 : 4;
  const shapes: [number, number][] = [];
  for (let w = 1; w <= maxDim; w++) {
    for (let h = 1; h <= maxDim; h++) {
      const area = w * h;
      if (area > 1 && area <= maxArea) shapes.push([w, h]);
    }
  }
  shapes.sort((a, b) => {
    const d = b[0] * b[1] - a[0] * a[1];
    if (d !== 0) return d;
    const ao = (a[0] * 13 + a[1] * 7 + flip * 5) % 7;
    const bo = (b[0] * 13 + b[1] * 7 + flip * 5) % 7;
    return ao - bo;
  });
  candidateCache.set(key, shapes);
  return shapes;
}

/**
 * Vero se il tile di livello `lvlAt` entra nel lotto di livello `lvl`: il
 * lotto prende i tile vuoti (livello 0) e quelli dello stesso livello, non
 * quelli a un livello diverso. Così una casetta di livello 1 non porta via il
 * lotto a una torre di livello 4: la torre resta e la casa prende il suo tile.
 */
export function lotTileFits(lvlAt: number, lvl: number): boolean {
  return lvlAt === 0 || lvlAt === lvl;
}
