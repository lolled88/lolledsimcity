import {
  City,
  DEFAULT_KNOBS,
  KNOB_COUNT,
  emptyFlows,
  type CityConnection,
  type CityDeal,
  type CityLoan,
  type CityFlows,
  type CustomBuilding,
  type DialogKind,
} from './city';
import { decodeCity, deflate, encodeCity, inflate } from './codec';
import { cleanDesign } from './design';
import { BUILDINGS } from './buildingTypes';
import { cleanScenarioDef, scenarioById, type ScenarioDef } from './scenarios';
import { cleanRuntime, type ScenarioRuntimeState } from './scenarioRuntime';
import type { ScenarioScript } from './scenarioScript';
import { SECTOR_W, SECTOR_H, setCitySize } from './constants';
import { generateTerrainArea } from './terrain';
import { BALANCE, DIFFICULTY_INFO, cleanCityOptions, type CityOptions } from './balance';
import type { BuildingKey, CityStats, ZoneType } from './types';

// ---------------------------------------------------------------------------
// Stato di una città salvato in JSON (colonna `state jsonb`) + mappa compressa
// in `data bytea`. Il terreno si rigenera dal seed + settore, salvo le modifiche
// del paesaggio (alzare/abbassare/livellare, alberi piantati).
// Versione dello stato: 8 = regalo della Fondazione (City Arch) risolto una
// volta sola e posato dal sindaco (idle / accepted / refused). La 7 era lo
// stato con le opzioni della città; i salvataggi vecchi restano leggibili.
// ---------------------------------------------------------------------------

export const CITY_STATE_VERSION = 8;

export interface CityState {
  version?: number;
  /** opzioni della città (pp. 28-30, 68-71); assenti nei salvataggi vecchi */
  options?: CityOptions;
  funds: number;
  garbage: number;
  business: number;
  deals: { power: -1 | 0 | 1; water: -1 | 0 | 1; garbage: -1 | 0 | 1 };
  /** collegamenti ai confini con le città vicine (cartelli e pezzi di rete) */
  connections?: CityConnection[];
  /** contratti commerciali con i vicini (cap. 25) */
  contracts?: CityDeal[];
  /** progetti dell'architetto (cap. 34), fino a 10; in WP-08 con progetto a blocchi */
  customBuildings?: CustomBuilding[];
  /** sostituzioni (WP-08): chiave dell'edificio → id del progetto personalizzato */
  replacements?: Record<string, number>;
  /** lista attiva dei progetti della città (null = tutti attivi) */
  activeCustom?: number[] | null;
  /** prestiti attivi (cap. 88-89), fino a 3 */
  loans?: CityLoan[];
  /** rifiuti stoccati nelle discariche (indice dell'edificio → unità) */
  garbageFills?: Record<string, number>;
  /** giorni di sovraccarico elettrico (blackout a 60, esplosione a 120) */
  powerStress?: number;
  /** edifici storici (WP-06): la ruspa non li demolisce */
  historical?: number[];
  /** edifici abbandonati: motivo e giorni di abbandono */
  abandoned?: Record<string, { reason: string; days: number }>;
  /** giorni di crescita recenti delle zone (fasi di costruzione) */
  zoneStamps?: Record<string, number>;
  /** scenario in corso o concluso (cap. 32), anche creato dal sindaco (cap. 33) */
  scenario?: { id: string; started: number; status: 'active' | 'won' | 'lost'; custom?: ScenarioDef } | null;
  /** WP-10: stato dello script dello scenario (variabili, goal, rank, timer) */
  scenarioRuntime?: ScenarioRuntimeState | null;
  /** WP-10: scenari salvati dal sindaco nella libreria della città (fino a 8) */
  scenarioLibrary?: ScenarioDef[];
  /** regalo della Fondazione (City Arch): idle, accettato (da posare) o rifiutato */
  arcoGift?: 'idle' | 'accepted' | 'refused';
  /** regalo del benefattore (S.C. 3000 Reactor): idle, accettato (da posare) o rifiutato */
  fusionGift?: 'idle' | 'accepted' | 'refused';
  /** eventi del calendario già visti (chiave anno:id) */
  seenEvents?: string[];
  ages: Record<number, number>;
  dealsSince: number;
  rebuildQueue: { o: number; key?: string; zoneCode?: number; days: number }[];
  activeDisaster: { kind: DialogKind; r: number; c: number; days: number } | null;
  year: number;
  month: number;
  generated: number;
  knobs: number[];
  knobAnchors: { row: number; col: number }[];
  rci: [number, number, number];
  lastFlow: CityFlows;
  dialogs: DialogKind[];
  stats: CityStats | null;
}

