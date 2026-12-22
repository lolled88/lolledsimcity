// ---------------------------------------------------------------------------
// Bilanciamento (WP-00): un solo posto per i numeri del gioco.
// Le schede in docs/spec/ spiegano ogni numero (regole del manuale, scelte
// nostre, casi limite e test). Nessun dato del gioco originale.
// ---------------------------------------------------------------------------
import type { BuildingKey, StyleIndex, ZoneType } from './types';
import { BASE_BUILDING_KEYS, STYLE_IDS, eraOf, splitStyleKey, styleKey, styleYear } from './buildingStyles';

export type BuildingBalanceKey = Exclude<BuildingKey, ZoneType>;

// --- difficoltà (pp. 28-30, 68-71) -----------------------------------------

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

export interface DifficultyInfo {
  label: string;
  /** fondi iniziali del tesoro */
  funds: number;
  /** moltiplicatore della domanda R/C/I */
  demandMul: number;
  /** punti di approvazione in più o in meno (0..100) */
  approvalBias: number;
  /** frequenza di eventi e disastri casuali (1 = normale) */
  eventRate: number;
}

export const DIFFICULTY_INFO: Record<Difficulty, DifficultyInfo> = {
  easy: { label: 'Easy', funds: 50000, demandMul: 1.15, approvalBias: 6, eventRate: 0.7 },
  normal: { label: 'Normal', funds: 30000, demandMul: 1, approvalBias: 0, eventRate: 1 },
  hard: { label: 'Hard', funds: 20000, demandMul: 0.85, approvalBias: -6, eventRate: 1.3 },
};

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === 'string' && (DIFFICULTY_ORDER as string[]).includes(v);
}

/** Difficoltà da indice 0..2 o dal nome; altrimenti il valore di riserva. */
export function difficultyOf(v: unknown, fallback: Difficulty = 'normal'): Difficulty {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < DIFFICULTY_ORDER.length) return DIFFICULTY_ORDER[v];
  if (isDifficulty(v)) return v;
  return fallback;
}

// --- grafica (Graphics preference, pp. 35-36, 68-71) ------------------------

export type GraphicsLook = 'classic' | 'lush' | 'golden' | 'desert' | 'frost' | 'ember';
export const LOOK_ORDER: GraphicsLook[] = ['classic', 'lush', 'golden', 'desert', 'frost', 'ember'];

export interface LookInfo {
  label: string;
  desc: string;
  /** RGB aggiunto ai colori stagionali di prato e alberi (-60..60) */
  tint: [number, number, number];
}

export const LOOKS: Record<GraphicsLook, LookInfo> = {
  classic: { label: 'Classic', desc: 'The original temperate palette: soft greens and clear skies.', tint: [0, 0, 0] },
  lush: { label: 'Lush', desc: 'Deeper greens and cooler air, as after a long spring.', tint: [-8, 12, -8] },
  golden: { label: 'Golden', desc: 'Warm afternoon light over grass and trees.', tint: [16, 8, -12] },
  desert: { label: 'Desert', desc: 'Dry sand tones and a pale, hot sky.', tint: [26, 4, -24] },
  frost: { label: 'Frost', desc: 'Cold blue-white light on the land.', tint: [-10, 0, 16] },
  ember: { label: 'Ember', desc: 'Red sunset tones over the whole map.', tint: [24, -10, -14] },
};

export function isLook(v: unknown): v is GraphicsLook {
  return typeof v === 'string' && (LOOK_ORDER as string[]).includes(v);
}

/** Grafica da indice 0..5 o dal nome; altrimenti il valore di riserva. */
export function lookOf(v: unknown, fallback: GraphicsLook = 'classic'): GraphicsLook {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < LOOK_ORDER.length) return LOOK_ORDER[v];
  if (isLook(v)) return v;
  return fallback;
}

// --- invenzioni (pp. 50-53, 114-120, 185-193) -------------------------------

export type InventionKey =
  | 'coal' | 'oil' | 'subway' | 'airport' | 'incinerator' | 'gas' | 'desalination' | 'nuclear'
  | 'recycling' | 'wind' | 'solar' | 'waste_to_energy' | 'microwave' | 'fusion' | 'treatment';

/** Anno in cui l'edificio diventa disponibile (prima non si costruisce). */
export const INVENTIONS: Record<InventionKey, number> = {
  coal: 1900,
  oil: 1900,
  subway: 1912,
  airport: 1915,
  incinerator: 1920,
  treatment: 1935,
  gas: 1955,
  desalination: 1960,
  nuclear: 1965,
  recycling: 1970,
  wind: 1980,
  solar: 1990,
  waste_to_energy: 2000,
  microwave: 2020,
  fusion: 2050,
};

/** Anno di invenzione di un edificio (null se è sempre disponibile). */
export function inventionYear(key: string): number | null {
  // gli stili d'epoca arrivano dodici anni dopo la famiglia, uno stile alla volta
  const sp = splitStyleKey(key);
  if (sp && sp.style > 0) return styleYear(inventionYear(sp.base), sp.style as StyleIndex);
  // il termovalorizzatore usa il nome breve dell'edificio, l'invenzione è quella del 2000
  if (key === 'wte') return INVENTIONS.waste_to_energy;
  return Object.prototype.hasOwnProperty.call(INVENTIONS, key) ? INVENTIONS[key as InventionKey] : null;
}

/** Invenzioni già disponibili in un dato anno (per il wizard e le opzioni). */
export function inventedBy(year: number): InventionKey[] {
  return (Object.keys(INVENTIONS) as InventionKey[]).filter((k) => INVENTIONS[k] <= year);
}

