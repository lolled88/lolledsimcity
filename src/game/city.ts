import {
  MAP_W, MAP_H, TILE, POWER_CAPACITY, WATER_CAPACITY_KCU, LEVELS, INDUSTRIAL_LEVELS, METERS_PER_TILE,
  SECTOR_W, SECTOR_H, MAX_PLOT, setCitySize,
} from './constants';
import { T, generateTerrainArea, isBuildableTerrain, isSeaWater, isWater, tileElevation, type Terrain } from './terrain';
import { starterTownOps, type StarterTownKey } from './starterTowns';
import { buildingType, type BuildingType } from './buildingTypes';
import { type BuildingDesign } from './design';
import { BASE_BUILDING_KEYS, STYLE_IDS, baseKeyOf, styleCode, styleKey } from './buildingStyles';
import { cleanCustomBuilding } from './customBuilding';
import { dealTermsFrom, hasConnection, type DealTerms, type FlowLike, type NeighborRef } from './neighbors';
import type { BuildingKey, CityStats, ZoneType } from './types';
import { hash2i, makeRng } from './rng';
import {
  BALANCE, DEFAULT_CITY_OPTIONS, DIFFICULTY_INFO, INVENTIONS, LOOKS, cleanCityOptions, inventionYear,
  type CityOptions,
} from './balance';
import {
  CALENDAR_EVENTS, DAYS_PER_MONTH, cleanScenarioDef, scenarioById, scenarioProgress as evalScenario,
  type ScenarioDef,
} from './scenarios';
import type { DataSource, ScriptPriority, ScriptSound } from './scenarioScript';
import {
  ScenarioRuntime, freshRuntime,
  type RuntimeGoal, type ScenarioContext, type ScenarioRuntimeState,
} from './scenarioRuntime';

// ---------------------------------------------------------------------------
// Codici salvati in types[] (1..6 riservati al codec, 7+ = edifici)
// ---------------------------------------------------------------------------
export const CODE = { r: 1, c: 2, i: 3, road: 4, wire: 5, pipe: 6 } as const;
/** Varianti di trasporto: strada stretta, viale, superstrada e binari. */
export const ROAD_CODES = { street: 50, avenue: 51, highway: 52, railtrack: 53 } as const;
export type RoadVariant = 'road' | 'street' | 'avenue' | 'highway' | 'railtrack';
export const ROAD_INFO: Record<RoadVariant, { label: string; cost: number; bridge: number; tunnel: number; capacity: number; desc: string }> = {
  street: {
    label: 'Street',
    desc: 'Narrow local street: cheap, low traffic, ideal inside neighborhoods.',
    cost: BALANCE.roads.street.cost, bridge: BALANCE.roads.street.bridge, tunnel: BALANCE.roads.street.tunnel, capacity: BALANCE.roads.street.capacity,
  },
  road: {
    label: 'Road',
    desc: 'Two-lane road for neighborhoods and shops; carries the usual traffic.',
    cost: BALANCE.roads.road.cost, bridge: BALANCE.roads.road.bridge, tunnel: BALANCE.roads.road.tunnel, capacity: BALANCE.roads.road.capacity,
  },
  avenue: {
    label: 'Avenue',
    desc: 'Boulevard with median and trees: three times the capacity of a road.',
    cost: BALANCE.roads.avenue.cost, bridge: BALANCE.roads.avenue.bridge, tunnel: BALANCE.roads.avenue.tunnel, capacity: BALANCE.roads.avenue.capacity,
  },
  highway: {
    label: 'Highway',
    desc: 'High-speed highway for heavy traffic: zones need a street, road or avenue beside it.',
    cost: BALANCE.roads.highway.cost, bridge: BALANCE.roads.highway.bridge, tunnel: BALANCE.roads.highway.tunnel, capacity: BALANCE.roads.highway.capacity,
  },
  railtrack: {
    label: 'Rail Track',
    desc: 'Rail line for trains: crosses water on bridges and mountains through tunnels.',
    cost: BALANCE.roads.railtrack.cost, bridge: BALANCE.roads.railtrack.bridge, tunnel: BALANCE.roads.railtrack.tunnel, capacity: BALANCE.roads.railtrack.capacity,
  },
};
/** Binario della metropolitana sotterranea (layer `subway`): costo per tile. */
export const SUBWAY_INFO = {
  label: 'Subway Rail',
  cost: BALANCE.subway.cost,
  desc: 'Underground subway rail: runs under roads, zones, buildings and water. A subway station or a subway-to-rail link must touch it; the bulldozer removes it.',
};

export function roadKindOf(code: number): RoadVariant | null {
  if (code === CODE.road) return 'road';
  if (code === ROAD_CODES.street) return 'street';
  if (code === ROAD_CODES.avenue) return 'avenue';
  if (code === ROAD_CODES.highway) return 'highway';
  if (code === ROAD_CODES.railtrack) return 'railtrack';
  return null;
}
export function roadCodeOf(kind: RoadVariant): number {
  if (kind === 'street') return ROAD_CODES.street;
  if (kind === 'avenue') return ROAD_CODES.avenue;
  if (kind === 'highway') return ROAD_CODES.highway;
  if (kind === 'railtrack') return ROAD_CODES.railtrack;
  return CODE.road;
}
export function isRoadCode(code: number): boolean {
  return roadKindOf(code) !== null;
}
export function isDriveCode(code: number): boolean {
  const k = roadKindOf(code);
  return k !== null && k !== 'railtrack';
}
/** Strade che danno accesso alle zone (strada, via e viale; non la superstrada). */
export function isAccessRoad(code: number): boolean {
  const k = roadKindOf(code);
  return k === 'road' || k === 'street' || k === 'avenue';
}
/** Zona per densità: [bassa, media, alta]. I codici medi/alti stanno fuori dal range edifici. */
export const ZONE_CODES: Record<ZoneType, [number, number, number]> = { r: [1, 40, 41], c: [2, 42, 43], i: [3, 44, 45] };
const CODE_ZONE = new Map<number, { zone: ZoneType; density: 0 | 1 | 2 }>();
for (const z of ['r', 'c', 'i'] as ZoneType[]) ZONE_CODES[z].forEach((code, d) => CODE_ZONE.set(code, { zone: z, density: d as 0 | 1 | 2 }));
export function zoneOfCode(code: number): ZoneType | null {
  return CODE_ZONE.get(code)?.zone ?? null;
}
export function densityOfCode(code: number): 0 | 1 | 2 {
  return CODE_ZONE.get(code)?.density ?? 0;
}
export function isZoneCode(code: number): boolean {
  return CODE_ZONE.has(code);
}
export function zoneCode(zone: ZoneType, density: 0 | 1 | 2 = 0): number {
  return ZONE_CODES[zone][density];
}
/** Zone speciali (WP-05): discarica a zona, aeroporto e porto, codici 60..62. */
export const SPECIAL_CODES = { landfill: 60, airport: 61, seaport: 62 } as const;
export type SpecialKind = keyof typeof SPECIAL_CODES;
const CODE_SPECIAL = new Map<number, SpecialKind>(
  (Object.entries(SPECIAL_CODES) as [SpecialKind, number][]).map(([k, v]) => [v, k]),
);
export function specialOfCode(code: number): SpecialKind | null {
  return CODE_SPECIAL.get(code) ?? null;
}
export function isSpecialCode(code: number): boolean {
  return CODE_SPECIAL.has(code);
}
const BASE_BUILDING_CODE: Record<string, number> = {
  coal: 7, gas: 8, fusion: 9, tower: 10, water: 11, pump: 12, police: 13, fire: 14, hospital: 15,
  school: 16, university: 17, park: 18, landfill: 19, seaport: 20, airport: 21, rail: 22, subway: 23,
  arco: 24, fusion_plant: 25, stadium: 26, cathedral: 27, museum: 28, theater: 29, library: 30,
  wind: 31, solar: 32, incinerator: 33, tv_tower: 34, plaza: 35, nuclear: 36, oil: 37, recycling: 38, ferris: 39, pyramid: 46,
  busstop: 47, subway_rail: 48, onramp: 49, microwave: 54, desalination: 55, treatment: 56, wte: 57,
  jail: 63, college: 64, small_park: 65, large_park: 66, fountain: 67, park_pond: 68,
  playground: 69, marina: 70, zoo: 71, sports_park: 72,
  piazza_small: 82, piazza_obelisk: 83, piazza_fountain: 84, piazza_market: 85, plaza_belvedere: 86, plaza_amphitheater: 87, plaza_garden: 88, plaza_orchard: 89, plaza_skate: 90, city_hall: 91, courthouse: 92, post_office: 93, community_center: 94, cinema: 95, auditorium: 96, clinic: 97, research_center: 98, academy: 99, lighthouse: 77, castle: 78, clock_tower: 79, carousel: 80, monument: 81, parking_garage: 58, rail_freight: 59, bus_terminal: 60, heliport: 61, monorail_station: 62, geothermal: 73, hydro: 74, biogas: 75, solar_tower: 76,
};
/** Codici in types[]: le 51 famiglie (7..72, invariati) e i dieci stili d'epoca di ognuna (110..619). */
export const BUILDING_CODE = (() => {
  const out: Record<string, number> = { ...BASE_BUILDING_CODE };
  for (const base of BASE_BUILDING_KEYS) {
    if (!(base in BASE_BUILDING_CODE)) continue;
    for (const st of STYLE_IDS) out[styleKey(base, st)] = styleCode(base, st);
  }
  return out as Record<Exclude<BuildingKey, ZoneType>, number>;
})();
export const CODE_BUILDING = new Map<number, Exclude<BuildingKey, ZoneType>>(
  Object.entries(BUILDING_CODE).map(([k, v]) => [v, k as Exclude<BuildingKey, ZoneType>]),
);

/** Piazze e spazi aperti (piano nuove strutture): peso di aura e valore per famiglia; la piazza di oggi vale 1. */
const PLAZA_UNITS: Record<string, number> = {
  piazza_small: 0.5, piazza_obelisk: 0.9, piazza_fountain: 1.3, piazza_market: 0.9, plaza_belvedere: 0.7,
  plaza_amphitheater: 1, plaza_garden: 1.1, plaza_orchard: 0.6, plaza_skate: 0.5,
};
/** Servizi nuovi (piano nuove strutture, step 3): famiglie che aggiungono copertura a un servizio di oggi, con peso. */
export const COVER_EXTRA: Record<string, [string, number][]> = {
  hospital: [['clinic', 0.6]],
  school: [['academy', 0.4]],
  university: [['academy', 0.5], ['research_center', 0.5]],
  library: [['community_center', 0.4], ['post_office', 0.2]],
  museum: [['auditorium', 0.5]],
  theater: [['cinema', 0.5], ['auditorium', 0.5]],
  stadium: [['community_center', 0.2]],
  park: [['community_center', 0.2]],
};
/** Transito pubblico (piano nuove strutture, step 4): peso di bus e metrò, stazioni nuove comprese. */
export const TRANSIT_UNITS: Record<string, number> = { busstop: 1, bus_terminal: 1.5, subway: 1, monorail_station: 1 };
export function transitUnits(key: string): number {
  return TRANSIT_UNITS[baseKeyOf(key)] ?? 0;
}
/** Monumenti e attrazioni nuovi (piano nuove strutture, step 5): peso di aura e valore. */
export const MONUMENT_UNITS: Record<string, number> = { lighthouse: 0.5, castle: 1, clock_tower: 0.6, carousel: 0.4, monument: 0.5 };
export function monumentUnits(key: string): number {
  return MONUMENT_UNITS[baseKeyOf(key)] ?? 0;
}
export function plazaUnits(key: string): number {
  const bk = baseKeyOf(key);
  return bk === 'plaza' ? 1 : (PLAZA_UNITS[bk] ?? 0);
}

// Parole chiave riservate dei tool (non sono mai nomi di edificio)
export const NON_OP_KEYWORDS: Record<string, true> = {
  zone: true, road: true, wire: true, pipe: true, bulldoze: true,
  raise: true, lower: true, level: true, tree: true, pond: true,
  street: true, avenue: true, highway: true, railtrack: true, subwayrail: true, dezone: true,
};

/** Scompatta un nome di categoria usato come op */
export function opKeyOf(op: Op): Exclude<BuildingKey, ZoneType> | null {
  if (op.type === 'build') return op.key;
  if (op.type === 'special' || op.type === 'dezone' || op.type in NON_OP_KEYWORDS || op.type === 'zone') return null;
  return op.type as Exclude<BuildingKey, ZoneType>;
}

export const KNOB_COUNT = 32;
export const BUDGET_KNOBS = 9;
export const KNOB_NAMES: [string, string][] = [
  ['Residential Tax Rate', '%'], ['Commercial Tax Rate', '%'], ['Industrial Tax Rate', '%'],
  ['Transportation Budget', '%'], ['Police Budget', '%'], ['Fire Budget', '%'],
  ['Health Budget', '%'], ['Education Budget', '%'], ['Parks Budget', '%'],
  ['Welfare & Pensions', '%'], ['Housing Subsidies', '%'], ['Commerce Subsidies', '%'],
  ['Industry Subsidies', '%'], ['Pollution Regulation', '%'], ['Land Elasticity', '%'],
  ['Building Code', '%'], ['Fire Prevention', '%'], ['Parks Regulation', '%'],
  ['Waste Management', '%'], ['Tourism Advertising', '%'], ['Traffic Regulation', '%'],
  ['University Budget', '%'], ['Energy Regulation', '%'], ['Environmental Awareness', '%'],
  ['Factory Limits', '%'], ['Telecom Laws', '%'], ['Development Costs', '%'],
  ['Tax Evasion', '%'], ['Green Initiatives', '%'], ['Port Regulation', '%'],
  ['Aviation Regulation', '%'], ['Growth Code', '%'],
];
// tasse e budget dei servizi al 50%, welfare e sussidi a 0, ordinanze (13..31)
// tutte spente all'avvio: il sindaco accende quelle che vuole dal Budget
export const DEFAULT_KNOBS = [
  50, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

export interface Building {
  o: number;
  key: Exclude<BuildingKey, ZoneType>;
  bt: BuildingType;
  /** indice del progetto in customBuildings (Building Architect Plus) */
  customId?: number;
}

export interface CityFlows {
  jobsAvail: number;
  power: number;
  water: number;
  rci: [number, number, number];
  pol: number;
  lv: number;
  tr: number;
  pop: number;
  jobs: number;
}

export function emptyFlows(): CityFlows {
  return { jobsAvail: 0, power: 0, water: 0, rci: [0, 0, 0], pol: 0, lv: 0, tr: 0, pop: 0, jobs: 0 };
}

export interface ZoneLevels {
  levA: Uint8Array;
  levB: Uint8Array;
  levR: Uint8Array;
  levC: Uint8Array;
}

/** Città vicina ridotta ai soli flussi (per il calcolo dell'inquinamento regionale). */
export interface NeighborFlow {
  lastFlow: CityFlows;
}

export type VarKey = 'levA' | 'levB' | 'levR' | 'levC';

/** Collegamento al confine (strada, elettricità o acqua) verso una città vicina. */
export type ConnectionKind = 'road' | 'wire' | 'pipe';
export type ConnectionDir = 'N' | 'E' | 'S' | 'W';
export interface CityConnection {
  /** direzione della città vicina vista da questa città */
  dir: ConnectionDir;
  kind: ConnectionKind;
  neighborX: number;
  neighborY: number;
  neighborId?: string;
  neighborName?: string;
  /** tile di confine di questa città toccati dal collegamento */
  tiles: { row: number; col: number }[];
  /** true se il collegamento arriva dalla città vicina (e il pezzo di rete è qui) */
  incoming?: boolean;
}

/** Direzione del vicino per un tile sul bordo della città (null se è interno). */
export function borderDir(row: number, col: number): ConnectionDir | null {
  if (row <= 0) return 'N';
  if (row >= MAP_H - 1) return 'S';
  if (col <= 0) return 'W';
  if (col >= MAP_W - 1) return 'E';
  return null;
}

/** Spostamento del settore vicino [dx colonne, dy righe] per una direzione. */
export function dirDelta(dir: ConnectionDir): [number, number] {
  if (dir === 'N') return [0, -1];
  if (dir === 'S') return [0, 1];
  if (dir === 'W') return [-1, 0];
  return [1, 0];
}

/** Accordi commerciali con le città vicine (cap. 25): vendita o acquisto di una risorsa. */
export type DealResource = 'power' | 'water' | 'garbage';
export type DealMode = 'sell' | 'buy';
export interface CityDeal {
  neighborX: number;
  neighborY: number;
  neighborId?: string;
  neighborName?: string;
  resource: DealResource;
  mode: DealMode;
  /** giorni di validità rimasti (un mese = 4 giorni) */
  daysLeft: number;
  /** moltaplicatore del ricavo per la vendita dell'eccedenza */
  rate: number;
}
/** Durata di un contratto commerciale: 2 anni (24 mesi di gioco). */
export const DEAL_DAYS = 24 * DAYS_PER_MONTH;
/** Numero massimo di contratti commerciali attivi in una città. */
export const MAX_DEALS = 6;

/** Riga dell'Impact Analysis (WP-09): valore prima e dopo la risposta al dialogo. */
export interface ImpactLine {
  role: string;
  /** voce misurata (Funds, Income, Approval, Land value, ...) */
  metric: string;
  before: number;
  after: number;
  delta: number;
  unit: string;
  text: string;
}

/** Premio o proposta nel riquadro Rewards & Opportunities (WP-09). */
export interface RewardItem {
  id: string;
  title: string;
  desc: string;
  /** la città soddisfa le condizioni adesso */
  available: boolean;
  /** il dialogo è in attesa di risposta */
  pending: boolean;
  dialog?: DialogKind;
}

/** Building Architect Plus (cap. 34): progetto di edificio personalizzato. */
export interface CustomBuilding {
  /** indice 0..9; in types[] il codice è CUSTOM_CODE_BASE + id (1000 + id) */
  id: number;
  name: string;
  size: number;
  /** altezza visiva dell'edificio in pixel */
  height: number;
  color: string;
  accent: string;
  cost: number;
  upkeep: number;
  jobs: number;
  /** positivo = produce energia/acqua, negativo = consuma */
  power: number;
  water: number;
  pollution: number;
  landmark: boolean;
  /** architetto del progetto (WP-08, facoltativo) */
  architect?: string;
  /** descrizione del progetto (WP-08, facoltativa) */
  desc?: string;
  /** progetto a blocchi (WP-08): assente nei progetti semplici */
  design?: BuildingDesign;
}
export const CUSTOM_CODE_BASE = 1000;
export const MAX_CUSTOM = 10;

/** Prestito cittadino (cap. 88-89): rata mensile, mesi rimasti e tasso annuo. */
export interface CityLoan {
  /** importo ancora da rimborsare */
  principal: number;
  /** rata mensile (capitale + interessi) */
  payment: number;
  /** mesi rimasti */
  monthsLeft: number;
  /** tasso annuo applicato (0,06 = 6%) */
  rate: number;
}

/** Operazione di gioco. Edifici: { type: 'coal' | 'tower' | 'park' | ... } */
/**
 * Strumenti di paesaggio: alza, abbassa, livella il terreno, pianta alberi
 * (ricliccando diventano alberi giganti) e scava acqua superficiale (stagni,
 * laghi, canali). L'acqua si chiama `pond`: `water` è la torre dell'acqua.
 */
export type TerrainOp = 'raise' | 'lower' | 'level' | 'tree' | 'pond';

export type Op = (
  | { type: 'zone'; zone: ZoneType; density?: 0 | 1 | 2 }
  | { type: 'road' | 'wire' | 'pipe' | 'bulldoze' | 'street' | 'avenue' | 'highway' | 'railtrack' | 'subwayrail' | 'dezone' }
  | { type: TerrainOp }
  | { type: 'build'; key: Exclude<BuildingKey, ZoneType> }
  | { type: 'special'; kind: SpecialKind }
  | { type: Exclude<BuildingKey, ZoneType>; key?: undefined }
) & { row: number; col: number };

export type DialogKind = 'gift_arco' | 'gift_fusion' | 'gift_cash' | 'disaster_fire' | 'disaster_tornado' | 'disaster_earthquake' | 'disaster_ufo' | 'disaster_meltdown' | 'disaster_riot' | 'disaster_toxic' | 'disaster_whirlpool' | 'disaster_locusts' | 'disaster_junk' | 'advice' | 'news' | 'offer' | 'casino' | 'prison' | 'petition' | 'garbage' | 'deal_renegotiate' | 'scenario_won' | 'scenario_lost' | 'deal_expired' | 'transport_strike' | 'police_strike' | 'fire_strike';

function bt_landmark(b: BuildingType) { return !!b.landmark; }

/** Offset dei tile in un cerchio di raggio `radius` (cache per raggio). */
const COVER_CACHE = new Map<number, [number, number][]>();
function coverOffsets(radius: number): [number, number][] {
  let offs = COVER_CACHE.get(radius);
  if (!offs) {
    offs = [];
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) offs.push([dy, dx]);
    }
    COVER_CACHE.set(radius, offs);
  }
  return offs;
}

/** Accende `field` su tutti i tile entro `radius` (cerchio) dal tile `i`. */
function stampCover(field: Uint8Array, i: number, radius: number) {
  const r = Math.floor(i / MAP_W), c = i % MAP_W;
  for (const [dy, dx] of coverOffsets(radius)) {
    const rr = r + dy, cc = c + dx;
    if (rr >= 0 && cc >= 0 && rr < MAP_H && cc < MAP_W) field[rr * MAP_W + cc] = 1;
  }
}

export function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

/**
 * Livello massimo di una zona secondo la densità: bassa si ferma alle villette
 * (2) e alle fabbriche, media ai palazzi (3) e alle fabbriche, alta ai
 * grattacieli (4) e all'impianto (3).
 */
export function zoneLevelCap(zone: ZoneType, density: 0 | 1 | 2): number {
  const baseMax = zone === 'i' ? INDUSTRIAL_LEVELS : LEVELS;
  const cap = density === 0 ? Math.min(baseMax, 3) : density === 1 ? baseMax : baseMax + 1;
  return cap - 1;
}

/** Capacità (residenti o posti di lavoro) di una zona per livello. */
export function capacityFor(z: ZoneType, lvl: number): number {
  const c = BALANCE.zones.capacity[z];
  return c[Math.min(c.length - 1, lvl)];
}

/** Esito del controllo di piazzamento: origine agganciata alla griglia, misura e motivo. */
export interface BuildingPlan {
  ok: boolean;
  origin: { row: number; col: number };
  size: number;
  message?: string;
}

/**
 * Una città = un settore 256x256 della regione.
 * I settori importati sono connessi: si clicca sul confine e si gioca nella città
 * accanto, condividendo lavoro, energia, acqua, inquinamento, traffico e domanda RCI.
 */
export class City {
  readonly seed: string;
  readonly sx: number;
  readonly sy: number;
  readonly terrain: Terrain;

  types: Uint16Array;
  levA: Uint8Array;
  levB: Uint8Array;
  levR: Uint8Array;
  levC: Uint8Array;
  /** dimensioni del lotto di città: settori (plotW x plotH) e tile (w x h) */
  readonly plotW: number;
  readonly plotH: number;
  readonly w: number;
  readonly h: number;
  /** condutture dell'acqua sotterranee: 1 = tubo, indipendenti dalla superficie */
  pipes!: Uint8Array;
  /** linee elettriche: 1 = palo/linea, indipendenti dalla superficie */
  wires!: Uint8Array;
  /** binari della metropolitana: 1 = binario sotterraneo, indipendenti dalla superficie */
  subway!: Uint8Array;
  /** giorno dell'ultima crescita di ogni zona (per le fasi di costruzione) */
  zoneStamps: Map<number, number> = new Map();

  buildings = new Map<number, Building>();
  knobs: number[] = DEFAULT_KNOBS.slice();
  knobAnchors: { row: number; col: number }[] = [];
  /** opzioni della città: sindaco, difficoltà, anno iniziale, disastri, auto budget, grafica */
  options: CityOptions = { ...DEFAULT_CITY_OPTIONS };

  funds = 30000;
  garbage = 0;
  business = 0;
  deals: { power: -1 | 0 | 1; water: -1 | 0 | 1; garbage: -1 | 0 | 1 } = { power: 0, water: 0, garbage: 0 };
  /** collegamenti accettati con le città vicine (cartelli ai confini) */
  connections: CityConnection[] = [];
  /** contratti commerciali con le città vicine (cap. 25): durata e scadenza */
  contracts: CityDeal[] = [];
  /** progetti personalizzati dell'architetto (cap. 34), fino a 10 */
  customBuildings: CustomBuilding[] = [];
  /** sostituzione (WP-08): tipo di edificio → id del progetto personalizzato (stessa misura) */
  replacements: Map<Exclude<BuildingKey, ZoneType>, number> = new Map();
  /** lista attiva dei progetti della città (null = tutti i progetti sono attivi) */
  activeCustom: number[] | null = null;
  /** prestiti attivi (cap. 88-89), fino a 3 */
  loans: CityLoan[] = [];
  /** rifiuti stoccati in ogni discarica (indice dell'edificio → unità) */
  garbageFills: Map<number, number> = new Map();
  /** giorni consecutivi di domanda elettrica sopra la capacità (blackout a 60, esplosione a 120) */
  powerStress = 0;
  /** edifici dichiarati storici: la ruspa non li demolisce (possono comunque andare in abbandono) */
  historical = new Set<number>();
  /** edifici abbandonati: motivo e giorni di abbandono (crollano dopo collapseDays) */
  abandoned = new Map<number, { reason: string; days: number }>();
  /** giorni consecutivi senza corrente o acqua per ogni edificio */
  unserved = new Map<number, number>();
  /** giorni consecutivi senza corrente o acqua per ogni zona (prima del declassamento) */
  zoneUnserved = new Map<number, number>();
  /** giorni di protezione dai disastri attivati da un codice segreto */
  disasterShield = 0;
  /** scenario in corso (cap. 32): obiettivo a tempo con medaglia e premio */
  scenario: { id: string; started: number; status: 'active' | 'won' | 'lost'; custom?: ScenarioDef } | null = null;
  /** WP-10: stato del runtime dello scenario a script (variabili, goal, rank, timer) */
  scenarioRuntime: ScenarioRuntimeState | null = null;
  /** WP-10: scenari salvati dal sindaco nella libreria della città (fino a 8) */
  scenarioLibrary: ScenarioDef[] = [];
  /** richieste dello script all'interfaccia (velocità, vista, suono): consumate da CityGame */
  scenarioSpeed: 1 | 2 | 3 | null = null;
  scenarioView: { row: number; col: number; zoom?: number } | null = null;
  scenarioSound: ScriptSound | null = null;
  /** notizia dello script (Show a Newsticker): testo, priorità e scadenza */
  scriptNews: { text: string; priority: ScriptPriority; until: number } | null = null;
  /** eventi del calendario già visti (chiave anno:id) */
  seenEvents: string[] = [];
  calendarNews: string | null = null;
  calendarNewsBody: string | null = null;
  calendarNewsUntil = 0;
  dealsSince = 0;
  rebuildQueue: { o: number; key?: Exclude<BuildingKey, ZoneType>; zoneCode?: number; days: number }[] = [];
  ages = new Map<number, number>();
  activeDisaster: { kind: DialogKind; r: number; c: number; days: number } | null = null;
  /** incendi in corso (WP-07): tile in fiamme → giorni di fiamme rimasti */
  fires = new Map<number, number>();
  /** fine dell'allarme della sirena (giorno di simulazione) */
  sirenUntil = 0;
  /** campi trattati dal crop duster: tile → giorno di fine della protezione */
  sprays = new Map<number, number>();
  /** trattamenti aerei usati durante l'ondata di locuste */
  dustersUsed = 0;
  year = 3000;
  month = 0;
  generated = 0;
  /** domanda RCI: valori tra −0,4 e 1, come le barre (`stats.rci` li segue ogni giorno) */
  rci: [number, number, number] = [0.1, 0, 0];
  stats: CityStats;
  dialogs: DialogKind[] = [];
  /** regalo della Fondazione (City Arch): idle, accettato o rifiutato */
  arcoGift: 'idle' | 'accepted' | 'refused' = 'idle';
  /** regalo del benefattore (S.C. 3000 Reactor): idle, accettato o rifiutato */
  fusionGift: 'idle' | 'accepted' | 'refused' = 'idle';

  /** Vero se l'arco donato dalla Fondazione è accettato e aspetta di essere posato. */
  arcoPending(): boolean {
    return this.arcoGift === 'accepted' && !this.findBuildings('arco').length;
  }

  /** Vero se il reattore a fusione donato è accettato e aspetta di essere posato. */
  fusionPending(): boolean {
    return this.fusionGift === 'accepted' && !this.findBuildings('fusion_plant').length;
  }

  zoneTiles: number[] = [];
  /** tile delle zone speciali (discarica, aeroporto, porto) */
  specialTiles: number[] = [];
  emptyLand: number[] = [];
  /** Valore del quartiere per blocchi 8×8 tile (0..1): parchi, servizi, edifici di pregio e inquinamento. */
  localValue: Float32Array = new Float32Array(32 * 32).fill(0.3);
  lastFlow: CityFlows = emptyFlows();
  lastIncome = 0;
  lastExpenses = 0;

  constructor(seed: string, sx: number, sy: number, levels?: Partial<ZoneLevels>, terrain?: Terrain, plotW = 1, plotH = 1, options?: Partial<CityOptions>) {
    this.seed = seed;
    this.sx = sx;
    this.sy = sy;
    // lotti di città: dimensioni già disegnate nella regione (1x1, 2x1, 3x2, 4x1, ...)
    this.plotW = Math.max(1, Math.min(MAX_PLOT, Math.round(plotW)));
    this.plotH = Math.max(1, Math.min(MAX_PLOT, Math.round(plotH)));
    // opzioni della nuova città (pp. 28-30, 68-71): difficoltà, anno, grafica, disastri
    this.options = cleanCityOptions(options);
    this.funds = DIFFICULTY_INFO[this.options.difficulty].funds;
    this.year = this.options.startYear;
    this.w = this.plotW * SECTOR_W;
    this.h = this.plotH * SECTOR_H;
    // le dimensioni attive della mappa valgono per tutto il motore e il renderer
    setCitySize(this.w, this.h);
    this.types = new Uint16Array(TILE);
    this.levA = levels?.levA ?? new Uint8Array(TILE);
    this.levB = levels?.levB ?? new Uint8Array(TILE);
    this.levR = levels?.levR ?? new Uint8Array(TILE);
    this.levC = levels?.levC ?? new Uint8Array(TILE);
    this.pipes = new Uint8Array(TILE);
    this.wires = new Uint8Array(TILE);
    this.subway = new Uint8Array(TILE);
    this.terrain = terrain ?? generateTerrainArea(seed, sx, sy, this.plotW, this.plotH);
    this.stats = this.blankStats();
    this.rebuild();
  }

  /**
   * Registra il collegamento accettato verso la città del settore vicino: i
   * tile di confine diventano il cartello con il nome della città collegata.
   */
  connect(
    dir: ConnectionDir, kind: ConnectionKind,
    neighbor: { id?: string; name?: string; sx: number; sy: number },
    tiles: { row: number; col: number }[],
  ): boolean {
    const clean = tiles.filter((t) =>
      t.row >= 0 && t.col >= 0 && t.row < MAP_H && t.col < MAP_W && borderDir(t.row, t.col) === dir);
    if (!clean.length) return false;
    const existing = this.connections.find((c) =>
      !c.incoming && c.dir === dir && c.kind === kind &&
      c.neighborX === neighbor.sx && c.neighborY === neighbor.sy);
    if (existing) {
      for (const t of clean) {
        if (!existing.tiles.some((e) => e.row === t.row && e.col === t.col)) existing.tiles.push(t);
      }
      existing.neighborId = neighbor.id ?? existing.neighborId;
      existing.neighborName = neighbor.name ?? existing.neighborName;
    } else {
      this.connections.push({
        dir, kind, neighborX: neighbor.sx, neighborY: neighbor.sy,
        neighborId: neighbor.id, neighborName: neighbor.name, tiles: clean,
      });
    }
    return true;
  }

