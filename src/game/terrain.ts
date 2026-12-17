import { REGION_SECTORS, SECTOR_W, SECTOR_H, SECTOR_TILE } from './constants';
import { fbm, makeRng, valueNoise2D } from './rng';

// Tipi di tile del terreno (8 bit, deflazione con RLE)
export const T = {
  GRASS: 0,
  FOREST: 1,
  ROCK: 2,
  SAND: 3,
  WATER: 4,
  RIVER: 5,
  RAIL: 6,
  HIGHWAY: 7,
  SUBWAY: 8,
  SNOW: 9,
  /** alberi piantati dal sindaco (stessa quota dell'erba) */
  TREES: 10,
} as const;

export type TerrainKind = (typeof T)[keyof typeof T];

export interface Terrain {
  tiles: Uint8Array;
  /** Elevazione normalizzata 0..1 (solo per rendering) */
  height: Float32Array;
}

// Il fiume attraversa l'intera regione da nord a sud: il suo centro è in
// coordinate MONDO, quindi passa da un settore all'altro senza scalini.
const RIVER_WORLD_X = 8.5 * SECTOR_W;
const RIVER_WORLD_Y = 8.5 * SECTOR_H;

function seedNumber(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}

function riverCenterX(seedNum: number, wy: number) {
  const phase = (seedNum % 6283) / 1000;
  return RIVER_WORLD_X +
    Math.sin(wy * 0.012 + phase) * 190 +
    (fbm(wy / 110, 9.1, seedNum, 3) - 0.5) * 160;
}

function riverCenterY(seedNum: number, wx: number) {
  const phase = ((seedNum >> 3) % 6283) / 1000;
  return RIVER_WORLD_Y +
    Math.sin(wx * 0.011 + phase) * 170 +
    (fbm(wx / 110, 7.3, seedNum + 5, 3) - 0.5) * 160;
}

/**
 * Clima della regione: le regioni nuove (seed a 64 bit, 16 caratteri) hanno
 * più o meno laghi, foreste, rocce, neve, fiumi larghi e rilievo più o meno
 * aspro, così ogni mondo creato è diverso. I vecchi seed (8 caratteri)
 * mantengono il terreno originale.
 */
interface Climate {
  waterShift: number;
  hillScale: number;
  forestShift: number;
  rockShift: number;
  snowShift: number;
  riverScale: number;
}

function climateOf(seed: string): Climate | null {
  if (seed.length < 16) return null;
  const rng = makeRng(`climate:${seed}`);
  return {
    waterShift: (rng() - 0.5) * 0.14,
    hillScale: 0.8 + rng() * 0.48,
    forestShift: (rng() - 0.5) * 0.18,
    rockShift: (rng() - 0.5) * 0.14,
    snowShift: (rng() - 0.5) * 0.18,
    riverScale: 0.75 + rng() * 0.6,
  };
}

function baseTileAt(seedNum: number, wx: number, wy: number, climate: Climate | null = null): { tile: number; height: number; raw: number } {
  // rilievo "coarse" per grandi laghi e altopiani; dettaglio fine e colline
  const coarse = fbm(wx / 160, wy / 160, seedNum, 4);
  const fine = fbm(wx / 52, wy / 52, seedNum + 11, 3);
  const hills = valueNoise2D(wx / 14, wy / 14, seedNum + 31);
  const cs = climate?.waterShift ?? 0;
  const raw = Math.max(0, Math.min(1, (coarse * 0.44 + fine * 0.32 + hills * 0.24) * (climate?.hillScale ?? 1)));
  let height = raw;
  let tile: number;
  const waterLvl = 0.36 + cs;
  const sandLvl = waterLvl + 0.07;
  const rockLvl = 0.65 + (climate?.rockShift ?? 0);
  if (coarse < waterLvl) {
    tile = T.WATER;
  } else if (coarse < sandLvl) {
    // spiaggia: fascia di sabbia a livello del mare lungo tutte le rive
    tile = T.SAND;
    height = 0;
  } else if (coarse > rockLvl) {
    tile = height > 0.72 + (climate?.snowShift ?? 0) ? T.SNOW : T.ROCK;
  } else if (coarse > 0.5 + cs * 0.5 && valueNoise2D(wx / 9, wy / 9, seedNum + 7) > 0.56 + (climate?.forestShift ?? 0)) {
    tile = T.FOREST;
  } else {
    tile = T.GRASS;
  }

  const dx = Math.abs(wx - riverCenterX(seedNum, wy));
  const dy = Math.abs(wy - riverCenterY(seedNum, wx));
  const rw = 1.6 * (climate?.riverScale ?? 1);
  const sw = 3.8 * (climate?.riverScale ?? 1);
  // il fiume attraversa la terraferma e sfocia nel lago/mare senza lasciare
  // lingue di sabbia in mezzo all'acqua
  if (tile !== T.WATER) {
    if (dx <= rw || dy <= rw) {
      tile = T.RIVER;
    } else if (dx <= sw || dy <= sw) {
      tile = T.SAND;
      height = 0;
    }
  }
  return { tile, height, raw };
}

