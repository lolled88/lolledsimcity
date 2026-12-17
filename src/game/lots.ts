import type { ZoneType } from './types';

// ---------------------------------------------------------------------------
// Forme dei lotti di zona (in tile, [larghezza, altezza]) ordinate dalla più
// grande alla più piccola. Le case residenziali di livello 1 restano piccole:
// al massimo 1×2 o 2×1.
// ---------------------------------------------------------------------------

export function lotCandidates(lvl: number, rnd: number, zone: ZoneType = 'c'): [number, number][] {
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
  const flip = Math.floor(rnd * 7);
  shapes.sort((a, b) => {
    const d = b[0] * b[1] - a[0] * a[1];
    if (d !== 0) return d;
    const ao = (a[0] * 13 + a[1] * 7 + flip * 5) % 7;
    const bo = (b[0] * 13 + b[1] * 7 + flip * 5) % 7;
    return ao - bo;
  });
  return shapes;
}