  /**
   * Collegamento in arrivo dalla città vicina: qui compare un pezzo di strada
   * (o di rete) che entra dal confine e il cartello con il nome della vicina.
   * Nella città vicina il collegamento è già stato accettato dal sindaco.
   */
  receiveConnection(conn: Omit<CityConnection, 'incoming'>): boolean {
    if (this.connections.some((c) => c.incoming && c.dir === conn.dir && c.kind === conn.kind)) return false;
    const clean = conn.tiles.filter((t) => t.row >= 0 && t.col >= 0 && t.row < MAP_H && t.col < MAP_W);
    if (!clean.length) return false;
    const code = conn.kind === 'road' ? CODE.road : conn.kind === 'wire' ? CODE.wire : CODE.pipe;
    const inward: [number, number] = conn.dir === 'N' ? [1, 0] : conn.dir === 'S' ? [-1, 0] : conn.dir === 'W' ? [0, 1] : [0, -1];
    for (const t of clean) {
      let r = t.row;
      let c = t.col;
      for (let step = 0; step < 4; step++) {
        if (r < 0 || c < 0 || r >= MAP_H || c >= MAP_W) break;
        const i = r * MAP_W + c;
        const ter = this.terrain.tiles[i];
        if (ter === T.WATER || ter === T.RIVER) break;
        const cur = this.types[i];
        if (conn.kind === 'pipe') {
          // la conduttura entra dal confine sotto terra
          if (ter === T.ROCK || ter === T.SNOW) break;
          this.pipes[i] = 1;
          if (cur === 0) this.clearTrees(i);
        } else if (conn.kind === 'wire') {
          // la linea elettrica entra dal confine su terreno/zone/edifici, non sulla strada
          if (ter === T.ROCK || ter === T.HIGHWAY || ter === T.RAIL || isRoadCode(cur)) break;
          this.wires[i] = 1;
          if (cur === 0) this.clearTrees(i);
        } else if (cur === 0) {
          if (this.wires[i] === 1) break;
          // le strade regionali e le montagne non si attraversano con una strada in arrivo
          if (ter === T.HIGHWAY || ter === T.RAIL || ter === T.ROCK || ter === T.SNOW) break;
          this.removeEmpty(i);
          this.types[i] = code;
          this.clearTrees(i);
        } else if (isDriveCode(cur)) {
          // la strada vicina entra già su una strada esistente: si prosegue
        } else if (cur !== code) {
          break;
        }
        r += inward[0];
        c += inward[1];
      }
    }
    this.connections.push({ ...conn, tiles: clean, incoming: true });
    this.rebuild();
    return true;
  }

  // -------------------------------------------------------------- scenari
  /**
   * Firma (o modifica) un contratto commerciale con una città vicina: vendita o
   * acquisto di energia, acqua o smaltimento rifiuti per 2 anni. Serve il
   * collegamento al confine per quella risorsa (WP-09): linea elettrica per
   * l'energia, tubo per l'acqua, strada (anche superstrada, rotaia o porto)
   * per i rifiuti; un porto o un aeroporto attivo rende globale la strada.
   */
  signDeal(neighbor: NeighborRef & { id?: string; name?: string }, resource: DealResource, mode: DealMode): boolean {
    if (!this.connectionFor(resource, neighbor)) return false;
    const existing = this.contracts.find((d) =>
      d.resource === resource && d.neighborX === neighbor.sx && d.neighborY === neighbor.sy);
    if (existing) {
      existing.mode = mode;
      existing.daysLeft = DEAL_DAYS;
      existing.neighborId = neighbor.id ?? existing.neighborId;
      existing.neighborName = neighbor.name ?? existing.neighborName;
      return true;
    }
    if (this.contracts.length >= MAX_DEALS) return false;
    this.contracts.push({
      neighborX: neighbor.sx, neighborY: neighbor.sy,
      neighborId: neighbor.id, neighborName: neighbor.name,
      resource, mode, daysLeft: DEAL_DAYS, rate: mode === 'sell' ? 1 : 0,
    });
    return true;
  }

  /** Cancella un contratto commerciale con una città vicina (penale di 300 §). */
  cancelDeal(neighborX: number, neighborY: number, resource: DealResource): boolean {
    const before = this.contracts.length;
    this.contracts = this.contracts.filter((d) =>
      !(d.resource === resource && d.neighborX === neighborX && d.neighborY === neighborY));
    if (this.contracts.length === before) return false;
    this.funds = Math.max(0, this.funds - BALANCE.finance.cancelDealFee);
    return true;
  }

  /** Porto o aeroporto attivo (zona servita da corrente e acqua): collegamento globale. */
  activePort(): boolean {
    if (this.portCache && this.portCache.gen === this.generated) return this.portCache.val;
    const areas = this.specialAreas().filter((a) => a.kind === 'seaport' || a.kind === 'airport');
    let val = false;
    if (areas.length) {
      const layers = this.siteLayers();
      val = areas.some((a) => a.tiles.length > 0 &&
        a.tiles.filter((i) => layers.powered[i] === 1 && layers.watered[i] === 1).length >= Math.ceil(a.tiles.length / 2));
    }
    this.portCache = { gen: this.generated, val };
    return val;
  }

  /** Vero se la città ha il collegamento al confine per quella risorsa verso il vicino. */
  connectionFor(resource: DealResource, neighbor: NeighborRef): boolean {
    return hasConnection(this.connections, resource, neighbor, this.activePort());
  }

  /** Termini dell'accordo con un vicino (WP-09): vendita dell'eccedenza o acquisto della carenza. */
  dealTerms(resource: DealResource, neighborFlow?: FlowLike | null): DealTerms {
    return dealTermsFrom(resource, this.lastFlow, this.garbage, neighborFlow ?? null, this.generated, this.dealsSince);
  }

  /** Dismiss Petitioner (WP-09): chiude la petizione senza rispondere, senza effetti. */
  dismissPetitioner(): boolean {
    if (!this.dialogs.includes('petition')) return false;
    this.dialogs = this.dialogs.filter((d) => d !== 'petition');
    return true;
  }

  /**
   * Rewards & Opportunities (WP-09): premi e proposte che la città può
   * ricevere, con disponibilità e attesa (dialogo aperto).
   */
  rewards(): RewardItem[] {
    const s = this.stats;
    const th = BALANCE.thresholds;
    const pop = s.population;
    const item = (id: DialogKind, title: string, desc: string, available: boolean): RewardItem => ({
      id, title, desc, available, pending: this.dialogs.includes(id), dialog: id,
    });
    return [
      item('gift_arco', 'City Arch gift',
        'The Foundation donates the City Arch, a monument: needs 3,000 residents and no arch yet.',
        this.arcoGift === 'idle' && !this.findBuildings('arco').length && pop > 3000),
      item('gift_fusion', 'S.C. 3000 Reactor',
        'A benefactor offers a fusion reactor and 60,000 § for the works: clean power for the whole city. Needs 4,000 residents and no reactor yet. You choose where to place it.',
        this.fusionGift === 'idle' && pop > 4000 &&
        (this.countBuildings('fusion') + this.countBuildings('fusion_plant') + this.countBuildings('nuclear')) === 0),
      item('gift_cash', "Citizens' donation",
        'With a neighborhood aura of 60 or more, citizens donate 10,000 § to the city.',
        s.aura >= th.hea.giftAura),
      item('offer', 'Regional offer',
        'A regional grant of 5,000 § to support city growth.',
        this.generated > BALANCE.rules.offerFrom),
      item('casino', 'Casino proposal',
        'Investors offer 15,000 § now, but crime rises and land value drops. Needs 2,500 residents and fewer than 4 business deals.',
        this.business < 4 && pop > 2500),
      item('prison', 'Prison proposal',
        'The state offers 12,000 § to host a prison: funds now, land value drops. Needs 6,000 residents and fewer than 4 business deals.',
        this.business < 4 && pop > 6000),
      item('petition', "Citizens' petition",
        'Citizens ask to cut residential taxes by 20%: the petition arrives when the rate is above 62%.',
        this.knobs[0] > 62 && pop > 300),
      item('garbage', 'Garbage emergency',
        'Trash above 70%: build a landfill or incinerator, or sign a deal to take it away.',
        this.garbage > BALANCE.rules.garbage.alert),
      item('deal_renegotiate', 'Deal renegotiation',
        'A neighbor asks to renegotiate the deals after a long time without changes.',
        (this.deals.power !== 0 || this.deals.water !== 0 || this.deals.garbage !== 0) &&
        this.generated - this.dealsSince > BALANCE.rules.dealRenegotiateDays),
    ];
  }