/** Prossima invenzione dopo un dato anno (null se sono già tutte disponibili). */
export function nextInvention(year: number): { key: InventionKey; year: number } | null {
  let best: { key: InventionKey; year: number } | null = null;
  for (const k of Object.keys(INVENTIONS) as InventionKey[]) {
    const y = INVENTIONS[k];
    if (y <= year) continue;
    if (!best || y < best.year) best = { key: k, year: y };
  }
  return best;
}

// --- opzioni della città (pp. 28-30, 68-71) ----------------------------------

export const MAYOR_MIN = 1;
export const MAYOR_MAX = 49;
/** Anno iniziale: 1800 (città storica) … 3000 (Metropolis 3000, tutte le invenzioni). */
export const YEAR_MIN = 1800;
export const YEAR_MAX = 3000;

export interface CityOptions {
  /** nome del sindaco, 1-49 caratteri */
  mayor: string;
  difficulty: Difficulty;
  startYear: number;
  /** disastri casuali attivi (quelli avviati da uno scenario restano) */
  disasters: boolean;
  /** il consulente finanziario tiene i budget e apre il bilancio solo se i fondi sono negativi */
  autoBudget: boolean;
  look: GraphicsLook;
}

export const DEFAULT_CITY_OPTIONS: CityOptions = {
  mayor: 'Mayor',
  difficulty: 'normal',
  startYear: 3000,
  disasters: true,
  autoBudget: true,
  look: 'classic',
};

/** Opzioni lette da un salvataggio o da un corpo JSON: valori non validi → riserva. */
export function cleanCityOptions(raw: unknown, base: CityOptions = DEFAULT_CITY_OPTIONS): CityOptions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...base };
  const r = raw as Record<string, unknown>;
  const out: CityOptions = { ...base };
  if (typeof r.mayor === 'string') {
    const m = r.mayor.trim().slice(0, MAYOR_MAX);
    if (m.length >= MAYOR_MIN) out.mayor = m;
  }
  out.difficulty = difficultyOf(r.difficulty, base.difficulty);
  if (typeof r.startYear === 'number' && Number.isFinite(r.startYear)) {
    out.startYear = Math.max(YEAR_MIN, Math.min(YEAR_MAX, Math.round(r.startYear)));
  }
  if (typeof r.disasters === 'boolean') out.disasters = r.disasters;
  if (typeof r.autoBudget === 'boolean') out.autoBudget = r.autoBudget;
  out.look = lookOf(r.look, base.look);
  return out;
}

/** Opzioni della nuova città validate per l'API: valori fuori regola → errore 400. */
export function parseCityOptions(raw: unknown): { ok: true; options: CityOptions } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Invalid city options.' };
  const r = raw as Record<string, unknown>;
  const out: CityOptions = { ...DEFAULT_CITY_OPTIONS };
  if (r.mayor !== undefined) {
    const m = typeof r.mayor === 'string' ? r.mayor.trim() : '';
    if (m.length < MAYOR_MIN || m.length > MAYOR_MAX) {
      return { ok: false, error: `Mayor name must be ${MAYOR_MIN}-${MAYOR_MAX} characters.` };
    }
    out.mayor = m;
  }
  if (r.difficulty !== undefined) {
    const okNum = typeof r.difficulty === 'number' && Number.isInteger(r.difficulty) &&
      r.difficulty >= 0 && r.difficulty < DIFFICULTY_ORDER.length;
    if (!okNum && !isDifficulty(r.difficulty)) {
      return { ok: false, error: 'Invalid difficulty: use easy, normal or hard.' };
    }
    out.difficulty = difficultyOf(r.difficulty);
  }
  if (r.startYear !== undefined) {
    if (typeof r.startYear !== 'number' || !Number.isInteger(r.startYear) ||
        r.startYear < YEAR_MIN || r.startYear > YEAR_MAX) {
      return { ok: false, error: `Start year must be ${YEAR_MIN}-${YEAR_MAX}.` };
    }
    out.startYear = r.startYear;
  }
  if (r.disasters !== undefined) {
    if (typeof r.disasters !== 'boolean') return { ok: false, error: 'Disasters must be true or false.' };
    out.disasters = r.disasters;
  }
  if (r.autoBudget !== undefined) {
    if (typeof r.autoBudget !== 'boolean') return { ok: false, error: 'Auto budget must be true or false.' };
    out.autoBudget = r.autoBudget;
  }
  if (r.look !== undefined) {
    const okNum = typeof r.look === 'number' && Number.isInteger(r.look) && r.look >= 0 && r.look < LOOK_ORDER.length;
    if (!okNum && !isLook(r.look)) {
      return { ok: false, error: `Invalid graphics look: use 0-${LOOK_ORDER.length - 1} or a look name.` };
    }
    out.look = lookOf(r.look);
  }
  return { ok: true, options: out };
}

// --- edifici: costi, uscite, produzione, inquinamento, raggi, capacità ------

export interface StructureBalance {
  cost: number;
  upkeep: number;
  /** positivo = produce energia, negativo = consuma */
  power: number;
  /** positivo = produce acqua, negativo = consuma */
  water: number;
  pollution: number;
  /** raggio di copertura in tile */
  radius: number;
  jobs?: number;
  /** capacità di servizio mostrata nella scheda (posti letto, alunni, …) */
  capacity?: number;
  /** anno di invenzione (prima non si costruisce) */
  year?: number;
  /** anni di vita di una centrale prima che la produzione cali al 25% */
  life?: number;
}
export interface RoadBalance {
  cost: number;
  /** costo per tile di ponte e galleria */
  bridge: number;
  tunnel: number;
  /** capacità di traffico per tile */
  capacity: number;
  /** manutenzione mensile per tile (usata dal budget trasporti, WP-03) */
  upkeep: number;
  /** anni prima che la strada si consumi (WP-03) */
  wearYears: number;
}

