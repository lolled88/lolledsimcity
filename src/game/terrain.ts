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
const RIVER_WORLD_X = (REGION_SECTORS / 2 + 0.5) * SECTOR_W;
const RIVER_WORLD_Y = (REGION_SECTORS / 2 + 0.5) * SECTOR_H;

// ---------------------------------------------------------------------------
// Opzioni della regione (wizard di creazione in stile SimCity 3000): rilievo,
// acqua, fiume, alberi e neve si scelgono prima di generare il mondo. Le
// opzioni sono codificate nel seed (dopo un trattino), così ogni API e la
// generazione del terreno della città le leggono senza altre colonne nel DB.
// ---------------------------------------------------------------------------
export interface RegionOptions {
  /** 0 pianura → 1 catena di montagne */
  relief: number;
  /** 0 secco → 1 molti laghi e mari */
  water: number;
  /** 0 niente fiume → 1 fiume largo */
  river: number;
  /** 0 pochi alberi → 1 foreste fitte */
  trees: number;
  /** 0 quasi mai neve → 1 cime innevate */
  snow: number;
  /** 0 nessun mare → 1 costa con mare e isole a est/sud */
  sea: number;
}

export const DEFAULT_REGION_OPTIONS: RegionOptions = { relief: 0.5, water: 0.5, river: 0.5, trees: 0.5, snow: 0.5, sea: 0.15 };

export interface RegionPreset {
  id: string;
  name: string;
  hint: string;
  options: RegionOptions;
}

export const REGION_PRESETS: RegionPreset[] = [
  { id: 'plains', name: 'Plains', hint: 'Flat farmland, a few small lakes', options: { relief: 0.12, water: 0.22, river: 0.45, trees: 0.28, snow: 0.04, sea: 0.08 } },
  { id: 'hills', name: 'Rolling hills', hint: 'Gentle hills, woods and a coast', options: { relief: 0.45, water: 0.45, river: 0.5, trees: 0.5, snow: 0.22, sea: 0.24 } },
  { id: 'mountains', name: 'Mountain range', hint: 'High rocky peaks and snow', options: { relief: 0.95, water: 0.35, river: 0.55, trees: 0.42, snow: 0.88, sea: 0.12 } },
  { id: 'lakes', name: 'Lake district', hint: 'Large lakes, islands and beaches', options: { relief: 0.3, water: 0.92, river: 0.55, trees: 0.55, snow: 0.12, sea: 0.2 } },
  { id: 'valley', name: 'River valley', hint: 'Wide winding river, lush banks', options: { relief: 0.4, water: 0.45, river: 0.95, trees: 0.68, snow: 0.18, sea: 0.4 } },
  { id: 'forest', name: 'Deep forest', hint: 'Dense woods, few clearings', options: { relief: 0.35, water: 0.38, river: 0.4, trees: 0.95, snow: 0.08, sea: 0.14 } },
  { id: 'coast', name: 'Coast & islands', hint: 'Open sea, bays and islands', options: { relief: 0.28, water: 0.6, river: 0.5, trees: 0.45, snow: 0.06, sea: 0.85 } },
];

const OPTION_KEYS = ['relief', 'water', 'river', 'trees', 'snow', 'sea'] as const;

/** Seed con le opzioni del wizard: `<base16>-<6 cifre base36>` (5 nei seed precedenti). */
export function encodeRegionSeed(base: string, options?: Partial<RegionOptions> | null): string {
  if (!options) return base;
  const o = { ...DEFAULT_REGION_OPTIONS, ...options };
  const digits = OPTION_KEYS
    .map((k) => Math.round(Math.max(0, Math.min(1, o[k])) * 35).toString(36))
    .join('');
  return `${base}-${digits}`;
}

/** Separa il seed base dalle opzioni del wizard (null per i seed vecchi). */
export function parseRegionSeed(seed: string): { base: string; options: RegionOptions | null } {
  const dash = seed.indexOf('-');
  if (dash > 0) {
    const base = seed.slice(0, dash);
    const code = seed.slice(dash + 1);
    if (base.length >= 16 && (code.length === 5 || code.length === 6) && /^[0-9a-z]+$/.test(code)) {
      const v = [...code].map((ch) => Math.min(1, parseInt(ch, 36) / 35));
      return {
        base,
        options: { relief: v[0], water: v[1], river: v[2], trees: v[3], snow: v[4], sea: v[5] ?? 0 },
      };
    }
  }
  return { base: seed, options: null };
}

/** Opzioni del wizard lette dal seed, o null per le regioni senza opzioni. */
export function regionOptions(seed: string): RegionOptions | null {
  return parseRegionSeed(seed).options;
}