  /**
   * Impact Analysis (WP-09): stime per i 7 advisor prima e dopo la risposta
   * affermativa al dialogo (accettare la petizione, la proposta o il regalo).
   */
  impactAnalysis(dialog: DialogKind): ImpactLine[] {
    const s = this.stats;
    const line = (role: string, metric: string, before: number, after: number, unit: string, text: string): ImpactLine => {
      const b = Math.round(before);
      const a = Math.round(after);
      return { role, metric, before: b, after: a, delta: a - b, unit, text };
    };
    const same = (role: string, metric: string, value: number, unit: string) =>
      line(role, metric, value, value, unit, 'No direct effect expected.');
    const approval = (d: number, text: string) =>
      line('Health & Education', 'Approval', s.approval, Math.max(0, Math.min(100, s.approval + d)), '%', text);
    const funds = (d: number, text: string) => line('Finance', 'Funds', this.funds, this.funds + d, '§', text);
    const income = (d: number, text: string) => line('Finance', 'Income', s.income, Math.max(0, s.income + d), '§/day', text);
    const landValue = (d: number, text: string) => line('Planning', 'Land value', s.landValue, Math.max(0, Math.min(100, s.landValue + d)), '%', text);
    const crime = (d: number, text: string) => line('Safety', 'Crime', s.crime, Math.max(0, Math.min(100, s.crime + d)), '%', text);
    const pollution = (d: number, text: string) => line('Environment', 'Pollution', s.pollution, Math.max(0, Math.min(100, s.pollution + d)), '%', text);
    const traffic = (d: number, text: string) => line('Transport', 'Traffic', s.traffic, Math.max(0, Math.min(100, s.traffic + d)), '%', text);
    if (dialog === 'petition') {
      // effetti veri del motore: taglio delle tasse residenziali di 20 punti
      // (meno incassi per la quota residenziale), +4 di approvazione subito
      // dopo la risposta, +1 di valore del terreno dall'aliquota più bassa
      // (quota 0,05); il giorno dopo la formula delle tasse aggiunge altri 3
      // punti di approvazione. Traffico, inquinamento e criminalità non cambiano.
      const lv = s.landValue / 100;
      const taxCut = Math.max(1, Math.round(s.population * 0.55 * 0.2 * 2 * (0.8 + lv * 0.5)));
      return [
        income(-taxCut, 'Residential taxes cut by 20 points: the treasury takes in less each day.'),
        same('Transport', 'Traffic', s.traffic, '%'),
        same('Environment', 'Pollution', s.pollution, '%'),
        landValue(1, 'Lower taxes lift the land value a little (tax share 0.05).'),
        same('Safety', 'Crime', s.crime, '%'),
        approval(4, 'Citizens thank the mayor with 4 more approval points.'),
        same('Utilities', 'Power', s.powered, '%'),
      ];
    }
    if (dialog === 'garbage') {
      return [
        income(-Math.max(8, Math.round(s.income * 0.05)), 'A landfill or incinerator adds upkeep to the budget.'),
        traffic(1, 'Trucks hauling trash add a little traffic.'),
        pollution(2, 'Burning or burying trash adds some pollution.'),
        landValue(-3, 'A landfill lowers nearby land value.'),
        same('Safety', 'Crime', s.crime, '%'),
        approval(4, 'Solving the garbage emergency raises approval.'),
        same('Utilities', 'Power', s.powered, '%'),
      ];
    }
    if (dialog === 'offer') return [funds(5000, 'The regional grant pays 5,000 § into the treasury.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'casino') return [funds(15000, 'Investors pay 15,000 § up front.'), traffic(2, 'Visitors crowd the streets around the casino.'), pollution(1, 'More traffic adds a little smog.'), landValue(-4, 'A casino is not a welcome neighbor: land value drops.'), crime(3, 'Gambling brings more crime.'), approval(-2, 'Not every citizen likes the casino.'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'prison') return [funds(12000, 'The state pays 12,000 § to host the prison.'), traffic(1, 'Prison traffic adds a little congestion.'), same('Environment', 'Pollution', s.pollution, '%'), landValue(-3, 'Nobody wants a prison next door: land value drops.'), crime(-2, 'More cells keep criminals off the streets.'), approval(-2, 'Residents near the prison are not happy.'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'deal_renegotiate') return [funds(1200, 'Accepting pays 1,200 § and keeps the terms; refusing costs 1,500 §.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'gift_cash') return [funds(10000, 'Citizens donate 10,000 § to the city.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'gift_arco') return [same('Finance', 'Income', s.income, '§/day'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), landValue(3, 'The City Arch is a monument: land value rises.'), same('Safety', 'Crime', s.crime, '%'), approval(2, 'A new monument lifts civic pride.'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'gift_fusion') return [funds(60000, 'The benefactor pays 60,000 § for the works.'), income(-320, 'A 8,000-capacity plant adds 4% of its capacity in grid upkeep each day.'), same('Transport', 'Traffic', s.traffic, '%'), pollution(-3, 'Fusion power is clean: less smog.'), landValue(2, 'A modern reactor raises land value.'), same('Health & Education', 'Approval', s.approval, '%'), line('Utilities', 'Power', s.powered, Math.min(100, s.powered + 5), '%', 'Clean, steady power for the whole city.')];
    if (dialog === 'transport_strike') return [income(-Math.max(6, Math.round(s.income * 0.04)), 'Raising the transportation budget costs more each day.'), traffic(-6, 'Buses, subways and trains run again: traffic drops.'), pollution(-1, 'Less driving means cleaner air.'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'police_strike') return [income(-Math.max(4, Math.round(s.income * 0.025)), 'Raising the police budget costs more each day.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), landValue(1, 'Safer streets protect land value.'), crime(-4, 'Police back on duty: crime drops.'), approval(1, 'Citizens feel safer.'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'fire_strike') return [income(-Math.max(4, Math.round(s.income * 0.025)), 'Raising the fire budget costs more each day.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), landValue(1, 'Fire cover protects land value.'), line('Safety', 'Fires', s.fires, Math.max(0, s.fires - 2), 'tiles', 'Firefighters back on duty put fires out faster.'), approval(1, 'Citizens feel safer.'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog === 'deal_expired') return [income(-6, 'A trade contract has ended: part of the income stops.'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    // l'advisor consiglia soltanto: rispondere non cambia nulla nel motore
    if (dialog === 'advice') return [same('Finance', 'Income', s.income, '§/day'), same('Transport', 'Traffic', s.traffic, '%'), same('Environment', 'Pollution', s.pollution, '%'), same('Planning', 'Land value', s.landValue, '%'), same('Safety', 'Crime', s.crime, '%'), same('Health & Education', 'Approval', s.approval, '%'), same('Utilities', 'Power', s.powered, '%')];
    if (dialog.startsWith('disaster_')) return [
      line('Finance', 'Funds', this.funds, this.funds - (dialog === 'disaster_meltdown' || dialog === 'disaster_ufo' || dialog === 'disaster_tornado' ? 1500 : 0), '§', 'Repairs and damages cost money.'),
      same('Transport', 'Traffic', s.traffic, '%'),
      pollution(2, 'Smoke and debris dirty the air.'),
      landValue(-4, 'Damaged blocks lower land value.'),
      line('Safety', 'Fires', s.fires, s.fires + (dialog === 'disaster_fire' ? 3 : 0), 'tiles', 'The emergency keeps the safety services busy.'),
      approval(-6, 'Disasters hurt approval.'),
      same('Utilities', 'Power', s.powered, '%'),
    ];
    return [
      same('Finance', 'Income', s.income, '§/day'),
      same('Transport', 'Traffic', s.traffic, '%'),
      same('Environment', 'Pollution', s.pollution, '%'),
      same('Planning', 'Land value', s.landValue, '%'),
      same('Safety', 'Crime', s.crime, '%'),
      same('Health & Education', 'Approval', s.approval, '%'),
      same('Utilities', 'Power', s.powered, '%'),
    ];
  }

  /** Consiglio breve dell'advisor più urgente per il ticker (WP-09). */
  advisorTip(): string | null {
    const s = this.stats;
    const pop = s.population;
    if (this.zoneTiles.length > 0 && s.powered < 60) return 'Utilities advisor: power is short — build a plant and connect it';
    if (this.zoneTiles.length > 0 && s.watered < 60) return 'Utilities advisor: water is short — water towers and pipes';
    if (s.traffic > 70) return 'Transport advisor: traffic is gridlocked — add roads or a subway';
    if (s.pollution > 60) return 'Environment advisor: smog is rising — parks and green rules help';
    if (s.garbage > 60) return 'Environment advisor: trash is piling up — a landfill or incinerator is needed';
    if (s.waterPollution > 55) return 'Environment advisor: water pollution is high — build a treatment plant';
    if (s.crime > 45) return 'Safety advisor: crime is rising — police stations and a jail';
    if (s.education < 35 && pop > 0) return 'Education advisor: schools and libraries raise education';
    if (s.landValue < 35 && pop > 0) return 'Planning advisor: land value is low — parks and services help';
    if (this.funds < 0) return 'Finance advisor: the treasury is in the red — raise taxes or cut services';
    if (pop > 0 && s.approval < 45) return 'Advisor: approval is low — listen to citizens and improve services';
    return null;
  }

  /**
   * Fine anno (cap. 19, opzione Auto Budget): con il consulente finanziario
   * attivo i budget restano quelli dell'anno appena chiuso e la finestra del
   * bilancio si apre solo se il tesoro è in rosso.
   */
  endYear(): { openBudget: boolean } {
    if (!this.options.autoBudget) return { openBudget: false };
    return { openBudget: this.funds < 0 };
  }

  /** Proiezione di fine anno: (entrate − uscite) × 4 giorni al mese × mesi rimasti. */
  yearProjection(): number {
    return Math.round((this.stats.income - this.stats.expenses) * 4 * (12 - this.month));
  }

  /**
   * Tesoro giornaliero (cap. 65-67, p. 91): ogni giorno simulato il tesoro
   * riceve le entrate del giorno e paga le uscite, entrambe §/giorno come le
   * mostra il Budget. Restituisce la variazione applicata. Solo le uscite
   * possono portare i fondi sotto zero: gli acquisti controllano il tesoro a
   * parte.
   */
  settleDay(): number {
    const net = this.stats.income - this.stats.expenses;
    this.funds += net;
    return net;
  }

  /**
   * Chiede un prestito (cap. 88-89): importo tra 1.000 e 50.000 §, massimo 3
   * prestiti attivi, rata mensile entro il 25% delle entrate della città.
   */
  takeLoan(amount: number): { ok: boolean; message?: string } {
    const fl = BALANCE.finance.loans;
    if (!Number.isFinite(amount) || amount < fl.min || amount > fl.max) {
      return { ok: false, message: `Loans range from ${fl.min.toLocaleString('en-US')} to ${fl.max.toLocaleString('en-US')} §` };
    }
    if (this.loans.length >= fl.maxLoans) {
      return { ok: false, message: `At most ${fl.maxLoans} loans can be active` };
    }
    const r = fl.rateAnnual / 12;
    const n = fl.months;
    const payment = Math.round((amount * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1));
    // la rata non può superare la quota dei ricavi (25%): vale anche a città
    // nuova, quando il reddito non è ancora stato calcolato (income 0)
    const income = this.stats.income;
    const share = Math.round(fl.maxShareOfIncome * 100);
    const need = Math.ceil(payment / fl.maxShareOfIncome);
    if (income <= 0 || payment > income * fl.maxShareOfIncome) {
      const why = income > 0
        ? `The monthly payment (${payment} §) would exceed ${share}% of the city income (${Math.round(income)} §/day)`
        : `The city has no income yet: the monthly payment (${payment} §) would exceed ${share}% of the city income`;
      return { ok: false, message: `${why}: raise income to ${need.toLocaleString('en-US')} §/day or borrow less` };
    }
    this.loans.push({ principal: amount, payment, monthsLeft: n, rate: fl.rateAnnual });
    this.funds += amount;
    return { ok: true };
  }

  /** Rimborsa subito il capitale residuo di un prestito (se i fondi bastano). */
  repayLoan(index: number): boolean {
    const ln = this.loans[index];
    if (!ln) return false;
    if (this.funds < ln.principal) return false;
    this.funds -= ln.principal;
    this.loans.splice(index, 1);
    return true;
  }

  /** Rata mensile dei prestiti: si paga ogni 4 giorni (un mese), il capitale cala. */
  private payLoansMonthly(): number {
    let paid = 0;
    const kept: CityLoan[] = [];
    for (const ln of this.loans) {
      const interest = ln.principal * (ln.rate / 12);
      const due = Math.min(ln.payment, Math.round(ln.principal + interest));
      paid += due;
      ln.principal = Math.max(0, Math.round((ln.principal - (due - interest)) * 100) / 100);
      ln.monthsLeft--;
      if (ln.monthsLeft > 0 && ln.principal > 0.5) kept.push(ln);
    }
    this.loans = kept;
    return paid;
  }

  /** Vero se il tile è mare aperto (acqua salata): serve a dissalatori e pompe. */
  isSeaAt(row: number, col: number): boolean {
    if (!this.inBounds(row, col)) return false;
    if (!isWater(this.terrain.tiles[this.idx(row, col)])) return false;
    return isSeaWater(this.seed, this.sx * SECTOR_W + col, this.sy * SECTOR_H + row);
  }

  // --------------------------------------------- Building Architect Plus (cap. 34)
  /** Tipo di edificio per un progetto personalizzato dell'architetto. */
  customBuildingType(cb: CustomBuilding): BuildingType {
    return {
      key: 'custom' as Exclude<BuildingKey, ZoneType>,
      label: cb.name,
      short: cb.name.slice(0, 5).toUpperCase(),
      category: 'gift',
      size: cb.size,
      cost: cb.cost,
      upkeep: cb.upkeep,
      power: cb.power,
      water: cb.water,
      pollution: cb.pollution,
      radius: cb.landmark ? 60 : 24,
      jobs: cb.jobs,
      color: cb.color,
      accent: cb.accent,
      landmark: cb.landmark,
      desc: 'Designed with Building Architect Plus.',
    };
  }

  /** Normalizza i campi di un progetto dell'architetto (usata da add e replace). */
  private cleanCustom(def: Omit<CustomBuilding, 'id'>):
    { ok: boolean; message?: string; value?: Omit<CustomBuilding, 'id'> } {
    return cleanCustomBuilding(def);
  }

  /** Salva un progetto dell'architetto: nome, misure, colori, costi, parametri e design a blocchi. */
  addCustomBuilding(def: Omit<CustomBuilding, 'id'>): { ok: boolean; id?: number; message?: string } {
    const clean = this.cleanCustom(def);
    if (!clean.ok || !clean.value) return { ok: false, message: clean.message };
    let id = -1;
    for (let k = 0; k < MAX_CUSTOM; k++) {
      if (!this.customBuildings.some((b) => b.id === k)) { id = k; break; }
    }
    if (id < 0) return { ok: false, message: 'At most 10 custom buildings' };
    this.customBuildings.push({ ...clean.value, id });
    this.customBuildings.sort((a, b) => a.id - b.id);
    return { ok: true, id };
  }

  /** Sovrascrive un progetto esistente (Load + Save nell'editor): stesso id, edifici invariati. */
  replaceCustomBuilding(id: number, def: Omit<CustomBuilding, 'id'>): { ok: boolean; message?: string } {
    const idx = this.customBuildings.findIndex((b) => b.id === id);
    if (idx < 0) return { ok: false, message: 'Custom building not found' };
    const clean = this.cleanCustom(def);
    if (!clean.ok || !clean.value) return { ok: false, message: clean.message };
    const sizeBefore = this.customBuildings[idx].size;
    this.customBuildings[idx] = { ...clean.value, id };
    // se la misura cambia, le sostituzioni con la vecchia misura non valgono più
    if (clean.value.size !== sizeBefore) {
      for (const key of [...this.replacements.keys()]) {
        if (this.replacements.get(key) === id && buildingType(key).size !== clean.value.size) this.replacements.delete(key);
      }
    }
    return { ok: true };
  }

  /** Elimina un progetto personalizzato se non ci sono suoi edifici in città. */
  removeCustomBuilding(id: number): boolean {
    const code = CUSTOM_CODE_BASE + id;
    for (let i = 0; i < TILE; i++) if (this.types[i] === code) return false;
    const before = this.customBuildings.length;
    this.customBuildings = this.customBuildings.filter((b) => b.id !== id);
    if (this.activeCustom) this.activeCustom = this.activeCustom.filter((x) => x !== id);
    for (const key of [...this.replacements.keys()]) if (this.replacements.get(key) === id) this.replacements.delete(key);
    return this.customBuildings.length < before;
  }

  /** Vero se il progetto è nella lista attiva della città (null = tutti attivi). */
  customActive(id: number): boolean {
    if (!this.customBuildings.some((b) => b.id === id)) return false;
    return this.activeCustom === null || this.activeCustom.includes(id);
  }

  /** Imposta la lista attiva dei progetti ("User-Made Buildings" di City Options). */
  setActiveCustom(ids: number[]): void {
    const valid = new Set(this.customBuildings.map((b) => b.id));
    this.activeCustom = [...new Set(ids.filter((id) => Number.isInteger(id) && valid.has(id)))].sort((a, b) => a - b);
  }

  /** Ripristina "tutti i progetti attivi". */
  activateAllCustom(): void {
    this.activeCustom = null;
  }

  /** Progetto che sostituisce un tipo di edificio (null se nessuno o non più valido). */
  replacementFor(key: Exclude<BuildingKey, ZoneType>): CustomBuilding | null {
    const id = this.replacements.get(key);
    if (id === undefined) return null;
    const cb = this.customBuildings.find((b) => b.id === id);
    if (!cb || cb.size !== buildingType(key).size) return null;
    return cb;
  }

  /**
   * Sostituzione singola (WP-08): un progetto rimpiazza tutti gli edifici di un
   * tipo con la stessa misura (4×4 solo con progetti 4×4); null ripristina.
   */
  replaceBuilding(key: Exclude<BuildingKey, ZoneType>, id: number | null): { ok: boolean; message?: string } {
    if (id === null) { this.replacements.delete(key); return { ok: true }; }
    const cb = this.customBuildings.find((b) => b.id === id);
    if (!cb) return { ok: false, message: 'Custom building not found' };
    if (!this.customActive(id)) return { ok: false, message: 'Design is not in the active user-made buildings list' };
    const size = buildingType(key).size;
    if (cb.size !== size) {
      return { ok: false, message: `A ${cb.size}×${cb.size} design replaces only ${cb.size}×${cb.size} buildings` };
    }
    this.replacements.set(key, id);
    return { ok: true };
  }

  /** Ripristina l'aspetto originale di un tipo di edificio (Revert). */
  revertReplacement(key: Exclude<BuildingKey, ZoneType>): boolean {
    return this.replacements.delete(key);
  }

  /** Sostituzione multipla: tutti i tipi di edificio del catalogo della stessa misura. */
  replaceAllOfSize(id: number): number {
    const cb = this.customBuildings.find((b) => b.id === id);
    if (!cb || !this.customActive(id)) return 0;
    let count = 0;
    for (const key of Object.keys(BUILDING_CODE) as Exclude<BuildingKey, ZoneType>[]) {
      if (buildingType(key).size !== cb.size) continue;
      this.replacements.set(key, id);
      count++;
    }
    return count;
  }

  /** Toglie tutte le sostituzioni (Revert di tutti i tipi). */
  revertAllReplacements(): number {
    const n = this.replacements.size;
    this.replacements.clear();
    return n;
  }

  /**
   * Controlla dove verrebbe posato un edificio e se si può piazzare lì:
   * l'origine è il tile sotto il cursore (niente scatto a una griglia n×n,
   * così un 2×2 entra anche negli angoli delle strade); usato dal motore e
   * dall'anteprima dell'impronta a terra (misura n×n).
   */
  canPlaceBuilding(key: Exclude<BuildingKey, ZoneType>, row: number, col: number, free = false): BuildingPlan {
    const bt = buildingType(key);
    // i controlli di posa valgono per la famiglia: uno stile d'epoca ha le stesse regole
    const bk = baseKeyOf(key);
    const n = bt.size;
    if (!this.inBounds(row, col)) return { ok: false, origin: { row, col }, size: n, message: 'Outside the city limits' };
    const rows = row;
    const cols = col;
    const origin = { row: rows, col: cols };
    const o = rows * MAP_W + cols;
    const fail = (message: string): BuildingPlan => ({ ok: false, origin, size: n, message });
    // invenzioni (pp. 50-53, 185-193): prima dell'anno di invenzione non si costruisce
    const invented = inventionYear(key);
    if (invented !== null && this.year < invented) return fail(`Not invented yet (available in ${invented})`);
    for (let dy = 0; dy < n; dy++) {
      for (let dx = 0; dx < n; dx++) {
        if (!this.inBounds(rows + dy, cols + dx)) return fail('Outside the city limits');
        const i = this.idx(rows + dy, cols + dx);
        const t = this.types[i];
        if (isRoadCode(t) || (t >= 7 && !isZoneCode(t))) return fail('Needs empty tiles');
        const tt = this.terrain.tiles[i];
        const onWater = isWater(tt);
        if (onWater && bk !== 'seaport' && bk !== 'pump' && bk !== 'marina') return fail('You cannot build on water');
        if (tt === T.ROCK || tt === T.SNOW) return fail('Rock cannot be built on');
        if (tt === T.HIGHWAY || tt === T.RAIL) return fail('Regional routes cannot be built over');
      }
    }
    if (bt.landmark) {
      let nLand = 0;
      for (const b of this.buildings.values()) if (bt_landmark(b.bt)) nLand++;
      if (nLand >= BALANCE.rules.maxLandmarks) return fail(`Maximum ${BALANCE.rules.maxLandmarks} landmarks per city`);
    }
    if (!free && this.funds < bt.cost) return fail('Insufficient funds (' + bt.cost.toLocaleString('en-US') + ')');
    if (bk === 'seaport' || bk === 'pump' || bk === 'desalination' || bk === 'marina' || bk === 'lighthouse' || bk === 'hydro') {
      let nearWater = false, nearSea = false, nearFresh = false;
      for (let dy = -2; dy < n + 2; dy++) for (let dx = -2; dx < n + 2; dx++) {
        const rr = rows + dy, cc = cols + dx;
        if (!this.inBounds(rr, cc) || !isWater(this.terrain.tiles[this.idx(rr, cc)])) continue;
        nearWater = true;
        if (isSeaWater(this.seed, this.sx * SECTOR_W + cc, this.sy * SECTOR_H + rr)) nearSea = true;
        else nearFresh = true;
      }
      if (bk === 'desalination') {
        if (!nearSea) return fail('A desalination plant must be near the sea');
      } else if (bk === 'hydro') {
        // idroelettrico: vuole il fiume o il lago, non il mare
        if (!nearFresh) return fail(nearWater ? 'A hydro plant needs fresh water (river or lake)' : 'A hydro plant must be on a river or the lake');
      } else if (bk === 'lighthouse') {
        if (!nearSea) return fail('A lighthouse must be on the coast');
      } else if (bk === 'pump') {
        // la stazione di pompaggio vuole acqua dolce: sul mare serve un dissalatore
        if (!nearFresh) {
          return fail(nearWater ? 'A pumping station needs fresh water (build a desalination plant on the sea)' : 'Must be near a river or the lake');
        }
      } else if (!nearWater) {
        return fail(bk === 'marina' ? 'A marina must be near water' : 'Must be near a river or the sea');
      }
    }
    // trasporti pubblici: fermata bus su strada, stazione metro su binario,
    // raccordo metro-rotaia su binario + rotaia, on-ramp su angolo superstrada/strada
    if (bk === 'busstop' && !this.neighbor4(o, n, (j) => isAccessRoad(this.types[j]))) {
      return fail('A bus stop needs a street, road or avenue beside it');
    }
    if (bk === 'subway' && !this.neighbor4(o, n, (j) => this.subway[j] === 1)) {
      return fail('A subway station needs a subway rail beside it');
    }
    if (bk === 'subway_rail' &&
        !(this.neighbor4(o, n, (j) => this.roadKindAt(j) === 'railtrack') && this.neighbor4(o, n, (j) => this.subway[j] === 1))) {
      return fail('A subway-to-rail link needs a rail track and a subway rail beside it');
    }
    if (bk === 'onramp' && !this.onRampCorner(rows, cols, n)) {
      return fail('An on-ramp needs a highway on one side and a road on a perpendicular side');
    }
    return { ok: true, origin, size: n };
  }

  /** Vero se un tile del blocco n×n tocca di lato un tile che passa il controllo. */
  private neighbor4(o: number, n: number, test: (j: number) => boolean): boolean {
    const row = Math.floor(o / MAP_W), col = o % MAP_W;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const r = row + dy, c = col + dx;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (!this.inBounds(rr, cc)) continue;
        if (test(rr * MAP_W + cc)) return true;
      }
    }
    return false;
  }

  /** Angolo della rampa: una superstrada di lato e una strada (o superstrada) perpendicolare. */
  private onRampCorner(row: number, col: number, n: number): boolean {
    const kind = (rr: number, cc: number) => (this.inBounds(rr, cc) ? this.roadKindAt(rr * MAP_W + cc) : null);
    const hw = (rr: number, cc: number) => kind(rr, cc) === 'highway';
    const drive = (rr: number, cc: number) => {
      const k = kind(rr, cc);
      return k === 'street' || k === 'road' || k === 'avenue' || k === 'highway';
    };
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const r = row + dy, c = col + dx;
      const hH = hw(r, c - 1) || hw(r, c + 1);
      const hV = hw(r - 1, c) || hw(r + 1, c);
      const dH = drive(r, c - 1) || drive(r, c + 1);
      const dV = drive(r - 1, c) || drive(r + 1, c);
      if ((hH && dV) || (hV && dH)) return true;
    }
    return false;
  }

  /** Controlla dove verrebbe posato un edificio dell'architetto (origine = tile del cursore). */
  canPlaceCustomBuilding(id: number, row: number, col: number): BuildingPlan {
    const cb = this.customBuildings.find((b) => b.id === id);
    if (!cb) return { ok: false, origin: { row, col }, size: 1, message: 'Custom building not found' };
    const n = cb.size;
    if (!this.inBounds(row, col)) return { ok: false, origin: { row, col }, size: n, message: 'Outside the city limits' };
    const rows = row;
    const cols = col;
    const origin = { row: rows, col: cols };
    const fail = (message: string): BuildingPlan => ({ ok: false, origin, size: n, message });
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      if (!this.inBounds(rows + dy, cols + dx)) return fail('Outside the city limits');
      const i = this.idx(rows + dy, cols + dx);
      if (this.types[i] !== 0) return fail('Needs empty tiles');
      const ter = this.terrain.tiles[i];
      if (ter === T.WATER || ter === T.RIVER) return fail('You cannot build on water');
      if (ter === T.ROCK) return fail('Rock cannot be built on');
    }
    if (cb.landmark) {
      let nLand = 0;
      for (const b of this.buildings.values()) if (bt_landmark(b.bt)) nLand++;
      if (nLand >= BALANCE.rules.maxLandmarks) return fail(`Maximum ${BALANCE.rules.maxLandmarks} landmarks per city`);
    }
    if (this.funds < cb.cost) return fail('Insufficient funds (' + cb.cost.toLocaleString('en-US') + ')');
    return { ok: true, origin, size: n };
  }

  /** Piazza un edificio personalizzato sulla griglia, pagando il costo del progetto. */
  placeCustomBuilding(id: number, row: number, col: number): { changed: boolean; cost: number; message?: string } {
    const cb = this.customBuildings.find((b) => b.id === id);
    if (!cb) return { changed: false, cost: 0, message: 'Custom building not found' };
    const plan = this.canPlaceCustomBuilding(id, row, col);
    if (!plan.ok) return { changed: false, cost: 0, message: plan.message };
    const n = cb.size;
    const o = plan.origin.row * MAP_W + plan.origin.col;
    const code = CUSTOM_CODE_BASE + cb.id;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const i = o + dy * MAP_W + dx;
      this.removeEmpty(i);
      this.types[i] = code;
      this.clearTrees(i);
    }
    if (!this.ages.has(o)) this.ages.set(o, this.generated);
    this.rebuild();
    this.funds -= cb.cost;
    return { changed: true, cost: cb.cost };
  }

  // ------------------------------------------------------ trucchi e segreti (App. A)
  /** Applica un codice segreto digitato in gioco. */
  applyCheat(code: string): { ok: boolean; message: string } {
    const key = code.trim().toLowerCase();
    if (key === 'goldenkey') {
      this.funds += 10000;
      return { ok: true, message: 'Secret accepted: the treasury receives 10,000 §.' };
    }
    if (key === 'greencity') {
      this.garbage = 0;
      this.knobs[23] = 100;
      this.knobs[28] = 100;
      this.stats.approval = Math.min(100, this.stats.approval + 10);
      return { ok: true, message: 'Secret accepted: green rules at 100%, trash cleared and approval rises.' };
    }
    if (key === 'boomtown') {
      this.knobs[10] = 100;
      this.knobs[11] = 100;
      this.knobs[12] = 100;
      this.funds += 5000;
      return { ok: true, message: 'Secret accepted: R, C and I subsidies at 100% and 5,000 §.' };
    }
    if (key === 'calmharbor') {
      this.activeDisaster = null;
      this.disasterShield = 480;
      return { ok: true, message: 'Secret accepted: no disasters for 480 days.' };
    }
    return { ok: false, message: 'Unknown secret code.' };
  }

  /** Avvia uno scenario creato dal sindaco o dal Scenario Creator (cap. 33, WP-10). */
  startCustomScenario(def: ScenarioDef): boolean {
    const clean = cleanScenarioDef(def);
    if (!clean.ok || !clean.def) return false;
    const cleanDef: ScenarioDef = { ...clean.def, id: 'custom' };
    this.scenario = { id: 'custom', started: this.generated, status: 'active', custom: cleanDef };
    this.dialogs = this.dialogs.filter((d) => d !== 'scenario_won' && d !== 'scenario_lost');
    this.beginScenarioRuntime(cleanDef);
    return true;
  }

  /** Avvia uno scenario della libreria: semplice (goal + target) o con script a comandi. */
  startScenario(id: string): boolean {
    const def = scenarioById(id);
    if (!def) return false;
    this.scenario = { id: def.id, started: this.generated, status: 'active' };
    this.dialogs = this.dialogs.filter((d) => d !== 'scenario_won' && d !== 'scenario_lost');
    this.beginScenarioRuntime(def);
    return true;
  }

  /** Avvia uno scenario salvato nella libreria della città (resta riconoscibile dopo il salvataggio). */
  startLibraryScenario(id: string): boolean {
    const def = this.scenarioLibrary.find((d) => d.id === id);
    if (!def) return false;
    this.scenario = { id: def.id, started: this.generated, status: 'active', custom: def };
    this.dialogs = this.dialogs.filter((d) => d !== 'scenario_won' && d !== 'scenario_lost');
    this.beginScenarioRuntime(def);
    return true;
  }

  /** Prepara il runtime di uno scenario a script ed esegue Add Goals e Add Ranks. */
  private beginScenarioRuntime(def: ScenarioDef): void {
    this.scriptNews = null;
    if (!def.script) { this.scenarioRuntime = null; return; }
    const rt = new ScenarioRuntime(def.script, freshRuntime());
    rt.start(this.scenarioCtx());
    this.scenarioRuntime = rt.state;
  }

  /** Richieste dello script all'interfaccia (velocità, vista, suono): CityGame le consuma. */
  takeScenarioRequests(): { speed: 1 | 2 | 3 | null; view: { row: number; col: number; zoom?: number } | null; sound: ScriptSound | null } {
    const out = { speed: this.scenarioSpeed, view: this.scenarioView, sound: this.scenarioSound };
    this.scenarioSpeed = null;
    this.scenarioView = null;
    this.scenarioSound = null;
    return out;
  }

  stopScenario() {
    this.scenario = null;
    this.scenarioRuntime = null;
    this.scriptNews = null;
    this.dialogs = this.dialogs.filter((d) => d !== 'scenario_won' && d !== 'scenario_lost');
  }

  /** Salva uno scenario nella libreria della città (fino a 8); stesso id = lo sostituisce. */
  saveScenarioToLibrary(raw: Partial<ScenarioDef>): { ok: boolean; message?: string; id?: string } {
    const clean = cleanScenarioDef(raw);
    if (!clean.ok || !clean.def) return { ok: false, message: clean.message };
    const def = clean.def;
    const idx = this.scenarioLibrary.findIndex((x) => x.id === def.id);
    if (idx >= 0) this.scenarioLibrary[idx] = def;
    else if (this.scenarioLibrary.length >= 8) return { ok: false, message: 'At most 8 saved scenarios: remove one first.' };
    else this.scenarioLibrary.push(def);
    return { ok: true, id: def.id };
  }

  removeScenarioFromLibrary(id: string): boolean {
    const before = this.scenarioLibrary.length;
    this.scenarioLibrary = this.scenarioLibrary.filter((x) => x.id !== id);
    return this.scenarioLibrary.length < before;
  }

  /** Dati della città per i comandi Get dello script (cap. 33, comandi dati città e strutture). */
  scenarioData(src: DataSource, arg?: string): number {
    const s = this.stats;
    switch (src) {
      case 'aura': return s.aura;
      case 'crime': return s.crime;
      case 'landValue': return s.landValue;
      case 'months': return Math.floor((this.generated - (this.scenario?.started ?? this.generated)) / DAYS_PER_MONTH);
      case 'pollutionAir': return s.pollution;
      case 'pollutionWater': return s.waterPollution;
      case 'pollutionGarbage': return s.garbage;
      case 'population': return s.population;
      case 'jobs': return s.jobs;
      case 'approval': return s.approval;
      case 'funds': return Math.round(this.funds);
      case 'rciR': return this.rci[0];
      case 'rciC': return this.rci[1];
      case 'rciI': return this.rci[2];
      case 'taxR': return this.knobs[0];
      case 'taxC': return this.knobs[1];
      case 'taxI': return this.knobs[2];
      case 'surplusPower': return Math.round(this.lastFlow.power);
      case 'surplusWater': return Math.round(this.lastFlow.water);
      case 'debt': return Math.round(this.loans.reduce((a, l) => a + l.principal, 0));
      case 'traffic': return s.traffic;
      case 'day': return this.generated;
      case 'month': return this.month;
      case 'year': return this.year;
      case 'count': return arg ? this.countBuildings(arg as Exclude<BuildingKey, ZoneType>) : 0;
      case 'unpowered': {
        const layers = this.siteLayers();
        return [...this.buildings.values()].filter((b) => b.bt.power <= 0 && !layers.poweredBuildings.has(b.o)).length;
      }
      case 'unwatered': {
        const layers = this.siteLayers();
        return [...this.buildings.values()].filter((b) => b.bt.water <= 0 && baseKeyOf(b.key) !== 'water' && !layers.waterBuildings.has(b.o)).length;
      }
      case 'businessDeals': return this.business;
      case 'dealActive': return arg && this.contracts.some((d) => d.resource === arg) ? 1 : 0;
      case 'ordinance': { const i = Number(arg); return Number.isInteger(i) && i >= 0 && i < KNOB_COUNT ? this.knobs[i] ?? 0 : 0; }
      default: return 0;
    }
  }

  /** Contesto dello scenario a script: dati, numeri deterministici e azioni sulla città. */
  private scenarioCtx(): ScenarioContext {
    return {
      day: () => this.generated,
      random: (path: string) => makeRng(`${this.seed}:${this.sx}:${this.sy}:sc:${this.generated}:${path}`)(),
      data: (src, arg) => this.scenarioData(src, arg),
      disaster: (kind) => { this.disaster(kind); },
      dispatch: (kind) => {
        if (kind === 'crop') {
          const ad = this.activeDisaster;
          this.cropDuster(ad ? ad.r : Math.floor(MAP_H / 2), ad ? ad.c : Math.floor(MAP_W / 2));
        } else {
          this.dispatch(kind);
        }
      },
      reward: (amount) => { if (Number.isFinite(amount) && amount > 0) this.funds += Math.min(100000, Math.round(amount)); },
      ticker: (text, priority) => { this.scriptNews = { text: text.slice(0, 120), priority, until: this.generated + 12 }; },
      dialog: () => {
        // il testo del dialogo è nello stato del runtime (scenarioRuntime.dialogText)
        if (!this.dialogs.includes('news')) this.dialogs.push('news');
      },
      message: (text) => {
        this.calendarNews = text.slice(0, 120);
        this.calendarNewsBody = text.slice(0, 120);
        this.calendarNewsUntil = this.generated + 12;
      },
      speed: (speed) => { this.scenarioSpeed = speed; },
      view: (row, col, zoom) => { this.scenarioView = { row, col, ...(zoom !== undefined ? { zoom } : {}) }; },
      sound: (kind) => { this.scenarioSound = kind; },
      end: () => { /* l'esito vive nello stato del runtime (ended e result) */ },
    };
  }

  /** Avanzamento e giorni rimasti dello scenario attivo (null se non c'è). */
  scenarioInfo(): {
    def: ScenarioDef; current: number; target: number; ratio: number; daysLeft: number;
    goals?: RuntimeGoal[]; result?: string | null;
  } | null {
    if (!this.scenario) return null;
    const def = this.scenario.custom ?? scenarioById(this.scenario.id);
    if (!def) return null;
    const daysLeft = Math.max(0, def.months * DAYS_PER_MONTH - (this.generated - this.scenario.started));
    if (def.script) {
      const rt = this.scenarioRuntime ?? freshRuntime();
      const total = rt.goals.length;
      const done = rt.goals.filter((g) => g.done).length;
      return { def, current: done, target: Math.max(1, total), ratio: total ? done / total : 0, daysLeft, goals: rt.goals, result: rt.result };
    }
    const prog = evalScenario(def, { ...this.stats, funds: this.funds });
    return { def, ...prog, daysLeft };
  }

  // -------------------------------------------------------------- accessors
  idx(row: number, col: number) {
    return row * MAP_W + col;
  }
  inBounds(row: number, col: number) {
    return row >= 0 && col >= 0 && row < MAP_H && col < MAP_W;
  }
  isLand(row: number, col: number) {
    return this.inBounds(row, col) && !isWater(this.terrain.tiles[this.idx(row, col)]);
  }
  /** Terra su cui si può costruire: né acqua né roccia. */
  isBuildable(row: number, col: number) {
    return this.isLand(row, col) && this.terrain.tiles[this.idx(row, col)] !== T.ROCK;
  }
  /** Infrastruttura regionale pre-costruita (autostrada o ferrovia): non si distrugge. */
  isRegionalRoute(i: number): boolean {
    const t = this.terrain.tiles[i];
    return t === T.HIGHWAY || t === T.RAIL;
  }
  /** Galleria: strada o binario costruito sotto la montagna (roccia o neve). */
  isTunnel(i: number): boolean {
    if (!isRoadCode(this.types[i])) return false;
    const t = this.terrain.tiles[i];
    return t === T.ROCK || t === T.SNOW;
  }
  /** Ponte: strada o binario sull'acqua (impalcato alla quota della riva). */
  isBridge(i: number): boolean {
    if (!isRoadCode(this.types[i])) return false;
    const t = this.terrain.tiles[i];
    return t === T.WATER || t === T.RIVER;
  }
  /** Vero se il tile è percorribile da auto: strada costruita o autostrada regionale. */
  isDriveAt(i: number): boolean {
    if (isDriveCode(this.types[i])) return true;
    return this.types[i] === 0 && this.terrain.tiles[i] === T.HIGHWAY;
  }
  /** Vero se il tile è una strada o ferrovia (costruita o regionale). */
  isTransportAt(i: number): boolean {
    if (isRoadCode(this.types[i])) return true;
    if (this.types[i] !== 0) return false;
    const t = this.terrain.tiles[i];
    return t === T.HIGHWAY || t === T.RAIL;
  }
  /** Codice di trasporto del tile, anche per le infrastrutture regionali. */
  roadKindAt(i: number): RoadVariant | null {
    const k = roadKindOf(this.types[i]);
    if (k) return k;
    if (this.types[i] !== 0) return null;
    const t = this.terrain.tiles[i];
    if (t === T.HIGHWAY) return 'highway';
    if (t === T.RAIL) return 'railtrack';
    return null;
  }
  /**
   * Accesso stradale delle zone (stile SimCity 3000): una strada, via o viale
   * entro 3 tile in linea d'aria basta a far sviluppare il lotto; anche una
   * strada costruita che si collega a un'autostrada regionale dà accesso.
   */
  hasRoadAccess(i: number, radius = BALANCE.rules.roadAccessRadius): boolean {
    const row = Math.floor(i / MAP_W);
    const col = i % MAP_W;
    for (let d = 1; d <= radius; d++) {
      for (let dr = -d; dr <= d; dr++) {
        const dc = d - Math.abs(dr);
        for (const sx of dc === 0 ? [0] : [dc, -dc]) {
          const rr = row + dr;
          const cc = col + sx;
          if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
          if (isAccessRoad(this.types[rr * MAP_W + cc])) return true;
        }
      }
    }
    return false;
  }
  zoneOf(i: number): ZoneType | null {
    return zoneOfCode(this.types[i]);
  }
  densityOf(i: number): 0 | 1 | 2 {
    return densityOfCode(this.types[i]);
  }
  levelOf(i: number) {
    return this.levA[i] + this.levB[i] + this.levR[i] + this.levC[i];
  }
  buildingType(key: Exclude<BuildingKey, ZoneType>) {
    return buildingType(key);
  }
  /** Valore dell'area (0..1) attorno a un tile: decide quali edifici crescono nel quartiere. */
  valueAt(row: number, col: number): number {
    if (row < 0 || col < 0 || row >= MAP_H || col >= MAP_W) return 0.3;
    const bw = Math.max(1, MAP_W >> 3);
    return this.localValue[(row >> 3) * bw + (col >> 3)] ?? 0.3;
  }

  /** Ricalcola il valore del quartiere: parchi, servizi e monumenti alzano, fabbriche e centrali abbassano. */
  private updateLocalValue() {
    const GB = Math.max(1, MAP_W >> 3);
    const GH = Math.max(1, MAP_H >> 3);
    const v = new Float32Array(GB * GH).fill(0.3);
    const add = (br: number, bc: number, rad: number, w: number) => {
      const r0 = Math.max(0, br - rad), r1 = Math.min(GH - 1, br + rad);
      const c0 = Math.max(0, bc - rad), c1 = Math.min(GB - 1, bc + rad);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const d = Math.hypot(r - br, c - bc);
        if (d <= rad) v[r * GB + c] += w * (1 - d / (rad + 1));
      }
    };
    for (const b of this.buildings.values()) {
      const br = Math.floor(Math.floor(b.o / MAP_W) / 8);
      const bc = Math.floor((b.o % MAP_W) / 8);
      const rad = Math.max(1, Math.ceil((b.bt.radius || 12) / 8));
      if (baseKeyOf(b.key) === 'park' || baseKeyOf(b.key) === 'plaza') add(br, bc, rad, 0.24);
      else if (baseKeyOf(b.key) === 'large_park' || baseKeyOf(b.key) === 'sports_park') add(br, bc, rad, 0.24);
      else if (baseKeyOf(b.key) === 'small_park' || baseKeyOf(b.key) === 'fountain' || baseKeyOf(b.key) === 'park_pond') add(br, bc, rad, 0.16);
      else if (baseKeyOf(b.key) === 'playground' || baseKeyOf(b.key) === 'zoo' || baseKeyOf(b.key) === 'marina' || baseKeyOf(b.key) === 'college') add(br, bc, rad, 0.18);
      else if (baseKeyOf(b.key) === 'jail') add(br, bc, rad, -0.42);
      else if (b.bt.landmark) add(br, bc, rad + 1, 0.32);
      // la penalità locale degli edifici inquinanti si ferma a 6 blocchi (0,16 × inquinamento):
      // la centrale a carbone toglie 0,12 e non spegne le zone a densità media
      else if (b.bt.pollution > 0.25) add(br, bc, Math.min(6, rad), -0.16 * b.bt.pollution);
      else if (b.bt.category === 'civic') add(br, bc, rad, 0.07);
      else if (b.bt.category === 'power' || b.bt.category === 'utility') add(br, bc, rad, -0.05);
    }
    // zone speciali: discarica, aeroporto e porto abbassano il valore del quartiere (NIMBY)
    for (const a of this.specialAreas()) {
      const br = Math.floor(Math.floor(a.o / MAP_W) / 8);
      const bc = Math.floor((a.o % MAP_W) / 8);
      const rad = Math.min(4, Math.max(1, Math.ceil(a.tiles.length / 8)));
      if (a.kind === 'landfill') add(br, bc, rad + 1, -0.4);
      else if (a.kind === 'airport') add(br, bc, rad + 1, -0.3);
      else add(br, bc, rad, -0.15);
    }
    for (const i of this.zoneTiles) {
      const lvl = this.levelOf(i);
      if (lvl <= 0) continue;
      const g = (Math.floor(i / MAP_W) >> 3) * GB + ((i % MAP_W) >> 3);
      v[g] += (this.zoneOf(i) === 'i' ? -0.014 : 0.022) * lvl;
    }
    const global = this.stats.landValue ? this.stats.landValue / 100 : 0.3;
    for (let i = 0; i < v.length; i++) {
      const x = v[i] * 0.72 + global * 0.38;
      v[i] = x < 0 ? 0 : x > 1 ? 1 : x;
    }
    this.localValue = v;
  }
  get population() {
    return this.stats.population;
  }

  private blankStats(): CityStats {
    return {
      population: 0, rci: [0.1, 0, 0], funds: this.funds, date: { year: this.year, month: this.month },
      power: { supplied: 0, demand: 0, cap: POWER_CAPACITY }, water: { supplied: 0, demand: 0, cap: WATER_CAPACITY_KCU },
      employed: 0, jobs: 0, traffic: 0, pollution: 0, landValue: 0, approval: 60,
      powered: 0, watered: 0, buildings: 0, income: 0, expenses: 0, history: [], grid: null, season: 'Primavera', crime: 0, education: 0, garbage: 0, aura: 0, clean: 0,
      waterPollution: 0, garbageStored: 0, blackout: false,
      lifeExpectancy: 59, eqYoung: 0, eqAdult: 0, eqOld: 0, workforcePct: 35, desirability: 0, fires: 0, criminals: 0,
    };
  }

  // ------------------------------------------------------------ persistence
  getLevels(): ZoneLevels {
    return { levA: this.levA, levB: this.levB, levR: this.levR, levC: this.levC };
  }

  /** Migra i vecchi salvataggi: tubi e linee erano salvati come tipi di tile 6 e 5. */
  migrateLegacyPipes() {
    for (let i = 0; i < TILE; i++) {
      if (this.types[i] === CODE.pipe) {
        this.pipes[i] = 1;
        this.types[i] = 0;
      } else if (this.types[i] === CODE.wire) {
        this.wires[i] = 1;
        this.types[i] = 0;
      }
    }
  }

  /** Pulizia dei vecchi salvataggi: l'elettricità non può stare su un tile di strada. */
  fixWiresOnRoads() {
    for (let i = 0; i < TILE; i++) {
      if (this.wires[i] === 1 && isRoadCode(this.types[i])) this.wires[i] = 0;
    }
  }

  /** Ricostruisce edifici, indici delle zone e terreno libero dopo load o modifiche. */
  rebuild() {
    this.buildings.clear();
    this.zoneTiles = [];
    this.specialTiles = [];
    this.emptyLand = [];
    for (let i = 0; i < TILE; i++) {
      const c = this.types[i];
      if (isZoneCode(c)) this.zoneTiles.push(i);
      else if (isSpecialCode(c)) this.specialTiles.push(i);
      if (c === 0) {
        const t = this.terrain.tiles[i];
        if (t !== T.WATER && t !== T.RIVER && t !== T.ROCK) this.emptyLand.push(i);
      }
      if (CODE_BUILDING.has(c)) {
        const key = CODE_BUILDING.get(c);
        if (!key) continue;
        const bt = buildingType(key);
        const s = bt.size;
        const row = Math.floor(i / MAP_W);
        const col = i % MAP_W;
        if (row % s === 0 && col % s === 0) this.buildings.set(i, { o: i, key, bt });
      }
      if (c >= CUSTOM_CODE_BASE) {
        const cb = this.customBuildings[c - CUSTOM_CODE_BASE];
        if (cb) {
          const bt = this.customBuildingType(cb);
          const s = bt.size;
          const row = Math.floor(i / MAP_W);
          const col = i % MAP_W;
          if (row % s === 0 && col % s === 0) {
            this.buildings.set(i, { o: i, key: bt.key as Exclude<BuildingKey, ZoneType>, bt, customId: cb.id });
          }
        }
      }
    }
    this.stats.buildings = this.zoneTiles.length + this.specialTiles.length + this.buildings.size;
    for (const k of [...this.ages.keys()]) if (!this.buildings.has(k)) this.ages.delete(k);
    for (const k of [...this.historical]) if (!this.buildings.has(k)) this.historical.delete(k);
    for (const k of [...this.abandoned.keys()]) if (!this.buildings.has(k)) this.abandoned.delete(k);
    for (const k of [...this.unserved.keys()]) if (!this.buildings.has(k)) this.unserved.delete(k);
    for (const k of [...this.zoneUnserved.keys()]) if (!isZoneCode(this.types[k])) this.zoneUnserved.delete(k);
    this.deckCache.clear();
    this.updateLocalValue();
  }

  /** cache dell'acqua generata dalla regione (per distinguere stagni scavati e laghi) */
  private genWaterCache: Uint8Array | null = null;
  private counts = new Map<string, number>();
  /** cache del porto/aeroporto attivo (per giorno di simulazione, WP-09) */
  private portCache: { gen: number; val: boolean } | null = null;
  invalidateBuildings() {
    this.counts.clear();
  }
  /** Conteggio per famiglia: uno stile d'epoca conta come il tipo di base. */
  countBuildings(key: Exclude<BuildingKey, ZoneType>) {
    if (this.counts.size === 0) {
      for (const b of this.buildings.values()) {
        const k = baseKeyOf(b.key);
        this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
      }
    }
    return this.counts.get(baseKeyOf(key)) ?? 0;
  }

  /** Piazze e spazi aperti della città: la piazza di oggi più le famiglie nuove, pesate. */
  /** Fermate e terminal dei bus (busstop 1, terminal 1,5). */
  transitBus(): number {
    let n = 0;
    for (const b of this.buildings.values()) { const k = baseKeyOf(b.key); n += k === 'busstop' ? 1 : k === 'bus_terminal' ? 1.5 : 0; }
    return n;
  }
  /** Stazioni del metrò e di transito (metrò 1, stazione di transito 1). */
  transitRail(): number {
    let n = 0;
    for (const b of this.buildings.values()) { const k = baseKeyOf(b.key); n += k === 'subway' || k === 'monorail_station' ? 1 : 0; }
    return n;
  }
  /** Monumenti e attrazioni nuovi della città, pesati. */
  monumentCount(): number {
    let n = 0;
    for (const b of this.buildings.values()) n += monumentUnits(b.key);
    return n;
  }
  plazaCount(): number {
    let n = 0;
    for (const b of this.buildings.values()) n += plazaUnits(b.key);
    return n;
  }
  findBuildings(key: Exclude<BuildingKey, ZoneType>) {
    const base = baseKeyOf(key);
    return [...this.buildings.values()].filter((b) => baseKeyOf(b.key) === base);
  }

  /** Quota delle zone (0..1) coperte dagli edifici di un tipo, entro il loro raggio. */
  zoneCoverageOf(key: Exclude<BuildingKey, ZoneType>): number {
    const base = baseKeyOf(key);
    const list = [...this.buildings.values()].filter((b) => baseKeyOf(b.key) === base);
    if (!list.length || !this.zoneTiles.length) return 0;
    let inRange = 0;
    for (const i of this.zoneTiles) {
      const r0 = Math.floor(i / MAP_W), c0 = i % MAP_W;
      for (const b of list) {
        const cx = (b.o % MAP_W) + b.bt.size / 2, cy = Math.floor(b.o / MAP_W) + b.bt.size / 2;
        const dx = c0 - cx, dy = r0 - cy;
        if (dx * dx + dy * dy <= b.bt.radius * b.bt.radius) { inRange++; break; }
      }
    }
    return inRange / this.zoneTiles.length;
  }

  /**
   * Pubblica sicurezza (WP-07): efficacia di un distretto di polizia o dei
   * vigili del fuoco in un punto. Ogni stazione aggiunge efficacia
   * (sovrapposizione additiva) che cala con la distanza; raggio ed efficacia
   * crescono col budget (knob 4 per la polizia, knob 5 per i pompieri). Sotto
   * la soglia di sciopero il servizio si ferma (0).
   */
  serviceEfficacy(key: 'police' | 'fire', row: number, col: number): number {
    const sf = BALANCE.rules.safety[key];
    if (this.serviceStrike(key)) return 0;
    const budget = clamp(this.knobs[baseKeyOf(key) === 'police' ? 4 : 5] / 100, 0, 1);
    const radius = sf.radius + sf.radiusBudget * budget;
    const power = sf.power + sf.powerBudget * budget;
    let eff = 0;
    for (const b of this.buildings.values()) {
      if (b.key !== key) continue;
      const n = b.bt.size;
      const cx = (b.o % MAP_W) + n / 2, cy = Math.floor(b.o / MAP_W) + n / 2;
      const d = Math.hypot(row + 0.5 - cy, col + 0.5 - cx);
      if (d < radius) eff += power * (1 - d / radius);
    }
    return eff;
  }

  /** Efficacia media di un distretto sulle zone (campione di al massimo ~120 tile). */
  serviceAverage(key: 'police' | 'fire'): number {
    const n = this.zoneTiles.length;
    if (!n) return 0;
    const step = Math.max(1, Math.ceil(n / 120));
    let sum = 0, count = 0;
    for (let k = 0; k < n; k += step) {
      const i = this.zoneTiles[k];
      sum += this.serviceEfficacy(key, Math.floor(i / MAP_W), i % MAP_W);
      count++;
    }
    return count ? sum / count : 0;
  }

  /** Vero se il budget di polizia o pompieri è sotto la soglia di sciopero. */
  serviceStrike(key: 'police' | 'fire'): boolean {
    return this.knobs[baseKeyOf(key) === 'police' ? 4 : 5] < BALANCE.rules.safety[baseKeyOf(key) as 'police' | 'fire'].strikeBudget;
  }

  /**
   * Stato delle carceri (WP-07): posti totali, criminali attesi (popolazione ×
   * criminalità × tasso) e rinchiusi; `unmet` è la quota che resta per strada.
   */
  jailStatus(pop = this.stats.population, crime = clamp((this.stats.crime ?? 0) / 100, 0, 1)):
    { capacity: number; wanted: number; held: number; unmet: number } {
    const sf = BALANCE.rules.safety.jail;
    const wanted = Math.round(pop * crime * sf.criminalsPerPop);
    const capacity = this.countBuildings('jail') * (BALANCE.buildings.jail.capacity ?? 0);
    const held = Math.min(wanted, capacity);
    return { capacity, wanted, held, unmet: wanted > 0 ? (wanted - held) / wanted : 0 };
  }

  /**
   * Infiammabilità di un tile (0..1): acqua 0, boschi e alberi alti, sabbia
   * bassa, industrie e zone dense, discariche 0,8, edifici storici 0 e gli
   * altri edifici 0,35.
   */
  flammabilityAt(i: number): number {
    const row = Math.floor(i / MAP_W), col = i % MAP_W;
    if (!this.inBounds(row, col)) return 0;
    // ordinanza 16 (Fire Prevention): infiammabilità −40% al 100%
    const ord16 = 1 - this.knobs[16] / 100 * BALANCE.thresholds.ordinances.flammability;
    const t = this.terrain.tiles[i];
    if (t === T.WATER || t === T.RIVER) return 0;
    if (t === T.FOREST) return 0.55 * ord16;
    if (t === T.TREES || t === T.GIANT_TREE) return 0.6 * ord16;
    const code = this.types[i];
    if (isZoneCode(code)) {
      const lvl = this.levelOf(i);
      return (this.zoneOf(i) === 'i' ? 0.5 + lvl * 0.06 : 0.25 + lvl * 0.05) * ord16;
    }
    if (isSpecialCode(code)) return (specialOfCode(code) === 'landfill' ? 0.8 : 0.25) * ord16;
    if (code === 0 && t === T.SAND) return 0.04 * ord16;
    const b = this.buildingAt(i);
    if (b) {
      if (this.historical.has(b.o)) return 0;
      if (baseKeyOf(b.key) === 'landfill') return 0.8 * ord16;
      return 0.35 * ord16;
    }
    return 0.08 * ord16;
  }

  /** Accende un incendio sul tile se è infiammabile (edifici storici e acqua no). */
  ignite(row: number, col: number): boolean {
    if (!this.inBounds(row, col)) return false;
    const i = this.idx(row, col);
    if (this.fires.has(i)) return false;
    if (this.flammabilityAt(i) <= 0) return false;
    this.fires.set(i, BALANCE.rules.safety.fireSpread.days);
    return true;
  }

  /** Fa suonare la sirena d'allarme; vero se ci sono incendi, altrimenti è un falso allarme. */
  siren(): boolean {
    this.sirenUntil = this.generated + BALANCE.rules.safety.siren.duration;
    const real = this.fires.size > 0 || (this.activeDisaster?.kind === 'disaster_fire' || this.activeDisaster?.kind === 'disaster_meltdown');
    if (!real) this.stats.approval = Math.max(0, this.stats.approval - 1);
    return real;
  }

  /** Vero finché la sirena sta suonando. */
  sirenActive(): boolean {
    return this.sirenUntil > this.generated;
  }

  /**
   * Trattamento aereo (crop duster): solo durante le locuste, al massimo 3
   * per ondata, 1.200 § l'uno; protegge i campi entro 12 tile dal flagello.
   */
  cropDuster(row: number, col: number): boolean {
    const cd = BALANCE.rules.safety.cropDuster;
    if (this.activeDisaster?.kind !== 'disaster_locusts') return false;
    if (this.dustersUsed >= cd.max) return false;
    if (this.funds < cd.cost) return false;
    if (!this.inBounds(row, col)) return false;
    this.funds -= cd.cost;
    this.dustersUsed++;
    const until = this.generated + cd.days;
    for (let dr = -cd.radius; dr <= cd.radius; dr++) for (let dc = -cd.radius; dc <= cd.radius; dc++) {
      if (dr * dr + dc * dc > cd.radius * cd.radius) continue;
      const rr = row + dr, cc = col + dc;
      if (!this.inBounds(rr, cc)) continue;
      this.sprays.set(rr * MAP_W + cc, until);
    }
    return true;
  }

  /** Vero se il tile è ancora protetto dal trattamento aereo. */
  sprayedAt(i: number): boolean {
    const until = this.sprays.get(i);
    return until !== undefined && until > this.generated;
  }

  /**
   * Mezzi pubblici (cap. 20, pp. 93-96): copertura di fermate bus, stazioni
   * della metropolitana e stazioni dei treni, quota di riduzione delle auto e
   * sciopero quando il budget trasporti (knob 3) e sotto la soglia.
   */
  transitInfo(): { bus: number; subway: number; rail: number; share: number; strike: boolean } {
    const tr = BALANCE.transit;
    const strike = this.knobs[3] < tr.strikeBudget;
    if (strike) return { bus: 0, subway: 0, rail: 0, share: 0, strike: true };
    const bus = Math.min(1, this.zoneCoverageOf('busstop') + this.zoneCoverageOf('bus_terminal') * 0.8);
    const sub = Math.min(1, this.zoneCoverageOf('subway') + this.zoneCoverageOf('monorail_station') * 0.6);
    const rail = this.zoneCoverageOf('rail');
    const share = clamp(bus * tr.busShare + sub * tr.subwayShare + rail * tr.railShare, 0, tr.maxShare);
    return { bus, subway: sub, rail, share, strike: false };
  }

  /** Usura delle strade (0,55..1): cala con gli anni e con il budget trasporti basso. */
  roadWear(): number {
    const tr = BALANCE.transit;
    const years = Math.max(0, this.generated / 365);
    const budget = this.knobs[3] / 100;
    const wear = 1 - (years / tr.wearYears) * (0.35 + (1 - budget) * 0.35);
    return Math.max(tr.wearMin, Math.min(1, wear));
  }

  /** Buca su un tile di strada usurato (deterministica per tile e periodo di giorni). */
  roadHoleAt(i: number): boolean {
    if (!isDriveCode(this.types[i])) return false;
    const wear = this.roadWear();
    if (wear >= 0.999) return false;
    const p = ((1 - wear) / (1 - BALANCE.transit.wearMin)) * BALANCE.transit.potholeChance;
    return hash2i(i % MAP_W, Math.floor(i / MAP_W), 71 + Math.floor(this.generated / 60)) < p;
  }

  /**
   * Ponte di un tile di strada sull'acqua: lunghezza del tratto dritto in tile
   * (causeway se corto, sospeso oltre la soglia), posizione nel tratto e asse.
   */
  bridgeInfo(i: number): { span: number; pos: number; kind: 'causeway' | 'suspended'; first: boolean; last: boolean; alongRow: boolean } | null {
    if (!isDriveCode(this.types[i]) || !isWater(this.terrain.tiles[i])) return null;
    const r = Math.floor(i / MAP_W), c = i % MAP_W;
    const isRoad = (rr: number, cc: number) => this.inBounds(rr, cc) && isDriveCode(this.types[rr * MAP_W + cc]);
    const isWat = (rr: number, cc: number) => this.inBounds(rr, cc) && isWater(this.terrain.tiles[rr * MAP_W + cc]);
    let dr = 0, dc = 0;
    if (isRoad(r, c - 1) || isRoad(r, c + 1)) dc = 1;
    else if (isRoad(r - 1, c) || isRoad(r + 1, c)) dr = 1;
    else return null;
    let a = 0, b = 0;
    while (isWat(r - (a + 1) * dr, c - (a + 1) * dc) && isRoad(r - (a + 1) * dr, c - (a + 1) * dc)) a++;
    while (isWat(r + (b + 1) * dr, c + (b + 1) * dc) && isRoad(r + (b + 1) * dr, c + (b + 1) * dc)) b++;
    const span = a + b + 1;
    return {
      span, pos: a,
      kind: span > BALANCE.transit.suspendedSpan ? 'suspended' : 'causeway',
      first: a === 0, last: b === 0, alongRow: dr === 1,
    };
  }

  /** Indici dei vicini di un tile: 4 ortogonali (per la rete) + 4 diagonali (per le zone). */
  neighbors8(i: number): number[] {
    const row = Math.floor(i / MAP_W), col = i % MAP_W;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const rr = row + dy, cc = col + dx;
      if (this.inBounds(rr, cc)) out.push(rr * MAP_W + cc);
    }
    return out;
  }