/** Centrali elettriche (pp. 50-53, 114-120): anno, costi, uscita, inquinamento, usura. */
export type PlantKey = 'coal' | 'oil' | 'gas' | 'nuclear' | 'wind' | 'solar' | 'microwave' | 'fusion' | 'fusion_plant' | 'tower';
export interface PlantBalance extends StructureBalance {
  /** anni di vita prima che la produzione cali al 25% */
  life: number;
}
const PLANTS: Record<PlantKey, PlantBalance> = {
  coal: { cost: 4000, upkeep: 120, power: 1200, water: 0, pollution: 0.75, radius: 96, year: INVENTIONS.coal, life: 45 },
  oil: { cost: 6500, upkeep: 210, power: 900, water: 0, pollution: 0.5, radius: 96, year: INVENTIONS.oil, life: 45 },
  gas: { cost: 9000, upkeep: 260, power: 800, water: 0, pollution: 0.3, radius: 96, year: INVENTIONS.gas, life: 45 },
  nuclear: { cost: 20000, upkeep: 500, power: 2500, water: 0, pollution: 0.18, radius: 96, year: INVENTIONS.nuclear, life: 50 },
  wind: { cost: 4500, upkeep: 45, power: 450, water: 0, pollution: 0, radius: 60, year: INVENTIONS.wind, life: 40 },
  solar: { cost: 11000, upkeep: 70, power: 700, water: 0, pollution: 0, radius: 80, year: INVENTIONS.solar, life: 40 },
  microwave: { cost: 30000, upkeep: 600, power: 3500, water: 0, pollution: 0.05, radius: 96, year: INVENTIONS.microwave, life: 50 },
  fusion: { cost: 45000, upkeep: 900, power: 5000, water: 0, pollution: 0, radius: 96, year: INVENTIONS.fusion, life: 80 },
  fusion_plant: { cost: 60000, upkeep: 0, power: 8000, water: 0, pollution: 0, radius: 120, life: 200 },
  tower: { cost: 120, upkeep: 2, power: 0, water: 0, pollution: 0, radius: 42, life: 45 },
};

/** Servizi civici e monumenti (pp. 53-56, 106-113): raggio, capacità, costo, manutenzione. */
const SERVICES = {
  police: { cost: 800, upkeep: 55, power: -12, water: -10, pollution: 0, radius: 34, capacity: 400 },
  fire: { cost: 800, upkeep: 55, power: -12, water: -10, pollution: 0, radius: 34, capacity: 400 },
  hospital: { cost: 3500, upkeep: 160, power: -45, water: -35, pollution: 0, radius: 46, capacity: 900 },
  school: { cost: 1800, upkeep: 90, power: -20, water: -15, pollution: 0, radius: 38, capacity: 700 },
  university: { cost: 12000, upkeep: 300, power: -70, water: -50, pollution: 0, radius: 64, capacity: 2000 },
  park: { cost: 400, upkeep: 12, power: 0, water: 0, pollution: 0, radius: 18 },
  plaza: { cost: 700, upkeep: 16, power: 0, water: 0, pollution: 0, radius: 22 },
  library: { cost: 2400, upkeep: 85, power: -10, water: -6, pollution: 0, radius: 38, jobs: 30 },
  museum: { cost: 0, upkeep: 160, power: -18, water: -12, pollution: 0, radius: 48, jobs: 90 },
  theater: { cost: 5200, upkeep: 130, power: -12, water: -8, pollution: 0, radius: 44, jobs: 60 },
  stadium: { cost: 16000, upkeep: 320, power: -30, water: -25, pollution: 0.1, radius: 80, jobs: 250 },
  cathedral: { cost: 0, upkeep: 110, power: -10, water: -8, pollution: 0, radius: 60 },
  tv_tower: { cost: 0, upkeep: 180, power: -25, water: -10, pollution: 0, radius: 70, jobs: 70 },
  arco: { cost: 0, upkeep: 0, power: -30, water: -20, pollution: 0, radius: 40 },
  ferris: { cost: 0, upkeep: 140, power: -18, water: -8, pollution: 0, radius: 45, jobs: 35 },
  pyramid: { cost: 0, upkeep: 120, power: -12, water: -6, pollution: 0, radius: 40, jobs: 25 },
  // servizi civici e HEA (WP-05): carcere, college, parchi, fontana, stagno, parco giochi, marina, zoo, parco sportivo
  jail: { cost: 4000, upkeep: 110, power: -20, water: -15, pollution: 0, radius: 44, capacity: 500, jobs: 40 },
  college: { cost: 6000, upkeep: 140, power: -25, water: -18, pollution: 0, radius: 44, capacity: 900, jobs: 80 },
  small_park: { cost: 150, upkeep: 6, power: 0, water: 0, pollution: 0, radius: 12 },
  large_park: { cost: 800, upkeep: 22, power: 0, water: -6, pollution: 0, radius: 26 },
  fountain: { cost: 500, upkeep: 10, power: -4, water: -8, pollution: 0, radius: 16 },
  park_pond: { cost: 300, upkeep: 6, power: 0, water: 0, pollution: 0, radius: 14 },
  playground: { cost: 400, upkeep: 8, power: 0, water: 0, pollution: 0, radius: 16 },
  marina: { cost: 5000, upkeep: 120, power: -10, water: -8, pollution: 0.1, radius: 36, capacity: 200, jobs: 60 },
  zoo: { cost: 9000, upkeep: 240, power: -25, water: -25, pollution: 0.05, radius: 56, capacity: 1200, jobs: 160 },
  sports_park: { cost: 3500, upkeep: 90, power: -12, water: -10, pollution: 0, radius: 40, capacity: 600, jobs: 50 },
} satisfies Record<string, StructureBalance>;