/** Tipo di tile del mondo in (wx, wy), senza infrastrutture regionali. */
export function terrainKindAt(seed: string, wx: number, wy: number): number {
  return baseTileAt(seedNumber(seed), wx, wy, climateOf(seed)).tile;
}

/** Tipo di tile dominante del settore (campione al centro), per le etichette. */
export function sectorTerrainKind(seed: string, sx: number, sy: number): number {
  return terrainKindAt(seed, sx * SECTOR_W + (SECTOR_W >> 1), sy * SECTOR_H + (SECTOR_H >> 1));
}

/** Punti normalizzati 0..1 dei due fiumi regionali, per il tracciato vettoriale. */
export function regionRiverPaths(seed: string, samples = 160): { x: number; y: number }[][] {
  const seedNum = seedNumber(seed);
  const W = REGION_SECTORS * SECTOR_W;
  const H = REGION_SECTORS * SECTOR_H;
  const vertical: { x: number; y: number }[] = [];
  const horizontal: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const wy = (i / samples) * H;
    vertical.push({ x: riverCenterX(seedNum, wy) / W, y: wy / H });
    const wx = (i / samples) * W;
    horizontal.push({ x: wx / W, y: riverCenterY(seedNum, wx) / H });
  }
  return [vertical, horizontal];
}

/**
 * Genera il terreno di un settore in modo deterministico da (seed, sx, sy).
 * Ogni settore è una continuazione naturale dell'altro (rumore continuo a
 * livello regionale, fiume che attraversa i confini, autostrade e ferrovie
 * che proseguono nei settori vicini), quindi la regione appare come un unico
 * grande mondo.
 */
export function generateTerrain(seed: string, sx: number, sy: number): Terrain {
  const seedNum = seedNumber(seed);
  const climate = climateOf(seed);
  const tiles = new Uint8Array(SECTOR_TILE);
  const height = new Float32Array(SECTOR_TILE);
  const ox = sx * SECTOR_W;
  const oy = sy * SECTOR_H;
  const hRow = sy % 2 === 1;
  const hCol = sx % 2 === 1;
  const railRow = sy % 4 === 0;
  const railCol = sx % 4 === 0;

  for (let y = 0; y < SECTOR_H; y++) {
    const wy = oy + y;
    for (let x = 0; x < SECTOR_W; x++) {
      const wx = ox + x;
      const i = y * SECTOR_W + x;
      const { tile, height: e } = baseTileAt(seedNum, wx, wy, climate);
      height[i] = e;
      let t = tile;
      // autostrade regionali: una orizzontale sulle righe dispari di settori e
      // una verticale sulle colonne dispari, così si collegano tra i settori.
      if (hRow && y >= (SECTOR_H >> 1) - 1 && y <= (SECTOR_H >> 1) + 1) t = T.HIGHWAY;
      if (hCol && x >= (SECTOR_W >> 1) - 1 && x <= (SECTOR_W >> 1) + 1) t = T.HIGHWAY;
      // ferrovia interregionale: corsia singola sulle bande multiple di 4
      if (railRow && y === (SECTOR_H >> 2)) t = T.RAIL;
      if (railCol && x === Math.floor((SECTOR_W * 3) / 4)) t = T.RAIL;
      tiles[i] = t;
    }
  }
  // lisciatura leggera del rilievo (4-2-1): riduce i gradini di un solo tile
  // mantenendo la continuità tra settori vicini
  const src = height.slice();
  const rawH = (wy2: number, wx2: number) => {
    if (wy2 >= oy && wy2 < oy + SECTOR_H && wx2 >= ox && wx2 < ox + SECTOR_W) {
      return src[(wy2 - oy) * SECTOR_W + (wx2 - ox)];
    }
    return baseTileAt(seedNum, wx2, wy2, climate).height;
  };
  for (let y = 0; y < SECTOR_H; y++) {
    const wy = oy + y;
    for (let x = 0; x < SECTOR_W; x++) {
      const i = y * SECTOR_W + x;
      const t = tiles[i];
      if (t === T.WATER || t === T.RIVER || t === T.SAND) {
        if (t === T.WATER) height[i] = 0;
        continue;
      }
      const wx = ox + x;
      const s2 = rawH(wy - 1, wx) + rawH(wy + 1, wx) + rawH(wy, wx - 1) + rawH(wy, wx + 1);
      const d2 = rawH(wy - 1, wx - 1) + rawH(wy - 1, wx + 1) + rawH(wy + 1, wx - 1) + rawH(wy + 1, wx + 1);
      height[i] = Math.max(0, Math.min(1, (src[i] * 4 + s2 * 2 + d2) / 16));
    }
  }
  return { tiles, height };
}