function seedNumber(seed: string) {
  // il seed base decide la forma del terreno: le opzioni del wizard la modulano
  const base = parseRegionSeed(seed).base;
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) >>> 0;
  return h;
}

/** Fiume regionale: una curva morbida su scala di regione (non un tremolio). */
function riverCenterX(seedNum: number, wy: number) {
  const phase = (seedNum % 6283) / 1000;
  return RIVER_WORLD_X +
    Math.sin(wy * 0.0016 + phase) * 320 +
    (fbm(wy / 900, 9.1, seedNum, 2) - 0.5) * 380;
}

function riverCenterY(seedNum: number, wx: number) {
  const phase = ((seedNum >> 3) % 6283) / 1000;
  return RIVER_WORLD_Y +
    Math.sin(wx * 0.0015 + phase) * 300 +
    (fbm(wx / 900, 7.3, seedNum + 5, 2) - 0.5) * 360;
}

/**
 * Clima della regione: le regioni nuove (seed a 64 bit, 16 caratteri) hanno
 * più o meno laghi, foreste, rocce, neve, fiumi larghi e rilievo più o meno
 * aspro, così ogni mondo creato è diverso. Con il wizard le quantità sono
 * quelle scelte dal giocatore; i vecchi seed (8 caratteri) mantengono il
 * terreno originale.
 */
interface Climate {
  waterShift: number;
  hillScale: number;
  forestShift: number;
  rockShift: number;
  snowShift: number;
  riverScale: number;
  /** 0 nessun mare → 1 mare profondo a est/sud */
  sea: number;
}

export function climateFromOptions(o: RegionOptions): Climate {
  return {
    // waterShift: waterLvl = 0.36 + shift (0 secco → 0.21, 1 laghi → 0.51)
    waterShift: (o.water - 0.5) * 0.3,
    // hillScale: pianura 0.5 → montagne 1.5
    hillScale: 0.5 + o.relief * 1.0,
    // forestShift: alberi 0 → soglia 0.78, alberi 1 → soglia 0.36
    forestShift: 0.2 - o.trees * 0.42,
    // rockShift: rilievo 1 → roccia già da 0.45, pianura → solo oltre 0.83
    rockShift: 0.18 - o.relief * 0.38,
    // snowShift: neve 1 → quasi tutte le cime, neve 0 → solo le più alte
    snowShift: 0.18 - o.snow * 0.42,
    // riverScale: 0 niente fiume, poi da 0.52 a 1.62
    riverScale: o.river <= 0.02 ? 0 : 0.5 + o.river * 1.1,
    sea: o.sea,
  };
}

function climateOf(seed: string): Climate | null {
  const { base, options } = parseRegionSeed(seed);
  if (options) return climateFromOptions(options);
  if (base.length < 16) return null;
  const rng = makeRng(`climate:${seed}`);
  return {
    waterShift: (rng() - 0.5) * 0.14,
    hillScale: 0.8 + rng() * 0.48,
    forestShift: (rng() - 0.5) * 0.18,
    rockShift: (rng() - 0.5) * 0.14,
    snowShift: (rng() - 0.5) * 0.18,
    riverScale: 0.75 + rng() * 0.6,
    sea: 0,
  };
}

// ---------------------------------------------------------------------------
// Autostrade e ferrovie regionali: poche curve, per lo più dritte con qualche
// ampia curva ad angolo (niente serpentine frequenti). Le basi sono i settori
// 16, 48 (autostrade) e 8, 56 (ferrovie) in una regione 64×64; la deviazione
// resta dentro il settore, così ogni settore toccato dalla rotta la prosegue
// identica.
// ---------------------------------------------------------------------------
const HW_BASES = [Math.max(1, REGION_SECTORS >> 2), Math.max(1, (REGION_SECTORS * 3) >> 2)];
const RAIL_BASES = [Math.max(1, REGION_SECTORS >> 3), Math.max(1, (REGION_SECTORS * 7) >> 3)];
const ROUTE_DEV = 120;
const RAIL_DEV = 108;

/** Onda triangolare morbida: tratti dritti con poche curve ad angolo. */
function routeBend(t: number) {
  const f = t - Math.floor(t);
  return 4 * Math.abs(f - 0.5) - 1; // -1..1, vertici ad angolo
}

function hwRowCenter(seedNum: number, base: number, wx: number) {
  const W = REGION_SECTORS * SECTOR_W;
  const phase = ((seedNum % 6283) / 1000) + base * 0.137;
  return (base + 0.5) * SECTOR_H +
    routeBend(wx / W + phase) * ROUTE_DEV * 0.62 +
    (fbm(wx / (W * 0.7), base * 3.1 + 2.5, seedNum + 141, 2) - 0.5) * ROUTE_DEV * 0.5;
}