export function freshCityState(rawOptions?: Partial<CityOptions>): CityState {
  const options = cleanCityOptions(rawOptions);
  return {
    version: CITY_STATE_VERSION,
    options,
    funds: DIFFICULTY_INFO[options.difficulty].funds,
    garbage: 0,
    business: 0,
    deals: { power: 0, water: 0, garbage: 0 },
    connections: [],
    contracts: [],
    customBuildings: [],
    replacements: {},
    activeCustom: null,
    loans: [],
    garbageFills: {},
    powerStress: 0,
    historical: [],
    abandoned: {},
    zoneStamps: {},
    scenario: null,
    scenarioRuntime: null,
    scenarioLibrary: [],
    arcoGift: 'idle',
    fusionGift: 'idle',
    seenEvents: [],
    dealsSince: 0,
    rebuildQueue: [],
    ages: {},
    activeDisaster: null,
    year: options.startYear,
    month: 0,
    generated: 0,
    knobs: DEFAULT_KNOBS.slice(),
    knobAnchors: [],
    rci: [0.1, 0, 0],
    lastFlow: emptyFlows(),
    dialogs: [],
    stats: null,
  };
}

/** Copia JSON di uno scenario (per lo stato salvato: script compreso). */
function copyScenarioDef(def: ScenarioDef): ScenarioDef {
  return {
    ...def,
    ...(def.script ? { script: JSON.parse(JSON.stringify(def.script)) as ScenarioScript } : {}),
  };
}

/** Copia JSON dello stato dello script di uno scenario. */
function copyRuntime(rt: ScenarioRuntimeState): ScenarioRuntimeState {
  return {
    vars: { ...rt.vars },
    goals: rt.goals.map((g) => ({ ...g })),
    ranks: rt.ranks.map((k) => ({ ...k })),
    tickers: { ...rt.tickers },
    timers: { ...rt.timers },
    started: rt.started,
    result: rt.result,
    ended: rt.ended,
    dialogText: rt.dialogText,
    dialogPresenter: rt.dialogPresenter,
  };
}

export function stateOf(city: City): CityState {
  return {
    version: CITY_STATE_VERSION,
    options: { ...city.options },
    funds: Math.round(city.funds * 100) / 100,
    garbage: city.garbage,
    business: city.business,
    deals: { ...city.deals },
    connections: city.connections.map((c) => ({ ...c, tiles: c.tiles.map((t) => ({ ...t })) })),
    contracts: city.contracts.map((d) => ({ ...d })),
    customBuildings: city.customBuildings.map((b) => ({ ...b })),
    replacements: Object.fromEntries(city.replacements),
    activeCustom: city.activeCustom ? city.activeCustom.slice() : null,
    loans: city.loans.map((l) => ({ ...l })),
    garbageFills: Object.fromEntries(city.garbageFills),
    powerStress: city.powerStress,
    historical: [...city.historical],
    abandoned: Object.fromEntries([...city.abandoned].map(([o, v]) => [o, { ...v }])),
    zoneStamps: Object.fromEntries(
      [...city.zoneStamps.entries()]
        .filter(([, day]) => city.generated - day <= 64)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 1500)
        .map(([i, day]) => [String(i), day]),
    ),
    scenario: city.scenario
      ? { ...city.scenario, ...(city.scenario.custom ? { custom: copyScenarioDef(city.scenario.custom) } : {}) }
      : null,
    scenarioRuntime: city.scenarioRuntime ? copyRuntime(city.scenarioRuntime) : null,
    scenarioLibrary: city.scenarioLibrary.map(copyScenarioDef),
    arcoGift: city.arcoGift,
    fusionGift: city.fusionGift,
    seenEvents: city.seenEvents.slice(-48),
    dealsSince: city.dealsSince,
    rebuildQueue: city.rebuildQueue.map((rq) => ({ ...rq })),
    ages: Object.fromEntries(city.ages),
    activeDisaster: city.activeDisaster ? { ...city.activeDisaster } : null,
    year: city.year,
    month: city.month,
    generated: city.generated,
    knobs: city.knobs.slice(),
    knobAnchors: city.knobAnchors.slice(),
    rci: [city.rci[0], city.rci[1], city.rci[2]],
    lastFlow: { ...city.lastFlow, rci: [city.lastFlow.rci[0], city.lastFlow.rci[1], city.lastFlow.rci[2]] },
    dialogs: city.dialogs.slice(),
    stats: { ...city.stats, grid: null, history: city.stats.history.slice(-48) },
  };
}