  /** Flood fill a 4 vie da un set di seed (BFS iterativa) */
  flood(seeds: Iterable<number>, isNode: (i: number) => boolean): Uint8Array {
    const reach = new Uint8Array(TILE);
    const stack: number[] = [];
    for (const s of seeds) if (isNode(s) && !reach[s]) { reach[s] = 1; stack.push(s); }
    while (stack.length) {
      const i = stack.pop()!;
      const col = i % MAP_W;
      if (col > 0 && !reach[i - 1] && isNode(i - 1)) { reach[i - 1] = 1; stack.push(i - 1); }
      if (col < MAP_W - 1 && !reach[i + 1] && isNode(i + 1)) { reach[i + 1] = 1; stack.push(i + 1); }
      if (i >= MAP_W && !reach[i - MAP_W] && isNode(i - MAP_W)) { reach[i - MAP_W] = 1; stack.push(i - MAP_W); }
      if (i < TILE - MAP_W && !reach[i + MAP_W] && isNode(i + MAP_W)) { reach[i + MAP_W] = 1; stack.push(i + MAP_W); }
    }
    return reach;
  }

  /** File di 1 tile lungo una linea (usato dai tool a trascinamento). */
  lineTiles(r0: number, c0: number, r1: number, c1: number): [number, number][] {
    const out: [number, number][] = [];
    const dr = Math.abs(r1 - r0);
    const dc = Math.abs(c1 - c0);
    const sr = r0 < r1 ? 1 : -1;
    const sc = c0 < c1 ? 1 : -1;
    let err = dc - dr;
    let r = r0;
    let c = c0;
    for (;;) {
      out.push([r, c]);
      if (r === r1 && c === c1) break;
      const e2 = 2 * err;
      if (e2 > -dr) { err -= dr; c += sc; }
      if (e2 < dc) { err += dc; r += sr; }
    }
    return out;
  }

  /** Applica una o più operazioni (per un drag lato server: deduplicate qui). */
  apply(ops: Op[]): { changed: boolean; cost: number; message?: string } {
    let changed = false;
    let cost = 0;
    let message: string | undefined;
    const seen = new Set<string>();
    // strade del lotto (esistenti + in arrivo): per capire se un ponte è dritto e ha terra ai due capi
    let roadSet: Set<number> | undefined;
    const isRoadOp = (t: string) => t === 'road' || t === 'street' || t === 'avenue' || t === 'highway' || t === 'railtrack';
    if (ops.some((op) => isRoadOp(op.type))) {
      roadSet = new Set<number>();
      for (let i = 0; i < TILE; i++) if (isDriveCode(this.types[i])) roadSet.add(i);
      for (const op of ops) if (isRoadOp(op.type) && this.inBounds(op.row, op.col)) roadSet.add(this.idx(op.row, op.col));
    }
    for (const op of ops) {
      if (op.type === 'zone' || op.type === 'special' || op.type === 'road' || op.type === 'wire' || op.type === 'pipe' || op.type === 'bulldoze'
        || op.type === 'dezone' || op.type === 'street' || op.type === 'avenue' || op.type === 'highway' || op.type === 'railtrack'
        || op.type === 'raise' || op.type === 'lower' || op.type === 'level' || op.type === 'tree' || op.type === 'pond' || op.type === 'subwayrail') {
        const k = op.type === 'special' ? `special:${op.kind}:${op.row}:${op.col}` : `${op.type}:${op.row}:${op.col}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const r = this.applySingle(op, roadSet);
        // il costo si scala subito: le opere seguenti vedono il tesoro già calato
        if (r.changed) { changed = true; cost += r.cost; this.funds -= r.cost; }
        message = r.message ?? message;
      } else {
        const bk = op.type === 'build' ? op.key : op.type;
        const k = `build:${bk}:${op.row}:${op.col}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const r = this.applySingle(op);
        if (r.changed) { changed = true; cost += r.cost; this.funds -= r.cost; }
        message = r.message ?? message;
      }
    }
    if (changed) {
      this.invalidateBuildings();
      this.deckCache.clear();
    }
    return { changed, cost, message };
  }

  /** Rifiuto per fondi insufficienti: niente applicato e costo dell'opera nel messaggio. */
  private noFunds(cost: number): { changed: false; cost: 0; message: string } {
    return { changed: false, cost: 0, message: 'Insufficient funds (' + cost.toLocaleString('en-US') + ')' };
  }

