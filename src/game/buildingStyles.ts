// ---------------------------------------------------------------------------
// Stili d'epoca degli edifici (piano catalogo edifici): ogni famiglia del
// catalogo (le 51 di base) ha dieci stili, uno per epoca (1850 → 2035), con
// nome, anno, materiale, copertura, volumetria e moltiplicatori dei numeri.
// Le chiavi nuove sono `<famiglia>_<stile>` (stile 1..10, codici 110..619); i
// 51 tipi di base restano lo stile 0, con codici e salvataggi invariati.
// Modulo puro: lo usano balance.ts, buildingTypes.ts, city.ts e sprites.ts.
// ---------------------------------------------------------------------------
import type { BaseBuildingKey, StyleIndex } from './types';

export const BASE_BUILDING_KEYS: readonly BaseBuildingKey[] = [
  'coal', 'gas', 'fusion', 'tower', 'water', 'pump', 'desalination', 'treatment', 'police', 'fire', 'hospital',
  'school', 'university', 'park', 'landfill', 'seaport', 'airport', 'rail', 'subway', 'arco', 'fusion_plant',
  'wind', 'solar', 'microwave', 'incinerator', 'stadium', 'cathedral', 'museum', 'theater', 'library', 'plaza',
  'tv_tower', 'nuclear', 'oil', 'recycling', 'wte', 'ferris', 'pyramid', 'busstop', 'subway_rail', 'onramp',
  'jail', 'college', 'small_park', 'large_park', 'fountain', 'park_pond', 'playground', 'marina', 'zoo', 'sports_park',
  'piazza_small', 'piazza_obelisk', 'piazza_fountain', 'piazza_market', 'plaza_belvedere', 'plaza_amphitheater', 'plaza_garden', 'plaza_orchard', 'plaza_skate', 'city_hall', 'courthouse', 'post_office', 'community_center', 'cinema', 'auditorium', 'clinic', 'research_center', 'academy', 'lighthouse', 'castle', 'clock_tower', 'carousel', 'monument', 'parking_garage', 'rail_freight', 'bus_terminal', 'heliport', 'monorail_station', 'geothermal', 'hydro', 'biogas', 'solar_tower',
];