/** Acqua e rifiuti (pp. 50-53, 114-120): tubi a 7 tile, pompe, trattamento, dissalazione, discarica, inceneritore, riciclaggio, termovalorizzatore. */
const UTILITIES = {
  water: { cost: 250, upkeep: 8, power: 0, water: 500, pollution: 0, radius: 40 },
  pump: { cost: 1600, upkeep: 60, power: -25, water: 2200, pollution: 0, radius: 54 },
  treatment: { cost: 3000, upkeep: 110, power: -25, water: 0, pollution: 0, radius: 50, year: INVENTIONS.treatment },
  desalination: { cost: 12000, upkeep: 220, power: -60, water: 2500, pollution: 0, radius: 50, year: INVENTIONS.desalination },
  landfill: { cost: 1500, upkeep: 80, power: 0, water: 0, pollution: 0.9, radius: 6 },
  incinerator: { cost: 9000, upkeep: 190, power: 320, water: 0, pollution: 0.35, radius: 60, year: INVENTIONS.incinerator, life: 45 },
  recycling: { cost: 2500, upkeep: 95, power: -8, water: -6, pollution: 0, radius: 40, jobs: 40, year: INVENTIONS.recycling },
  wte: { cost: 16000, upkeep: 260, power: 600, water: 0, pollution: 0.25, radius: 60, jobs: 80, year: INVENTIONS.waste_to_energy, life: 45 },
} satisfies Record<string, StructureBalance>;

/** Trasporti (pp. 48-50, 93-96): stazione, metropolitana, porto e aeroporto. */
const TRANSPORT_BUILDINGS = {
  seaport: { cost: 6000, upkeep: 180, power: -20, water: 0, pollution: 0.25, radius: 6, jobs: 300 },
  airport: { cost: 15000, upkeep: 450, power: -40, water: 0, pollution: 0.5, radius: 6, jobs: 500, year: INVENTIONS.airport },
  rail: { cost: 2200, upkeep: 70, power: -5, water: 0, pollution: 0, radius: 30, jobs: 120 },
  subway: { cost: 3000, upkeep: 90, power: -10, water: 0, pollution: 0, radius: 44, jobs: 80, year: INVENTIONS.subway },
  busstop: { cost: 150, upkeep: 12, power: 0, water: 0, pollution: 0, radius: 10, capacity: 150 },
  subway_rail: { cost: 900, upkeep: 30, power: -4, water: 0, pollution: 0, radius: 0, jobs: 10 },
  onramp: { cost: 300, upkeep: 20, power: 0, water: 0, pollution: 0, radius: 0 },
} satisfies Record<string, StructureBalance>;

/** Strade, viali, superstrade e binari: costo, ponte, galleria, capacità, manutenzione. */
const ROADS = {
  street: { cost: 6, bridge: 15, tunnel: 18, capacity: 5, upkeep: 0.2, wearYears: 30 },
  road: { cost: 10, bridge: 25, tunnel: 30, capacity: 10, upkeep: 0.4, wearYears: 25 },
  avenue: { cost: 25, bridge: 45, tunnel: 75, capacity: 30, upkeep: 1.2, wearYears: 20 },
  highway: { cost: 40, bridge: 70, tunnel: 120, capacity: 60, upkeep: 2.5, wearYears: 15 },
  railtrack: { cost: 15, bridge: 22, tunnel: 45, capacity: 12, upkeep: 0.8, wearYears: 20 },
} satisfies Record<string, RoadBalance>;