  /**
   * Costo di un'operazione di strumento senza applicarla (anteprima del
   * trascinamento e del cursore): stesse regole di `applySingle`, 0 se
   * l'operazione non cambia il tile o non è valida. `roadSet` serve ai ponti:
   * di solito si passa quello di `opsCost`, che comprende tutte le strade del
   * trascinamento.
   */
  opCost(op: Op, roadSet?: Set<number>): number {
    const { row, col } = op;
    if (!this.inBounds(row, col)) return 0;
    const i = this.idx(row, col);
    const cur = this.types[i];
    const tt = this.terrain.tiles[i];
    if (op.type === 'raise' || op.type === 'lower' || op.type === 'level' || op.type === 'tree' || op.type === 'pond') {
      const r = this.editTerrain(op.type, i, true);
      return r.changed ? r.cost : 0;
    }
    if (op.type === 'build') {
      const plan = this.canPlaceBuilding(op.key, row, col);
      return plan.ok ? buildingType(op.key).cost : 0;
    }
    if (op.type === 'dezone') {
      if (isZoneCode(cur)) return 1;
      if (isSpecialCode(cur)) {
        if (cur === SPECIAL_CODES.landfill) {
          const area = this.specialAreaAt(i);
          if (area && (this.garbageFills.get(area.o) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) return 0;
        }
        return 1;
      }
      return 0;
    }
    if (op.type === 'special') {
      if (cur !== 0 || !this.isBuildable(row, col) || tt === T.SNOW) return 0;
      if (op.kind === 'airport' && this.year < INVENTIONS.airport) return 0;
      return BALANCE.zones.special[op.kind].cost;
    }
    if (op.type === 'wire') {
      if (this.wires[i] === 1 || tt === T.ROCK || tt === T.SNOW) return 0;
      if (isRoadCode(cur) || tt === T.HIGHWAY || tt === T.RAIL) return 0;
      return BALANCE.rules.wireCost;
    }
    if (op.type === 'pipe') {
      if (this.pipes[i] === 1 || tt === T.WATER || tt === T.RIVER || tt === T.ROCK || tt === T.SNOW) return 0;
      return BALANCE.rules.pipeCost;
    }
    if (op.type === 'subwayrail') return this.subway[i] === 1 ? 0 : SUBWAY_INFO.cost;
    if (op.type === 'road' || op.type === 'street' || op.type === 'avenue' || op.type === 'highway' || op.type === 'railtrack') {
      const kind = op.type as RoadVariant;
      const targetCode = roadCodeOf(kind);
      const info = ROAD_INFO[kind];
      if (cur === targetCode || this.wires[i] === 1) return 0;
      const water = !this.isLand(row, col);
      const mountain = tt === T.ROCK || tt === T.SNOW;
      if (mountain) {
        if (kind === 'railtrack' && cur !== 0) return 0;
        if (cur !== 0 && !isDriveCode(cur)) return 0;
        return cur === 0 ? info.tunnel : info.cost;
      }
      if (kind === 'railtrack' && cur !== 0) return 0;
      if (water && !this.bridgeOk(i, roadSet ?? new Set([i]))) return 0;
      return water ? info.bridge : info.cost;
    }
    if (op.type === 'zone') return cur === 0 && this.isBuildable(row, col) ? BALANCE.zones.cost : 0;
    if (op.type === 'bulldoze') {
      if (isSpecialCode(cur)) return 1;
      if (cur >= 7 && !isZoneCode(cur) && !isRoadCode(cur)) {
        const bb = this.buildingAt(i);
        if (!bb || this.historical.has(bb.o)) return 0;
        if (baseKeyOf(bb.key) === 'landfill' && (this.garbageFills.get(bb.o) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) return 0;
        return 25;
      }
      if (isZoneCode(cur)) return 1;
      if (cur === 0) {
        if (this.fires.has(i)) return 2;
        if (tt === T.TREES) return BALANCE.rules.terrain.clearTree;
        if (tt === T.GIANT_TREE) return BALANCE.rules.terrain.clearGiantTree;
        if (tt === T.WATER) return this.naturalWaterAt(i) ? 0 : BALANCE.rules.terrain.drain;
        if (this.pipes[i] === 1 || this.wires[i] === 1) return 2;
        if (this.subway[i] === 1) return 4;
        return 0;
      }
      if (tt === T.HIGHWAY || tt === T.RAIL) return 0;
      return 5;
    }
    return 0;
  }

  /**
   * Costo totale di un elenco di operazioni senza applicarle (anteprima del
   * trascinamento e del cursore): stesso ordine e stesse esclusioni di `apply`.
   */
  opsCost(ops: Op[]): number {
    const isRoadOp = (t: string) => t === 'road' || t === 'street' || t === 'avenue' || t === 'highway' || t === 'railtrack';
    let roadSet: Set<number> | undefined;
    if (ops.some((op) => isRoadOp(op.type))) {
      roadSet = new Set<number>();
      for (let i = 0; i < TILE; i++) if (isDriveCode(this.types[i])) roadSet.add(i);
      for (const op of ops) if (isRoadOp(op.type) && this.inBounds(op.row, op.col)) roadSet.add(this.idx(op.row, op.col));
    }
    const seen = new Set<string>();
    let total = 0;
    for (const op of ops) {
      const k = op.type === 'special' ? `special:${op.kind}:${op.row}:${op.col}`
        : op.type === 'build' ? `build:${op.key}:${op.row}:${op.col}` : `${op.type}:${op.row}:${op.col}`;
      if (seen.has(k)) continue;
      seen.add(k);
      total += this.opCost(op, roadSet);
    }
    return total;
  }

  /** Posa un edificio del catalogo all'origine indicata (controlli già fatti). */
  private placeBuildingAt(key: Exclude<BuildingKey, ZoneType>, o: number) {
    const bt = buildingType(key);
    const n = bt.size;
    const code = BUILDING_CODE[key];
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const i = o + dy * MAP_W + dx;
      if (isZoneCode(this.types[i])) {
        const k = this.zoneTiles.indexOf(i);
        if (k >= 0) this.zoneTiles.splice(k, 1);
      }
      this.removeEmpty(i);
      this.types[i] = code;
      this.levA[i] = this.levB[i] = this.levR[i] = this.levC[i] = 0;
      this.clearTrees(i);
      this.fires.delete(i);
    }
    this.buildings.set(o, { o, key, bt });
    if (!this.ages.has(o)) this.ages.set(o, this.generated);
    this.invalidateBuildings();
  }

  /**
   * Posa il regalo del reattore a fusione sul lotto scelto dal sindaco:
   * l'impianto è gratis (lo paga il benefattore) e il regalo è concluso.
   */
  placeFusionGift(row: number, col: number): { changed: boolean; cost: number; message?: string } {
    if (this.fusionGift !== 'accepted') return { changed: false, cost: 0, message: 'No fusion reactor gift to place' };
    if (this.findBuildings('fusion_plant').length > 0) {
      return { changed: false, cost: 0, message: 'The fusion reactor is already built' };
    }
    const plan = this.canPlaceBuilding('fusion_plant', row, col, true);
    if (!plan.ok) return { changed: false, cost: 0, message: plan.message };
    this.placeBuildingAt('fusion_plant', plan.origin.row * MAP_W + plan.origin.col);
    return { changed: true, cost: 0 };
  }

  /**
   * Squadre di soccorso (WP-07, cap. 24): unità = stazioni + 1; ogni unità
   * toglie giorni al disastro o agli incendi; costo fisso per intervento.
   */
  dispatch(kind: 'fire' | 'police' | 'repair'): boolean {
    const dp = BALANCE.rules.dispatch;
    const cost = kind === 'fire' ? dp.fire.cost : kind === 'police' ? dp.police.cost : dp.repair.cost;
    if (this.funds < cost) return false;
    const ad = this.activeDisaster;
    const helpFire = !!ad && (ad.kind === 'disaster_fire' || ad.kind === 'disaster_meltdown');
    const helpPolice = !!ad && (ad.kind === 'disaster_riot' || ad.kind === 'disaster_tornado' || ad.kind === 'disaster_ufo' || ad.kind === 'disaster_junk');
    if (kind === 'fire' && !helpFire && this.fires.size === 0) return false;
    if (kind === 'police' && !helpPolice) return false;
    if (kind === 'repair' && !ad && this.rebuildQueue.length === 0) return false;
    // una squadra in più delle stazioni: più stazioni, più giorni tolti in un colpo
    const units = kind === 'repair' ? 1 : this.countBuildings(kind) + 1;
    this.funds -= cost;
    if (kind === 'fire') {
      const put = units * dp.fire.days;
      for (const [i, days] of [...this.fires]) {
        const left = days - put;
        if (left <= 0) this.fires.delete(i);
        else this.fires.set(i, left);
      }
    }
    if (ad) {
      if (kind === 'fire' && helpFire) ad.days -= units * dp.fire.days;
      else if (kind === 'police' && helpPolice) ad.days -= units * dp.police.days;
      else if (kind === 'repair') ad.days -= units * dp.repair.days;
      if (ad.days <= 0) { this.activeDisaster = null; this.stats.approval = Math.max(0, this.stats.approval - 2); }
    }
    if (kind === 'repair') for (const rq of this.rebuildQueue) rq.days = Math.max(0, rq.days - dp.repairQueueDays);
    return true;
  }

  /** Danno da disastro: distrugge edifici e zone attorno al centro città. */
  disaster(kind: DialogKind) {
    const sf = BALANCE.rules.safety;
    const n = kind === 'disaster_meltdown' ? 16 : kind === 'disaster_earthquake' ? 12 : kind === 'disaster_toxic' ? 10 :
      kind === 'disaster_tornado' ? 10 : kind === 'disaster_fire' ? 8 : kind === 'disaster_locusts' ? 8 :
      kind === 'disaster_riot' ? 6 : kind === 'disaster_whirlpool' ? 6 : 4;
    const rng = makeRng(`${this.seed}:${this.sx}:${this.sy}:dis:${this.generated}:${kind}`);
    // centro del disastro: in città; il vortice nasce vicino a porti e marine
    let cr = 60 + Math.floor(rng() * 130);
    let cc = 60 + Math.floor(rng() * 130);
    if (kind === 'disaster_whirlpool') {
      const spots: { r: number; c: number }[] = [];
      for (const b of this.buildings.values()) if (baseKeyOf(b.key) === 'marina') spots.push({ r: Math.floor(b.o / MAP_W), c: b.o % MAP_W });
      for (const a of this.specialAreas()) if (a.kind === 'seaport') spots.push({ r: Math.floor(a.o / MAP_W), c: a.o % MAP_W });
      if (spots.length) { const sp = spots[Math.floor(rng() * spots.length)]; cr = sp.r; cc = sp.c; }
    }
    let removed = 0;
    if (kind === 'disaster_fire') {
      // il fuoco parte da alcuni focolai attorno al centro e poi si propaga da solo
      for (let k = 0; k < 48 && removed < 3; k++) {
        const r = Math.max(0, Math.min(MAP_H - 1, cr + Math.round(rng() * 16 - 8)));
        const c = Math.max(0, Math.min(MAP_W - 1, cc + Math.round(rng() * 16 - 8)));
        if (this.ignite(r, c)) removed++;
      }
    } else {
      for (let k = 0; k < n * 4 && removed < n; k++) {
        if (kind === 'disaster_whirlpool') {
          // il vortice inghiotte porti e marine: niente case né zone
          const areas = this.specialAreas().filter((a) => a.kind === 'seaport');
          const marinas = [...this.buildings.values()].filter((b) => baseKeyOf(b.key) === 'marina');
          if (areas.length && (rng() < 0.5 || !marinas.length)) {
            this.removeSpecialArea(areas[Math.floor(rng() * areas.length)]);
            removed++;
          } else if (marinas.length) {
            const b = marinas[Math.floor(rng() * marinas.length)];
            this.rebuildQueue.push({ o: b.o, key: b.key, days: 3 + Math.floor(rng() * 4) });
            this.bulldoze(b.o, true);
            removed++;
          }
          continue;
        }
        const takeBuilding = kind !== 'disaster_locusts' && this.buildings.size > 0 && rng() < 0.55;
        if (takeBuilding) {
          const arr = [...this.buildings.values()].filter((b) => {
            if (kind === 'disaster_meltdown' || kind === 'disaster_toxic') return !this.historical.has(b.o);
            return true;
          });
          if (!arr.length) continue;
          const b = arr[Math.floor(rng() * arr.length)];
          this.rebuildQueue.push({ o: b.o, key: b.key, days: 3 + Math.floor(rng() * 4) });
          this.bulldoze(b.o, true);
          removed++;
        } else if (this.zoneTiles.length > 0) {
          const i = this.zoneTiles[Math.floor(rng() * this.zoneTiles.length)];
          if (isZoneCode(this.types[i])) {
            this.rebuildQueue.push({ o: i, zoneCode: this.types[i], days: 2 + Math.floor(rng() * 3) });
            this.removeZone(i);
            removed++;
          }
        }
      }
    }
    this.invalidateBuildings();
    this.stats.approval = Math.max(0, this.stats.approval - 6);
    if (kind === 'disaster_meltdown' || kind === 'disaster_ufo' || kind === 'disaster_tornado') this.funds = Math.max(0, this.funds - 1500);
    const spec = kind === 'disaster_toxic' ? sf.disasters.toxic : kind === 'disaster_whirlpool' ? sf.disasters.whirlpool :
      kind === 'disaster_locusts' ? sf.disasters.locusts : kind === 'disaster_junk' ? sf.disasters.junk : null;
    const days = spec ? spec.days : kind === 'disaster_fire' ? 12 : kind === 'disaster_tornado' ? 10 : kind === 'disaster_riot' ? 8 : kind === 'disaster_meltdown' ? 6 : 0;
    if (kind === 'disaster_locusts') this.dustersUsed = 0;
    if (days > 0) {
      this.activeDisaster = { kind, r: cr, c: cc, days };
    }
    return removed;
  }

  /** Consuma una carta regalo / esito evento. */
  resolveDialog(kind: DialogKind, accept: boolean) {
    this.dialogs = this.dialogs.filter((d) => d !== kind);
    // WP-10: chiuso il dialogo dello scenario (Make Dialog Text) il testo non serve più
    if (kind === 'news' && this.scenarioRuntime?.dialogText) {
      this.scenarioRuntime = { ...this.scenarioRuntime, dialogText: null, dialogPresenter: null };
    }
    let dirtyAdjust = false;
    if (!accept) {
      if (kind === 'petition') { this.stats.approval = Math.max(0, this.stats.approval - 4); dirtyAdjust = true; }
      // il regalo della Fondazione rifiutato non si ripresenta più
      if (kind === 'gift_arco') this.arcoGift = 'refused';
      // anche il reattore a fusione rifiutato non torna più
      if (kind === 'gift_fusion') this.fusionGift = 'refused';
      if (kind === 'deal_renegotiate') {
        this.deals = { power: 0, water: 0, garbage: 0 };
        this.dealsSince = this.generated;
        this.funds = Math.max(0, this.funds - 1500);
      }
      if (dirtyAdjust) this.stats.approval = Math.max(0, Math.min(100, this.stats.approval));
      return;
    }
    if (kind === 'gift_arco') {
      // il regalo si risolve una volta sola: accettandolo il sindaco sceglie
      // dove posare l'arco (modalità di piazzamento in CityGame), senza posa
      // automatica al centro; il dialogo non torna più e un secondo invio non
      // paga due volte
      if (this.arcoGift === 'idle') {
        this.arcoGift = 'accepted';
        this.funds += 40000;
      }
    } else if (kind === 'gift_fusion') {
      // il regalo si riceve una volta sola: il benefattore paga 60.000 § per
      // i lavori e il sindaco sceglie dove posare il reattore (modalità di
      // piazzamento in CityGame), senza posa fissa a (8,8); il dialogo non
      // torna più, un secondo invio non paga due volte e rifiutando il regalo
      // si chiude per sempre
      if (this.fusionGift === 'idle') {
        this.fusionGift = 'accepted';
        this.funds += 60000;
      }
    } else if (kind === 'gift_cash') {
      this.funds += 10000;
    } else if (kind === 'offer') {
      this.funds += 5000;
    } else if (kind === 'disaster_fire' || kind === 'disaster_tornado' || kind === 'disaster_earthquake' || kind === 'disaster_ufo' || kind === 'disaster_meltdown' || kind === 'disaster_riot' ||
        kind === 'disaster_toxic' || kind === 'disaster_whirlpool' || kind === 'disaster_locusts' || kind === 'disaster_junk') {
      this.disaster(kind);
    } else if (kind === 'casino') {
      this.funds += 15000;
      this.business++;
      this.stats.approval = Math.max(0, this.stats.approval - 2);
    } else if (kind === 'prison') {
      this.funds += 12000;
      this.business++;
      this.stats.approval = Math.max(0, this.stats.approval - 2);
    } else if (kind === 'deal_renegotiate') {
      // il vicino chiede di rinegoziare: accettare dà un bonus, rifiutare cancella gli accordi con penale
      this.funds += 1200;
      this.dealsSince = this.generated;
    } else if (kind === 'petition') {
      // il taglio dell'aliquota residenziale di 20 punti e i 4 punti di
      // approvazione promessi dal dialogo e dall'Impact Analysis
      this.knobs[0] = Math.max(0, this.knobs[0] - 20);
      this.stats.approval = Math.min(100, this.stats.approval + 4);
      dirtyAdjust = true;
    }
    if (dirtyAdjust) this.stats.approval = Math.max(0, Math.min(100, this.stats.approval));
  }

  private applySingle(op: Op, roadSet?: Set<number>): { changed: boolean; cost: number; message?: string } {
    const key = opKeyOf(op);
    if (key) {
      const bt = buildingType(key);
      const plan = this.canPlaceBuilding(key, op.row, op.col);
      if (!plan.ok) return { changed: false, cost: 0, message: plan.message };
      const o = plan.origin.row * MAP_W + plan.origin.col;
      this.placeBuildingAt(key, o);
      return { changed: true, cost: bt.cost };
    }

    const { row, col } = op;
    if (!this.inBounds(row, col)) return { changed: false, cost: 0 };
    const i = this.idx(row, col);
    if (op.type === 'raise' || op.type === 'lower' || op.type === 'level' || op.type === 'tree' || op.type === 'pond') {
      return this.editTerrain(op.type, i);
    }
    const cur = this.types[i];
    const tt = this.terrain.tiles[i];
    // de-zone: toglie la destinazione (R/C/I o zona speciale) senza demolire
    if (op.type === 'dezone') {
      if (isZoneCode(cur)) {
        if (this.funds < 1) return this.noFunds(1);
        this.removeZone(i);
        return { changed: true, cost: 1 };
      }
      if (isSpecialCode(cur)) {
        const area = cur === SPECIAL_CODES.landfill ? this.specialAreaAt(i) : null;
        if (area && (this.garbageFills.get(area.o) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) {
          return { changed: false, cost: 0, message: 'The landfill still holds garbage' };
        }
        if (this.funds < 1) return this.noFunds(1);
        if (area) this.garbageFills.delete(area.o);
        this.dropSpecial(i);
        this.types[i] = 0;
        this.pushEmpty(i);
        return { changed: true, cost: 1 };
      }
      return { changed: false, cost: 0, message: 'No zone here' };
    }
    // zona speciale: discarica, aeroporto o porto (i controlli di misura sono in canPlaceSpecial)
    if (op.type === 'special') {
      if (cur !== 0) return { changed: false, cost: 0, message: 'Needs empty tiles' };
      if (!this.isBuildable(row, col) || tt === T.SNOW) return { changed: false, cost: 0, message: 'You cannot build on water or rock' };
      if (op.kind === 'airport' && this.year < INVENTIONS.airport) {
        return { changed: false, cost: 0, message: `Not invented yet (available in ${INVENTIONS.airport})` };
      }
      const spec = BALANCE.zones.special[op.kind];
      if (this.funds < spec.cost) return this.noFunds(spec.cost);
      this.removeEmpty(i);
      this.fires.delete(i);
      this.types[i] = SPECIAL_CODES[op.kind];
      this.specialTiles.push(i);
      this.clearTrees(i);
      return { changed: true, cost: spec.cost };
    }
    // reti indipendenti dalla superficie: elettricità e condutture sotterranee
    if (op.type === 'wire') {
      if (this.wires[i] === 1) return { changed: false, cost: 0 };
      if (tt === T.ROCK || tt === T.SNOW) return { changed: false, cost: 0, message: 'Power lines cannot cross rock' };
      // l'elettricità non può stare sulla strada: i pali vanno su terreno, zone o edifici
      if (isRoadCode(cur) || tt === T.HIGHWAY || tt === T.RAIL) return { changed: false, cost: 0, message: 'Power lines cannot be on roads' };
      const cost = BALANCE.rules.wireCost;
      if (this.funds < cost) return this.noFunds(cost);
      this.wires[i] = 1;
      if (cur === 0) this.clearTrees(i);
      return { changed: true, cost };
    }
    if (op.type === 'pipe') {
      if (this.pipes[i] === 1) return { changed: false, cost: 0 };
      if (tt === T.WATER || tt === T.RIVER) return { changed: false, cost: 0, message: 'Water pipes must be laid on land' };
      if (tt === T.ROCK || tt === T.SNOW) return { changed: false, cost: 0, message: 'Water pipes cannot run through rock' };
      const cost = BALANCE.rules.pipeCost;
      if (this.funds < cost) return this.noFunds(cost);
      this.pipes[i] = 1;
      if (cur === 0) this.clearTrees(i);
      return { changed: true, cost };
    }
    if (op.type === 'subwayrail') {
      // binario sotterraneo: passa sotto strade, zone, edifici e acqua
      if (this.subway[i] === 1) return { changed: false, cost: 0 };
      if (this.funds < SUBWAY_INFO.cost) return this.noFunds(SUBWAY_INFO.cost);
      this.subway[i] = 1;
      return { changed: true, cost: SUBWAY_INFO.cost };
    }
    // le autostrade e le ferrovie regionali pre-costruite non si distruggono
    if (tt === T.HIGHWAY || tt === T.RAIL) {
      const what = tt === T.HIGHWAY ? 'Regional highways' : 'Regional rail tracks';
      if (op.type === 'bulldoze') return { changed: false, cost: 0, message: `${what} cannot be destroyed` };
      return { changed: false, cost: 0, message: `${what} cannot be changed` };
    }
    if (isSpecialCode(cur)) {
      if (op.type === 'bulldoze') {
        const area = cur === SPECIAL_CODES.landfill ? this.specialAreaAt(i) : null;
        if (area && (this.garbageFills.get(area.o) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) {
          return { changed: false, cost: 0, message: 'The landfill still holds garbage' };
        }
        if (this.funds < 1) return this.noFunds(1);
        if (area) this.garbageFills.delete(area.o);
        this.dropSpecial(i);
        this.types[i] = 0;
        this.pushEmpty(i);
        return { changed: true, cost: 1 };
      }
      return { changed: false, cost: 0 };
    }
    if (cur >= 7 && !isZoneCode(cur) && !isRoadCode(cur)) {
      if (op.type === 'bulldoze') {
        const bb = this.buildingAt(i);
        if (!bb) return { changed: false, cost: 0, message: 'Nothing to demolish here' };
        if (this.historical.has(bb.o)) return { changed: false, cost: 0, message: 'Historical buildings cannot be demolished' };
        if (baseKeyOf(bb.key) === 'landfill' && (this.garbageFills.get(bb.o) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) {
          return { changed: false, cost: 0, message: 'The landfill still holds garbage' };
        }
        if (this.funds < 25) return this.noFunds(25);
        return this.bulldoze(bb.o);
      }
      return { changed: false, cost: 0 };
    }
    if (op.type === 'zone') {
      if (cur !== 0) return { changed: false, cost: 0 };
      if (!this.isBuildable(row, col)) return { changed: false, cost: 0, message: 'You cannot build on water or rock' };
      if (this.funds < BALANCE.zones.cost) return this.noFunds(BALANCE.zones.cost);
      this.removeEmpty(i);
      this.fires.delete(i);
      this.types[i] = zoneCode(op.zone, op.density ?? 0);
      this.levA[i] = this.levB[i] = this.levR[i] = this.levC[i] = 0;
      this.zoneUnserved.delete(i);
      this.clearTrees(i);
      this.zoneTiles.push(i);
      this.stats.buildings++;
      return { changed: true, cost: BALANCE.zones.cost };
    }
    if (op.type === 'road' || op.type === 'street' || op.type === 'avenue' || op.type === 'highway' || op.type === 'railtrack') {
      const kind = op.type as RoadVariant;
      const targetCode = roadCodeOf(kind);
      const info = ROAD_INFO[kind];
      const water = !this.isLand(row, col);
      const mountain = tt === T.ROCK || tt === T.SNOW;
      if (cur === targetCode) return { changed: false, cost: 0 };
      if (this.wires[i] === 1) return { changed: false, cost: 0, message: 'Power lines cannot be on roads: remove the power line first' };
      // gallerie: strada o binari sotto la montagna (roccia o neve)
      if (mountain) {
        if (kind === 'railtrack' && cur !== 0) return { changed: false, cost: 0, message: 'Rail tracks need open land' };
        if (cur !== 0 && !isDriveCode(cur)) return { changed: false, cost: 0, message: 'A tunnel needs empty mountain tiles' };
        const cost = cur === 0 ? info.tunnel : info.cost;
        if (this.funds < cost) return this.noFunds(cost);
        this.removeEmpty(i);
        this.fires.delete(i);
        this.types[i] = targetCode;
        this.clearTrees(i);
        return { changed: true, cost };
      }
      if (kind === 'railtrack') {
        if (cur !== 0) return { changed: false, cost: 0, message: 'Rail tracks need open land' };
        // binari sull'acqua: ponte dritto da riva a riva, come le strade
        if (water && !this.bridgeOk(i, roadSet ?? new Set([i]))) {
          return { changed: false, cost: 0, message: 'A bridge must be straight and join land on both sides' };
        }
        const cost = water ? info.bridge : info.cost;
        if (this.funds < cost) return this.noFunds(cost);
        this.removeEmpty(i);
        this.fires.delete(i);
        this.types[i] = targetCode;
        this.clearTrees(i);
        return { changed: true, cost };
      }
      // ponti: solo dritti e con la terraferma (strada) ai due capi
      if (water && !this.bridgeOk(i, roadSet ?? new Set([i]))) {
        return { changed: false, cost: 0, message: 'A bridge must be straight and join land on both sides' };
      }
      const cost = water ? info.bridge : info.cost;
      if (this.funds < cost) return this.noFunds(cost);
      if (cur === 0) { this.removeEmpty(i); this.fires.delete(i); }
      else if (isZoneCode(cur)) this.dropZone(i);
      else if (isSpecialCode(cur)) this.dropSpecial(i);
      this.types[i] = targetCode;
      this.clearTrees(i);
      return { changed: true, cost };
    }
    if (cur === 0) {
      // il fuoco sul tile si ferma con la ruspa: tagliafuoco (firebreak, 2 §)
      if (this.fires.has(i)) {
        if (this.funds < 2) return this.noFunds(2);
        this.fires.delete(i);
        return { changed: true, cost: 2 };
      }
      // alberi piantati dal sindaco (e alberi giganti): si abbattono con la ruspa
      const tt0 = this.terrain.tiles[i];
      if (tt0 === T.TREES || tt0 === T.GIANT_TREE) {
        const cost = tt0 === T.GIANT_TREE ? BALANCE.rules.terrain.clearGiantTree : BALANCE.rules.terrain.clearTree;
        if (this.funds < cost) return this.noFunds(cost);
        this.terrain.tiles[i] = T.GRASS;
        this.deckCache.clear();
        return { changed: true, cost };
      }
      // acqua scavata dall'editor: si prosciuga; laghi e fiumi della regione restano
      if (tt0 === T.WATER) {
        if (this.naturalWaterAt(i)) return { changed: false, cost: 0, message: 'Natural water cannot be drained' };
        const cost = BALANCE.rules.terrain.drain;
        if (this.funds < cost) return this.noFunds(cost);
        this.terrain.tiles[i] = T.GRASS;
        this.terrain.height[i] = 0;
        this.pushEmpty(i);
        this.deckCache.clear();
        return { changed: true, cost };
      }
      // reti sotterranee/lignee rimaste su un tile vuoto: la ruspa le rimuove
      if (this.pipes[i] === 1) {
        if (this.funds < 2) return this.noFunds(2);
        this.pipes[i] = 0;
        return { changed: true, cost: 2 };
      }
      if (this.wires[i] === 1) {
        if (this.funds < 2) return this.noFunds(2);
        this.wires[i] = 0;
        return { changed: true, cost: 2 };
      }
      if (this.subway[i] === 1) {
        if (this.funds < 4) return this.noFunds(4);
        this.subway[i] = 0;
        return { changed: true, cost: 4 };
      }
      return { changed: false, cost: 0, message: 'Nothing to demolish here' };
    }
    if (isZoneCode(cur)) {
      if (this.funds < 1) return this.noFunds(1);
      this.removeZone(i);
      return { changed: true, cost: 1 };
    }
    if (this.funds < 5) return this.noFunds(5);
    this.types[i] = 0;
    this.pushEmpty(i);
    return { changed: true, cost: 5 };
  }

  private bedrock(i: number) {
    const t = this.terrain.tiles[i];
    return t !== T.WATER && t !== T.RIVER && t !== T.ROCK;
  }

  /**
   * Un ponte è valido solo se la strada sull'acqua è dritta, prosegue fino alla
   * terraferma da entrambi i capi e non gira (niente curve sull'acqua).
   */
  private bridgeOk(i: number, road: Set<number>): boolean {
    const row = Math.floor(i / MAP_W), col = i % MAP_W;
    const isWater = (j: number) => {
      const tt = this.terrain.tiles[j];
      return tt === T.WATER || tt === T.RIVER;
    };
    const waterRoad = (r: number, c: number) => {
      if (!this.inBounds(r, c)) return false;
      const j = r * MAP_W + c;
      return road.has(j) && isWater(j);
    };
    const landRoad = (r: number, c: number) => {
      if (!this.inBounds(r, c)) return false;
      const j = r * MAP_W + c;
      return road.has(j) && !isWater(j);
    };
    // tutto il ponte collegato deve stare su una sola riga o su una sola colonna
    const stack: [number, number][] = [[row, col]];
    const seen = new Set<number>([i]);
    let sameRow = true, sameCol = true, count = 0;
    while (stack.length && count < 64) {
      const [r, c] = stack.pop()!;
      count++;
      if (r !== row) sameRow = false;
      if (c !== col) sameCol = false;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (!waterRoad(rr, cc)) continue;
        const j = rr * MAP_W + cc;
        if (seen.has(j)) continue;
        seen.add(j);
        stack.push([rr, cc]);
      }
    }
    if (count >= 64 || (!sameRow && !sameCol)) return false;
    // ai due capi della linea ci deve essere terraferma con strada (entro 24 tile)
    const dr = sameRow ? 0 : 1;
    const dc = sameCol ? 0 : 1;
    for (const sgn of [1, -1]) {
      let r = row + dr * sgn, c = col + dc * sgn, k = 0;
      while (k < 24 && waterRoad(r, c)) { r += dr * sgn; c += dc * sgn; k++; }
      if (!landRoad(r, c)) return false;
    }
    return true;
  }

  private deckCache = new Map<number, number>();

  /**
   * Quota visiva del piano stradale di un tile (in gradini 0..10): per i ponti
   * sull'acqua è l'impalcato alla quota della riva più alta.
   */
  roadStep(row: number, col: number): number {
    if (!this.inBounds(row, col)) return 0;
    const i = row * MAP_W + col;
    const tt = this.terrain.tiles[i];
    // galleria: il piano resta alla quota della strada all'imbocco (non in cima)
    if (isRoadCode(this.types[i]) && (tt === T.ROCK || tt === T.SNOW)) {
      // imbocco: si cerca la prima strada aperta attraverso i tile della galleria
      const seen = new Set<number>([i]);
      const queue: [number, number][] = [[row, col]];
      while (queue.length && seen.size < 64) {
        const [r, c] = queue.shift()!;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const rr = r + dr;
          const cc = c + dc;
          if (!this.inBounds(rr, cc)) continue;
          const j = rr * MAP_W + cc;
          if (seen.has(j) || !isRoadCode(this.types[j])) continue;
          seen.add(j);
          const t2 = this.terrain.tiles[j];
          if (t2 === T.ROCK || t2 === T.SNOW) { queue.push([rr, cc]); continue; }
          if (t2 === T.WATER || t2 === T.RIVER) continue;
          return Math.round(tileElevation(this.terrain.height[j], t2) * 10);
        }
      }
      return 0;
    }
    if (tt !== T.WATER && tt !== T.RIVER) return Math.round(tileElevation(this.terrain.height[i], tt) * 10);
    if (!isRoadCode(this.types[i])) return 0;
    const hit = this.deckCache.get(i);
    if (hit !== undefined) return hit;
    const waterRoad = (r: number, c: number) => {
      if (!this.inBounds(r, c)) return false;
      const j = r * MAP_W + c;
      const t2 = this.terrain.tiles[j];
      return isRoadCode(this.types[j]) && (t2 === T.WATER || t2 === T.RIVER);
    };
    const bankStep = (r: number, c: number) => {
      if (!this.inBounds(r, c)) return 0;
      const j = r * MAP_W + c;
      const t2 = this.terrain.tiles[j];
      if (!isRoadCode(this.types[j]) || t2 === T.WATER || t2 === T.RIVER) return 0;
      if (t2 === T.ROCK || t2 === T.SNOW) return 0;
      return Math.round(tileElevation(this.terrain.height[j], t2) * 10);
    };
    const span = (dr: number, dc: number) => {
      let best = 0;
      for (const sgn of [1, -1]) {
        let r = row + dr * sgn, c = col + dc * sgn, k = 0;
        while (k < 24 && waterRoad(r, c)) { r += dr * sgn; c += dc * sgn; k++; }
        best = Math.max(best, bankStep(r, c));
      }
      return best;
    };
    let deck = 0;
    if (waterRoad(row, col - 1) || waterRoad(row, col + 1)) deck = Math.max(deck, span(0, 1));
    if (waterRoad(row - 1, col) || waterRoad(row + 1, col)) deck = Math.max(deck, span(1, 0));
    if (deck === 0) {
      deck = Math.max(bankStep(row, col - 1), bankStep(row, col + 1), bankStep(row - 1, col), bankStep(row + 1, col));
    }
    deck = Math.max(1, deck);
    this.deckCache.set(i, deck);
    return deck;
  }

  /** Toglie gli alberi piantati quando arriva una strada, una zona o un edificio. */
  private clearTrees(i: number) {
    const t = this.terrain.tiles[i];
    if (t === T.TREES || t === T.GIANT_TREE) this.terrain.tiles[i] = T.GRASS;
  }

  /**
   * Paesaggio: alza/abbassa di un gradino di quota (come i terrazzamenti),
   * livella alla media dei vicini, pianta alberi (ricliccando diventano
   * alberi giganti) e scava acqua superficiale (stagni, laghi, canali) con
   * riva di sabbia. Montagne, acqua e infrastrutture regionali non si
   * modificano; strade, zone, edifici e reti bloccano alza/abbassa/livella e
   * l'acqua. Con `dry` si controlla soltanto (anteprima e costo).
   */
  private editTerrain(mode: TerrainOp, i: number, dry = false): { changed: boolean; cost: number; message?: string } {
    const tiles = this.terrain.tiles;
    const height = this.terrain.height;
    const tc = BALANCE.rules.terrain;
    const t = tiles[i];
    const lock = (message: string) => ({ changed: false, cost: 0, message });
    const occupied = this.types[i] !== 0 || this.wires[i] === 1 || this.pipes[i] === 1;
    if (mode === 'tree') {
      if (t === T.GIANT_TREE) return lock('A giant tree already grows here');
      if (t === T.TREES) {
        if (occupied) return lock('The tile is occupied');
        if (this.funds < tc.giantTree) return this.noFunds(tc.giantTree);
        if (!dry) { tiles[i] = T.GIANT_TREE; this.deckCache.clear(); }
        return { changed: true, cost: tc.giantTree };
      }
      if (t !== T.GRASS) return lock('Trees can only be planted on grass');
      if (occupied) return lock('The tile is occupied');
      if (this.funds < tc.tree) return this.noFunds(tc.tree);
      if (!dry) { tiles[i] = T.TREES; this.deckCache.clear(); }
      return { changed: true, cost: tc.tree };
    }
    if (mode === 'pond') {
      if (t === T.WATER || t === T.RIVER) return lock('Water is already here');
      if (t === T.ROCK || t === T.SNOW) return lock('Rock cannot be reshaped');
      if (t === T.HIGHWAY || t === T.RAIL) return lock('Regional routes cannot be reshaped');
      if (occupied) return lock('Needs empty land: roads, zones, buildings and networks stay dry');
      if (this.funds < tc.pond) return this.noFunds(tc.pond);
      if (dry) return { changed: true, cost: tc.pond };
      const row = Math.floor(i / MAP_W), col = i % MAP_W;
      tiles[i] = T.WATER;
      height[i] = 0;
      this.removeEmpty(i);
      this.deckCache.clear();
      // riva di sabbia attorno allo stagno (solo terra libera, senza reti)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const rr = row + dy, cc = col + dx;
        if (!this.inBounds(rr, cc)) continue;
        const j = rr * MAP_W + cc;
        const nt = tiles[j];
        if (nt !== T.GRASS && nt !== T.FOREST && nt !== T.TREES && nt !== T.GIANT_TREE) continue;
        if (this.types[j] !== 0 || this.wires[j] === 1 || this.pipes[j] === 1) continue;
        tiles[j] = T.SAND;
        height[j] = 0;
      }
      return { changed: true, cost: tc.pond };
    }
    if (t === T.WATER || t === T.RIVER) return lock('Cannot reshape water');
    if (t === T.ROCK || t === T.SNOW) return lock('Rock cannot be reshaped');
    if (t === T.HIGHWAY || t === T.RAIL) return lock('Regional routes cannot be reshaped');
    if (t === T.SAND) return lock('Beaches stay at sea level');
    if (occupied) return lock('Cannot reshape land with roads, zones, buildings or networks');
    // quota visibile del tile (gradino 0..10) e sua inversione in altezza 0..1
    const stepOf = (h: number) => Math.round(tileElevation(h, t) * 10);
    const heightFor = (step: number) => {
      const base = t === T.FOREST ? 0.35 : 0;
      const k = t === T.FOREST ? 1 : 0.6;
      return clamp((step / 10 - base) / k, 0, 1);
    };
    const step = stepOf(height[i]);
    let target = step;
    if (mode === 'level') {
      const row = Math.floor(i / MAP_W), col = i % MAP_W;
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const rr = row + dy, cc = col + dx;
        if (!this.inBounds(rr, cc)) continue;
        const j = rr * MAP_W + cc;
        if (tiles[j] === T.WATER || tiles[j] === T.RIVER) continue;
        sum += height[j];
        n++;
      }
      if (!n) return { changed: false, cost: 0 };
      const avg = sum / n;
      target = stepOf(t === T.FOREST ? Math.max(0, avg) : avg);
      if (target === step) return { changed: false, cost: 0, message: 'The land here is already level' };
    } else {
      target = mode === 'raise' ? step + 1 : step - 1;
      if (target < 0) return lock('The land is already at sea level');
      if (target > 10) return lock('The land is already at the top');
    }
    const nh = heightFor(target);
    if (stepOf(nh) !== target) return lock(mode === 'lower' ? 'The land is already at sea level' : 'The land is already at the top');
    const cost = mode === 'level' ? tc.level : mode === 'raise' ? tc.raise : tc.lower;
    if (this.funds < cost) return this.noFunds(cost);
    if (dry) return { changed: true, cost };
    height[i] = nh;
    this.deckCache.clear();
    return { changed: true, cost };
  }

  /** Controllo dello strumento del paesaggio su un tile: valido, costo e motivo. */
  terrainCheck(op: TerrainOp, row: number, col: number): { ok: boolean; cost: number; message?: string } {
    if (!this.inBounds(row, col)) return { ok: false, cost: 0, message: 'Outside the city limits' };
    const r = this.editTerrain(op, this.idx(row, col), true);
    return { ok: r.changed, cost: r.cost, message: r.message };
  }

  /**
   * Editor pre-partita: alza/abbassa/livella, alberi, acqua e demolizione
   * gratis prima di fondare. `demolish` toglie alberi e alberi giganti e
   * prosciuga l'acqua scavata (laghi e fiumi della regione restano).
   */
  terrainDraft(op: TerrainOp | 'demolish', row: number, col: number): { changed: boolean; message?: string } {
    if (this.generated > 0) return { changed: false, message: 'The city has already started' };
    if (!this.inBounds(row, col)) return { changed: false, message: 'Outside the city limits' };
    const i = this.idx(row, col);
    if (op === 'demolish') {
      const t = this.terrain.tiles[i];
      if (this.types[i] !== 0) return { changed: false, message: 'Cannot clear roads, zones or buildings here' };
      if (t === T.TREES || t === T.GIANT_TREE) {
        this.terrain.tiles[i] = T.GRASS;
      } else if (t === T.WATER && !this.naturalWaterAt(i)) {
        this.terrain.tiles[i] = T.GRASS;
        this.terrain.height[i] = 0;
        this.pushEmpty(i);
      } else if (t === T.WATER || t === T.RIVER) {
        return { changed: false, message: 'Natural water cannot be drained' };
      } else {
        return { changed: false, message: 'Nothing to clear here' };
      }
      this.deckCache.clear();
      this.rebuild();
      return { changed: true };
    }
    const r = this.editTerrain(op, i);
    if (r.changed) {
      this.deckCache.clear();
      this.rebuild();
    }
    return { changed: r.changed, message: r.message };
  }

  /** Re-generate dell'editor pre-partita: sostituisce il terreno della bozza. */
  terrainRegenerate(terrain: Terrain): boolean {
    if (this.generated > 0) return false;
    if (terrain.tiles.length !== TILE) return false;
    this.terrain.tiles.set(terrain.tiles);
    this.terrain.height.set(terrain.height);
    this.genWaterCache = null;
    this.deckCache.clear();
    this.rebuild();
    return true;
  }

