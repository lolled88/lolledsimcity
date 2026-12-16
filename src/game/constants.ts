// ---------------------------------------------------------------------------
// Una "città" qui è un settore di una REGIONE MOLTO GRANDE: fino a 16x16 settori
// (256 città interconnettibili), ognuna con 256x256 tile. I settori confinanti
// condividono energia, acqua, traffico, inquinamento e domanda casa/lavoro.
// ---------------------------------------------------------------------------

export const MAP_W = 256;
export const MAP_H = 256;
export const SECTOR = 16;
export const TILE = MAP_W * MAP_H;

export const METERS_PER_TILE = 8; // 1 tile ≈ 8 m → città ≈ 2,1 km × 2,1 km

export const POWER_CAPACITY = 1200;
export const WATER_CAPACITY_KCU = 700;

export const LEVELS = 4;
export const INDUSTRIAL_LEVELS = 3;

export const FAR_VIEW = 20; // tile per vedere l'intera regione importata in un colpo