const EXTRA_BALANCE = {
  piazza_small: { cost: 120, upkeep: 4, power: 0, water: 0, pollution: 0, radius: 4, year: 1850 },
  piazza_obelisk: { cost: 480, upkeep: 14, power: 0, water: 0, pollution: 0, radius: 6, year: 1850 },
  piazza_fountain: { cost: 1400, upkeep: 34, power: -4, water: -6, pollution: 0, radius: 8, year: 1850 },
  piazza_market: { cost: 620, upkeep: 22, power: -2, water: -4, pollution: 0, radius: 6, jobs: 14, year: 1850 },
  plaza_belvedere: { cost: 560, upkeep: 16, power: 0, water: 0, pollution: 0, radius: 6, year: 1850 },
  plaza_amphitheater: { cost: 1900, upkeep: 46, power: -4, water: -4, pollution: 0, radius: 8, jobs: 12, year: 1850 },
  plaza_garden: { cost: 1200, upkeep: 32, power: 0, water: -6, pollution: 0, radius: 8, year: 1850 },
  plaza_orchard: { cost: 420, upkeep: 14, power: 0, water: -4, pollution: 0, radius: 5, jobs: 6, year: 1850 },
  plaza_skate: { cost: 380, upkeep: 12, power: 0, water: 0, pollution: 0, radius: 5, year: 1850 },
  city_hall: { cost: 3200, upkeep: 110, power: -10, water: -8, pollution: 0, radius: 16, jobs: 60, year: 1850 },
  courthouse: { cost: 2800, upkeep: 95, power: -8, water: -6, pollution: 0, radius: 14, jobs: 40, year: 1850 },
  post_office: { cost: 1200, upkeep: 50, power: -6, water: -4, pollution: 0, radius: 12, jobs: 30, year: 1850 },
  community_center: { cost: 1600, upkeep: 60, power: -6, water: -6, pollution: 0, radius: 12, jobs: 25, year: 1850 },
  cinema: { cost: 2200, upkeep: 80, power: -10, water: -6, pollution: 0.05, radius: 12, jobs: 30, year: 1850 },
  auditorium: { cost: 3600, upkeep: 120, power: -12, water: -8, pollution: 0, radius: 14, jobs: 45, year: 1850 },
  clinic: { cost: 1800, upkeep: 70, power: -8, water: -8, pollution: 0, radius: 10, jobs: 35, year: 1850 },
  research_center: { cost: 5200, upkeep: 170, power: -14, water: -10, pollution: 0.05, radius: 12, jobs: 90, year: 1850 },
  academy: { cost: 3400, upkeep: 110, power: -8, water: -6, pollution: 0, radius: 12, jobs: 50, year: 1850 },
  lighthouse: { cost: 2400, upkeep: 60, power: -2, water: 0, pollution: 0, radius: 8, jobs: 4, year: 1850 },
  castle: { cost: 9000, upkeep: 240, power: -8, water: 0, pollution: 0, radius: 12, jobs: 20, year: 1850 },
  clock_tower: { cost: 4200, upkeep: 130, power: -6, water: 0, pollution: 0, radius: 10, jobs: 10, year: 1850 },
  carousel: { cost: 1800, upkeep: 70, power: -4, water: 0, pollution: 0, radius: 6, jobs: 8, year: 1850 },
  monument: { cost: 3000, upkeep: 90, power: 0, water: 0, pollution: 0, radius: 8, year: 1850 },
  parking_garage: { cost: 1400, upkeep: 50, power: -4, water: 0, pollution: 0, radius: 10, jobs: 8, year: 1850 },
  rail_freight: { cost: 2600, upkeep: 80, power: -8, water: 0, pollution: 0.15, radius: 6, jobs: 130, year: 1850 },
  bus_terminal: { cost: 1500, upkeep: 55, power: -6, water: -4, pollution: 0, radius: 12, jobs: 40, year: 1850 },
  heliport: { cost: 4200, upkeep: 130, power: -8, water: 0, pollution: 0.1, radius: 8, jobs: 25, year: 1850 },
  monorail_station: { cost: 3400, upkeep: 100, power: -10, water: 0, pollution: 0, radius: 14, jobs: 60, year: 1850 },
  geothermal: { cost: 7000, upkeep: 180, power: 900, water: -20, pollution: 0.3, radius: 60, jobs: 30, year: 1970 },
  hydro: { cost: 9000, upkeep: 220, power: 1400, water: 0, pollution: 0.05, radius: 70, jobs: 20, year: 1970 },
  biogas: { cost: 6200, upkeep: 200, power: 420, water: 0, pollution: 0.2, radius: 55, jobs: 40, life: 45, year: 1970 },
  solar_tower: { cost: 8200, upkeep: 200, power: 700, water: -15, pollution: 0, radius: 60, jobs: 15, year: 1970 },
} satisfies Record<string, StructureBalance>;

const BASE_BALANCE: Record<string, StructureBalance> = {
  ...PLANTS, ...SERVICES, ...UTILITIES, ...TRANSPORT_BUILDINGS, ...EXTRA_BALANCE,
};

/**
 * Tutte le strutture non-zona: le 51 famiglie più i dieci stili d'epoca di
 * ognuna (piano catalogo edifici). I numeri degli stili scalano quelli della
 * famiglia con i moltiplicatori di `ERA_STYLES`; l'anno è quello della
 * famiglia più dodici anni per stile. Il catalogo di buildingTypes legge i
 * numeri qui.
 */
const BUILDINGS_BALANCE = (() => {
  const out: Record<string, StructureBalance> = { ...BASE_BALANCE };
  for (const base of BASE_BUILDING_KEYS) {
    const b = BASE_BALANCE[base];
    if (!b) continue;
    for (const st of STYLE_IDS) {
      const e = eraOf(st);
      const cap = (v: number | undefined) => (v === undefined ? undefined : Math.max(1, Math.round(v * e.capMul)));
      const jobs = cap(b.jobs);
      const capacity = cap(b.capacity);
      out[styleKey(base, st)] = {
        cost: Math.max(10, Math.round(b.cost * e.costMul)),
        upkeep: Math.max(1, Math.round(b.upkeep * e.costMul)),
        power: b.power === 0 ? 0 : Math.round(b.power * e.capMul),
        water: b.water === 0 ? 0 : Math.round(b.water * e.capMul),
        pollution: Math.min(1, Math.round(b.pollution * e.pollMul * 100) / 100),
        radius: b.radius === 0 ? 0 : Math.max(2, Math.round(b.radius * e.radiusMul)),
        ...(jobs !== undefined ? { jobs } : {}),
        ...(capacity !== undefined ? { capacity } : {}),
        year: styleYear(b.year ?? inventionYear(base), st),
        ...(b.life !== undefined ? { life: b.life } : {}),
      };
    }
  }
  return out as Record<BuildingBalanceKey, StructureBalance>;
})();

/** Giorni di un anno di gioco: 12 mesi di 4 giorni (come DAYS_PER_MONTH). */
export const GAME_DAYS_PER_YEAR = 48;

/**
 * Importo annuo di un'ordinanza nell'anno di gioco: giornaliero × percentuale
 * × 48 giorni (12 mesi × 4 giorni). Il Budget mostra così il costo e l'incasso
 * dell'anno di gioco, non di 365 giorni.
 */
export function ordinanceYearly(daily: number, pct: number): number {
  return Math.round(daily * (pct / 100) * GAME_DAYS_PER_YEAR);
}

/**
 * Ordinanze (pp. 359-362, knob 13..31): costo e incasso giornalieri al 100%.
 * Nel Budget si mostra il costo annuo nell'anno di gioco (× 48 × percentuale
 * del regolamento, `ordinanceYearly`).
 */