const DIALOG_KINDS: DialogKind[] = [
  'gift_arco', 'gift_fusion', 'gift_cash', 'disaster_fire', 'disaster_tornado',
  'disaster_earthquake', 'disaster_ufo', 'disaster_meltdown', 'disaster_riot', 'disaster_toxic', 'disaster_whirlpool', 'disaster_locusts', 'disaster_junk',
  'advice', 'news', 'offer', 'casino', 'prison', 'petition', 'garbage', 'deal_renegotiate',
  'scenario_won', 'scenario_lost', 'deal_expired', 'transport_strike', 'police_strike', 'fire_strike',
];

function finite(v: unknown, fallback: number) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function flowOf(raw: unknown): CityFlows {
  const base = emptyFlows();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<CityFlows>;
  const rci = Array.isArray(r.rci) && r.rci.length === 3 ? r.rci.map((v) => finite(v, 0)) : [0, 0, 0];
  return {
    jobsAvail: finite(r.jobsAvail, 0),
    power: finite(r.power, 0),
    water: finite(r.water, 0),
    rci: [rci[0], rci[1], rci[2]] as [number, number, number],
    pol: finite(r.pol, 0),
    lv: finite(r.lv, 0),
    tr: finite(r.tr, 0),
    pop: finite(r.pop, 0),
    jobs: finite(r.jobs, 0),
  };
}