  /**
   * Posto libero per un edificio della città di partenza: prova il tile scelto
   * e poi gli anelli attorno (raggio 1…64 tile, prima i lati dritti), col primo
   * tile su cui `canPlaceBuilding` è valido e che non copre le strade della
   * pianta (`blocked`), così il reticolo resta intero.
   */
  private starterBuildingSpot(
    key: Exclude<BuildingKey, ZoneType>, row: number, col: number, blocked: Set<number>, reach = 64,
  ): { row: number; col: number } | null {
    const ok = (r: number, c: number) => {
      if (!this.canPlaceBuilding(key, r, c).ok) return false;
      if (blocked.size === 0) return true;
      const n = buildingType(key).size;
      for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
        if (blocked.has((r + dy) * MAP_W + c + dx)) return false;
      }
      return true;
    };
    if (ok(row, col)) return { row, col };
    for (let rad = 1; rad <= reach; rad++) {
      for (const [dr, dc] of [[-rad, 0], [rad, 0], [0, -rad], [0, rad]] as const) {
        if (ok(row + dr, col + dc)) return { row: row + dr, col: col + dc };
      }
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad || dr === 0 || dc === 0) continue;
        if (ok(row + dr, col + dc)) return { row: row + dr, col: col + dc };
      }
    }
    return null;
  }

  /**
   * Pianta una città di partenza (cap. 4): gratis e solo prima di fondare.
   * Gli edifici si posano sul posto libero più vicino al centro (senza toccare
   * il terreno); quelli che non entrano sono elencati in `missing`.
   */
  applyStarterTown(key: StarterTownKey): {
    changed: boolean; placed: number; missing: Exclude<BuildingKey, ZoneType>[]; message?: string;
  } {
    if (this.generated > 0) return { changed: false, placed: 0, missing: [], message: 'The city has already started' };
    const ops = starterTownOps(key, this.w, this.h, this.year);
    if (!ops.length) return { changed: false, placed: 0, missing: [], message: 'Unknown starter town' };
    // le strade della pianta restano intere: gli edifici non si posano sopra
    const blocked = new Set<number>();
    for (const op of ops) {
      if (op.type !== 'road' && op.type !== 'street' && op.type !== 'avenue' && op.type !== 'highway' && op.type !== 'railtrack') continue;
      if (this.inBounds(op.row, op.col)) blocked.add(this.idx(op.row, op.col));
    }
    let placed = 0;
    const missing: Exclude<BuildingKey, ZoneType>[] = [];
    // terra edificabile: riquadro dei tile (per fermare la ricerca presto)
    let rMin = this.h, rMax = -1, cMin = this.w, cMax = -1;
    for (let i = 0; i < TILE; i++) {
      if (!isBuildableTerrain(this.terrain.tiles[i])) continue;
      const r = Math.floor(i / MAP_W), c = i % MAP_W;
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (c < cMin) cMin = c;
      if (c > cMax) cMax = c;
    }
    const anyLand = rMax >= 0;
    for (const op of ops) {
      if (op.type !== 'build') {
        const r = this.applySingle(op);
        if (r.changed) placed++;
        continue;
      }
      // lotto senza terra edificabile (tutta acqua, roccia o neve): niente da cercare
      const reach = anyLand
        ? Math.min(64, Math.max(Math.abs(op.row - rMin), Math.abs(op.row - rMax), Math.abs(op.col - cMin), Math.abs(op.col - cMax)))
        : 0;
      const spot = anyLand ? this.starterBuildingSpot(op.key, op.row, op.col, blocked, reach) : null;
      if (!spot) { missing.push(op.key); continue; }
      const r = this.applySingle({ ...op, row: spot.row, col: spot.col });
      if (r.changed) placed++;
      else missing.push(op.key);
    }
    if (placed > 0) {
      this.deckCache.clear();
      this.rebuild();
    }
    return { changed: placed > 0, placed, missing, message: placed ? undefined : 'No room for this starter town' };
  }

  /** Acqua e fiumi generati dalla regione (non si possono prosciugare). */
  private naturalWaterAt(i: number): boolean {
    if (!this.genWaterCache) {
      setCitySize(this.w, this.h);
      const gen = generateTerrainArea(this.seed, this.sx, this.sy, this.plotW, this.plotH);
      const g = new Uint8Array(gen.tiles.length);
      for (let k = 0; k < gen.tiles.length; k++) g[k] = gen.tiles[k] === T.WATER || gen.tiles[k] === T.RIVER ? 1 : 0;
      this.genWaterCache = g;
    }
    return this.genWaterCache[i] === 1;
  }

  private removeZone(i: number) {
    this.dropZone(i);
    this.types[i] = 0;
    this.pushEmpty(i);
  }
  /** Toglie una zona (senza toccare il tipo): usata quando strada/tubo/cavo la sostituiscono. */
  private dropZone(i: number) {
    this.fires.delete(i);
    const c = this.types[i];
    // anche le zone di densità media e alta (codici 40..45) vanno tolte dall'elenco
    if (!isZoneCode(c)) return;
    const k = this.zoneTiles.indexOf(i);
    if (k >= 0) this.zoneTiles.splice(k, 1);
    this.zoneUnserved.delete(i);
    this.levA[i] = this.levB[i] = this.levR[i] = this.levC[i] = 0;
  }
  private dropSpecial(i: number) {
    const k = this.specialTiles.indexOf(i);
    if (k >= 0) this.specialTiles.splice(k, 1);
    this.fires.delete(i);
  }
  /** Demolisce una zona speciale (vortice): libera tutti i tile dell'area. */
  private removeSpecialArea(a: { o: number; kind: SpecialKind; tiles: number[] }) {
    for (const i of a.tiles) {
      this.dropSpecial(i);
      this.types[i] = 0;
      this.pushEmpty(i);
    }
  }
  /**
   * Aree di zona speciale: tile 4-collegati dello stesso tipo (discarica,
   * aeroporto, porto). Origine = tile con indice minore dell'area.
   */
  specialAreas(): { o: number; kind: SpecialKind; tiles: number[] }[] {
    const seen = new Set<number>();
    const out: { o: number; kind: SpecialKind; tiles: number[] }[] = [];
    for (const i of this.specialTiles) {
      if (seen.has(i)) continue;
      const code = this.types[i];
      const kind = specialOfCode(code);
      if (!kind) continue;
      const stack = [i];
      seen.add(i);
      const tiles: number[] = [];
      while (stack.length) {
        const j = stack.pop()!;
        tiles.push(j);
        const r = Math.floor(j / MAP_W), c = j % MAP_W;
        if (r > 0) { const k = j - MAP_W; if (!seen.has(k) && this.types[k] === code) { seen.add(k); stack.push(k); } }
        if (r < MAP_H - 1) { const k = j + MAP_W; if (!seen.has(k) && this.types[k] === code) { seen.add(k); stack.push(k); } }
        if (c > 0) { const k = j - 1; if (!seen.has(k) && this.types[k] === code) { seen.add(k); stack.push(k); } }
        if (c < MAP_W - 1) { const k = j + 1; if (!seen.has(k) && this.types[k] === code) { seen.add(k); stack.push(k); } }
      }
      tiles.sort((a, b) => a - b);
      out.push({ o: tiles[0], kind, tiles });
    }
    return out;
  }

  /** Area di zona speciale che contiene il tile (null se non è una zona speciale). */
  specialAreaAt(i: number): { o: number; kind: SpecialKind; tiles: number[] } | null {
    if (!isSpecialCode(this.types[i])) return null;
    for (const a of this.specialAreas()) if (a.tiles.includes(i)) return a;
    return null;
  }

  /**
   * Controlla un rettangolo di zona speciale (discarica, aeroporto, porto):
   * misura minima, invenzioni, terreno edificabile, strada accanto e, per il
   * porto, linea di costa con acqua collegata al bordo della mappa.
   */
  canPlaceSpecial(
    kind: SpecialKind, r0: number, c0: number, r1: number, c1: number,
  ): { ok: boolean; message?: string; cost: number; tiles: [number, number][]; width: number; height: number } {
    const spec = BALANCE.zones.special[kind];
    const row0 = Math.min(r0, r1), row1 = Math.max(r0, r1);
    const col0 = Math.min(c0, c1), col1 = Math.max(c0, c1);
    const width = col1 - col0 + 1;
    const height = row1 - row0 + 1;
    const tiles: [number, number][] = [];
    for (let r = row0; r <= row1; r++) for (let c = col0; c <= col1; c++) tiles.push([r, c]);
    const fail = (message: string) => ({ ok: false, message, cost: 0, tiles, width, height });
    if (kind === 'airport' && this.year < INVENTIONS.airport) {
      return fail(`Not invented yet (available in ${INVENTIONS.airport})`);
    }
    if (height < spec.minH || width < spec.minW) {
      return fail(`${spec.label} needs at least ${spec.minW}×${spec.minH} tiles (${spec.minW} wide, ${spec.minH} high)`);
    }
    for (const [r, c] of tiles) {
      if (!this.inBounds(r, c)) return fail('Outside the city limits');
      const i = this.idx(r, c);
      if (this.types[i] !== 0) return fail('Needs empty tiles');
      if (!this.isBuildable(r, c) || this.terrain.tiles[i] === T.SNOW) return fail('You cannot build on water or rock');
    }
    const hasRoad = tiles.some(([r, c]) => (
      (r > 0 && isAccessRoad(this.types[this.idx(r - 1, c)])) ||
      (r < MAP_H - 1 && isAccessRoad(this.types[this.idx(r + 1, c)])) ||
      (c > 0 && isAccessRoad(this.types[this.idx(r, c - 1)])) ||
      (c < MAP_W - 1 && isAccessRoad(this.types[this.idx(r, c + 1)]))
    ));
    if (!hasRoad) return fail('A special zone needs a street, road or avenue beside it');
    if (kind === 'seaport') {
      // linea di costa: acqua accanto al rettangolo, collegata al bordo mappa
      const shore: number[] = [];
      for (const [r, c] of tiles) {
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const rr = r + dr, cc = c + dc;
          if (!this.inBounds(rr, cc)) continue;
          const j = this.idx(rr, cc);
          if (isWater(this.terrain.tiles[j])) shore.push(j);
        }
      }
      if (!shore.length) return fail('A seaport zone needs a shoreline (water beside it)');
      if (!this.waterReachesEdge(shore)) return fail('The water beside the seaport must connect to the map edge');
    }
    const cost = spec.cost * tiles.length;
    if (this.funds < cost) return fail('Insufficient funds (' + cost.toLocaleString('en-US') + ')');
    return { ok: true, cost, tiles, width, height };
  }

  /** Vero se l'acqua dei tile indicati arriva al bordo della mappa (porto). */
  private waterReachesEdge(seeds: number[]): boolean {
    const seen = new Set<number>();
    const stack: number[] = [];
    for (const s of seeds) if (!seen.has(s)) { seen.add(s); stack.push(s); }
    while (stack.length) {
      const i = stack.pop()!;
      const r = Math.floor(i / MAP_W), c = i % MAP_W;
      if (r === 0 || c === 0 || r === MAP_H - 1 || c === MAP_W - 1) return true;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
        const j = rr * MAP_W + cc;
        if (seen.has(j) || !isWater(this.terrain.tiles[j])) continue;
        seen.add(j);
        stack.push(j);
      }
    }
    return false;
  }

  private removeEmpty(i: number) {
    const k = this.emptyLand.indexOf(i);
    if (k >= 0) this.emptyLand.splice(k, 1);
  }
  private pushEmpty(i: number) {
    if (this.bedrock(i) && this.types[i] === 0) this.emptyLand.push(i);
  }

  bulldoze(i: number, force = false) {
    const b = this.buildings.get(i);
    if (!b) return { changed: false, cost: 0 } as { changed: boolean; cost: number; message?: string };
    // un edificio storico non si demolisce con la ruspa (i disastri sì)
    if (!force && this.historical.has(i)) {
      return { changed: false, cost: 0, message: 'Historical buildings cannot be demolished' };
    }
    // una discarica che contiene ancora rifiuti non si demolisce: va svuotata
    if (baseKeyOf(b.key) === 'landfill' && !force && (this.garbageFills.get(i) ?? 0) > BALANCE.rules.garbage.landfillBulldoze) {
      return { changed: false, cost: 0, message: 'The landfill still holds garbage' };
    }
    const s = b.bt.size;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const j = i + dy * MAP_W + dx;
      this.types[j] = 0;
      this.fires.delete(j);
      this.pushEmpty(j);
    }
    this.buildings.delete(i);
    this.ages.delete(i);
    this.garbageFills.delete(i);
    this.historical.delete(i);
    this.abandoned.delete(i);
    this.unserved.delete(i);
    // i conteggi degli edifici (pulsanti di soccorso, anim.ts) e la cache dei
    // quartieri si aggiornano subito (es. centrale esplosa)
    this.invalidateBuildings();
    this.deckCache.clear();
    this.stats.buildings--;
    return { changed: true, cost: 25 } as { changed: boolean; cost: number; message?: string };
  }

  /** Edificio che occupa il tile (anche quando il tile non è l'origine). */
  buildingAt(i: number): Building | null {
    const direct = this.buildings.get(i);
    if (direct) return direct;
    const r = Math.floor(i / MAP_W), c = i % MAP_W;
    for (const b of this.buildings.values()) {
      const s = b.bt.size;
      const r0 = Math.floor(b.o / MAP_W), c0 = b.o % MAP_W;
      if (r >= r0 && r < r0 + s && c >= c0 && c < c0 + s) return b;
    }
    return null;
  }

  /**
   * Rende storico l'edificio sul tile (cap. 37-40, Query): resta in piedi
   * (la ruspa non lo demolisce) ma può comunque andare in abbandono.
   */
  makeHistorical(row: number, col: number): boolean {
    if (!this.inBounds(row, col)) return false;
    const b = this.buildingAt(this.idx(row, col));
    if (!b) return false;
    this.historical.add(b.o);
    return true;
  }

  // =====================================================================
  //  Round economici e demografici
  // =====================================================================
  /** Strati di servizio: energia e acqua arrivate ai tile. */
  /** Reti servite (energia, acqua, strade): usata dalla simulazione e dalla vista sotterranea. */
  siteLayers() {
    const buildings = [...this.buildings.values()];
    const rules = BALANCE.rules;
    const powerR = rules.powerRadius;
    const wireR = rules.wireRadius ?? rules.powerRadius;
    const waterR = rules.waterRadius;

    // --- energia: le centrali (e la torre dell'energia) illuminano il loro
    //     raggio di copertura (96 tile per il carbone, 42 la torre, ...);
    //     ogni altro edificio alimentato accende quelli entro 5 tile (catena);
    //     le linee elettriche portano energia a qualsiasi distanza e irradiano
    //     5 tile lungo il percorso (le strade non conducono).
    const powerCover = new Uint8Array(TILE);
    const poweredBuildings = new Set<number>();
    const powerRadiusOf = (b: Building) => (b.bt.power > 0 || baseKeyOf(b.key) === 'tower' ? Math.max(powerR, b.bt.radius || 0) : powerR);
    const energize = (b: Building) => {
      if (poweredBuildings.has(b.o)) return;
      poweredBuildings.add(b.o);
      const rad = powerRadiusOf(b);
      for (let dy = 0; dy < b.bt.size; dy++) for (let dx = 0; dx < b.bt.size; dx++) {
        stampCover(powerCover, b.o + dy * MAP_W + dx, rad);
      }
    };
    for (const b of buildings) if (b.bt.power > 0 || baseKeyOf(b.key) === 'tower') energize(b);
    let wireReach: Uint8Array = new Uint8Array(TILE);
    // la catena cresce finché trova edifici o linee nuove (max 64 giri): la
    // copertura non dipende dall'ordine di costruzione né da quello dopo un
    // caricamento (rebuild riordina gli edifici per posizione)
    let wireSeeds = 0;
    for (let pass = 0; pass < 64; pass++) {
      let changed = false;
      const seeds: number[] = [];
      for (let i = 0; i < TILE; i++) if (this.wires[i] === 1 && powerCover[i] === 1) seeds.push(i);
      // le linee si riaccendono solo quando un pezzo nuovo tocca la copertura
      if (seeds.length > wireSeeds) {
        wireSeeds = seeds.length;
        wireReach = this.flood(seeds, (i) => this.wires[i] === 1);
        const wireCover = new Uint8Array(TILE);
        for (let i = 0; i < TILE; i++) if (wireReach[i] === 1) stampCover(wireCover, i, wireR);
        for (let i = 0; i < TILE; i++) if (wireCover[i] === 1 && powerCover[i] !== 1) { powerCover[i] = 1; changed = true; }
      }
      for (const b of buildings) {
        if (poweredBuildings.has(b.o)) continue;
        let hit = false;
        for (let dy = 0; dy < b.bt.size && !hit; dy++) for (let dx = 0; dx < b.bt.size; dx++) {
          if (powerCover[b.o + dy * MAP_W + dx] === 1) { hit = true; break; }
        }
        if (hit) { energize(b); changed = true; }
      }
      if (!changed) break;
    }

    // --- acqua: torri, pompe e dissalatori sono sorgenti (pompe e dissalatori
    //     solo se alimentati) e annaffiano il loro raggio di copertura (40 la
    //     torre, 54 la pompa, 50 il dissalatore); i tubi alimentati annaffiano
    //     entro 7 tile, non a catena. Le zone a densità media o alta vogliono
    //     i tubi.
    const waterBuildings = new Set<number>();
    const sourceTiles: number[] = [];
    const wetCover = new Uint8Array(TILE);
    for (const b of buildings) {
      if (b.bt.water <= 0) continue;
      if ((baseKeyOf(b.key) === 'pump' || baseKeyOf(b.key) === 'desalination') && !poweredBuildings.has(b.o)) continue;
      waterBuildings.add(b.o);
      const rad = Math.max(waterR, b.bt.radius || 0);
      for (let dy = 0; dy < b.bt.size; dy++) for (let dx = 0; dx < b.bt.size; dx++) {
        const t = b.o + dy * MAP_W + dx;
        sourceTiles.push(t);
        stampCover(wetCover, t, rad);
      }
    }
    const pipeSeeds: number[] = [];
    for (const i of sourceTiles) {
      const r = Math.floor(i / MAP_W), c = i % MAP_W;
      if (c > 0 && this.pipes[i - 1] === 1) pipeSeeds.push(i - 1);
      if (c < MAP_W - 1 && this.pipes[i + 1] === 1) pipeSeeds.push(i + 1);
      if (r > 0 && this.pipes[i - MAP_W] === 1) pipeSeeds.push(i - MAP_W);
      if (r < MAP_H - 1 && this.pipes[i + MAP_W] === 1) pipeSeeds.push(i + MAP_W);
    }
    const wetPipes = pipeSeeds.length ? this.flood(pipeSeeds, (i) => this.pipes[i] === 1) : new Uint8Array(TILE);
    for (let i = 0; i < TILE; i++) if (wetPipes[i] === 1) stampCover(wetCover, i, waterR);
    const dense = this.zoneTiles.some((i) => densityOfCode(this.types[i]) >= 1);
    let pipeCover: Uint8Array | null = null;
    if (dense) {
      pipeCover = new Uint8Array(TILE);
      for (let i = 0; i < TILE; i++) if (wetPipes[i] === 1) stampCover(pipeCover, i, waterR);
    }
    const powered = new Uint8Array(TILE);
    const watered = new Uint8Array(TILE);
    for (const i of this.zoneTiles) {
      if (powerCover[i] === 1) powered[i] = 1;
      if (wetCover[i] !== 1) continue;
      if (pipeCover && densityOfCode(this.types[i]) >= 1 && pipeCover[i] !== 1) continue;
      watered[i] = 1;
    }
    // zone speciali: corrente e acqua come le zone (servono aeroporto e porto)
    for (const i of this.specialTiles) {
      if (powerCover[i] === 1) powered[i] = 1;
      if (wetCover[i] === 1) watered[i] = 1;
    }

    const roadSeeds: number[] = [];
    for (let i = 0; i < TILE; i++) if (isAccessRoad(this.types[i])) roadSeeds.push(i);
    const roads = this.flood(roadSeeds, (i) => isAccessRoad(this.types[i]));
    // --- rifiuti: le strutture di smaltimento (discarica, discarica a zona,
    //     inceneritore, riciclaggio, termovalorizzatore) raccolgono con i camion
    //     sulla rete stradale: partono dalle strade vicine alla struttura e
    //     raggiungono tutto quello attaccato a quelle strade (entro 3 tile)
    const garbageStruct = new Uint8Array(TILE);
    for (const b of buildings) {
      if (baseKeyOf(b.key) !== 'landfill' && baseKeyOf(b.key) !== 'incinerator' && baseKeyOf(b.key) !== 'recycling' && baseKeyOf(b.key) !== 'wte' && baseKeyOf(b.key) !== 'biogas') continue;
      for (let dy = 0; dy < b.bt.size; dy++) for (let dx = 0; dx < b.bt.size; dx++) {
        stampCover(garbageStruct, b.o + dy * MAP_W + dx, rules.roadAccessRadius);
      }
    }
    for (const a of this.specialAreas()) {
      if (a.kind !== 'landfill') continue;
      for (const t of a.tiles) stampCover(garbageStruct, t, rules.roadAccessRadius);
    }
    // i camion dei rifiuti guidano su tutte le strade percorribili (anche la
    // superstrada), non solo su quelle che danno accesso alle zone
    const garbageSeeds: number[] = [];
    for (let i = 0; i < TILE; i++) if (garbageStruct[i] === 1 && isDriveCode(this.types[i])) garbageSeeds.push(i);
    const garbageRoads = garbageSeeds.length ? this.flood(garbageSeeds, (i) => isDriveCode(this.types[i])) : new Uint8Array(TILE);
    const garbageCover = new Uint8Array(TILE);
    for (let i = 0; i < TILE; i++) if (garbageRoads[i] === 1) stampCover(garbageCover, i, rules.roadAccessRadius);
    return {
      powered, watered, roads,
      roadNode: (i: number) => isAccessRoad(this.types[i]),
      powerRaw: powerCover,
      wireReach,
      wetPipes,
      wetCover,
      poweredBuildings,
      waterBuildings,
      garbageRoads,
      garbageCover,
    };
  }

  /** Esegue un giorno di simulazione. `imported` = flussi dei vicini, `exported` = le loro città. */
  simulate(imported: CityFlows[], exported: NeighborFlow[]) {
    const s = this.stats;
    if (this.disasterShield > 0) this.disasterShield--;
    const rng = makeRng(`${this.seed}:${this.sx}:${this.sy}:${this.generated}`);
    const th = BALANCE.thresholds;
    const rciT = th.rci;
    const diff = DIFFICULTY_INFO[this.options.difficulty];
    const sf = BALANCE.rules.safety;
    // mezzi pubblici: copertura di bus, metropolitana e treni (sciopero se il budget è basso)
    const transit = this.transitInfo();
    const layers = this.siteLayers();
    const poweredZones = layers.powered;
    const wateredZones = layers.watered;
    const roadReach = layers.roads;
    const buildings = [...this.buildings.values()];
    const siteOk = (i: number) => poweredZones[i] === 1 && wateredZones[i] === 1 && (roadReach[i] === 1 || this.hasRoadAccess(i));
    // --- abbandono degli edifici (WP-06): senza corrente o acqua per troppi giorni
    const abT = BALANCE.rules.abandon;
    const servedAt = (from: number, n: number, field: Uint8Array) => {
      for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
        if (field[from + dy * MAP_W + dx] === 1) return true;
      }
      return false;
    };
    for (const b of buildings) {
      // va in abbandono solo chi consuma quel servizio (valore negativo):
      // centrali, torri dell'acqua, parchi e servizi senza consumo (valore ≥ 0)
      // non dipendono dall'altra rete e restano in piedi
      const pOk = b.bt.power >= 0 || servedAt(b.o, b.bt.size, layers.powerRaw);
      const wOk = b.bt.water >= 0 || servedAt(b.o, b.bt.size, layers.wetCover);
      if (pOk && wOk) {
        this.unserved.delete(b.o);
        this.abandoned.delete(b.o);
        continue;
      }
      const n = (this.unserved.get(b.o) ?? 0) + 1;
      this.unserved.set(b.o, n);
      if (n >= abT.days) {
        const days = (this.abandoned.get(b.o)?.days ?? 0) + 1;
        if (days >= abT.collapseDays) {
          // un edificio abbandonato da troppo tempo crolla e sparisce (anche se
          // storico): non entra in coda di ricostruzione, che e' per incendi e
          // disastri (altrimenti senza servizi crollerebbe e rinascerebbe in giro)
          this.bulldoze(b.o, true);
        } else {
          this.abandoned.set(b.o, { reason: !pOk ? 'No power' : 'No water', days });
        }
      }
    }
    for (const o of [...this.abandoned.keys()]) if (!this.buildings.has(o)) { this.abandoned.delete(o); this.unserved.delete(o); }
    // zone speciali: discarica, aeroporto e porto (serviti se metà dei tile ha corrente e acqua)
    const sAreas = this.specialAreas();
    const landfillZones = sAreas.filter((a) => a.kind === 'landfill');
    const airportZones = sAreas.filter((a) => a.kind === 'airport');
    const seaportZones = sAreas.filter((a) => a.kind === 'seaport');
    const zoneServed = (a: { tiles: number[] }) =>
      a.tiles.length > 0 && a.tiles.filter((i) => poweredZones[i] === 1 && wateredZones[i] === 1).length >= Math.ceil(a.tiles.length / 2);
    const airportActive = airportZones.filter(zoneServed).length;
    const seaportActive = seaportZones.filter(zoneServed).length;

    // --- copertura
    let connected = 0, poweredN = 0, wateredN = 0;
    for (const i of this.zoneTiles) {
      if (roadReach[i] || this.hasRoadAccess(i)) connected++;
      if (poweredZones[i]) poweredN++;
      if (wateredZones[i]) wateredN++;
    }
    const poweredRatio = poweredN / Math.max(1, this.zoneTiles.length);
    const wateredRatio = wateredN / Math.max(1, this.zoneTiles.length);
    s.powered = Math.round(poweredRatio * 100);
    void connected;

    // --- energia e acqua
    const wear = Math.max(0.68, 1 - (this.generated / (365 * 70)) * 0.42);
    // usura per singolo impianto: la produzione cala con gli anni di vita
    const ageFactor = (b: Building) => {
      const built = this.ages.get(b.o) ?? this.generated;
      const years = Math.max(0, (this.generated - built) / 365);
      const span = BALANCE.buildings[b.key]?.life ?? 45;
      return Math.max(0.25, 1 - (years / span) * 0.75);
    };
    const hasRegion = imported.length + exported.length > 0;
    const gb = BALANCE.rules.garbage;
    // inquinamento dell'acqua: industrie, inceneritori, discariche e
    // termovalorizzatori sporcano; trattamento e parchi puliscono
    let fabs = 0;
    for (const i of this.zoneTiles) if (this.zoneOf(i) === 'i') fabs += (1 + this.levelOf(i)) * (1 - this.knobs[24] / 100 * 0.4);
    // parchi e verde (WP-05): piccoli, grandi, fontane, stagni, parchi giochi, zoo, parchi sportivi e marina
    const parks = this.countBuildings('park') + this.freeParks() + this.countBuildings('small_park') * 0.5 +
      this.countBuildings('large_park') * 1.6 + this.countBuildings('fountain') * 0.4 + this.countBuildings('park_pond') * 0.4 +
      this.countBuildings('playground') * 0.6 + this.countBuildings('zoo') * 1.3 + this.countBuildings('sports_park') * 1.1 +
      this.countBuildings('marina') * 0.6;
    const landfillCount = this.countBuildings('landfill') + landfillZones.length;
    const waterPoll = clamp(
      gb.waterBase + fabs * gb.waterIndustry + this.countBuildings('incinerator') * gb.waterIncinerator +
      landfillCount * gb.waterLandfill + this.countBuildings('wte') * gb.waterWte -
      this.countBuildings('treatment') * gb.waterTreatment - parks * gb.waterParks,
      0, 1);
    const pumpEff = 1 - waterPoll * gb.waterPumpLoss;
    let powerCap = (POWER_CAPACITY + buildings.reduce((a, b) => a + Math.max(0, b.bt.power) * ageFactor(b), 0)) * wear;
    // l'acqua arriva solo dagli impianti attivi: torri, pompe e dissalatori
    // alimentati; l'inquinamento riduce l'efficienza di pompe e dissalatori
    let waterCap = (WATER_CAPACITY_KCU + buildings.reduce((a, b) => {
      if (b.bt.water <= 0 || !layers.waterBuildings.has(b.o)) return a;
      const eff = baseKeyOf(b.key) === 'pump' || baseKeyOf(b.key) === 'desalination' ? pumpEff : 1;
      return a + b.bt.water * ageFactor(b) * eff;
    }, 0)) * wear;
    if (hasRegion && this.deals.power === 1) powerCap += 250;
    if (hasRegion && this.deals.water === 1) waterCap += 200;
    // --- accordi commerciali con i vicini (cap. 25): scadenza e capacità acquistata
    const expiredDeals: CityDeal[] = [];
    for (const dl of this.contracts) {
      dl.daysLeft--;
      if (dl.daysLeft <= 0) expiredDeals.push(dl);
    }
    if (expiredDeals.length > 0) {
      this.contracts = this.contracts.filter((dl) => !expiredDeals.includes(dl));
      if (this.dialogs.length === 0) this.dialogs.push('deal_expired');
    }
    let contractGarbageLoad = 0;
    for (const dl of this.contracts) {
      if (dl.mode === 'buy') {
        if (dl.resource === 'power') powerCap += 200;
        else if (dl.resource === 'water') waterCap += 160;
      } else if (dl.resource === 'garbage') {
        contractGarbageLoad += 4;
      }
    }
    let powerDemand = 0, waterDemand = 0;
    for (const i of this.zoneTiles) {
      const lvl = this.levelOf(i);
      const zt = this.zoneOf(i);
      if (zt === 'r') { powerDemand += 0.35 + lvl * 0.45; waterDemand += capacityFor('r', lvl) * 0.1; }
      else if (zt === 'c') { powerDemand += 0.7 + lvl * 0.6; waterDemand += capacityFor('c', lvl) * 0.12; }
      else { powerDemand += 1.4 + lvl * 0.7; waterDemand += capacityFor('i', lvl) * 0.25; }
    }
    for (const b of buildings) { powerDemand += Math.max(0, -b.bt.power); waterDemand += Math.max(0, -b.bt.water); }
    // sovraccarico elettrico: dopo 60 giorni di domanda sopra la capacità
    // scatta il blackout progressivo; dopo 120 giorni esplode una centrale
    const ps = BALANCE.rules.powerStress;
    if (powerDemand > powerCap) this.powerStress++;
    else this.powerStress = Math.max(0, this.powerStress - 1);
    const blackout = this.powerStress >= ps.blackoutDays;
    const supplyFactor = blackout
      ? Math.max(ps.supplyMin, 1 - ((this.powerStress - ps.blackoutDays) / Math.max(1, ps.explodeDays - ps.blackoutDays)) * (1 - ps.supplyMin))
      : 1;
    s.power = { supplied: Math.round(powerDemand * poweredRatio * supplyFactor), demand: Math.round(powerDemand), cap: Math.round(powerCap) };
    s.water = { supplied: Math.round(Math.min(waterDemand, waterCap) * wateredRatio), demand: Math.round(waterDemand), cap: Math.round(waterCap) };
    s.blackout = blackout;
    // capacità dell'acqua: se la domanda supera la capacità, la quota per le zone
    // annaffiate scende (waterFactor) e con lei popolazione, crescita e copertura
    const waterFactor = waterDemand > 0 ? Math.min(1, waterCap / waterDemand) : 1;
    s.watered = Math.round(wateredRatio * waterFactor * 100);

    // --- crescita ed evoluzione delle zone
    let extJobs = 0, extPop = 0;
    let extRciI = 0;
    for (const f of imported) { extJobs += f.jobsAvail; extPop += f.pop; extRciI += f.rci[2]; }
    // la stazione ferroviaria porta pendolari dalle città vicine (posti di lavoro esterni)
    for (const b of buildings) if (baseKeyOf(b.key) === 'rail') extJobs += 45;
    const laborApprox = s.population * rciT.laborShare + extPop * rciT.laborShare;
    const jobsAvail = Math.max(0, s.jobs + extJobs - laborApprox);
    const taxR = this.knobs[0] / 100, taxC = this.knobs[1] / 100, taxI = this.knobs[2] / 100;
    // ordinanze (knob 13..31): effetto al 100% nei pesi di `BALANCE.thresholds.ordinances`
    const ordT = th.ordinances;
    const kn = (i: number) => this.knobs[i] / 100;
    // aeroporto e porto: turismo e commercio (più domanda C) e merci per le fabbriche (più domanda I)
    // ordinanze 30 (Aviation Regulation) e 29 (Port Regulation): turismo e merci +25% al 100%
    const tourism = Math.min(rciT.tourismMax, (this.countBuildings('airport') + airportActive) * rciT.tourism) * (1 + kn(30) * ordT.tourism);
    const freight = Math.min(rciT.freightMax, (this.countBuildings('seaport') + seaportActive) * rciT.freight) * (1 + kn(29) * ordT.freight);
    // la difficoltà moltiplica la domanda; tasse e sussidi restano quelli dei regolamenti
    // ordinanza 26 (Development Costs): domanda R/C/I +0,05 al 100%
    const dev = kn(26) * ordT.development;
    const demandR = clamp((rciT.base.r + jobsAvail / Math.max(rciT.laborMin.r, laborApprox * rciT.laborMul)) * diff.demandMul - taxR * rciT.tax.r + this.knobs[10] / 100 * rciT.subsidy.r + dev, rciT.min.r, rciT.max);
    const demandC = clamp((rciT.base.c + laborApprox / rciT.laborMin.c + tourism) * diff.demandMul - taxC * rciT.tax.c + this.knobs[11] / 100 * rciT.subsidy.c + dev, rciT.min.c, rciT.max);
    const demandI = clamp((rciT.base.i + extRciI * rciT.extIndustry + freight) * diff.demandMul - taxI * rciT.tax.i + this.knobs[12] / 100 * rciT.subsidy.i + dev, rciT.min.i, rciT.max);
    void layers.roadNode;
    const demandBy: Record<ZoneType, number> = { r: demandR, c: demandC, i: demandI };
    for (const zt of ['r', 'c', 'i'] as ZoneType[]) {
      const d = demandBy[zt];
      if (d <= rciT.growAbove) continue;
      const baseN = Math.min(rciT.growthPerDay.max, Math.max(rciT.growthPerDay.min, Math.round(d * rciT.growthPerDay.scale)));
      // ordinanza 31 (Growth Code): crescita +25% al 100%; col blackout la crescita
      // giornaliera si moltiplica per la fornitura (supplyFactor), con la capacità
      // dell'acqua corta per la quota d'acqua (waterFactor)
      const n = Math.round(baseN * (1 + kn(31) * ordT.growth) * supplyFactor * waterFactor);
      const zCode = zt === 'r' ? 1 : zt === 'c' ? 2 : 3;
      for (let k = 0; k < n; k++) {
        let attempts = 0;
        while (attempts++ < 40) {
          const i = this.zoneTiles[Math.floor(rng() * this.zoneTiles.length)];
          if (i === undefined || this.zoneOf(i) !== zt) continue;
          if (!siteOk(i)) continue;
          // densità: bassa si ferma alle villette, media ai palazzi, alta ai grattacieli
          const dens = this.densityOf(i);
          // il valore del quartiere decide se crescono le densità media e alta (WP-05)
          // oltre il primo edificio: il livello 0 cresce a 1 con la domanda, così i
          // lotti piccoli si coprono anche dove il valore non basta ancora
          const lvl = this.levelOf(i);
          if (lvl >= rciT.density.fromLevel) {
            const lvHere = this.valueAt(Math.floor(i / MAP_W), i % MAP_W);
            if (dens === 1 && lvHere < rciT.density.medium) continue;
            if (dens === 2 && lvHere < rciT.density.high) continue;
          }
          if (lvl >= zoneLevelCap(zt, dens)) continue;
          this.promote(i, zCode);
          break;
        }
      }
    }
    // declassamento: si contano i giorni consecutivi senza corrente o acqua;
    // la zona perde un livello solo dopo la tolleranza `decayGraceDays` (poi
    // ogni `decayEvery` giorni, con probabilità `decayChance`). Con i servizi
    // il contatore torna a zero: una perdita breve non toglie livelli
    const decayGrace = BALANCE.rules.decayGraceDays;
    for (const i of this.zoneTiles) {
      if (poweredZones[i] && wateredZones[i]) { this.zoneUnserved.delete(i); continue; }
      this.zoneUnserved.set(i, (this.zoneUnserved.get(i) ?? 0) + 1);
    }
    if (this.generated % BALANCE.rules.decayEvery === 0) {
      for (const i of this.zoneTiles) {
        if (this.levelOf(i) === 0) continue;
        if (poweredZones[i] && wateredZones[i]) continue;
        // il sorteggio si fa sempre: la sequenza casuale resta quella di prima
        const roll = rng() < BALANCE.rules.decayChance;
        if (roll && (this.zoneUnserved.get(i) ?? 0) >= decayGrace) this.demote(i);
      }
    }

    // --- popolazione, lavoro, impiego
    // rifiuti: i camion delle strutture raccolgono solo quello che le strade
    // collegate alla struttura raggiungono (garbageCover)
    const garbageCover = layers.garbageCover;
    // una struttura è collegata alla strada se almeno un tile della sua
    // impronta è raggiunto dalle strade rifiuti (non solo l'angolo d'origine)
    const garbageAttached = (o: number, size: number) => {
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
        if (garbageCover[o + dy * MAP_W + dx] === 1) return true;
      }
      return false;
    };
    let pop = 0, jobsC = 0, jobsI = 0, gPop = 0, gJobsC = 0, gJobsI = 0;
    for (const i of this.zoneTiles) {
      const z = this.zoneOf(i)!;
      const lvl = this.levelOf(i);
      // blackout: la capacità delle zone alimentate segue la fornitura (supplyFactor);
      // acqua corta: la quota d'acqua segue la capacità (waterFactor)
      const pw = poweredZones[i] ? supplyFactor : 0.12;
      const wt = wateredZones[i] ? waterFactor : 0.15;
      const cn = capacityFor(z, lvl) * pw * wt;
      if (z === 'r') pop += cn;
      else if (z === 'c') jobsC += cn;
      else jobsI += cn;
      if (garbageCover[i] === 1) {
        if (z === 'r') gPop += cn;
        else if (z === 'c') gJobsC += cn;
        else gJobsI += cn;
      }
    }
    for (const b of buildings) {
      if (!b.bt.jobs) continue;
      if (this.abandoned.has(b.o)) continue;
      const on = poweredZones[b.o] && wateredZones[b.o] ? 1 : 0.3;
      const bj = b.bt.jobs * 0.5 * on;
      jobsC += bj;
      jobsI += bj;
      if (garbageAttached(b.o, b.bt.size)) { gJobsC += bj; gJobsI += bj; }
    }
    // aeroporto e porto a zona danno posti di lavoro quando sono serviti
    jobsC += airportActive * 250 + seaportActive * 150;
    jobsI += airportActive * 250 + seaportActive * 150;
    // ordinanza 25 (Telecom Laws): posti di lavoro commerciali +10% al 100%
    jobsC *= 1 + kn(25) * ordT.jobsC;
    pop = Math.round(pop);
    gPop = Math.round(gPop);
    const jobs = Math.round(jobsC + jobsI);
    this.rci = [
      clamp((rciT.base.r + jobsAvail / Math.max(rciT.gaugeLaborMin, laborApprox * rciT.gaugeLaborMul)) * diff.demandMul - taxR * rciT.tax.r + this.knobs[10] / 100 * rciT.subsidy.r + dev, rciT.min.r, rciT.max),
      demandC,
      demandI,
    ];
    // la domanda mostrata nei dati della città segue quella del giorno
    s.rci = [this.rci[0], this.rci[1], this.rci[2]];
    const labor = pop * rciT.laborShare;
    s.population = pop;
    s.jobs = jobs;
    s.employed = Math.round(Math.min(labor, jobs + extJobs));
    if (this.powerStress >= ps.explodeDays) {
      const plants = buildings.filter((b) => b.bt.power > 0 && baseKeyOf(b.key) !== 'tower');
      if (plants.length > 0) {
        const victim = plants[Math.floor(rng() * plants.length)];
        this.rebuildQueue.push({ o: victim.o, key: victim.key, days: ps.rebuildDays });
        this.bulldoze(victim.o, true);
      }
      this.powerStress = 0;
      this.stats.approval = Math.max(0, this.stats.approval - ps.approvalHit);
    }
    const fin = BALANCE.finance;
    let dealIncome = 0;
    let dealCost = 0;
    if (hasRegion) {
      if (this.deals.power === -1) dealIncome += Math.min(fin.dealSell.power.cap, Math.max(0, powerCap - powerDemand)) * fin.dealSell.power.rate;
      else if (this.deals.power === 1) dealCost += fin.dealBuy.power;
      if (this.deals.water === -1) dealIncome += Math.max(0, waterCap - waterDemand) * fin.dealSell.water.rate;
      else if (this.deals.water === 1) dealCost += fin.dealBuy.water;
    }
    // contratti con i vicini: si incassa vendendo l'eccedenza, si paga l'acquisto
    for (const dl of this.contracts) {
      if (dl.mode === 'sell') {
        if (dl.resource === 'power') dealIncome += Math.min(fin.contractSell.power.cap, Math.max(0, powerCap - powerDemand)) * fin.contractSell.power.rate * dl.rate;
        else if (dl.resource === 'water') dealIncome += Math.min(fin.contractSell.water.cap, Math.max(0, waterCap - waterDemand)) * fin.contractSell.water.rate * dl.rate;
        else dealIncome += fin.contractSell.garbage;
      } else {
        if (dl.resource === 'power') dealCost += fin.contractBuy.power;
        else if (dl.resource === 'water') dealCost += fin.contractBuy.water;
        else dealCost += fin.contractBuy.garbage;
      }
    }

    // --- traffico e inquinamento (strade usurate, mezzi pubblici, scioperi)
    const subwayStations = this.transitRail();
    const tr = BALANCE.transit;
    const wearFactor = this.roadWear();
    let roadCapacity = 0;
    let roadUpkeep = 0;
    for (let i = 0; i < TILE; i++) {
      const k = this.roadKindAt(i);
      if (!k) continue;
      roadCapacity += ROAD_INFO[k].capacity;
      roadUpkeep += BALANCE.roads[k].upkeep;
    }
    roadCapacity *= wearFactor;
    const transitCap = transit.strike ? 0 : this.transitBus() * tr.busCapacity +
      subwayStations * tr.subwayCapacity + this.countBuildings('rail') * tr.railCapacity;
    const capacity = 200 + roadCapacity + transitCap;
    const fullCars = Math.min(labor, jobs + extJobs) * 0.6 + pop * 0.15 + jobsI * 0.1;
    // i mezzi pubblici tolgono auto dalla strada (fino al 30% con copertura piena)
    const cars = fullCars * (1 - transit.share * 0.5);
    // ordinanza 20 (Traffic Regulation): traffico −15% al 100%
    const traffic = clamp(cars / Math.max(160, capacity) * (1 - kn(20) * ordT.traffic), 0, 1);
    let pollSrc = 0;
    for (const b of buildings) pollSrc += b.bt.pollution * (1 - this.knobs[22] / 100 * 0.3);
    const landfillZTiles = landfillZones.reduce((a, z) => a + z.tiles.length, 0);
    pollSrc += airportActive * 0.5 + seaportActive * 0.25 + landfillZTiles * 0.02;
    const extPol = exported.reduce((a, c) => a + c.lastFlow.pol, 0) / Math.max(1, exported.length + 1);
    // ordinanza 13 (Pollution Regulation): inquinamento dell'aria −20% al 100%
    const pollution = clamp(((pollSrc + fabs * 0.01) / 50 + extPol * 0.12 + traffic * 0.15 - transit.share * 0.04) * (1 - kn(13) * ordT.pollution), 0, 1);
    // rifiuti: si accumulano con la città; inceneritori, riciclaggio e
    // termovalorizzatori li bruciano, le discariche li stoccano fino alla
    // capacità (4 tile × 1.500 unità) e li decompongono lentamente. I camion
    // raccolgono solo quello che le strade collegate alla struttura raggiungono:
    // una struttura senza strada, o scollegata dalle zone, non raccoglie nulla
    const garbageIn = pop * gb.inPop + jobsC * gb.inJobsC + jobsI * gb.inJobsI + contractGarbageLoad;
    const garbageReachIn = gPop * gb.inPop + gJobsC * gb.inJobsC + gJobsI * gb.inJobsI + contractGarbageLoad;
    const gKnob = gb.knobBase + this.knobs[18] / 100 * gb.knobScale;
    // la raccolta non supera i rifiuti raggiungibili (quelli di oggi più la
    // quota raggiungibile di quelli già accumulati, 1% = giorni unità di
    // rifiuti): fuori dalle strade collegate alle strutture restano in città
    const reachShare = garbageIn > 0 ? clamp(garbageReachIn / garbageIn, 0, 1) : 1;
    const garbageReachStock = garbageReachIn + this.garbage * gb.days * reachShare;
    let reachLeft = Math.max(0, garbageReachStock);
    let garbageOut = 0;
    const landfillList = buildings.filter((b) => baseKeyOf(b.key) === 'landfill');
    const liveFills = new Set<number>(landfillList.map((b) => b.o));
    for (const a of landfillZones) liveFills.add(a.o);
    for (const o of [...this.garbageFills.keys()]) if (!liveFills.has(o)) this.garbageFills.delete(o);
    let stored = 0, storedCap = 0;
    for (const b of landfillList) {
      const cap = b.bt.size * b.bt.size * gb.landfillPerTile;
      let fill = clamp(this.garbageFills.get(b.o) ?? 0, 0, cap);
      const take = garbageAttached(b.o, b.bt.size) ? Math.min(Math.max(0, cap - fill), gb.outLandfill * gKnob, reachLeft) : 0;
      reachLeft -= take;
      fill += take;
      const decay = fill * gb.landfillDecay;
      fill = Math.max(0, fill - decay);
      garbageOut += take + decay;
      this.garbageFills.set(b.o, fill);
      stored += fill;
      storedCap += cap;
    }
    // discariche a zona: capacità per tile (1.500 unità), prelievo 4 per tile
    for (const a of landfillZones) {
      const cap = a.tiles.length * gb.landfillPerTile;
      let fill = clamp(this.garbageFills.get(a.o) ?? 0, 0, cap);
      const take = a.tiles.some((t) => garbageCover[t] === 1) ? Math.min(Math.max(0, cap - fill), 4 * a.tiles.length * gKnob, reachLeft) : 0;
      reachLeft -= take;
      fill += take;
      const decay = fill * gb.landfillDecay;
      fill = Math.max(0, fill - decay);
      garbageOut += take + decay;
      this.garbageFills.set(a.o, fill);
      stored += fill;
      storedCap += cap;
    }
    // inceneritori, riciclaggio e termovalorizzatori: bruciano quello che resta
    // dei rifiuti raggiungibili (dopo il prelievo delle discariche)
    for (const b of buildings) {
      if (!garbageAttached(b.o, b.bt.size)) continue;
      // il biogas brucia i rifiuti a monte, un po' meno dell'inceneritore
      const rate = baseKeyOf(b.key) === 'incinerator' ? gb.outIncinerator * gKnob : baseKeyOf(b.key) === 'recycling' ? gb.outRecycling * gKnob :
        baseKeyOf(b.key) === 'biogas' ? Math.round(gb.outIncinerator * gKnob * 0.6) :
        baseKeyOf(b.key) === 'wte' ? gb.outWte * gKnob : 0;
      if (rate <= 0) continue;
      const take = Math.min(rate, reachLeft);
      reachLeft -= take;
      garbageOut += take;
    }
    for (const dl of this.contracts) if (dl.mode === 'buy' && dl.resource === 'garbage') garbageOut += gb.dealBuy;
    if (hasRegion && this.deals.garbage === -1) { dealIncome += fin.dealSell.garbage; garbageOut += gb.dealSell; }
    else if (hasRegion && this.deals.garbage === 1) { dealCost += fin.dealBuy.garbage; }
    const collected = Math.min(garbageOut, garbageReachStock);
    this.garbage = clamp(this.garbage + (garbageIn - collected) / Math.max(1, gb.days), 0, 100);
    const garbagePenalty = this.garbage > gb.penaltyFrom ? ((this.garbage - gb.penaltyFrom) / (100 - gb.penaltyFrom)) * gb.penaltyScale : 0;
    s.waterPollution = Math.round(waterPoll * 100);
    s.garbageStored = storedCap > 0 ? Math.round((stored / storedCap) * 100) : 0;
    // effetto centro città: chi costruisce vicino al centro ha valore del terreno più alto
    const lvT = th.landValue;
    const midR = Math.floor(MAP_H / 2), midC = Math.floor(MAP_W / 2);
    let avgDist = 0;
    for (const i of this.zoneTiles) avgDist += Math.hypot(Math.floor(i / MAP_W) - midR, (i % MAP_W) - midC);
    avgDist = this.zoneTiles.length ? avgDist / this.zoneTiles.length : Math.hypot(midR, midC);
    const centerBonus = (1 - Math.min(1, avgDist / lvT.centerRadius)) * lvT.centerMax;
    const customLandmarks = buildings.reduce((a, b) => a + (b.customId !== undefined && b.bt.landmark ? 1 : 0), 0);
    // --- aura del quartiere (cap. 16): attrattiva di parchi, cultura e servizi
    const auT = th.aura;
    const auraPre = clamp(
      auT.base + parks * auT.park + (this.plazaCount() + this.monumentCount()) * auT.plaza + this.countBuildings('cathedral') * auT.cathedral +
      this.countBuildings('museum') * auT.museum + this.countBuildings('library') * auT.library + this.countBuildings('theater') * auT.theater +
      this.countBuildings('tv_tower') * auT.tvTower + this.countBuildings('ferris') * auT.ferris + this.countBuildings('pyramid') * auT.pyramid +
      customLandmarks * auT.customLandmark + this.countBuildings('small_park') * auT.smallPark + this.countBuildings('large_park') * auT.largePark +
      this.countBuildings('playground') * auT.playground + this.countBuildings('zoo') * auT.zoo + this.countBuildings('sports_park') * auT.sportsPark +
      this.countBuildings('marina') * auT.marina + this.countBuildings('fountain') * auT.fountain + this.countBuildings('park_pond') * auT.parkPond -
      pollution * auT.pollution - garbagePenalty * auT.garbage + this.knobs[23] / 100 * auT.awareness + this.knobs[28] / 100 * auT.green - this.business * auT.business,
      auT.min, auT.max);
    // --- industria pulita (cap. 30): rinnovabili, riciclaggio e aria poco sporca
    const clT = th.clean;
    const cleanPre = clamp(
      clT.base + this.countBuildings('wind') * clT.wind + this.countBuildings('solar') * clT.solar + this.countBuildings('fusion') * clT.fusion +
      this.countBuildings('fusion_plant') * clT.fusionPlant + this.countBuildings('recycling') * clT.recycling + this.countBuildings('incinerator') * clT.incinerator -
      pollution * clT.pollution + this.knobs[28] / 100 * clT.green + this.knobs[23] / 100 * clT.awareness - this.business * clT.business,
      clT.min, clT.max);
    // NIMBY (WP-05): carcere, discariche e impianti sgraditi abbassano il valore del terreno
    const nimby = lvT.nimby;
    const nimbyPen = this.countBuildings('jail') * nimby.jail + this.countBuildings('incinerator') * nimby.incinerator +
      this.countBuildings('wte') * nimby.wte + this.countBuildings('landfill') * nimby.landfill + landfillZones.length * nimby.landfill +
      (this.countBuildings('airport') + airportActive) * nimby.airport + (this.countBuildings('seaport') + seaportActive) * nimby.seaport;
    // ordinanza 17 (Parks Regulation): bonus dei parchi sul valore +50% al 100%
    const parkBonus = Math.min(lvT.parkCap, parks * lvT.parkBonus * (1 + kn(17) * ordT.parks));
    const landValue = clamp(
      lvT.base + parkBonus + (poweredRatio + wateredRatio) * lvT.utilities - pollution * lvT.pollution - traffic * lvT.traffic +
      this.knobs[19] / 100 * lvT.tourismAds + (1 - taxR) * lvT.tax +
      (this.plazaCount() + this.monumentCount()) * lvT.plaza + this.countBuildings('cathedral') * lvT.cathedral + this.countBuildings('museum') * lvT.museum +
      this.countBuildings('tv_tower') * lvT.tvTower +
      this.countBuildings('ferris') * lvT.ferris + this.countBuildings('pyramid') * lvT.pyramid + centerBonus -
      garbagePenalty * lvT.garbage - this.business * lvT.business + auraPre * lvT.aura + cleanPre * lvT.clean +
      customLandmarks * lvT.customLandmark + kn(14) * ordT.landValue - nimbyPen,
      lvT.min, lvT.max);
    s.traffic = Math.round(traffic * 100);
    s.pollution = Math.round(pollution * 100);
    s.landValue = Math.round(landValue * 100);

    // --- servizi civici
    // il budget di ogni dipartimento moltiplica costo ed efficacia (cap. 86-92):
    // k(knob) = 0,4 al 0%, 1,0 al 50%, 1,6 al 100%; al 50% i numeri restano
    // quelli di sempre. Sanità knob 6, istruzione knob 7 (scuole, college,
    // università, biblioteche, musei), parchi e cultura knob 8. Polizia e
    // vigili restano con la loro formula (0,5 + 0,5 × budget, raggio e forza).
    const k = (i: number) => fin.knobMin + this.knobs[i] / 100 * fin.knobRange;
    const budgetMul = (knob: number) => Math.max(0, k(knob));
    const budgetKnobOf: Partial<Record<Exclude<BuildingKey, ZoneType>, number>> = {
      hospital: 6,
      school: 7, college: 7, university: 7, library: 7, museum: 7,
      park: 8, plaza: 8, theater: 8, stadium: 8, cathedral: 8, tv_tower: 8, ferris: 8, pyramid: 8,
      small_park: 8, large_park: 8, fountain: 8, park_pond: 8, playground: 8, marina: 8, zoo: 8, sports_park: 8,
    };
    const coverageOf = (key: Exclude<BuildingKey, ZoneType>) => {
      const base = this.zoneCoverageOf(key);
      const knob = budgetKnobOf[key];
      const cov0 = knob === undefined ? base : Math.min(1, base * budgetMul(knob));
      // ordinanza 21 (University Budget): copertura dell'università +50% al 100%
      let v = baseKeyOf(key) === 'university' ? Math.min(1, cov0 * (1 + kn(21) * ordT.university)) : cov0;
      // famiglie nuove che aggiungono copertura (clinica, accademia, ricerca, cinema, auditorium, centro civico)
      for (const [k, w] of COVER_EXTRA[baseKeyOf(key)] ?? []) v = Math.min(1, v + this.zoneCoverageOf(k as Exclude<BuildingKey, ZoneType>) * w);
      return v;
    };
    const cov = th.coverage;
    // polizia (WP-07): distretti con raggio ed efficacia dal budget (knob 4) e
    // sovrapposizione additiva; i vigili del fuoco usano il budget knob 5
    const policeEff = this.serviceAverage('police');
    const fireEff = this.serviceAverage('fire');
    const policeBudget = this.knobs[4] / 100;
    // carceri: chi non trova posto torna libero e riduce l'effetto della galera
    const priorCrime = clamp((s.crime ?? 0) / 100, 0, 1);
    const jail = this.jailStatus(pop, priorCrime);
    const jailEff = coverageOf('jail') * (cov.jail ?? 0) * (1 - jail.unmet * sf.jail.returnRate);
    const crime = clamp(cov.crimeBase - policeEff * cov.police - policeBudget * cov.policeBudget - jailEff +
      this.business * cov.business, cov.min, cov.max);
    const education = clamp(
      cov.educationBase + coverageOf('school') * cov.school + coverageOf('college') * (cov.college ?? 0) +
      coverageOf('university') * cov.university + coverageOf('library') * cov.library + coverageOf('museum') * cov.museum,
      cov.min, cov.max);
    const health = clamp(cov.healthBase + coverageOf('hospital') * cov.hospital, cov.min, cov.max);
    const cu = th.culture;
    const culture = coverageOf('stadium') * cu.stadium + coverageOf('museum') * cu.museum + coverageOf('theater') * cu.theater +
      coverageOf('library') * cu.library + coverageOf('cathedral') * cu.cathedral + coverageOf('plaza') * cu.plaza + coverageOf('tv_tower') * cu.tvTower +
      coverageOf('zoo') * cu.zoo + coverageOf('sports_park') * cu.sportsPark + coverageOf('playground') * cu.playground;
    const clean = clamp(cleanPre + (education - clT.educationBase) * clT.education, clT.min, clT.max);
    const ac = th.auraCoverage;
    const aura = clamp(
      auraPre + coverageOf('park') * ac.park + coverageOf('plaza') * ac.plaza + coverageOf('library') * ac.library +
      coverageOf('museum') * ac.museum + coverageOf('theater') * ac.theater + coverageOf('cathedral') * ac.cathedral + coverageOf('stadium') * ac.stadium +
      coverageOf('small_park') * ac.smallPark + coverageOf('large_park') * ac.largePark + coverageOf('playground') * ac.playground +
      coverageOf('zoo') * ac.zoo + coverageOf('sports_park') * ac.sportsPark + coverageOf('marina') * ac.marina -
      crime * ac.crime + (education - ac.educationBase) * ac.education + clean * ac.clean,
      auT.min, auT.max);
    s.crime = Math.round(crime * 100);
    s.criminals = jail.held;
    s.education = Math.round(education * 100);
    s.aura = Math.round(aura * 100);
    s.clean = Math.round(clean * 100);
    // --- HEA (WP-05): vita media, istruzione per età, forza lavoro e attrattiva
    const hea = th.hea;
    const libCov = coverageOf('library'), musCov = coverageOf('museum');
    const eqYoung = clamp(
      coverageOf('school') * hea.eqYoung.school + libCov * hea.eqYoung.library + coverageOf('playground') * hea.eqYoung.playground +
      (coverageOf('small_park') + coverageOf('large_park')) * hea.eqYoung.park + education * hea.eqYoung.education,
      0, 1);
    const eqAdultBase = education * hea.eqAdult.education + coverageOf('college') * hea.eqAdult.college +
      coverageOf('university') * hea.eqAdult.university + libCov * hea.eqAdult.library + musCov * hea.eqAdult.museum;
    // senza biblioteche o musei l'istruzione degli adulti si spegne
    const eqAdult = clamp(eqAdultBase * ((libCov + musCov) > 0.05 ? 1 : hea.eqAdult.decayWithout), 0, 1);
    const eqOldBase = libCov * hea.eqOld.library + musCov * hea.eqOld.museum +
      (coverageOf('small_park') + coverageOf('large_park') + coverageOf('park')) * hea.eqOld.park + education * hea.eqOld.education;
    const eqOld = clamp(eqOldBase * ((libCov + musCov) > 0.05 ? 1 : hea.eqOld.decayWithout), 0, 1);
    const workforcePct = clamp(hea.workforce.base + eqAdult * hea.workforce.eqAdult + education * hea.workforce.education, 0, hea.workforce.max);
    const lifeExpectancy = Math.round(clamp(
      hea.life.base + (health + coverageOf('hospital') * hea.life.hospitalBoost + eqAdult * hea.life.eqBoost) * hea.life.span,
      59, 90));
    const svcScore = clamp(
      (policeEff + fireEff + coverageOf('hospital') + coverageOf('school') + coverageOf('college')) / 5, 0, 1);
    const dT = hea.desirability;
    const desirability = clamp(
      landValue * dT.landValue + aura * dT.aura + (1 - pollution) * dT.pollution + (1 - crime) * dT.crime +
      education * dT.education + (1 - garbagePenalty) * dT.garbage + svcScore * dT.services, 0, 1);
    s.lifeExpectancy = lifeExpectancy;
    s.eqYoung = Math.round(eqYoung * 100);
    s.eqAdult = Math.round(eqAdult * 100);
    s.eqOld = Math.round(eqOld * 100);
    s.workforcePct = Math.round(workforcePct * 100);
    s.desirability = Math.round(desirability * 100);
    const ap = th.approval;
    s.approval = Math.round(clamp(
      ap.base + (health - ap.healthBase) * ap.health + (education - ap.educationBase) * ap.education - crime * ap.crime - taxR * ap.tax -
      traffic * ap.traffic + landValue * ap.landValue - pollution * ap.pollution + culture * ap.culture - garbagePenalty * ap.garbage +
      ap.bonus + aura * ap.aura + clean * ap.clean + diff.approvalBias / 100 - (1 - supplyFactor) * ap.blackout,
      ap.min, ap.max) * 100);
    s.garbage = Math.round(this.garbage);

    // --- bilancio
    const buildings2 = buildings;
    const tax = fin.tax;
    // tasse = aliquota × (abitanti, posti C e posti I) × valore del terreno
    const taxBase = pop * tax.pop * taxR * tax.popMul + jobsC * tax.jobsC * taxC * tax.jobsCMul + jobsI * tax.jobsI * taxI * tax.jobsIMul + tax.base;
    // ordinanza 27 (Tax Evasion): tasse −15% al 100%
    const taxIncome = taxBase * (tax.landValueBase + landValue * tax.landValueBoost) * (1 - kn(27) * ordT.tax);
    // ordinanze (knob 13..31): costo e incasso giornalieri in base alla percentuale
    let ordinanceCost = 0, ordinanceIncome = 0;
    for (let i = 13; i <= 31; i++) {
      const o = fin.ordinances[i];
      if (!o) continue;
      const pct = (this.knobs[i] ?? 0) / 100;
      ordinanceCost += o.cost * pct;
      ordinanceIncome += o.income * pct;
    }
    // business deals (casinò, prigione): stipendio giornaliero
    const dealBusiness = fin.businessDealDaily * this.business;
    // prestiti: la rata si paga ogni 4 giorni (un mese)
    const loanDue = this.generated % 4 === 3 ? this.payLoansMonthly() : 0;
    const count = (key: Exclude<BuildingKey, ZoneType>) => buildings2.filter((b) => b.key === key).length;
    const fixedExpenses: Record<string, true> = {
      police: true, fire: true, hospital: true, school: true, university: true, park: true,
      landfill: true, seaport: true, airport: true, rail: true, subway: true,
      busstop: true, subway_rail: true, onramp: true,
    };
    let extraUpkeep = 0;
    for (const b of buildings2) if (!fixedExpenses[b.key]) extraUpkeep += b.bt.upkeep;
    for (const a of sAreas) extraUpkeep += BALANCE.zones.special[a.kind].upkeep * a.tiles.length;
    // le uscite usano la manutenzione del catalogo (BALANCE.buildings)
    const up = BALANCE.buildings;
    // trasporti: strade (usura e manutenzione), treni, metropolitana, fermate bus e rampe
    const roadDays = tr.upkeepDays;
    const transitExpenses = (count('rail') * up.rail.upkeep + subwayStations * up.subway.upkeep +
      count('subway_rail') * up.subway_rail.upkeep + count('busstop') * up.busstop.upkeep +
      count('onramp') * up.onramp.upkeep + roadUpkeep / roadDays) * k(3);
    const expenses2 = count('police') * up.police.upkeep * k(4) + count('fire') * up.fire.upkeep * k(5) + count('hospital') * up.hospital.upkeep * k(6) +
      (count('school') * up.school.upkeep + count('university') * up.university.upkeep) * k(7) + count('park') * up.park.upkeep * k(8) +
      count('landfill') * up.landfill.upkeep + count('seaport') * up.seaport.upkeep + count('airport') * up.airport.upkeep +
      transitExpenses +
      powerCap * fin.powerUpkeep + waterCap * fin.waterUpkeep + pop * fin.populationUpkeep * (this.knobs[9] / 100) + taxIncome * this.knobs[9] / 100 * fin.welfare + extraUpkeep + dealCost +
      ordinanceCost + loanDue;
    const income = Math.round(taxIncome + dealIncome + ordinanceIncome + dealBusiness);
    s.income = income;
    s.expenses = Math.round(expenses2);

    // --- incendi (WP-07): si spengono da soli o con i vigili del fuoco vicini,
    //     si propagano ai vicini per infiammabilità e fanno crollare l'edificio
    //     che brucia fino in fondo (gli edifici storici restano in piedi)
    if (this.fires.size > 0) {
      const fsT = sf.fireSpread;
      const frng = makeRng(`${this.seed}:${this.sx}:${this.sy}:fire:${this.generated}`);
      const next = new Map<number, number>();
      const collapsed: Building[] = [];
      for (const [i, days] of [...this.fires]) {
        const r = Math.floor(i / MAP_W), c = i % MAP_W;
        // i pompieri del distretto spengono più in fretta: efficacia × 3 giorni
        const left = days - 1 - this.serviceEfficacy('fire', r, c) * 3;
        if (left <= 0) {
          const b = this.buildingAt(i);
          if (b && !this.historical.has(b.o) && !collapsed.includes(b)) collapsed.push(b);
          continue;
        }
        next.set(i, left);
        // propagazione ai quattro vicini
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const rr = r + dr, cc = c + dc;
          if (!this.inBounds(rr, cc)) continue;
          const j = rr * MAP_W + cc;
          if (this.fires.has(j) || next.has(j)) continue;
          // ordinanza 15 (Building Code): propagazione degli incendi −40% al 100%
          if (hash2i(cc + 7, rr + 11, 401 + this.generated) >= fsT.chance * (1 - kn(15) * ordT.fireSpread) * this.flammabilityAt(j)) continue;
          next.set(j, fsT.days);
        }
      }
      this.fires = next;
      for (const b of collapsed) {
        this.rebuildQueue.push({ o: b.o, key: b.key, days: 3 + Math.floor(frng() * 4) });
        this.bulldoze(b.o, true);
      }
      if (collapsed.length) this.invalidateBuildings();
    }
    s.fires = this.fires.size;
    // gli spray del crop duster scadono dopo qualche giorno
    if (this.generated % 16 === 0) for (const [i, until] of [...this.sprays]) if (until <= this.generated) this.sprays.delete(i);

    // --- disastro in corso: si propaga giorno per giorno
    if (this.activeDisaster) {
      const ad = this.activeDisaster;
      const drng = makeRng(`${this.seed}:${this.sx}:${this.sy}:ev:${this.generated}:${ad.kind}`);
      const sfD = sf.disasters;
      ad.days--;
      // tornado, meltdown, nube tossica e detriti spaziali si spostano
      if (ad.kind === 'disaster_tornado' || ad.kind === 'disaster_meltdown' || ad.kind === 'disaster_toxic' || ad.kind === 'disaster_junk') {
        ad.r = Math.max(0, Math.min(MAP_H - 1, ad.r + Math.round(drng() * 4 - 2)));
        ad.c = Math.max(0, Math.min(MAP_W - 1, ad.c + Math.round(drng() * 4 - 2)));
      }
      if (ad.kind === 'disaster_fire' && coverageOf('fire') > 0.5) ad.days -= 2;
      const rad = ad.kind === 'disaster_meltdown' ? 12 : ad.kind === 'disaster_tornado' ? 8 :
        ad.kind === 'disaster_toxic' ? sfD.toxic.radius : ad.kind === 'disaster_whirlpool' ? sfD.whirlpool.radius :
          ad.kind === 'disaster_locusts' ? sfD.locusts.radius : ad.kind === 'disaster_junk' ? sfD.junk.radius : 6;
      if (ad.kind === 'disaster_locusts') {
        // le locuste mangiano una zona ogni due giorni: i campi trattati sono protetti
        if (this.generated % 2 === 0 && this.zoneTiles.length > 0) {
          let target = -1;
          for (let k = 0; k < 24; k++) {
            const i = this.zoneTiles[Math.floor(drng() * this.zoneTiles.length)];
            if (!isZoneCode(this.types[i])) continue;
            const r = Math.floor(i / MAP_W), c = i % MAP_W;
            if (Math.hypot(r - ad.r, c - ad.c) > rad) continue;
            target = i;
            break;
          }
          // il trattamento aereo respinge le locuste: 85% di probabilità per campo irrorato
          if (target >= 0 && !(this.sprayedAt(target) && drng() < sf.cropDuster.protection)) {
            this.rebuildQueue.push({ o: target, zoneCode: this.types[target], days: 4 + Math.floor(drng() * 4) });
            this.removeZone(target);
          }
          this.invalidateBuildings();
        }
      } else if (ad.kind === 'disaster_whirlpool') {
        // il vortice inghiotte marine e porti vicini ogni due giorni
        if (ad.days % 2 === 0) {
          const area = this.specialAreas().find((a) =>
            a.kind === 'seaport' && Math.hypot(Math.floor(a.o / MAP_W) - ad.r, a.o % MAP_W - ad.c) <= rad);
          const boat = [...this.buildings.values()].find((b) =>
            baseKeyOf(b.key) === 'marina' && Math.hypot(Math.floor(b.o / MAP_W) - ad.r, b.o % MAP_W - ad.c) <= rad);
          if (area) { this.removeSpecialArea(area); this.invalidateBuildings(); }
          else if (boat) {
            this.rebuildQueue.push({ o: boat.o, key: boat.key, days: 4 });
            this.bulldoze(boat.o, true);
            this.invalidateBuildings();
          }
        }
      } else if (ad.days % 2 === 0) {
        for (let k = 0; k < 24; k++) {
          if (drng() < 0.5 && this.buildings.size > 0) {
            const arr = [...this.buildings.values()].filter((b) => {
              // il fuoco, il meltdown e la nube tossica non abbattono gli edifici storici
              if ((ad.kind === 'disaster_fire' || ad.kind === 'disaster_meltdown' || ad.kind === 'disaster_toxic') &&
                  this.historical.has(b.o)) return false;
              const r = Math.floor(b.o / MAP_W), c = b.o % MAP_W;
              return Math.hypot(r - ad.r, c - ad.c) <= rad;
            });
            if (arr.length) { const b = arr[Math.floor(drng() * arr.length)]; this.rebuildQueue.push({ o: b.o, key: b.key, days: 3 + Math.floor(drng() * 4) }); this.bulldoze(b.o); break; }
          } else if (this.zoneTiles.length > 0) {
            const i = this.zoneTiles[Math.floor(drng() * this.zoneTiles.length)];
            const r = Math.floor(i / MAP_W), c = i % MAP_W;
            if (Math.hypot(r - ad.r, c - ad.c) <= rad && isZoneCode(this.types[i])) {
              this.rebuildQueue.push({ o: i, zoneCode: this.types[i], days: 2 + Math.floor(drng() * 3) });
              this.removeZone(i);
              break;
            }
          }
        }
        this.invalidateBuildings();
      }
      if (ad.days <= 0) {
        this.activeDisaster = null;
        s.approval = Math.max(0, s.approval - 4);
      }
    }

    // --- ricostruzione dopo i disastri
    if (this.rebuildQueue.length > 0) {
      let restored = false;
      for (const rq of this.rebuildQueue) rq.days--;
      const done = this.rebuildQueue.filter((rq) => rq.days <= 0);
      this.rebuildQueue = this.rebuildQueue.filter((rq) => rq.days > 0);
      for (const rq of done) {
        if (rq.key) {
          const bt = buildingType(rq.key);
          const rows = Math.floor(rq.o / MAP_W), cols = rq.o % MAP_W;
          const code = BUILDING_CODE[rq.key];
          let ok = true;
          for (let dy = 0; dy < bt.size && ok; dy++) for (let dx = 0; dx < bt.size; dx++) {
            const i = (rows + dy) * MAP_W + cols + dx;
            if (this.types[i] >= 7 && !isZoneCode(this.types[i]) && !isRoadCode(this.types[i])) { ok = false; break; }
          }
          if (!ok) continue;
          for (let dy = 0; dy < bt.size; dy++) for (let dx = 0; dx < bt.size; dx++) {
            const i = (rows + dy) * MAP_W + cols + dx;
            if (isZoneCode(this.types[i])) this.dropZone(i);
            this.types[i] = code;
            this.levA[i] = this.levB[i] = this.levR[i] = this.levC[i] = 0;
          }
          this.buildings.set(rq.o, { o: rq.o, key: rq.key, bt });
          this.ages.set(rq.o, this.generated);
          restored = true;
        } else if (rq.zoneCode !== undefined) {
          if (this.types[rq.o] === 0) {
            this.types[rq.o] = rq.zoneCode;
            this.zoneTiles.push(rq.o);
            restored = true;
          }
        }
      }
      if (restored) this.invalidateBuildings();
    }
    if (this.dialogs.length === 0 && (this.deals.power !== 0 || this.deals.water !== 0 || this.deals.garbage !== 0) &&
        this.generated - this.dealsSince > BALANCE.rules.dealRenegotiateDays &&
        this.generated % BALANCE.rules.dealRenegotiateEvery === BALANCE.rules.dealRenegotiateDay) {
      this.dialogs.push('deal_renegotiate');
    }

    // --- eventi
    this.generated++;
    s.history = [...s.history.slice(-47), s.population];
    s.season = SEASONS[Math.floor(this.month / 3) % 4];
    s.buildings = this.zoneTiles.length + this.specialTiles.length + this.buildings.size;
    if (this.arcoGift === 'idle' && !this.findBuildings('arco').length && s.population > 3000 && !this.dialogs.includes('gift_arco')) this.dialogs.push('gift_arco');
    // regalo del benefattore: il reattore a fusione arriva con 4.000 abitanti e nessun reattore
    if (this.fusionGift === 'idle' && s.population > 4000 && !this.dialogs.includes('gift_fusion') &&
        (this.countBuildings('fusion') + this.countBuildings('fusion_plant') + this.countBuildings('nuclear')) === 0) {
      this.dialogs.push('gift_fusion');
    }
    if (this.dialogs.length === 0 && this.generated % 300 === 60 && taxR > 0.62 && pop > 300) this.dialogs.push('petition');
    if (this.dialogs.length === 0 && this.generated % 420 === 120 && this.business < 4 && pop > 2500) this.dialogs.push('casino');
    if (this.dialogs.length === 0 && this.generated % 520 === 220 && this.business < 4 && pop > 6000) this.dialogs.push('prison');
    // avviso rifiuti: entra in coda appena i rifiuti superano la soglia, anche
    // con altri dialoghi aperti (resta dietro di loro e arriva appena si libera il posto)
    if (this.garbage > gb.alert && !this.dialogs.includes('garbage')) this.dialogs.push('garbage');
    // regalo dei cittadini: con un quartiere molto gradevole (aura alta)
    if (this.dialogs.length === 0 && s.aura >= th.hea.giftAura && this.generated % 600 === 300) this.dialogs.push('gift_cash');
    // disastri casuali: si spengono con l'opzione "Disasters" (quelli di scenario restano)
    if (this.options.disasters && this.dialogs.length === 0 && this.generated > BALANCE.rules.disaster.firstDay &&
        this.generated % BALANCE.rules.disaster.every === BALANCE.rules.disaster.firstDay &&
        this.disasterShield <= 0 && rng() < diff.eventRate) {
      const roll = rng();
      const hasReactor = (this.countBuildings('fusion') + this.countBuildings('nuclear')) > 0;
      const hasPort = this.countBuildings('marina') > 0 || this.specialTiles.length > 0;
      if (s.approval < 22 && roll < 0.55) this.dialogs.push('disaster_riot');
      else if (hasReactor && roll < 0.72) this.dialogs.push('disaster_meltdown');
      else if (roll < 0.34) this.dialogs.push('disaster_fire');
      else if (roll < 0.5) this.dialogs.push('disaster_tornado');
      else if (roll < 0.62) this.dialogs.push('disaster_earthquake');
      else if (roll < 0.72) this.dialogs.push('disaster_ufo');
      else if (roll < 0.82) this.dialogs.push('disaster_toxic');
      else if (roll < 0.88) this.dialogs.push('disaster_junk');
      else if (roll < 0.94) this.dialogs.push(this.zoneTiles.length > 16 ? 'disaster_locusts' : 'disaster_toxic');
      else this.dialogs.push(hasPort ? 'disaster_whirlpool' : 'disaster_junk');
    }
    if (this.generated > BALANCE.rules.offerFrom && this.generated % BALANCE.rules.offerEvery === 0 &&
        !this.dialogs.includes('offer') && rng() < diff.eventRate) this.dialogs.push('offer');
    if (this.knobs[0] > 78 && this.generated % 150 === 0 && pop > 0 && !this.dialogs.includes('advice')) this.dialogs.push('advice');
    if (this.dialogs.length === 0 && transit.strike && this.generated % 200 === 100) {
      this.dialogs.push('transport_strike');
    }
    // scioperi di polizia e vigili del fuoco (WP-07): budget sotto la soglia
    if (this.dialogs.length === 0 && this.serviceStrike('police') && this.generated % 200 === 100) {
      this.dialogs.push('police_strike');
    }
    if (this.dialogs.length === 0 && this.serviceStrike('fire') && this.generated % 200 === 120) {
      this.dialogs.push('fire_strike');
    }
    this.updateLocalValue();

    // --- eventi del calendario (cap. 29): una volta per anno, nel mese giusto
    // (il giorno simulato è quello precedente all'incremento di generated)
    const simDay = this.generated - 1;
    if (simDay > 0 && simDay % DAYS_PER_MONTH === 0) {
      for (const ev of CALENDAR_EVENTS) {
        if (ev.month !== this.month) continue;
        const key = `${this.year}:${ev.id}`;
        if (this.seenEvents.includes(key)) continue;
        this.seenEvents.push(key);
        if (this.seenEvents.length > 48) this.seenEvents.splice(0, this.seenEvents.length - 48);
        if (ev.id === 'elections') {
          const win = s.approval >= 55;
          s.approval = Math.max(0, Math.min(100, s.approval + (win ? 5 : -6)));
          this.funds += win ? 1200 : 0;
          this.calendarNews = win ? 'Elections: the mayor wins another term' : 'Elections: voters protest at city hall';
          this.calendarNewsBody = win
            ? 'A confident city re-elects its mayor and the treasury gets a small bonus.'
            : 'Low approval costs the mayor votes: citizens ask for better services.';
        } else {
          s.approval = Math.max(0, Math.min(100, s.approval + ev.approval));
          this.funds += ev.cash;
          this.calendarNews = ev.headline;
          this.calendarNewsBody = ev.body;
        }
        this.calendarNewsUntil = simDay + 16;
      }
    }
    // --- scenario attivo (cap. 32, WP-10): script a comandi o goal semplice, tempo scaduto
    if (this.scenario && this.scenario.status === 'active') {
      const def = this.scenario.custom ?? scenarioById(this.scenario.id);
      if (def) {
        if (def.script) {
          const rt = new ScenarioRuntime(def.script, this.scenarioRuntime ?? freshRuntime());
          rt.start(this.scenarioCtx());
          this.scenarioRuntime = rt.state;
          if (!rt.state.ended) {
            rt.tick(this.scenarioCtx());
            this.scenarioRuntime = rt.state;
          }
          if (rt.state.ended === 'won') {
            this.scenario.status = 'won';
            this.funds += def.reward;
            this.dialogs.push('scenario_won');
          } else if (rt.state.ended === 'lost') {
            this.scenario.status = 'lost';
            this.dialogs.push('scenario_lost');
          } else if (this.generated - this.scenario.started >= def.months * DAYS_PER_MONTH) {
            this.scenario.status = 'lost';
            this.dialogs.push('scenario_lost');
          }
        } else {
          const prog = evalScenario(def, { ...s, funds: this.funds });
          if (prog.current >= def.target) {
            this.scenario.status = 'won';
            this.funds += def.reward;
            this.dialogs.push('scenario_won');
          } else if (this.generated - this.scenario.started >= def.months * DAYS_PER_MONTH) {
            this.scenario.status = 'lost';
            this.dialogs.push('scenario_lost');
          }
        }
      }
    }
    if (this.scriptNews && this.scriptNews.until <= this.generated) this.scriptNews = null;
    // --- notizie del calendario ancora in corso (per il ticker)
    if (this.calendarNews && this.generated >= this.calendarNewsUntil) {
      this.calendarNews = null;
      this.calendarNewsBody = null;
    }
    if (this.generated % 16 === 0) this.pruneZoneStamps();
    this.lastFlow = { jobsAvail: Math.max(0, jobs - Math.min(labor, jobs)), power: powerCap - powerDemand, water: waterCap - waterDemand, rci: this.rci, pol: pollution, lv: landValue, tr: traffic, pop, jobs };
    return s;
  }

  private freeParks() {
    return this.countBuildings('park');
  }

  /** Colori stagionali di prato e alberi, con il tono della grafica scelta (City Options). */
  seasonColor(): [number, number, number] {
    const m = this.month;
    let base: [number, number, number];
    if (m >= 11 || m <= 1) base = [235, 242, 250];
    else if (m >= 2 && m <= 4) base = [232, 250, 220];
    else if (m >= 5 && m <= 7) base = [248, 244, 200];
    else base = [240, 226, 200];
    const tint = LOOKS[this.options.look].tint;
    return [
      clamp(base[0] + tint[0], 0, 255),
      clamp(base[1] + tint[1], 0, 255),
      clamp(base[2] + tint[2], 0, 255),
    ];
  }

  promote(i: number, code: number) {
    const before = this.levelOf(i);
    // il settore industriale arriva al livello 3 (impianto): INDUSTRIAL_LEVELS è il livello massimo
    if (code === 3) { this.levC[i] = Math.min(INDUSTRIAL_LEVELS, this.levC[i] + 1); this.markZoneGrowth(i, before); return; }
    if (this.levR[i] < 3) { this.levR[i]++; this.markZoneGrowth(i, before); return; }
    if (code === 1 && this.levC[i] > 0) { if (this.levB[i] < 1) this.levB[i] = 1; this.markZoneGrowth(i, before); return; }
    if (this.levC[i] < 3) { this.levC[i]++; this.markZoneGrowth(i, before); return; }
    if (this.levB[i] < 1 && this.hasUniversity()) { this.levB[i] = 1; this.markZoneGrowth(i, before); return; }
    if (this.levB[i] < 1) { this.levB[i] = 1; this.markZoneGrowth(i, before); return; }
    if (this.levA[i] < 1) this.levA[i] = 1;
    this.markZoneGrowth(i, before);
  }
  /** Registra l'inizio delle fasi di costruzione quando una zona cresce di livello. */
  private markZoneGrowth(i: number, before: number) {
    if (this.levelOf(i) > before) this.zoneStamps.set(i, this.generated);
  }
  /** Rimuove le marcature di crescita più vecchie delle fasi di costruzione. */
  pruneZoneStamps() {
    if (this.zoneStamps.size === 0) return;
    for (const [i, day] of [...this.zoneStamps.entries()]) {
      if (this.generated - day > 64 || this.types[i] === 0) this.zoneStamps.delete(i);
    }
  }
  private hasUniversity() {
    return this.countBuildings('university') > 0;
  }
  private demote(i: number) {
    if (this.levA[i]) this.levA[i]--;
    else if (this.levB[i]) this.levB[i]--;
    else if (this.levC[i]) this.levC[i]--;
    else if (this.levR[i]) this.levR[i]--;
  }

  /** Testo del news ticker per i dialoghi e gli avvisi (cap. 37-40). */
  newsTicker(paused = false): TickerItem {
    const s = this.stats;
    // rosso sottolineato: emergenze (disastri, blackout, rifiuti, scioperi, acqua sporca)
    if (this.activeDisaster) {
      const k = this.activeDisaster.kind;
      return {
        kind: 'emergency', priority: 4, text: TICKER_TEXT[k] ?? 'Disaster in progress',
        dialog: k, row: this.activeDisaster.r, col: this.activeDisaster.c,
      };
    }
    const dis = this.dialogs.find((d) => d.startsWith('disaster_'));
    if (dis) return { kind: 'emergency', priority: 4, text: TICKER_TEXT[dis] ?? 'Disaster in progress', dialog: dis };
    if (s.blackout) return { kind: 'emergency', priority: 4, text: 'Blackout: the power grid is overloaded' };
    if (s.garbage > BALANCE.rules.garbage.alert) {
      return { kind: 'emergency', priority: 4, text: 'Garbage emergency in the city', dialog: 'garbage' };
    }
    if (s.waterPollution > 65) return { kind: 'emergency', priority: 4, text: 'Water pollution rising' };
    if (this.transitInfo().strike) return { kind: 'emergency', priority: 4, text: 'Transit strike: buses and trains are stopped', dialog: 'transport_strike' };
    // emergenze di pubblica sicurezza (WP-07): incendi accesi e scioperi dei servizi
    if (this.fires.size > 0) {
      const first = this.fires.keys().next().value as number;
      return {
        kind: 'emergency', priority: 4, text: `Fires burning in the city: ${this.fires.size} tiles on fire`,
        ...(this.dialogs.includes('disaster_fire') ? { dialog: 'disaster_fire' } : {}),
        row: Math.floor(first / MAP_W), col: first % MAP_W,
      };
    }
    if (this.serviceStrike('fire') || this.serviceStrike('police')) {
      return { kind: 'emergency', priority: 4, text: 'Police or firefighters on strike: raise their budgets' };
    }
    if (this.scriptNews && this.scriptNews.priority === 'critical' && this.scriptNews.until > this.generated) {
      return { kind: 'emergency', priority: 4, text: this.scriptNews.text };
    }
    // giallo: stato e pausa (anche la notizia notevole dello scenario)
    if (this.scriptNews && this.scriptNews.priority === 'notable' && this.scriptNews.until > this.generated) {
      return { kind: 'status', priority: 3, text: this.scriptNews.text };
    }
    if (paused) return { kind: 'status', priority: 3, text: 'Simulation paused' };
    if (this.zoneTiles.length > 0 && s.powered < 60) {
      return { kind: 'status', priority: 3, text: `Power at ${s.powered}%: build a plant and connect it` };
    }
    if (this.zoneTiles.length > 0 && s.water.demand > 0 && s.water.supplied < s.water.demand * 0.99 && s.watered < 100) {
      return { kind: 'status', priority: 3, text: 'Water supply is short: build pumps and towers' };
    }
    if (this.zoneTiles.length > 0 && s.watered < 60) {
      return { kind: 'status', priority: 3, text: `Water at ${s.watered}%: water towers and pipes` };
    }
    // verde sottolineato: advisor e petizioni da aprire (cliccabili)
    const adv = this.dialogs.find((d) => d !== 'news');
    if (adv) return { kind: 'advisor', priority: 2, text: TICKER_TEXT[adv] ?? 'Citizens are waiting for an answer', dialog: adv };
    // arancione: notizia dello scenario, del calendario o di colore
    if (this.scriptNews && this.scriptNews.priority === 'trivial' && this.scriptNews.until > this.generated) {
      return { kind: 'info', priority: 1, text: this.scriptNews.text };
    }
    if (this.calendarNews && this.generated < this.calendarNewsUntil) {
      return { kind: 'info', priority: 1, text: this.calendarNews };
    }
    // voce breve dell'advisor più urgente (WP-09)
    const tip = this.advisorTip();
    if (tip) return { kind: 'info', priority: 1, text: tip };
    return { kind: 'info', priority: 1, text: 'Metropolis 3000 — city news' };
  }

  /**
   * Dati delle mappe sovrapposte (cap. 66-67, View Data): 64×64 celle con
   * RCI, inquinamento, valore, traffico, aura e le mappe di WP-06
   * (criminalità, densità, corrente, infiammabilità, acqua, zone).
   */
  overlayData(precomputed?: { pol: Float32Array; lv: Float32Array }): {
    n: number; solar: number[]; rci: number[]; rciR: number[]; rciC: number[]; rciI: number[];
    pol: number[]; lv: number[]; tr: number[]; aura: number[];
    crime: number[]; dens: number[]; power: number[]; flam: number[]; water: number[]; zones: number[];
  } {
    const N = 64;
    const cellW = MAP_W / N;
    const cellH = MAP_H / N;
    const cells = N * N;
    const solar = new Array(cells).fill(0);
    const rci = new Array(cells).fill(0);
    const rciR = new Array(cells).fill(0);
    const rciC = new Array(cells).fill(0);
    const rciI = new Array(cells).fill(0);
    const pol = new Array(cells).fill(0);
    const lv = new Array(cells).fill(0);
    const tr = new Array(cells).fill(0);
    const aura = new Array(cells).fill(0);
    const crime = new Array(cells).fill(0);
    const dens = new Array(cells).fill(0);
    const power = new Array(cells).fill(0);
    const flam = new Array(cells).fill(0);
    const water = new Array(cells).fill(0);
    const zones = new Array(cells).fill(0);
    const densSum = new Float32Array(cells);
    const densCount = new Float32Array(cells);
    const powerSum = new Float32Array(cells);
    const flamSum = new Float32Array(cells);
    const waterSrc = new Float32Array(cells);
    const cellTiles = new Float32Array(cells);
    const zR = new Float32Array(cells), zC = new Float32Array(cells), zI = new Float32Array(cells);
    const zAir = new Float32Array(cells), zSea = new Float32Array(cells), zLand = new Float32Array(cells);
    const layers = this.siteLayers();
    const powerRaw = layers.powerRaw;
    for (let i = 0; i < TILE; i++) {
      const row = Math.floor(i / MAP_W), col = i % MAP_W;
      const g = Math.floor(row / cellH) * N + Math.floor(col / cellW);
      cellTiles[g] += 1;
      if (powerRaw[i] === 1) powerSum[g] += 1;
      const t = this.terrain.tiles[i];
      if (t === T.WATER || t === T.RIVER) solar[g] = 1;
      // infiammabilità di base: acqua 0, boschi e alberi alti, sabbia bassa
      let fv = 0.08;
      if (t === T.WATER || t === T.RIVER) fv = 0;
      else if (t === T.FOREST || t === T.TREES || t === T.GIANT_TREE) fv = 0.22;
      else if (t === T.SAND) fv = 0.05;
      const c = this.types[i];
      if (isZoneCode(c)) {
        const zt = this.zoneOf(i)!;
        const lvl = this.levelOf(i);
        const amt = capacityFor(zt, lvl);
        if (zt === 'r') { rci[g] += amt; rciR[g] += amt; aura[g] += 0.05 + lvl * 0.02; zR[g] += 1; }
        else if (zt === 'c') { rci[g] += amt * 1.6; rciC[g] += amt * 1.6; aura[g] += 0.04 + lvl * 0.02; zC[g] += 1; }
        else { rci[g] += amt * 2.2; rciI[g] += amt * 2.2; aura[g] -= 0.06 + lvl * 0.03; zI[g] += 1; }
        densSum[g] += ((densityOfCode(c) + 1) / 3) * 0.5 + Math.min(1, lvl / 4) * 0.5;
        densCount[g] += 1;
        fv = zt === 'i' ? 0.45 + lvl * 0.06 : 0.18 + lvl * 0.05;
        if (zt === 'i') waterSrc[g] += 0.12 * (1 + lvl);
      } else if (isSpecialCode(c)) {
        const sk = specialOfCode(c);
        if (sk === 'airport') { zAir[g] += 1; fv = 0.35; }
        else if (sk === 'seaport') { zSea[g] += 1; fv = 0.2; }
        else { zLand[g] += 1; fv = 0.75; waterSrc[g] += 0.5; }
      }
      flamSum[g] += fv;
    }
    for (let g = 0; g < cells; g++) flam[g] = flamSum[g] / Math.max(1, cellTiles[g]);
    for (let i = 0; i < TILE; i++) {
      const row = Math.floor(i / MAP_W), col = i % MAP_W;
      const c = this.types[i];
      const k = CODE_BUILDING.get(c);
      const customBt = c >= CUSTOM_CODE_BASE && this.customBuildings[c - CUSTOM_CODE_BASE]
        ? this.customBuildingType(this.customBuildings[c - CUSTOM_CODE_BASE])
        : null;
      if (k || customBt) {
        const bt = customBt ?? buildingType(k!);
        for (let dy = 0; dy < bt.size; dy++) for (let dx = 0; dx < bt.size; dx++) {
          const rr = row + dy, cc = col + dx;
          if (rr >= MAP_H || cc >= MAP_W) continue;
          const r = bt.radius;
          const v = bt.pollution > 0 ? bt.pollution : 0.35;
          for (let y2 = rr - r; y2 <= rr + r; y2 += 2) for (let x2 = cc - r; x2 <= cc + r; x2 += 2) {
            if (x2 < 0 || y2 < 0 || x2 >= MAP_W || y2 >= MAP_H) continue;
            const d2 = (x2 - cc) ** 2 + (y2 - rr) ** 2;
            if (d2 > r * r) continue;
            const goodAura = k === 'park' || k === 'plaza' || k === 'library' || k === 'museum' || k === 'theater' ||
              k === 'cathedral' || k === 'stadium' || k === 'tv_tower' || k === 'ferris' || k === 'pyramid' || k === 'arco' ||
              (customBt?.landmark === true);
            const g2 = Math.floor(y2 / cellH) * N + Math.floor(x2 / cellW);
            pol[g2] += ((v * 3) / (1 + d2 / 30)) / (cellW * cellH);
            lv[g2] += ((1 - v) * 1.5) / (cellW * cellH);
            aura[g2] += ((goodAura ? 1.6 : bt.pollution > 0 ? -1.2 * v : 0.3) / (1 + d2 / 30)) / (cellW * cellH);
            tr[g2] += 0.02;
            // infiammabilità: industrie, discariche e rifiuti bruciano facilmente
            const flamB = k === 'landfill' || k === 'incinerator' || k === 'wte' || k === 'recycling' || bt.pollution > 0.25 ? 0.5 : 0.04;
            flam[g2] += (flamB / (1 + d2 / 30)) / (cellW * cellH);
            // acqua: discariche e termovalorizzatori sporcano, trattamento e dissalazione puliscono
            if (k === 'landfill' || k === 'incinerator' || k === 'wte') {
              water[g2] += ((k === 'landfill' ? 0.7 : 0.4) / (1 + d2 / 30)) / (cellW * cellH);
            } else if (k === 'treatment' || k === 'desalination') {
              water[g2] -= (0.6 / (1 + d2 / 30)) / (cellW * cellH);
            }
          }
        }
      }
    }
    const crimeG = clamp((this.stats.crime ?? 0) / 100, 0, 1);
    const waterG = clamp((this.stats.waterPollution ?? 0) / 100, 0, 1);
    const localW = Math.max(1, MAP_W >> 3);
    const localH = Math.max(1, MAP_H >> 3);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      const g = gy * N + gx;
      power[g] = Math.round(clamp(powerSum[g] / Math.max(1, cellTiles[g]), 0, 1) * 100) / 100;
      dens[g] = densCount[g] > 0 ? Math.round(clamp(densSum[g] / densCount[g], 0, 1) * 100) / 100 : 0;
      flam[g] = Math.round(clamp(flam[g], 0, 1) * 100) / 100;
      const ws = waterSrc[g] / Math.max(1, cellTiles[g]);
      water[g] = Math.round(clamp(waterG * 0.55 + ws * 3 + water[g], 0, 1) * 100) / 100;
      const br = Math.min(localH - 1, Math.floor((gy * cellH) / 8));
      const bc = Math.min(localW - 1, Math.floor((gx * cellW) / 8));
      const lvC = this.localValue[br * localW + bc] ?? 0.3;
      crime[g] = Math.round(clamp(crimeG * (1.35 - lvC * 0.7), 0, 1) * 100) / 100;
      const best = Math.max(zR[g], zC[g], zI[g], zAir[g], zSea[g], zLand[g]);
      if (best > 0) {
        if (best === zLand[g]) zones[g] = 6;
        else if (best === zAir[g]) zones[g] = 4;
        else if (best === zSea[g]) zones[g] = 5;
        else if (best === zI[g]) zones[g] = 3;
        else if (best === zC[g]) zones[g] = 2;
        else zones[g] = 1;
      }
    }
    void precomputed;
    return { n: N, solar, rci, rciR, rciC, rciI, pol, lv, tr, aura, crime, dens, power, flam, water, zones };
  }

  /** Snapshot 64x64 per la vista dati/overlay (alias di overlayData). */
  dataGrid(precomputed?: { pol: Float32Array; lv: Float32Array }) {
    return this.overlayData(precomputed);
  }

  /**
   * Dettagli del tile per la finestra Query (cap. 37-40): terreno, zona,
   * edificio (capacità, uso, energia/acqua, storico e motivo di abbandono),
   * strada, reti e storico della crescita.
   */
  queryDetails(row: number, col: number): TileQuery {
    const i = this.idx(row, col);
    const t = this.terrain.tiles[i];
    const c = this.types[i];
    const layers = this.siteLayers();
    const q: TileQuery = {
      row, col, terrain: t, elevation: Math.round(tileElevation(this.terrain.height[i], t) * 10),
      wires: this.wires[i] === 1, wireLive: layers.wireReach[i] === 1,
      pipes: this.pipes[i] === 1, wetPipe: layers.wetPipes[i] === 1,
      subway: this.subway[i] === 1,
      history: {
        generated: this.generated,
        growthDays: this.zoneStamps.has(i) ? this.generated - (this.zoneStamps.get(i) ?? this.generated) : null,
      },
    };
    if (isZoneCode(c)) {
      const kind = this.zoneOf(i)!;
      const lvl = this.levelOf(i);
      const dens = this.densityOf(i);
      const dn = BALANCE.thresholds.rci.density;
      q.zone = {
        kind, density: dens, level: lvl, capacity: capacityFor(kind, lvl),
        powered: layers.powered[i] === 1, watered: layers.watered[i] === 1,
        road: layers.roads[i] === 1 || this.hasRoadAccess(i),
        value: this.valueAt(row, col), need: dens === 1 ? dn.medium : dens === 2 ? dn.high : 0,
      };
    } else if (isSpecialCode(c)) {
      const sk = specialOfCode(c);
      const area = this.specialAreaAt(i);
      if (sk && area) {
        const served = area.tiles.filter((j) => layers.powered[j] === 1 && layers.watered[j] === 1).length >= Math.ceil(area.tiles.length / 2);
        q.special = { kind: sk, tiles: area.tiles.length, active: served };
        if (sk === 'landfill') {
          q.special.stored = Math.round(this.garbageFills.get(area.o) ?? 0);
          q.special.capacity = area.tiles.length * BALANCE.rules.garbage.landfillPerTile;
        }
      }
    } else if (isRoadCode(c)) {
      const rk = roadKindOf(c) ?? 'road';
      const bri = this.bridgeInfo(i);
      q.road = { variant: rk, tunnel: this.isTunnel(i), bridge: bri ? bri.kind : null, wear: this.roadWear(), hole: this.roadHoleAt(i) };
    }
    if (c >= 7 && !isZoneCode(c) && !isRoadCode(c) && !isSpecialCode(c)) {
      const b = this.buildingAt(i);
      if (b) {
        const built = this.ages.get(b.o) ?? this.generated;
        const days = Math.max(0, this.generated - built);
        const daysPerYear = DAYS_PER_MONTH * 12;
        const ageYears = Math.floor(days / daysPerYear);
        const ab = this.abandoned.get(b.o);
        const bt = b.bt;
        const rep = this.replacementFor(b.key);
        q.building = {
          key: b.key, label: bt.label, custom: b.customId !== undefined, size: bt.size,
          ...(bt.capacity !== undefined ? { capacity: bt.capacity } : {}),
          ...(bt.jobs !== undefined ? { jobs: bt.jobs } : {}),
          power: bt.power, water: bt.water, pollution: bt.pollution,
          ...(bt.year !== undefined ? { year: bt.year } : {}),
          ageYears, builtYear: Math.max(0, this.year - ageYears),
          historical: this.historical.has(b.o), abandoned: !!ab,
          ...(ab ? { abandonReason: ab.reason } : {}),
          ...(rep ? { replacement: { id: rep.id, name: rep.name } } : {}),
        };
      }
    }
    return q;
  }
}