const ORDINANCES: Record<number, { cost: number; income: number }> = {
  13: { cost: 15, income: 0 },  // Pollution Regulation
  14: { cost: 20, income: 0 },  // Land Elasticity
  15: { cost: 18, income: 0 },  // Building Code
  16: { cost: 22, income: 0 },  // Fire Prevention
  17: { cost: 12, income: 0 },  // Parks Regulation
  18: { cost: 28, income: 0 },  // Waste Management
  19: { cost: 35, income: 15 }, // Tourism Advertising
  20: { cost: 15, income: 0 },  // Traffic Regulation
  21: { cost: 25, income: 0 },  // University Budget
  22: { cost: 12, income: 0 },  // Energy Regulation
  23: { cost: 18, income: 0 },  // Environmental Awareness
  24: { cost: 22, income: 0 },  // Factory Limits
  25: { cost: 15, income: 12 }, // Telecom Laws
  26: { cost: 20, income: 0 },  // Development Costs
  27: { cost: 10, income: 0 },  // Tax Evasion
  28: { cost: 25, income: 0 },  // Green Initiatives
  29: { cost: 18, income: 0 },  // Port Regulation
  30: { cost: 15, income: 0 },  // Aviation Regulation
  31: { cost: 12, income: 0 },  // Growth Code
};

