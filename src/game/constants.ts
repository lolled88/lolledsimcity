// ---------------------------------------------------------------------------
// Una "città" qui è un'area di tile di una REGIONE MOLTO GRANDE: fino a
// 64x64 settori (4.096 città interconnettibili). Ogni settore è 256x256 tile;
// una città può occupare un lotto di più settori (1x1, 2x1, 1x2, 2x2), anche
// rettangolare: le dimensioni attive della mappa sono MAP_W x MAP_H e si
// impostano con setCitySize prima di costruire/renderizzare una città.
// ---------------------------------------------------------------------------

/** Settori per lato della regione (64x64 = 4.096 città). */
export const REGION_SECTORS = 64;
/** Lato di un settore in tile (sempre 256x256). */
export const SECTOR_W = 256;
export const SECTOR_H = 256;
export const SECTOR_TILE = SECTOR_W * SECTOR_H;
/** Lato massimo di un lotto di città, in settori, e area massima in settori. */
export const MAX_PLOT = 4;
export const MAX_LOT_AREA = 6;

/** Dimensioni attive della città (mappa corrente): si aggiornano con setCitySize. */
export let MAP_W = SECTOR_W;
export let MAP_H = SECTOR_H;
export let TILE = MAP_W * MAP_H;
export const SECTOR = 16;

export function setCitySize(w: number, h: number) {
  MAP_W = Math.max(1, Math.round(w));
  MAP_H = Math.max(1, Math.round(h));
  TILE = MAP_W * MAP_H;
}

export const METERS_PER_TILE = 8; // 1 tile ≈ 8 m → settore ≈ 2,1 km × 2,1 km

export const POWER_CAPACITY = 1200;
export const WATER_CAPACITY_KCU = 700;

export const LEVELS = 4;
export const INDUSTRIAL_LEVELS = 3;

export const FAR_VIEW = 20; // tile per vedere l'intera regione importata in un colpo