/** Applica lo stato JSON a una città appena caricata (o nuova). */
export function applyState(city: City, state: Partial<CityState> | null | undefined) {
  if (!state || typeof state !== 'object') return;
  // le opzioni della città si leggono prima di fondi e anno (valori vecchi → riserva)
  if (state.options && typeof state.options === 'object') {
    city.options = cleanCityOptions(state.options, city.options);
  }
  city.funds = finite(state.funds, city.funds);
  city.garbage = Math.max(0, Math.min(100, finite(state.garbage, city.garbage)));
  city.business = Math.max(0, Math.round(finite(state.business, city.business)));
  if (state.deals && typeof state.deals === 'object') {
    const d = state.deals;
    const dd = (v: unknown): -1 | 0 | 1 => (v === -1 || v === 1 ? v : 0);
    city.deals = { power: dd(d.power), water: dd(d.water), garbage: dd(d.garbage) };
  }
  if (state.ages && typeof state.ages === 'object') {
    city.ages = new Map<number, number>();
    for (const [k, v] of Object.entries(state.ages)) {
      const o = Number(k);
      if (Number.isInteger(o) && typeof v === 'number' && Number.isFinite(v)) city.ages.set(o, v);
    }
    city.rebuild();
  }
  city.connections = [];
  if (Array.isArray(state.connections)) {
    for (const raw of state.connections) {
      if (!raw || typeof raw !== 'object') continue;
      const c = raw as Partial<CityConnection>;
      if (c.dir !== 'N' && c.dir !== 'E' && c.dir !== 'S' && c.dir !== 'W') continue;
      if (c.kind !== 'road' && c.kind !== 'wire' && c.kind !== 'pipe') continue;
      if (!Number.isFinite(c.neighborX) || !Number.isFinite(c.neighborY)) continue;
      const tiles = (Array.isArray(c.tiles) ? c.tiles : [])
        .filter((t) => t && Number.isFinite(t.row) && Number.isFinite(t.col) &&
          t.row >= 0 && t.col >= 0 && t.row < 256 && t.col < 256)
        .map((t) => ({ row: Math.round(t.row), col: Math.round(t.col) }));
      if (!tiles.length) continue;
      city.connections.push({
        dir: c.dir,
        kind: c.kind,
        neighborX: Math.round(c.neighborX as number),
        neighborY: Math.round(c.neighborY as number),
        neighborId: typeof c.neighborId === 'string' ? c.neighborId : undefined,
        neighborName: typeof c.neighborName === 'string' ? c.neighborName : undefined,
        tiles,
        incoming: c.incoming === true,
      });
    }
  }
  city.contracts = [];
  if (Array.isArray(state.contracts)) {
    for (const raw of state.contracts) {
      if (!raw || typeof raw !== 'object') continue;
      const d = raw as Partial<CityDeal>;
      if (d.resource !== 'power' && d.resource !== 'water' && d.resource !== 'garbage') continue;
      if (d.mode !== 'sell' && d.mode !== 'buy') continue;
      if (!Number.isFinite(d.neighborX) || !Number.isFinite(d.neighborY)) continue;
      if (!Number.isFinite(d.daysLeft) || (d.daysLeft as number) <= 0) continue;
      if (city.contracts.length >= 6) break;
      city.contracts.push({
        neighborX: Math.round(d.neighborX as number),
        neighborY: Math.round(d.neighborY as number),
        neighborId: typeof d.neighborId === 'string' ? d.neighborId : undefined,
        neighborName: typeof d.neighborName === 'string' ? d.neighborName : undefined,
        resource: d.resource,
        mode: d.mode,
        daysLeft: Math.round(d.daysLeft as number),
        rate: finite(d.rate, 1),
      });
    }
  }
  city.customBuildings = [];
  if (Array.isArray(state.customBuildings)) {
    let rebuilt = false;
    for (const raw of state.customBuildings) {
      if (!raw || typeof raw !== 'object') continue;
      const cb = raw as Partial<CustomBuilding>;
      if (typeof cb.name !== 'string' || cb.name.trim().length < 2) continue;
      if (!Number.isFinite(cb.id)) continue;
      const id = Math.round(cb.id as number);
      if (id < 0 || id >= 10 || city.customBuildings.some((b) => b.id === id)) continue;
      // WP-08: progetto a blocchi (misura 1..4) o progetto semplice (1..3)
      const design = cb.design ? cleanDesign(cb.design, finite(cb.size, 1)) : undefined;
      city.customBuildings.push({
        id,
        name: cb.name.trim().slice(0, 30),
        size: Math.max(1, Math.min(design ? 4 : 3, Math.round(finite(cb.size, design ? design.size : 1)))),
        height: Math.max(28, Math.min(130, Math.round(finite(cb.height, 60)))),
        color: typeof cb.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(cb.color) ? cb.color : '#c8c0b0',
        accent: typeof cb.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(cb.accent) ? cb.accent : '#5a6a7a',
        cost: Math.max(0, Math.min(100000, Math.round(finite(cb.cost, 500)))),
        upkeep: Math.max(0, Math.min(2000, Math.round(finite(cb.upkeep, 10)))),
        jobs: Math.max(0, Math.min(1000, Math.round(finite(cb.jobs, 0)))),
        power: Math.max(-500, Math.min(1000, Math.round(finite(cb.power, 0)))),
        water: Math.max(-500, Math.min(1000, Math.round(finite(cb.water, 0)))),
        pollution: Math.max(0, Math.min(0.9, finite(cb.pollution, 0))),
        landmark: cb.landmark === true,
        ...(typeof cb.architect === 'string' && cb.architect.trim() ? { architect: cb.architect.trim().slice(0, 30) } : {}),
        ...(typeof cb.desc === 'string' && cb.desc.trim() ? { desc: cb.desc.trim().slice(0, 120) } : {}),
        ...(design ? { design, size: design.size } : {}),
      });
      rebuilt = true;
    }
    city.customBuildings.sort((a, b) => a.id - b.id);
    if (rebuilt) city.rebuild();
  }
  // WP-08: lista attiva dei progetti (null o assente = tutti) e sostituzioni (stessa misura)
  city.activeCustom = null;
  if (Array.isArray(state.activeCustom)) {
    const valid = new Set(city.customBuildings.map((b) => b.id));
    city.setActiveCustom(state.activeCustom.filter((v): v is number => typeof v === 'number' && valid.has(Math.round(v))).map((v) => Math.round(v)));
  }
  city.replacements = new Map();
  if (state.replacements && typeof state.replacements === 'object') {
    for (const [key, v] of Object.entries(state.replacements)) {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= 10) continue;
      const cb = city.customBuildings.find((b) => b.id === v);
      if (!cb) continue;
      const bt = (BUILDINGS as Record<string, { size: number } | undefined>)[key];
      if (!bt || bt.size !== cb.size) continue;
      city.replacements.set(key as Exclude<BuildingKey, ZoneType>, v);
    }
  }
  city.loans = [];
  if (Array.isArray(state.loans)) {
    for (const raw of state.loans) {
      if (!raw || typeof raw !== 'object') continue;
      const ln = raw as Partial<CityLoan>;
      if (!Number.isFinite(ln.principal) || (ln.principal as number) <= 0) continue;
      if (!Number.isFinite(ln.payment) || (ln.payment as number) <= 0) continue;
      if (!Number.isFinite(ln.monthsLeft) || (ln.monthsLeft as number) <= 0) continue;
      if (city.loans.length >= BALANCE.finance.loans.maxLoans) break;
      city.loans.push({
        principal: Math.min(50000, Math.round(ln.principal as number)),
        payment: Math.min(5000, Math.round(ln.payment as number)),
        monthsLeft: Math.min(BALANCE.finance.loans.months, Math.round(ln.monthsLeft as number)),
        rate: Math.max(0.01, Math.min(0.25, finite(ln.rate, BALANCE.finance.loans.rateAnnual))),
      });
    }
  }
  city.garbageFills = new Map();
  if (state.garbageFills && typeof state.garbageFills === 'object') {
    for (const [k, v] of Object.entries(state.garbageFills)) {
      const o = Number(k);
      if (!Number.isInteger(o) || o < 0 || o >= 256 * 256) continue;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;
      if (city.garbageFills.size >= 600) break;
      city.garbageFills.set(o, Math.min(100000, v));
    }
  }
  city.powerStress = Math.max(0, Math.min(1000, Math.round(finite(state.powerStress, 0))));
  city.historical = new Set<number>();
  if (Array.isArray(state.historical)) {
    for (const v of state.historical) {
      if (!Number.isInteger(v) || v < 0 || v >= 256 * 256) continue;
      if (city.historical.size >= 2000) break;
      city.historical.add(v);
    }
  }
  city.abandoned = new Map<number, { reason: string; days: number }>();
  if (state.abandoned && typeof state.abandoned === 'object') {
    for (const [k, v] of Object.entries(state.abandoned)) {
      const o = Number(k);
      if (!Number.isInteger(o) || o < 0 || o >= 256 * 256) continue;
      if (!v || typeof v !== 'object') continue;
      const ab = v as Partial<{ reason: string; days: number }>;
      if (typeof ab.days !== 'number' || !Number.isFinite(ab.days) || ab.days < 0) continue;
      if (city.abandoned.size >= 2000) break;
      city.abandoned.set(o, {
        reason: typeof ab.reason === 'string' && ab.reason ? ab.reason.slice(0, 40) : 'Neglected',
        days: Math.min(10000, Math.round(ab.days)),
      });
    }
  }
  city.scenario = null;
  if (state.scenario && typeof state.scenario === 'object') {
    const sc = state.scenario as Partial<{ id: string; started: number; status: string; custom: Partial<ScenarioDef> }>;
    if (typeof sc.id === 'string' && sc.id.length > 0 && Number.isFinite(sc.started) &&
        (sc.status === 'active' || sc.status === 'won' || sc.status === 'lost')) {
      let custom: ScenarioDef | undefined;
      if (sc.custom && typeof sc.custom === 'object') {
        const raw = { ...(sc.custom as Partial<ScenarioDef>), id: typeof sc.custom.id === 'string' && sc.custom.id ? sc.custom.id : 'custom' };
        // WP-10: scenario con script (o semplice); se lo script è rotto resta il goal semplice
        let clean = cleanScenarioDef(raw);
        if (!clean.ok && raw.script !== undefined) clean = cleanScenarioDef({ ...raw, script: undefined });
        if (clean.ok && clean.def) custom = clean.def;
      }
      city.scenario = {
        id: sc.id,
        started: Math.max(0, Math.round(sc.started as number)),
        status: sc.status,
        ...(custom ? { custom } : {}),
      };
    }
  }
  // WP-10: runtime dello script dello scenario attivo e libreria degli scenari della città
  city.scenarioRuntime = null;
  const activeDef = city.scenario ? city.scenario.custom ?? scenarioById(city.scenario.id) : null;
  if (activeDef?.script && state.scenarioRuntime && typeof state.scenarioRuntime === 'object') {
    city.scenarioRuntime = cleanRuntime(state.scenarioRuntime);
  }
  city.scenarioLibrary = [];
  if (Array.isArray(state.scenarioLibrary)) {
    for (const raw of state.scenarioLibrary) {
      if (!raw || typeof raw !== 'object') continue;
      if (city.scenarioLibrary.length >= 8) break;
      const clean = cleanScenarioDef(raw as Partial<ScenarioDef>);
      if (!clean.ok || !clean.def) continue;
      if (city.scenarioLibrary.some((x) => x.id === clean.def!.id)) continue;
      city.scenarioLibrary.push(clean.def);
    }
  }
  city.seenEvents = Array.isArray(state.seenEvents)
    ? state.seenEvents.filter((e): e is string => typeof e === 'string' && e.length > 0).slice(-48)
    : [];
  city.zoneStamps = new Map();
  if (state.zoneStamps && typeof state.zoneStamps === 'object') {
    for (const [k, v] of Object.entries(state.zoneStamps)) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= 256 * 256) continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (city.zoneStamps.size >= 1500) break;
      city.zoneStamps.set(i, Math.round(v));
    }
  }
  city.dealsSince = finite(state.dealsSince, city.dealsSince);
  if (Array.isArray(state.rebuildQueue)) {
    city.rebuildQueue = state.rebuildQueue
      .filter((rq) => rq && Number.isInteger(rq.o) && typeof rq.days === 'number' && Number.isFinite(rq.days))
      .map((rq) => ({
        o: rq.o,
        key: typeof rq.key === 'string' ? (rq.key as Exclude<BuildingKey, ZoneType>) : undefined,
        zoneCode: typeof rq.zoneCode === 'number' ? rq.zoneCode : undefined,
        days: Math.max(0, Math.round(rq.days)),
      }));
  }
  if (state.activeDisaster && typeof state.activeDisaster === 'object') {
    const ad = state.activeDisaster;
    if (DIALOG_KINDS.includes(ad.kind) && Number.isFinite(ad.r) && Number.isFinite(ad.c) && Number.isFinite(ad.days)) {
      city.activeDisaster = { kind: ad.kind, r: Math.round(ad.r), c: Math.round(ad.c), days: Math.max(0, Math.round(ad.days)) };
    }
  }
  city.year = Math.round(finite(state.year, city.year));
  city.month = Math.max(0, Math.min(11, Math.round(finite(state.month, city.month))));
  city.generated = Math.max(0, Math.round(finite(state.generated, city.generated)));
  if (Array.isArray(state.knobs) && state.knobs.length === KNOB_COUNT) {
    city.knobs = state.knobs.map((v) => Math.max(0, Math.min(100, finite(v, 50))));
  }
  if (Array.isArray(state.knobAnchors)) {
    city.knobAnchors = state.knobAnchors
      .filter((k) => k && typeof k.row === 'number' && typeof k.col === 'number')
      .map((k) => ({ row: k.row, col: k.col }));
  }
  if (Array.isArray(state.rci) && state.rci.length === 3) {
    city.rci = [finite(state.rci[0], 0), finite(state.rci[1], 0), finite(state.rci[2], 0)];
  }
  city.lastFlow = flowOf(state.lastFlow);
  if (Array.isArray(state.dialogs)) {
    city.dialogs = state.dialogs.filter((d): d is DialogKind => DIALOG_KINDS.includes(d as DialogKind));
  }
  city.arcoGift = state.arcoGift === 'accepted' || state.arcoGift === 'refused'
    ? state.arcoGift
    : city.findBuildings('arco').length ? 'accepted' : 'idle';
  city.fusionGift = state.fusionGift === 'accepted' || state.fusionGift === 'refused'
    ? state.fusionGift
    : city.findBuildings('fusion_plant').length ? 'accepted' : 'idle';
  if (state.stats && typeof state.stats === 'object') {
    const saved = state.stats;
    city.stats = {
      ...city.stats,
      ...saved,
      grid: null,
      history: Array.isArray(saved.history) ? saved.history.filter((v) => typeof v === 'number' && Number.isFinite(v)).slice(-48) : [],
      date: { year: city.year, month: city.month },
      funds: city.funds,
      rci: city.rci,
      power: { ...city.stats.power, ...(saved.power ?? {}) },
      water: { ...city.stats.water, ...(saved.water ?? {}) },
    };
  }
}