export const BALANCE = {
  buildings: BUILDINGS_BALANCE,
  plants: PLANTS,
  services: SERVICES,
  utilities: UTILITIES,
  transport: TRANSPORT_BUILDINGS,
  roads: ROADS,
  /** binario della metropolitana (layer sotterraneo `subway`): costo e manutenzione per tile */
  subway: { cost: 20, upkeep: 0.6 },
  /** zone (pp. 45-49): costo per tile e capacità (abitanti o posti di lavoro) per livello */
  zones: {
    cost: 10,
    capacity: {
      r: [0, 18, 42, 110, 240],
      c: [0, 12, 34, 95, 210],
      i: [0, 26, 85, 210],
    },
    /** zone speciali (WP-05): misura minima, costo e manutenzione per tile */
    special: {
      landfill: { label: 'Landfill zone', cost: 25, upkeep: 2, minW: 2, minH: 2 },
      airport: { label: 'Airport zone', cost: 200, upkeep: 12, minW: 5, minH: 3 },
      seaport: { label: 'Seaport zone', cost: 140, upkeep: 10, minW: 6, minH: 2 },
    },
  },
  difficulty: DIFFICULTY_INFO,
  /** soglie di domanda RCI, valore del terreno, aura, copertura e approvazione */
  thresholds: {
    rci: {
      /** quota della popolazione che lavora (e che cerca lavoro) */
      laborShare: 0.6,
      /** domanda di base per R, C e I */
      base: { r: 0.42, c: 0.34, i: 0.34 },
      /** peso delle tasse sulla domanda */
      tax: { r: 0.6, c: 0.5, i: 0.5 },
      /** peso dei sussidi (knob 10, 11, 12) */
      subsidy: { r: 0.25, c: 0.25, i: 0.35 },
      /** turismo dell'aeroporto e merci del porto: per edificio e tetto massimo */
      tourism: 0.05, tourismMax: 0.25,
      freight: 0.06, freightMax: 0.25,
      /** domanda industriale portata dalle città vicine */
      extIndustry: 0.004,
      /** lavoro esterno: minimo e moltiplicatore del divisore */
      laborMin: { r: 80, c: 6000 },
      laborMul: 0.6,
      /** quota della popolazione per l'indicatore RCI mostrato in barra */
      gaugeLaborMin: 60, gaugeLaborMul: 0.8,
      /** limiti della domanda (R e C, I) e crescita giornaliera delle zone */
      min: { r: -0.4, c: -0.4, i: -0.3 },
      max: 1,
      growthPerDay: { min: 1, max: 28, scale: 16 },
      /** sotto questa domanda la zona non cresce */
      growAbove: 0.05,
      /** valore del quartiere minimo per la densità media e alta (WP-05), da `fromLevel` in su: il primo edificio cresce con la domanda */
      density: { medium: 0.4, high: 0.5, fromLevel: 1 },
    },
    /**
     * Ordinanze (knob 13..31, WP-11): effetto al 100% di ogni regolamento;
     * al 50% vale metà, a 0% nessuno (la 18, la 19, la 21, la 22, la 23, la
     * 24 e la 28 hanno i loro pesi in `rules`, `landValue` e `aura`).
     */
    ordinances: {
      pollution: 0.2, landValue: 0.08, fireSpread: 0.4, flammability: 0.4, parks: 0.5, traffic: 0.15,
      jobsC: 0.1, development: 0.05, tax: 0.15, freight: 0.25, tourism: 0.25, growth: 0.25,
      /** ordinanza 21 (University Budget): copertura dell'università +50% al 100% */
      university: 0.5,
    },
    landValue: {
      base: 0.28, parkBonus: 0.025, parkCap: 0.22, utilities: 0.16, pollution: 0.45, traffic: 0.12,
      tourismAds: 0.1, tax: 0.05, plaza: 0.03, cathedral: 0.04, museum: 0.02, tvTower: 0.08,
      ferris: 0.05, pyramid: 0.06, customLandmark: 0.03, garbage: 0.4, business: 0.03,
      aura: 0.12, clean: 0.07, centerRadius: 160, centerMax: 0.16, min: 0, max: 1,
      /** NIMBY (WP-05): vicini sgraditi che abbassano il valore del terreno */
      nimby: { jail: 0.02, landfill: 0.025, airport: 0.02, seaport: 0.015, wte: 0.02, incinerator: 0.015 },
    },
    aura: {
      base: 0.35, park: 0.022, plaza: 0.03, cathedral: 0.04, museum: 0.025, library: 0.02, theater: 0.02,
      tvTower: 0.03, ferris: 0.02, pyramid: 0.03, customLandmark: 0.03, pollution: 0.4, garbage: 0.6,
      awareness: 0.08, green: 0.06, business: 0.02, min: 0, max: 1,
      /** parchi e servizi nuovi (WP-05) */
      smallPark: 0.01, largePark: 0.028, playground: 0.014, zoo: 0.03, sportsPark: 0.02, marina: 0.014, fountain: 0.01, parkPond: 0.01,
    },
    /** HEA (WP-05): vita media, istruzione per età, forza lavoro e attrattiva */
    hea: {
      life: { base: 59, span: 31, hospitalBoost: 0.05, eqBoost: 0.04 },
      eqYoung: { school: 0.55, library: 0.2, playground: 0.12, park: 0.1, education: 0.25 },
      eqAdult: { education: 0.45, college: 0.35, university: 0.25, library: 0.2, museum: 0.2, decayWithout: 0.7 },
      eqOld: { library: 0.35, museum: 0.25, park: 0.15, education: 0.2, decayWithout: 0.8 },
      workforce: { base: 0.35, eqAdult: 0.5, education: 0.15, max: 1 },
      desirability: { landValue: 0.35, aura: 0.25, pollution: 0.12, crime: 0.1, education: 0.08, garbage: 0.06, services: 0.04 },
      /** aura minima per il regalo dei cittadini (dialogo gift_cash) */
      giftAura: 60,
    },
    clean: {
      base: 0.25, wind: 0.08, solar: 0.12, fusion: 0.12, fusionPlant: 0.2, recycling: 0.07, incinerator: 0.03,
      pollution: 0.65, green: 0.18, awareness: 0.1, business: 0.02, education: 0.2, educationBase: 0.4, min: 0, max: 1,
    },
    coverage: {
      crimeBase: 0.6, police: 0.5, policeBudget: 0.08, business: 0.08, jail: 0.3,
      educationBase: 0.25, school: 0.45, college: 0.3, university: 0.3, library: 0.22, museum: 0.22,
      healthBase: 0.35, hospital: 0.6, min: 0, max: 1,
    },
    culture: {
      stadium: 0.5, museum: 0.4, theater: 0.35, library: 0.3, cathedral: 0.3, plaza: 0.25, tvTower: 0.2,
      zoo: 0.3, sportsPark: 0.22, playground: 0.08,
    },
    auraCoverage: {
      park: 0.18, plaza: 0.12, library: 0.1, museum: 0.1, theater: 0.08, cathedral: 0.12, stadium: 0.08,
      crime: 0.2, education: 0.1, educationBase: 0.4, clean: 0.06,
      smallPark: 0.08, largePark: 0.18, playground: 0.1, zoo: 0.18, sportsPark: 0.12, marina: 0.08,
    },
    approval: {
      base: 0.52, health: 0.25, healthBase: 0.5, education: 0.2, educationBase: 0.4, crime: 0.3, tax: 0.15,
      traffic: 0.1, landValue: 0.12, pollution: 0.1, culture: 0.09, garbage: 1, bonus: 0.05, aura: 0.08,
      clean: 0.03, min: 0, max: 1,
      /** blackout (WP-11): l'approvazione perde (1 − fornitura) × 0,12 */
      blackout: 0.12,
    },
  },
  /** finanze (pp. 65-67, 86-92): formula tasse, spese, accordi, prestiti e budget ottimale */
  finance: {
    /** tasse = abitanti × pop × aliquota + posti C × jobsC × aliquota + posti I × jobsI × aliquota + base */
    tax: { pop: 0.55, popMul: 2, jobsC: 0.9, jobsCMul: 1.4, jobsI: 0.7, jobsIMul: 1.2, base: 60, landValueBase: 0.8, landValueBoost: 0.5 },
    /** spese di servizio: costo × (knobMin + knob/100 × knobRange) */
    knobMin: 0.4, knobRange: 1.2,
    powerUpkeep: 0.04, waterUpkeep: 0.12, populationUpkeep: 0.02, welfare: 0.02,
    dealSell: { power: { cap: 300, rate: 0.12 }, water: { rate: 0.08 }, garbage: 85 },
    dealBuy: { power: 160, water: 70, garbage: 95 },
    contractSell: { power: { cap: 240, rate: 0.1 }, water: { cap: 220, rate: 0.07 }, garbage: 45 },
    contractBuy: { power: 90, water: 55, garbage: 40 },
    cancelDealFee: 300,
    /** termini degli accordi con i vicini (WP-09): giorni tra gli aggiornamenti, quota del vicino e soglie dei rifiuti */
    neighborTerms: { refreshDays: 30, neighborShare: 0.5, garbageSellBelow: 50, garbageBuyAbove: 70 },
    /** entrata giornaliera di ogni business deal (casinò, prigione) */
    businessDealDaily: 40,
    /** prestiti (WP-04): tasso annuo, mesi, rata massima sui ricavi, prestiti attivi massimi */
    loans: { rateAnnual: 0.06, months: 120, maxShareOfIncome: 0.25, maxLoans: 3, min: 1000, max: 50000 },
    /** ordinanze (knob 13..31): costo e incasso giornalieri al 100% */
    ordinances: ORDINANCES,
    /** livello di budget ottimale per dipartimento (0..100): il marcatore azzurro del Budget */
    optimum: { police: 50, fire: 50, health: 50, education: 50, parks: 50, transport: 50, utilities: 50 },
  },
  /** trasporti pubblici (cap. 20, pp. 93-96): capacita, copertura, scioperi, usura e ponti */
  transit: {
    /** capacita di traffico aggiunta da ogni fermata o stazione */
    busCapacity: 150, subwayCapacity: 1800, railCapacity: 400,
    /** riduzione delle auto per copertura di fermate bus, metropolitana e treni */
    busShare: 0.35, subwayShare: 0.5, railShare: 0.3, maxShare: 0.6,
    /** sotto questo budget (knob 3) i mezzi pubblici sono in sciopero */
    strikeBudget: 20,
    /** usura strade: anni per il logoramento e capacita minima */
    wearYears: 50, wearMin: 0.55,
    /** probabilita massima di buche per tile quando l'usura e al minimo */
    potholeChance: 0.5,
    /** ponte sospeso oltre questo numero di tile d'acqua; sotto e un causeway */
    suspendedSpan: 8,
    /** giorni per la manutenzione mensile delle strade (DAYS_PER_MONTH) */
    upkeepDays: 4,
  },
  /** regole generali (raggi, costi degli strumenti, soccorsi, rifiuti, disastri) */
  rules: {
    /** energia: catena entro 5 tile; linea elettrica: alone 5 tile; acqua: tubi entro 7 tile; accesso stradale: 3 tile */
    powerRadius: 5, wireRadius: 5, waterRadius: 7, roadAccessRadius: 3,
    wireCost: 5, pipeCost: 5,
    terrain: { raise: 6, lower: 6, level: 7, tree: 12, giantTree: 12, clearTree: 4, clearGiantTree: 6, pond: 15, drain: 8 },
    maxLandmarks: 10, maxCustomBuildings: 10,
    /** squadre di soccorso (cap. 24, WP-07): costo e giorni tolti per unità (unità = stazioni + 1) */
    dispatch: {
      fire: { cost: 800, days: 1 }, police: { cost: 600, days: 1 },
      repair: { cost: 900, days: 2 }, weather: { cost: 900, days: 2 }, repairQueueDays: 3,
    },
    /** pubblica sicurezza (WP-07, pp. 54-58, 106-110): distretti, incendi, carceri, sirena, crop duster e disastri */
    safety: {
      /** distretto: raggio = radius + radiusBudget × budget/100; efficacia = power + powerBudget × budget/100 */
      police: { radius: 20, radiusBudget: 14, power: 0.5, powerBudget: 0.5, strikeBudget: 20 },
      fire: { radius: 20, radiusBudget: 14, power: 0.5, powerBudget: 0.5, strikeBudget: 20 },
      /** incendio: probabilità di propagazione ai vicini per infiammabilità e giorni di fiamme */
      fireSpread: { chance: 0.4, days: 8 },
      /** carceri: criminali per abitante e quota che torna libera se i posti non bastano */
      jail: { criminalsPerPop: 0.02, returnRate: 0.25 },
      /** sirena: giorni di allarme (falso allarme se non ci sono incendi) */
      siren: { duration: 2 },
      /** crop duster: trattamenti per ondata di locuste, costo, raggio, protezione dei campi e giorni */
      cropDuster: { max: 3, cost: 1200, radius: 12, protection: 0.85, days: 3 },
      /** nuovi disastri: raggio dell'effetto e giorni di durata */
      disasters: {
        toxic: { radius: 8, days: 6 },
        whirlpool: { radius: 4, days: 8 },
        locusts: { radius: 10, days: 10 },
        junk: { radius: 5, days: 4 },
      },
    },
    /** disastri casuali: primo giorno, periodo di controllo e usura dello scudo */
    disaster: { firstDay: 120, every: 600, period: 600 },
    /**
     * declassamento delle zone senza servizi: giorni consecutivi senza corrente
     * o acqua prima di perdere un livello (`decayGraceDays`), poi ogni quanti
     * giorni e con quale probabilità
     */
    decayEvery: 5, decayChance: 0.25, decayGraceDays: 24,
    /** abbandono degli edifici senza corrente o acqua (WP-06): giorni e crollo */
    abandon: { days: 45, collapseDays: 90 },
    /** sovraccarico elettrico: blackout dopo giorni, esplosione dopo giorni, quota minima servita */
    powerStress: { blackoutDays: 60, explodeDays: 120, supplyMin: 0.35, approvalHit: 5, rebuildDays: 12 },
    /** offerte e rinnovo degli accordi con i vicini */
    offerEvery: 300, offerFrom: 30,
    dealRenegotiateDays: 730, dealRenegotiateEvery: 240, dealRenegotiateDay: 30,
    /** rifiuti: ingresso per abitante e posti di lavoro, uscita per impianto */
    garbage: {
      inPop: 0.016, inJobsC: 0.004, inJobsI: 0.009,
      outLandfill: 16, outIncinerator: 500, outRecycling: 150, outWte: 600,
      /** capacità di ogni tile di discarica (unità di rifiuti) e decomposizione giornaliera */
      landfillPerTile: 1500, landfillDecay: 0.002, landfillBulldoze: 0.5,
      knobBase: 0.55, knobScale: 0.9, days: 60,
      penaltyFrom: 50, penaltyScale: 0.18, alert: 70,
      dealSell: 10, dealBuy: 12,
      /** inquinamento dell'acqua: base, industrie, inceneritori, discariche, termovalorizzatori, trattamento, parchi */
      waterBase: 0.05, waterIndustry: 0.006, waterIncinerator: 0.05, waterLandfill: 0.06, waterWte: 0.04,
      waterTreatment: 0.12, waterParks: 0.004, waterPumpLoss: 0.4,
    },
  },
} as const;
