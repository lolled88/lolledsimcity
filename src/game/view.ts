import { MAP_H, MAP_W } from './constants';

// ---------------------------------------------------------------------------
// Vista ruotata di 90°: la mappa può essere anche rettangolare (lotti di città
// di più settori), quindi ruotare la vista scambia righe e colonne. Tutto il
// resto (proiezione isometrica, camera, picking) lavora in coordinate ruotate.
// ---------------------------------------------------------------------------

export interface ViewCamera {
  cx: number;
  cy: number;
  zoom: number;
}

/** Numero di righe della vista ruotata (in coordinate R,C). */
export function viewRows(rot: number): number {
  return (((rot % 4) + 4) % 4) % 2 === 0 ? MAP_H : MAP_W;
}

/** Numero di colonne della vista ruotata (in coordinate R,C). */
export function viewCols(rot: number): number {
  return (((rot % 4) + 4) % 4) % 2 === 0 ? MAP_W : MAP_H;
}

/** Coordinate (riga, colonna) ruotate per il tile del mondo (r,c). */
export function rotateTile(rot: number, r: number, c: number): [number, number] {
  switch (((rot % 4) + 4) % 4) {
    case 1: return [c, MAP_H - 1 - r];
    case 2: return [MAP_H - 1 - r, MAP_W - 1 - c];
    case 3: return [MAP_W - 1 - c, r];
    default: return [r, c];
  }
}

/** Inversa: tile del mondo a partire dalle coordinate ruotate (R,C). */
export function unrotateTile(rot: number, R: number, C: number): [number, number] {
  switch (((rot % 4) + 4) % 4) {
    case 1: return [MAP_H - 1 - C, R];
    case 2: return [MAP_H - 1 - R, MAP_W - 1 - C];
    case 3: return [C, MAP_W - 1 - R];
    default: return [R, C];
  }
}

/** Angolo di vista (0..3) che ruota il mondo attorno al suo centro. */
export function turnView(rot: number, dir: 1 | -1): number {
  return (((rot + dir) % 4) + 4) % 4;
}

/** Coordinate continue del punto sotto il puntatore nello spazio ruotato. */
export function viewPoint(
  cam: ViewCamera, w: number, h: number, ha: number, hb: number, px: number, py: number, elev: number,
): { R: number; C: number; u: number; v: number } {
  const u = (px - w / 2) / ha;
  const v = (py + elev - h / 2) / hb;
  return { R: cam.cy + (v - u) / 2, C: cam.cx + (u + v) / 2, u, v };
}

/**
 * Tile del mondo sotto il puntatore: tiene conto della rotazione della vista e
 * della quota (i tile in altura sono disegnati più in alto), correggendo via
 * via con la quota del tile trovato.
 */
export function pickTile(
  cam: ViewCamera, w: number, h: number, ha: number, hb: number, rot: number,
  px: number, py: number, elevAt?: (row: number, col: number) => number,
): { row: number; col: number } {
  // il tile è centrato sulle sue coordinate: +0.5 per trovare il centro più vicino
  const tileAt = (elev: number): [number, number] => {
    const p = viewPoint(cam, w, h, ha, hb, px, py, elev);
    return unrotateTile(rot, Math.floor(p.R + 0.5), Math.floor(p.C + 0.5));
  };
  if (!elevAt) {
    const [row, col] = tileAt(0);
    return { row, col };
  }
  let [row, col] = tileAt(0);
  const seen = new Set<number>();
  for (let i = 0; i < 6; i++) {
    const key = row * 1024 + col;
    if (seen.has(key)) break;
    seen.add(key);
    const inMap = row >= 0 && col >= 0 && row < MAP_H && col < MAP_W;
    const elev = inMap ? elevAt(row, col) : 0;
    const [nr, nc] = tileAt(elev);
    if (nr === row && nc === col) break;
    row = nr;
    col = nc;
  }
  return { row, col };
}

/**
 * Origine (coordinate ruotate) di un blocco h×w (h righe, w colonne; per un
 * quadrato n×n si passa solo n) che parte da (r,c) nel mondo.
 */
export function blockOrigin(rot: number, r: number, c: number, h: number, w = h): [number, number] {
  const k = ((rot % 4) + 4) % 4;
  // ruotando, righe e colonne si scambiano: l'angolo in alto del blocco
  // ruotato corrisponde a un angolo diverso del rettangolo nel mondo
  const dr = k === 1 || k === 2 ? h - 1 : 0;
  const dc = k === 2 || k === 3 ? w - 1 : 0;
  return rotateTile(k, r + dr, c + dc);
}