/** Categorie del news ticker (cap. 37-40): colori e cliccabilità. */
export type TickerKind = 'info' | 'advisor' | 'status' | 'emergency';
export interface TickerItem {
  kind: TickerKind;
  /** priorità: emergenza 4, stato 3, advisor 2, notizia 1 */
  priority: number;
  text: string;
  /** dialogo da aprire cliccando (advisor verde, emergenza rossa) */
  dialog?: DialogKind;
  /** posizione da mostrare cliccando un'emergenza */
  row?: number;
  col?: number;
}
const TICKER_TEXT: Partial<Record<DialogKind, string>> = {
  advice: 'Advisor: residential taxes are very high',
  petition: 'Citizens petition: lower the tax rate',
  offer: 'A business offer for the city',
  gift_arco: 'Gift from the Foundation: the City Arch',
  gift_fusion: 'Gift from a benefactor: S.C. 3000 Reactor',
  gift_cash: 'Citizens donate to the city',
  casino: 'Proposal: a casino for the city',
  prison: 'Proposal: a prison for the city',
  garbage: 'Garbage emergency in the city',
  deal_renegotiate: 'A neighbor asks to renegotiate a deal',
  deal_expired: 'A trade contract has expired',
  disaster_fire: 'Fire!',
  disaster_tornado: 'Tornado!',
  disaster_earthquake: 'Earthquake!',
  disaster_ufo: 'UFO sighting!',
  disaster_meltdown: 'Meltdown!',
  disaster_riot: 'Riots in the city!',
  disaster_toxic: 'Toxic cloud!',
  disaster_whirlpool: 'Whirlpool in the harbor!',
  disaster_locusts: 'Plague of locusts!',
  disaster_junk: 'Space junk falling!',
  police_strike: 'Police on strike: crime is rising',
  fire_strike: 'Firefighters on strike: fires burn longer',
  scenario_won: 'Scenario won!',
  scenario_lost: 'Scenario lost',
  transport_strike: 'Transit strike: buses and trains are stopped',
  news: 'News from the city',
};