/**
 * Terreno di una città-lotto di plotW x plotH settori (anche rettangolare):
 * cuce i settori vicini in un'unica mappa continua di tile.
 */
export function generateTerrainArea(seed: string, sx: number, sy: number, plotW = 1, plotH = 1): Terrain {
  const w = plotW * SECTOR_W;
  const h = plotH * SECTOR_H;
  if (plotW === 1 && plotH === 1) return generateTerrain(seed, sx, sy);
  const tiles = new Uint8Array(w * h);
  const height = new Float32Array(w * h);
  for (let dy = 0; dy < plotH; dy++) {
    for (let dx = 0; dx < plotW; dx++) {
      const part = generateTerrain(seed, sx + dx, sy + dy);
      for (let y = 0; y < SECTOR_H; y++) {
        const src = y * SECTOR_W;
        const dst = (dy * SECTOR_H + y) * w + dx * SECTOR_W;
        tiles.set(part.tiles.subarray(src, src + SECTOR_W), dst);
        height.set(part.height.subarray(src, src + SECTOR_W), dst);
      }
    }
  }
  return { tiles, height };
}

export interface TerrainPreview {
  tiles: Uint8Array;
  /** Elevazione grezza continua 0..1 (per l'ombreggiatura del rilievo) */
  height: Float32Array;
}

/**
 * Anteprima n×n del terreno di un settore con tipo di tile e quota grezza
 * (usata dalla vista regione per il rilievo e l'ombreggiatura).
 */
export function previewTerrainDetail(seed: string, sx: number, sy: number, n = 16): TerrainPreview {
  const seedNum = seedNumber(seed);
  const climate = climateOf(seed);
  const tiles = new Uint8Array(n * n);
  const height = new Float32Array(n * n);
  const ox = sx * SECTOR_W;
  const oy = sy * SECTOR_H;
  const step = SECTOR_W / n;
  for (let y = 0; y < n; y++) {
    const wy = oy + Math.floor((y + 0.5) * step);
    for (let x = 0; x < n; x++) {
      const wx = ox + Math.floor((x + 0.5) * step);
      const b = baseTileAt(seedNum, wx, wy, climate);
      const i = y * n + x;
      tiles[i] = b.tile;
      height[i] = b.raw;
    }
  }
  return { tiles, height };
}

/** Anteprima n×n del terreno di un settore (usata dalla vista regione). */
export function previewTerrain(seed: string, sx: number, sy: number, n = 16): Uint8Array {
  return previewTerrainDetail(seed, sx, sy, n).tiles;
}

/** Altezza "prospettica" per il rendering isometrico (rilievo). */
export function tileElevation(height: number, t: number): number {
  // acqua e spiaggia restano a livello del mare: niente canyon di sabbia
  if (t === T.WATER || t === T.RIVER || t === T.SAND) return 0;
  if (t === T.ROCK || t === T.SNOW) return 0.65 + height;
  if (t === T.FOREST) return 0.35 + height;
  return height * 0.6;
}

export function isWater(t: number): boolean {
  return t === T.WATER || t === T.RIVER;
}