function hwColCenter(seedNum: number, base: number, wy: number) {
  const H = REGION_SECTORS * SECTOR_H;
  const phase = ((seedNum >> 5) % 6283) / 1000 + base * 0.211;
  return (base + 0.5) * SECTOR_W +
    routeBend(wy / H + phase) * ROUTE_DEV * 0.62 +
    (fbm(wy / (H * 0.7), base * 4.3 + 5.5, seedNum + 151, 2) - 0.5) * ROUTE_DEV * 0.5;
}

function railRowCenter(seedNum: number, base: number, wx: number) {
  const W = REGION_SECTORS * SECTOR_W;
  const phase = ((seedNum >> 9) % 6283) / 1000 + base * 0.083;
  return (base + 0.5) * SECTOR_H +
    routeBend(wx / (W * 0.75) + phase) * RAIL_DEV * 0.56 +
    (fbm(wx / (W * 0.6), base * 2.9 + 1.1, seedNum + 161, 2) - 0.5) * RAIL_DEV * 0.48;
}

function railColCenter(seedNum: number, base: number, wy: number) {
  const H = REGION_SECTORS * SECTOR_H;
  const phase = ((seedNum >> 13) % 6283) / 1000 + base * 0.129;
  return (base + 0.5) * SECTOR_W +
    routeBend(wy / (H * 0.75) + phase) * RAIL_DEV * 0.56 +
    (fbm(wy / (H * 0.6), base * 3.7 + 3.7, seedNum + 171, 2) - 0.5) * RAIL_DEV * 0.48;
}

/**
 * Mare (opzione del wizard): a est e a sud della regione la terra scende sotto
 * il livello del mare con una costa frastagliata (baie, promontori e isole).
 */
function seaDrop(seedNum: number, wx: number, wy: number, sea: number): number {
  if (sea <= 0) return 0;
  const W = REGION_SECTORS * SECTOR_W;
  const H = REGION_SECTORS * SECTOR_H;
  const edge = Math.min(W - 1 - wx, H - 1 - wy);
  const depth = sea * 0.34 * Math.min(W, H);
  const jag = (fbm(wx / 300, wy / 300, seedNum + 71, 3) - 0.5) * 1500 +
    (valueNoise2D(wx / 90, wy / 90, seedNum + 73) - 0.5) * 500;
  const s = (depth + jag - edge) / (depth * 0.45 + 300);
  return s <= 0 ? 0 : Math.min(0.62, s * 0.66);
}