export const STYLE_COUNT = 10;
/** Primo codice dei tipi nuovi in `City.types` (110..619); l'architetto parte da 1000. */
export const STYLE_CODE_BASE = 110;
/** Primo stile: 1..10. */
export const STYLE_IDS: readonly StyleIndex[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export type EraMaterial = 'brick' | 'stone' | 'concrete' | 'metal' | 'stucco';
export type EraRoof = 'gable' | 'hip' | 'flat' | 'green' | 'dome';

export interface EraStyle {
  id: StyleIndex;
  /** nome dell'epoca: prefisso dell'etichetta */
  name: string;
  /** sigla per la griglia della palette (l'anno dell'epoca) */
  short: string;
  material: EraMaterial;
  roof: EraRoof;
  /** facciata continua in vetro (glassWall) invece delle finestre */
  glass: boolean;
  /** pannelli solari e giardini pensili */
  eco: boolean;
  /** piani indicativi e moltiplicatore dell'altezza */
  floors: number;
  heightMul: number;
  costMul: number;
  capMul: number;
  pollMul: number;
  radiusMul: number;
  /** luce delle finestre accese di notte: 0 calda fioca, 1 calda, 2 fredda */
  night: 0 | 1 | 2;
  /** tinte per i colori della famiglia (base e accento) */
  tint: [number, number, number];
  tintMix: number;
  accentTint: [number, number, number];
  accentMix: number;
}

export const ERA_STYLES: readonly EraStyle[] = [
  { id: 1, name: 'Foundations', short: '1850', material: 'brick', roof: 'gable', glass: false, eco: false, floors: 2, heightMul: 0.72, costMul: 0.6, capMul: 0.6, pollMul: 1.3, radiusMul: 0.8, night: 0, tint: [128, 92, 70], tintMix: 0.3, accentTint: [96, 70, 52], accentMix: 0.3 },
  { id: 2, name: 'Industrial', short: '1900', material: 'brick', roof: 'gable', glass: false, eco: false, floors: 3, heightMul: 0.86, costMul: 0.75, capMul: 0.75, pollMul: 1.2, radiusMul: 0.85, night: 0, tint: [122, 88, 66], tintMix: 0.22, accentTint: [84, 62, 48], accentMix: 0.22 },
  { id: 3, name: 'Deco', short: '1925', material: 'stone', roof: 'hip', glass: false, eco: false, floors: 4, heightMul: 1, costMul: 0.9, capMul: 0.9, pollMul: 1.1, radiusMul: 0.9, night: 1, tint: [206, 196, 170], tintMix: 0.22, accentTint: [150, 122, 66], accentMix: 0.22 },
  { id: 4, name: 'Rationalist', short: '1950', material: 'concrete', roof: 'flat', glass: false, eco: false, floors: 5, heightMul: 1, costMul: 1.05, capMul: 1.1, pollMul: 1, radiusMul: 1, night: 1, tint: [176, 178, 176], tintMix: 0.22, accentTint: [96, 110, 124], accentMix: 0.22 },
  { id: 5, name: 'Brutalist', short: '1970', material: 'concrete', roof: 'flat', glass: false, eco: false, floors: 6, heightMul: 1.1, costMul: 1.25, capMul: 1.4, pollMul: 0.95, radiusMul: 1.05, night: 1, tint: [146, 142, 134], tintMix: 0.26, accentTint: [86, 82, 76], accentMix: 0.26 },
  { id: 6, name: 'Glass', short: '1990', material: 'concrete', roof: 'flat', glass: true, eco: false, floors: 8, heightMul: 1.25, costMul: 1.5, capMul: 1.8, pollMul: 0.85, radiusMul: 1.1, night: 2, tint: [120, 160, 190], tintMix: 0.2, accentTint: [60, 96, 128], accentMix: 0.2 },
  { id: 7, name: 'Technological', short: '2000', material: 'metal', roof: 'flat', glass: true, eco: false, floors: 10, heightMul: 1.4, costMul: 1.85, capMul: 2.3, pollMul: 0.7, radiusMul: 1.2, night: 2, tint: [150, 164, 178], tintMix: 0.22, accentTint: [70, 110, 150], accentMix: 0.22 },
  { id: 8, name: 'Ecological', short: '2010', material: 'stucco', roof: 'green', glass: false, eco: true, floors: 5, heightMul: 1, costMul: 2.3, capMul: 2.9, pollMul: 0.5, radiusMul: 1.25, night: 1, tint: [150, 170, 130], tintMix: 0.22, accentTint: [80, 120, 70], accentMix: 0.22 },
  { id: 9, name: 'Smart', short: '2020', material: 'metal', roof: 'flat', glass: true, eco: true, floors: 12, heightMul: 1.5, costMul: 2.85, capMul: 3.6, pollMul: 0.35, radiusMul: 1.3, night: 2, tint: [160, 178, 196], tintMix: 0.2, accentTint: [90, 140, 180], accentMix: 0.2 },
  { id: 10, name: 'Future', short: '2035', material: 'metal', roof: 'dome', glass: true, eco: true, floors: 14, heightMul: 1.62, costMul: 3.5, capMul: 4.5, pollMul: 0.25, radiusMul: 1.4, night: 2, tint: [170, 190, 210], tintMix: 0.22, accentTint: [110, 170, 200], accentMix: 0.22 },
];

const BASE_SET = new Set<string>(BASE_BUILDING_KEYS);

export function styleKey(base: BaseBuildingKey, style: StyleIndex): string {
  return `${base}_${style}`;
}

/** Scompone una chiave: `{ base, style }` (stile 0 per le 51 famiglie); null se non è un edificio. */
export function splitStyleKey(key: string): { base: BaseBuildingKey; style: 0 | StyleIndex } | null {
  if (BASE_SET.has(key)) return { base: key as BaseBuildingKey, style: 0 };
  const m = /^(.*)_(10|[1-9])$/.exec(key);
  if (m && BASE_SET.has(m[1])) return { base: m[1] as BaseBuildingKey, style: Number(m[2]) as StyleIndex };
  return null;
}

export function isStyleKey(key: string): boolean {
  const p = splitStyleKey(key);
  return !!p && p.style > 0;
}

/** Chiave della famiglia (stile 0): le altre chiavi restano com'erano. */
export function baseKeyOf(key: string): string {
  const p = splitStyleKey(key);
  return p ? p.base : key;
}

export function styleOf(key: string): 0 | StyleIndex {
  const p = splitStyleKey(key);
  return p ? p.style : 0;
}

export function eraOf(style: StyleIndex): EraStyle {
  return ERA_STYLES[style - 1];
}

/** Anno di invenzione dello stile: dodici anni dopo il tipo di base, per ogni stile. */
export function styleYear(baseYear: number | null | undefined, style: StyleIndex): number {
  const b = baseYear ?? 1900;
  return b + style * 12;
}

/** Codice in `City.types` dello stile: 110 + famiglia × 10 + (stile − 1). */
export function styleCode(base: BaseBuildingKey, style: StyleIndex): number {
  const idx = BASE_BUILDING_KEYS.indexOf(base);
  return STYLE_CODE_BASE + Math.max(0, idx) * STYLE_COUNT + (style - 1);
}

/** Numero di edifici del catalogo: 51 famiglie + 510 stili. */
export const CATALOG_SIZE = BASE_BUILDING_KEYS.length * (1 + STYLE_COUNT);

const hexOf = (h: string): [number, number, number] => {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Mescola due colori hex (#rrggbb): t = 0 è a, t = 1 è b. */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexOf(a), cb = hexOf(b);
  const k = Math.max(0, Math.min(1, t));
  const out = ca.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (cb[i] - v) * k))));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