/** Dettagli di un tile per la finestra Query (cap. 37-40). */
export interface TileQuery {
  row: number;
  col: number;
  terrain: number;
  /** quota del terreno in decimi (0..10) */
  elevation: number;
  zone?: {
    kind: ZoneType; density: 0 | 1 | 2; level: number; capacity: number; powered: boolean; watered: boolean; road: boolean;
    /** valore del quartiere del blocco 8×8 e soglia della densità per i livelli oltre il primo (0 = nessuna) */
    value: number; need: number;
  };
  special?: { kind: SpecialKind; tiles: number; active: boolean; stored?: number; capacity?: number };
  road?: { variant: RoadVariant | 'road'; tunnel: boolean; bridge: 'causeway' | 'suspended' | null; wear: number; hole: boolean };
  building?: {
    key: string;
    label: string;
    custom: boolean;
    size: number;
    capacity?: number;
    jobs?: number;
    power: number;
    water: number;
    pollution: number;
    year?: number;
    ageYears: number;
    builtYear: number;
    historical: boolean;
    abandoned: boolean;
    abandonReason?: string;
    /** progetto dell'architetto che sostituisce l'aspetto (WP-08) */
    replacement?: { id: number; name: string };
  };
  wires: boolean;
  wireLive: boolean;
  pipes: boolean;
  wetPipe: boolean;
  subway: boolean;
  history: { generated: number; growthDays: number | null };
}

export const MAP_METERS = MAP_W * METERS_PER_TILE;
