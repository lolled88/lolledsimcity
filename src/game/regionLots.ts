import { MAX_LOT_AREA, MAX_PLOT, REGION_SECTORS } from './constants';
import { makeRng } from './rng';

// ---------------------------------------------------------------------------
// Lotti di città della regione: la griglia 32x32 di settori è già divisa in
// lotti di dimensioni diverse (piccoli, grandi, quadrati e rettangolari) in
// modo deterministico dal seed della regione. Il giocatore sceglie il lotto,
// non la dimensione: ogni lotto è un possibile sito per una città.
// ---------------------------------------------------------------------------

export interface RegionLot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Probabilità di tenere un lotto valido (aiuta a mescolare piccoli e grandi). */
function keepProb(w: number, h: number): number {
  const a = w * h;
  if (a === 1) return 1;
  if (a === 2) return 0.66;
  if (a === 3) return 0.56;
  if (a === 4) return w === h ? 0.5 : 0.46;
  if (a === 5) return 0.42;
  return 0.36;
}

/** Lotti della regione (coprono tutto 32x32 senza sovrapposizioni). */
export function regionLots(seed: string): RegionLot[] {
  const rng = makeRng(`region-lots:${seed}`);
  const lots: RegionLot[] = [];
  const split = (x: number, y: number, w: number, h: number) => {
    const valid = w <= MAX_PLOT && h <= MAX_PLOT && w * h <= MAX_LOT_AREA;
    if (valid && (w === 1 && h === 1 || rng() < keepProb(w, h))) {
      lots.push({ x, y, w, h });
      return;
    }
    if (w <= 1 && h <= 1) {
      lots.push({ x, y, w, h });
      return;
    }
    let cutW: boolean;
    if (w > MAX_PLOT && h > MAX_PLOT) cutW = rng() < 0.5;
    else if (w > MAX_PLOT) cutW = true;
    else if (h > MAX_PLOT) cutW = false;
    else if (w * h > MAX_LOT_AREA) cutW = w > h ? true : h > w ? false : rng() < 0.5;
    else if (w === 1) cutW = false;
    else if (h === 1) cutW = true;
    else cutW = rng() < 0.5;
    if (cutW) {
      const lo = Math.max(1, Math.floor(w * 0.28));
      const hi = Math.min(w - 1, Math.max(lo, Math.ceil(w * 0.72)));
      const cut = lo + Math.floor(rng() * (hi - lo + 1));
      split(x, y, cut, h);
      split(x + cut, y, w - cut, h);
    } else {
      const lo = Math.max(1, Math.floor(h * 0.28));
      const hi = Math.min(h - 1, Math.max(lo, Math.ceil(h * 0.72)));
      const cut = lo + Math.floor(rng() * (hi - lo + 1));
      split(x, y, w, cut);
      split(x, y + cut, w, h - cut);
    }
  };
  split(0, 0, REGION_SECTORS, REGION_SECTORS);
  lots.sort((a, b) => a.y - b.y || a.x - b.x);
  // varietà garantita: se per caso fossero tutti 1x1, si uniscono i primi due
  if (lots.every((l) => l.w === 1 && l.h === 1)) {
    const a = lots.shift();
    const b = lots.shift();
    if (a && b) lots.unshift({ x: a.x, y: a.y, w: 2, h: 1 });
  }
  return lots;
}

/** Lotto che contiene il settore (sx, sy), o null se fuori regione. */
export function lotAt(lots: RegionLot[], sx: number, sy: number): RegionLot | null {
  return lots.find((l) => sx >= l.x && sx < l.x + l.w && sy >= l.y && sy < l.y + l.h) ?? null;
}