function baseTileAt(seedNum: number, wx: number, wy: number, climate: Climate | null = null): { tile: number; height: number; raw: number } {
  // rilievo "coarse" per grandi laghi e altopiani; dettaglio fine e colline
  const sea = seaDrop(seedNum, wx, wy, climate?.sea ?? 0);
  const coarse = fbm(wx / 160, wy / 160, seedNum, 4) - sea;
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

  const rv = climate?.riverScale ?? 1;
  if (rv > 0) {
    const dx = Math.abs(wx - riverCenterX(seedNum, wy));
    const dy = Math.abs(wy - riverCenterY(seedNum, wx));
    const rw = 1.6 * rv;
    const sw = 3.8 * rv;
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
export function regionRiverPaths(seed: string, samples = 512): { x: number; y: number }[][] {
  return regionRoutes(seed, samples).rivers;
}

export interface RegionRoutes {
  /** i due fiumi regionali (verticale e orizzontale) */
  rivers: { x: number; y: number }[][];
  /** le due autostrade orizzontali e due verticali, curve */
  highways: { x: number; y: number }[][];
  /** le due ferrovie orizzontali e due verticali, curve */
  rails: { x: number; y: number }[][];
}

/** Tracciati vettoriali (punti normalizzati 0..1) di fiumi, autostrade e ferrovie. */
export function regionRoutes(seed: string, samples = 512): RegionRoutes {
  const seedNum = seedNumber(seed);
  const W = REGION_SECTORS * SECTOR_W;
  const H = REGION_SECTORS * SECTOR_H;
  const rivers: { x: number; y: number }[][] = [];
  const vertical: { x: number; y: number }[] = [];
  const horizontal: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const wy = (i / samples) * H;
    vertical.push({ x: riverCenterX(seedNum, wy) / W, y: wy / H });
    const wx = (i / samples) * W;
    horizontal.push({ x: wx / W, y: riverCenterY(seedNum, wx) / H });
  }
  rivers.push(vertical, horizontal);

  const highways: { x: number; y: number }[][] = [];
  for (const base of HW_BASES) {
    const row: { x: number; y: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const wx = (i / samples) * W;
      row.push({ x: wx / W, y: hwRowCenter(seedNum, base, wx) / H });
    }
    highways.push(row);
    const col: { x: number; y: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const wy = (i / samples) * H;
      col.push({ x: hwColCenter(seedNum, base, wy) / W, y: wy / H });
    }
    highways.push(col);
  }

  const rails: { x: number; y: number }[][] = [];
  for (const base of RAIL_BASES) {
    const row: { x: number; y: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const wx = (i / samples) * W;
      row.push({ x: wx / W, y: railRowCenter(seedNum, base, wx) / H });
    }
    rails.push(row);
    const col: { x: number; y: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const wy = (i / samples) * H;
      col.push({ x: railColCenter(seedNum, base, wy) / W, y: wy / H });
    }
    rails.push(col);
  }
  return { rivers, highways, rails };
}

/**
 * Genera il terreno di un settore in modo deterministico da (seed, sx, sy).
 * Ogni settore è una continuazione naturale dell'altro (rumore continuo a
 * livello regionale, fiume che attraversa i confini, autostrade e ferrovie
 * curve che proseguono nei settori vicini), quindi la regione appare come un
 * unico grande mondo.
 */
export function generateTerrain(seed: string, sx: number, sy: number): Terrain {
  const seedNum = seedNumber(seed);
  const climate = climateOf(seed);
  const tiles = new Uint8Array(SECTOR_TILE);
  const height = new Float32Array(SECTOR_TILE);
  const ox = sx * SECTOR_W;
  const oy = sy * SECTOR_H;
  const hwRowBase = HW_BASES.includes(sy) ? sy : -1;
  const hwColBase = HW_BASES.includes(sx) ? sx : -1;
  const railRowBase = RAIL_BASES.includes(sy) ? sy : -1;
  const railColBase = RAIL_BASES.includes(sx) ? sx : -1;

  for (let y = 0; y < SECTOR_H; y++) {
    const wy = oy + y;
    for (let x = 0; x < SECTOR_W; x++) {
      const wx = ox + x;
      const i = y * SECTOR_W + x;
      const { tile, height: e } = baseTileAt(seedNum, wx, wy, climate);
      height[i] = e;
      let t = tile;
      // autostrade regionali: due curve orizzontali e due verticali
      if (hwRowBase >= 0 && Math.abs(wy - hwRowCenter(seedNum, hwRowBase, wx)) <= 1) t = T.HIGHWAY;
      if (hwColBase >= 0 && Math.abs(wx - hwColCenter(seedNum, hwColBase, wy)) <= 1) t = T.HIGHWAY;
      // ferrovie interregionali: due curve orizzontali e due verticali
      if (railRowBase >= 0 && Math.abs(wy - railRowCenter(seedNum, railRowBase, wx)) < 0.5) t = T.RAIL;
      if (railColBase >= 0 && Math.abs(wx - railColCenter(seedNum, railColBase, wy)) < 0.5) t = T.RAIL;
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
  /** Elevazione liscia continua 0..1 (per l'ombreggiatura del rilievo) */
  height: Float32Array;
}

/**
 * Anteprima del terreno per la mappa e il rilievo della regione: media 3×3
 * dentro la cella (antialiasing) così il rumore fine dei tile non diventa
 * un mosaico o una griglia di puntini, mantenendo la stessa distribuzione
 * di acqua, roccia, neve, foreste e fiumi del terreno vero.
 */
function previewSample(seedNum: number, wx: number, wy: number, climate: Climate | null, step: number): { tile: number; height: number } {
  const d = step * 0.32;
  let water = 0, river = 0, sand = 0, snow = 0, rock = 0, forest = 0;
  let sumH = 0, land = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const b = baseTileAt(seedNum, wx + ox * d, wy + oy * d, climate);
      if (b.tile === T.WATER) water++;
      else if (b.tile === T.RIVER) { river++; sumH += b.height; land++; }
      else {
        if (b.tile === T.SAND) sand++;
        else if (b.tile === T.SNOW) snow++;
        else if (b.tile === T.ROCK) rock++;
        else if (b.tile === T.FOREST) forest++;
        sumH += b.height;
        land++;
      }
    }
  }
  let tile: number;
  if (water >= 5) tile = T.WATER;
  else if (river >= 3) tile = T.RIVER;
  else if (sand >= 5) tile = T.SAND;
  else if (snow >= 5) tile = T.SNOW;
  else if (rock >= 5) tile = T.ROCK;
  else if (forest >= 5) tile = T.FOREST;
  else tile = T.GRASS;
  if (tile === T.WATER) return { tile, height: 0 };
  return { tile, height: land > 0 ? Math.max(0, Math.min(1, sumH / land)) : 0 };
}

/**
 * Anteprima n×n del terreno di un settore con tipo di tile e quota liscia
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
      const s = previewSample(seedNum, wx, wy, climate, step);
      const i = y * n + x;
      tiles[i] = s.tile;
      height[i] = s.height;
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