// --- base64 (browser + node) ------------------------------------------------
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x2000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Serializza la città per il database (mappa deflate + livelli + terreno modificato). */
export async function encodeCitySave(city: City): Promise<Uint8Array> {
  let changed = false;
  setCitySize(city.w, city.h);
  const gen = generateTerrainArea(city.seed, city.sx, city.sy, city.plotW, city.plotH);
  const tile = city.w * city.h;
  for (let i = 0; i < tile && !changed; i++) {
    if (gen.tiles[i] !== city.terrain.tiles[i]) changed = true;
    else if (Math.round(gen.height[i] * 255) !== Math.round(city.terrain.height[i] * 255)) changed = true;
  }
  const raw = encodeCity(
    city.types, city.levA, city.levB, city.levR, city.levC, undefined,
    changed ? city.terrain : undefined, city.pipes, city.wires, city.w, city.h, city.subway,
  );
  return deflate(raw);
}

/** Ricostruisce la città dal blob compresso scaricato dal database. */
export async function decodeCitySave(seed: string, sx: number, sy: number, bytes: Uint8Array): Promise<City> {
  const dec = decodeCity(await inflate(bytes));
  // il lotto della città si ricava dalle dimensioni della mappa salvata (256 tile = 1 settore)
  const pw = Math.max(1, Math.round(dec.width / SECTOR_W));
  const ph = Math.max(1, Math.round(dec.height / SECTOR_H));
  setCitySize(dec.width, dec.height);
  const city = new City(seed, sx, sy, dec, dec.terrain, pw, ph);
  city.types = dec.types;
  if (dec.pipes) city.pipes = dec.pipes;
  if (dec.wires) city.wires = dec.wires;
  if (dec.subway) city.subway = dec.subway;
  if (!dec.pipes || !dec.wires) city.migrateLegacyPipes();
  city.fixWiresOnRoads();
  city.rebuild();
  return city;
}
