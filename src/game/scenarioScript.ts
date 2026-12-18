// ---------------------------------------------------------------------------
// Scenario Creator (WP-10, cap. 33): script a comandi di uno scenario.
// Uno scenario ha tre script: "Add Goals" e "Add Ranks" (eseguiti una volta
// all'avvio) e "Main" (eseguito ogni giorno, Repeat Regular). I comandi sono
// originali e tipizzati: aritmetica e variabili, condizioni, goal, dati della
// città, disastri, presentazione (ticker, dialoghi, messaggi, velocità, vista,
// suoni) ed esiti (premio, fine scenario con testo dei risultati).
// Qui ci sono solo il modello, la validazione statica e la descrizione dei
// comandi: l'esecuzione è in scenarioRuntime.ts.
// ---------------------------------------------------------------------------
import type { DialogKind } from './city';

/** Tetti dello script (comandi per script, goal, variabili, ticker, rank). */
export const SCRIPT_LIMITS = { ops: 160, goals: 12, vars: 16, tickers: 8, ranks: 4, afterDays: 3600 };

/** Sorgenti di dati della città per Get/Set delle variabili (cap. 33, comandi dati città). */
export const DATA_SOURCES = {
  aura: 'Get Aura',
  crime: 'Get Crime',
  landValue: 'Get Land Value',
  months: 'Get Months Elapsed',
  pollutionAir: 'Get Pollution (air)',
  pollutionWater: 'Get Pollution (water)',
  pollutionGarbage: 'Get Pollution (garbage)',
  population: 'Get Population',
  jobs: 'Get Jobs',
  approval: 'Get Approval',
  funds: 'Get Funds Available',
  rciR: 'Get RCI Tax Rates (R)',
  rciC: 'Get RCI Tax Rates (C)',
  rciI: 'Get RCI Tax Rates (I)',
  taxR: 'Residential Tax Rate',
  taxC: 'Commercial Tax Rate',
  taxI: 'Industrial Tax Rate',
  surplusPower: 'Get Surplus Power',
  surplusWater: 'Get Surplus Water',
  debt: 'Get Total Debt',
  traffic: 'Get Traffic Density',
  day: 'Get Current Day',
  month: 'Get Current Date (month)',
  year: 'Get Current Date (year)',
  count: 'Count Specific Structure',
  unpowered: 'Unpowered Buildings',
  unwatered: 'Unwatered Buildings',
  businessDeals: 'Business Deals',
  dealActive: 'Neighbor Deal Status Is',
  ordinance: 'Ordinance Status Is',
} as const;
export type DataSource = keyof typeof DATA_SOURCES;
export const DATA_SOURCE_KEYS = Object.keys(DATA_SOURCES) as DataSource[];

export const SCRIPT_PRIORITIES = ['critical', 'notable', 'trivial'] as const;
export type ScriptPriority = (typeof SCRIPT_PRIORITIES)[number];

export const SCRIPT_SOUNDS = ['click', 'build', 'notice', 'error', 'disaster', 'siren'] as const;
export type ScriptSound = (typeof SCRIPT_SOUNDS)[number];

export const SCRIPT_DISASTERS: DialogKind[] = [
  'disaster_fire', 'disaster_tornado', 'disaster_earthquake', 'disaster_ufo', 'disaster_meltdown', 'disaster_riot',
  'disaster_toxic', 'disaster_whirlpool', 'disaster_locusts', 'disaster_junk',
];

/** Argomento di un comando: un numero oppure il nome di una variabile. */
export type ScriptArg = number | { v: string };

export type ScriptCmp = 'eq' | 'ne' | 'gt' | 'lt' | 'ge' | 'le';

/** Condizione (If/And/Or, Goal Status Is, All Goals Met). */
export type ScriptCond =
  | { a: ScriptArg; cmp: ScriptCmp; b: ScriptArg }
  | { all: ScriptCond[] }
  | { any: ScriptCond[] }
  | { not: ScriptCond }
  | { goal: string }
  | { allGoals: true };

export type ScriptOp =
  | { op: 'set'; v: string; value: ScriptArg }
  | { op: 'add' | 'sub' | 'mul' | 'div'; v: string; a: ScriptArg }
  | { op: 'inc' | 'dec'; v: string }
  | { op: 'pct'; v: string; a: ScriptArg; b: ScriptArg }
  | { op: 'rand'; v: string; min: ScriptArg; max: ScriptArg }
  | { op: 'get'; v: string; src: DataSource; arg?: string }
  | { op: 'if'; cond: ScriptCond; ops: ScriptOp[]; elseOps?: ScriptOp[] }
  | { op: 'after'; days: number; ops: ScriptOp[] }
  | { op: 'goalAdd'; id: string; text: string; target: ScriptArg }
  | { op: 'goalDone'; id: string; ok?: boolean }
  | { op: 'rankAdd'; name: string; text: string }
  | { op: 'ticker'; text: string; priority?: ScriptPriority; max?: number }
  | { op: 'dialog'; text: string; presenter?: string }
  | { op: 'message'; text: string }
  | { op: 'disaster'; kind: DialogKind }
  | { op: 'dispatch'; kind: 'fire' | 'police' | 'repair' | 'crop' }
  | { op: 'reward'; amount: ScriptArg }
  | { op: 'speed'; speed: 1 | 2 | 3 }
  | { op: 'view'; row: number; col: number; zoom?: number }
  | { op: 'sound'; kind: ScriptSound }
  | { op: 'end'; won: boolean; text?: string };

/** I tre script di uno scenario. */
export interface ScenarioScript {
  /** aggiunge i goal all'avvio (Add Goals) */
  addGoals: ScriptOp[];
  /** aggiunge i rank all'avvio (Add Ranks) */
  addRanks: ScriptOp[];
  /** eseguito ogni giorno (Main, Repeat Regular) */
  main: ScriptOp[];
}
export type ScriptName = keyof ScenarioScript;
export const SCRIPT_NAMES: ScriptName[] = ['addGoals', 'addRanks', 'main'];

export const SCRIPT_NAME_LABEL: Record<ScriptName, string> = {
  addGoals: 'Add Goals', addRanks: 'Add Ranks', main: 'Main (every day)',
};

const VAR_RE = /^[a-z][a-zA-Z0-9_]{0,15}$/;
const ID_RE = /^[a-z][a-z0-9_]{0,15}$/;

export function emptyScript(): ScenarioScript {
  return { addGoals: [], addRanks: [], main: [] };
}

export function cloneScript(s: ScenarioScript): ScenarioScript {
  return JSON.parse(JSON.stringify(s)) as ScenarioScript;
}

/** Elenco dei comandi disponibili nell'editor: etichetta, categoria, esempio. */
export interface ScriptTemplate {
  id: string;
  label: string;
  group: 'Arithmetic' | 'Logic' | 'Goals' | 'City data' | 'Disasters' | 'Presentation' | 'Outcome';
  /** comando pronto da aggiungere allo script (se `make` manca si usa `op`) */
  make?: () => ScriptOp;
  op?: ScriptOp;
}

/** Comandi dell'editor (uno per famiglia del manuale, con valori di esempio). */
export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  { id: 'set', label: 'Set Variable (Assign)', group: 'Arithmetic', op: { op: 'set', v: 'score', value: 0 } },
  { id: 'add', label: 'Add to variable', group: 'Arithmetic', op: { op: 'add', v: 'score', a: 1 } },
  { id: 'sub', label: 'Subtract from variable', group: 'Arithmetic', op: { op: 'sub', v: 'score', a: 1 } },
  { id: 'mul', label: 'Multiply variable', group: 'Arithmetic', op: { op: 'mul', v: 'score', a: 2 } },
  { id: 'div', label: 'Divide variable', group: 'Arithmetic', op: { op: 'div', v: 'score', a: 2 } },
  { id: 'inc', label: 'Increment', group: 'Arithmetic', op: { op: 'inc', v: 'score' } },
  { id: 'dec', label: 'Decrement', group: 'Arithmetic', op: { op: 'dec', v: 'score' } },
  { id: 'pct', label: 'Compute Percentage', group: 'Arithmetic', op: { op: 'pct', v: 'share', a: 1, b: 2 } },
  { id: 'rand', label: 'Generate Random Number', group: 'Arithmetic', op: { op: 'rand', v: 'roll', min: 1, max: 6 } },
  {
    id: 'if', label: 'If … (condition)', group: 'Logic',
    op: { op: 'if', cond: { a: { v: 'score' }, cmp: 'gt', b: 5 }, ops: [{ op: 'message', text: 'Condition met!' }] },
  },
  {
    id: 'ifelse', label: 'If … Else …', group: 'Logic',
    op: {
      op: 'if', cond: { all: [{ a: { v: 'score' }, cmp: 'ge', b: 5 }, { goal: 'reach' }] },
      ops: [{ op: 'message', text: 'Both true.' }], elseOps: [{ op: 'message', text: 'Not yet.' }],
    },
  },
  { id: 'goalAdd', label: 'Add Goal', group: 'Goals', op: { op: 'goalAdd', id: 'reach', text: 'Reach the goal', target: 100 } },
  { id: 'goalDone', label: 'Mark Goal Status', group: 'Goals', op: { op: 'goalDone', id: 'reach' } },
  { id: 'goalCheck', label: 'All Goals Met', group: 'Goals', op: { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true }] } },
  { id: 'get', label: 'Get city data into variable', group: 'City data', op: { op: 'get', v: 'pop', src: 'population' } },
  { id: 'getCount', label: 'Count specific structure', group: 'City data', op: { op: 'get', v: 'parks', src: 'count', arg: 'park' } },
  { id: 'getDeal', label: 'Neighbor deal status', group: 'City data', op: { op: 'get', v: 'deal', src: 'dealActive', arg: 'power' } },
  { id: 'getOrd', label: 'Ordinance status', group: 'City data', op: { op: 'get', v: 'rule', src: 'ordinance', arg: '13' } },
  { id: 'disaster', label: 'Start a disaster', group: 'Disasters', op: { op: 'disaster', kind: 'disaster_fire' } },
  { id: 'dispatch', label: 'Dispatch emergency teams', group: 'Disasters', op: { op: 'dispatch', kind: 'fire' } },
  { id: 'after', label: 'After N days …', group: 'Disasters', op: { op: 'after', days: 30, ops: [{ op: 'ticker', text: 'A month has passed', priority: 'notable' }] } },
  { id: 'ticker', label: 'Show a news ticker', group: 'Presentation', op: { op: 'ticker', text: 'News from the scenario', priority: 'notable', max: 1 } },
  { id: 'dialog', label: 'Make dialog text', group: 'Presentation', op: { op: 'dialog', text: 'The mayor welcomes the citizens.', presenter: 'Advisor' } },
  { id: 'message', label: 'Pop up message', group: 'Presentation', op: { op: 'message', text: 'A message for the mayor.' } },
  { id: 'speed', label: 'Set scenario speed', group: 'Presentation', op: { op: 'speed', speed: 1 } },
  { id: 'view', label: 'Move and zoom city view', group: 'Presentation', op: { op: 'view', row: 128, col: 128, zoom: 1 } },
  { id: 'sound', label: 'Play sound', group: 'Presentation', op: { op: 'sound', kind: 'notice' } },
  { id: 'reward', label: 'Offer reward', group: 'Outcome', op: { op: 'reward', amount: 1000 } },
  { id: 'endWon', label: 'End scenario (won)', group: 'Outcome', op: { op: 'end', won: true, text: 'Goal reached: the city wins!' } },
  { id: 'endLost', label: 'End scenario (lost)', group: 'Outcome', op: { op: 'end', won: false, text: 'The scenario is over.' } },
];

/** Aggiunge un comando allo script (in coda, o dentro l'ultimo If/After); limiti rispettati. */
export function appendOp(script: ScenarioScript, name: ScriptName, op: ScriptOp): ScenarioScript {
  const out = cloneScript(script);
  const list = out[name];
  if (list.length >= SCRIPT_LIMITS.ops) return script;
  list.push(op);
  return out;
}

/** Toglie il comando al percorso indicato (es. "main.2" o "main.2.ops.0"). */
export function removeOpAt(script: ScenarioScript, path: string): ScenarioScript {
  const out = cloneScript(script);
  const parts = path.split('.');
  const name = parts[0] as ScriptName;
  if (!SCRIPT_NAMES.includes(name)) return script;
  const idx = Number(parts[1]);
  const list = out[name];
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return script;
  if (parts.length === 2) { list.splice(idx, 1); return out; }
  const nestedKey = parts[2] === 'elseOps' ? 'elseOps' : parts[2] === 'ops' ? 'ops' : null;
  const ni = Number(parts[3]);
  const parent = list[idx] as { ops?: ScriptOp[]; elseOps?: ScriptOp[] };
  if (!nestedKey || !parent[nestedKey]) return script;
  const target = parent[nestedKey] as ScriptOp[];
  if (!Number.isInteger(ni) || ni < 0 || ni >= target.length) return script;
  target.splice(ni, 1);
  return out;
}

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : fallback;
}

function cleanArg(raw: unknown, errors: string[], where: string): ScriptArg {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw * 1000) / 1000;
  if (raw && typeof raw === 'object' && typeof (raw as { v?: unknown }).v === 'string') {
    const v = (raw as { v: string }).v;
    if (!VAR_RE.test(v)) errors.push(`${where}: bad variable name "${v}"`);
    return { v: v.slice(0, 16) };
  }
  errors.push(`${where}: missing number or variable`);
  return 0;
}

/** Riempie il valore letto da una sorgente dati (argomento per Count/Deal/Ordinance). */
function cleanSource(raw: unknown, errors: string[], where: string): { src: DataSource; arg?: string } {
  const src = typeof raw === 'string' ? (raw as DataSource) : ('population' as DataSource);
  if (!(src in DATA_SOURCES)) {
    errors.push(`${where}: unknown data source "${String(raw)}"`);
    return { src: 'population' };
  }
  if (src === 'count' || src === 'dealActive' || src === 'ordinance') return { src };
  return { src };
}

function cleanCond(raw: unknown, errors: string[], where: string, depth: number): ScriptCond {
  if (!raw || typeof raw !== 'object') {
    errors.push(`${where}: missing condition`);
    return { a: 0, cmp: 'eq', b: 0 };
  }
  const c = raw as Record<string, unknown>;
  if (depth > 6) { errors.push(`${where}: condition too deep`); return { a: 0, cmp: 'eq', b: 0 }; }
  if (Array.isArray(c.all)) return { all: (c.all as unknown[]).slice(0, 8).map((x, i) => cleanCond(x, errors, `${where}.all.${i}`, depth + 1)) };
  if (Array.isArray(c.any)) return { any: (c.any as unknown[]).slice(0, 8).map((x, i) => cleanCond(x, errors, `${where}.any.${i}`, depth + 1)) };
  if (c.not) return { not: cleanCond(c.not, errors, `${where}.not`, depth + 1) };
  if (typeof c.goal === 'string') return { goal: c.goal.slice(0, 16) };
  if (c.allGoals === true) return { allGoals: true };
  const cmp = typeof c.cmp === 'string' && ['eq', 'ne', 'gt', 'lt', 'ge', 'le'].includes(c.cmp) ? (c.cmp as ScriptCmp) : null;
  if (!cmp) errors.push(`${where}: unknown comparison "${String(c.cmp)}"`);
  return {
    a: cleanArg(c.a, errors, `${where}.a`),
    cmp: cmp ?? 'eq',
    b: cleanArg(c.b, errors, `${where}.b`),
  };
}

function cleanOps(raw: unknown, errors: string[], where: string, depth: number): ScriptOp[] {
  if (!Array.isArray(raw)) return [];
  const out: ScriptOp[] = [];
  if (depth > 4) { errors.push(`${where}: commands nested too deep`); return out; }
  for (let i = 0; i < raw.length && out.length < SCRIPT_LIMITS.ops; i++) {
    const w = `${where}.${i}`;
    const r = raw[i];
    if (!r || typeof r !== 'object') { errors.push(`${w}: invalid command`); continue; }
    const o = r as Record<string, unknown>;
    const op = typeof o.op === 'string' ? o.op : '';
    const v = typeof o.v === 'string' ? o.v : '';
    const needVar = () => {
      if (!VAR_RE.test(v)) { errors.push(`${w}: bad variable name "${v}"`); return 'x'; }
      return v;
    };
    switch (op) {
      case 'set': out.push({ op: 'set', v: needVar(), value: cleanArg(o.value, errors, `${w}.value`) }); break;
      case 'add': case 'sub': case 'mul': case 'div':
        out.push({ op, v: needVar(), a: cleanArg(o.a, errors, `${w}.a`) });
        break;
      case 'inc': case 'dec': out.push({ op, v: needVar() }); break;
      case 'pct':
        out.push({ op: 'pct', v: needVar(), a: cleanArg(o.a, errors, `${w}.a`), b: cleanArg(o.b, errors, `${w}.b`) });
        break;
      case 'rand': {
        const min = cleanArg(o.min, errors, `${w}.min`);
        const max = cleanArg(o.max, errors, `${w}.max`);
        out.push({ op: 'rand', v: needVar(), min, max });
        break;
      }
      case 'get': {
        const { src } = cleanSource(o.src, errors, w);
        const arg = typeof o.arg === 'string' ? o.arg.slice(0, 30) : (typeof o.arg === 'number' ? String(o.arg) : undefined);
        if ((src === 'count' || src === 'dealActive' || src === 'ordinance') && !arg) errors.push(`${w}: missing argument for ${src}`);
        out.push({ op: 'get', v: needVar(), src, ...(arg !== undefined ? { arg } : {}) });
        break;
      }
      case 'if': {
        const cond = cleanCond(o.cond, errors, `${w}.cond`, 0);
        const ops = cleanOps(o.ops, errors, `${w}.ops`, depth + 1);
        const elseOps = Array.isArray(o.elseOps) && o.elseOps.length ? cleanOps(o.elseOps, errors, `${w}.elseOps`, depth + 1) : undefined;
        out.push({ op: 'if', cond, ops, ...(elseOps ? { elseOps } : {}) });
        break;
      }
      case 'after': {
        const days = Math.max(1, Math.min(SCRIPT_LIMITS.afterDays, Math.round(num(o.days, 30))));
        out.push({ op: 'after', days, ops: cleanOps(o.ops, errors, `${w}.ops`, depth + 1) });
        break;
      }
      case 'goalAdd': {
        const id = typeof o.id === 'string' ? o.id : '';
        if (!ID_RE.test(id)) errors.push(`${w}: bad goal id "${id}"`);
        const text = typeof o.text === 'string' ? o.text.slice(0, 80) : '';
        if (!text) errors.push(`${w}: missing goal text`);
        out.push({ op: 'goalAdd', id: ID_RE.test(id) ? id : 'goal', text: text || 'Goal', target: cleanArg(o.target, errors, `${w}.target`) });
        break;
      }
      case 'goalDone': {
        const id = typeof o.id === 'string' ? o.id : '';
        if (!ID_RE.test(id)) errors.push(`${w}: bad goal id "${id}"`);
        out.push({ op: 'goalDone', id: ID_RE.test(id) ? id : 'goal', ...(o.ok === false ? { ok: false } : {}) });
        break;
      }
      case 'rankAdd': {
        const name = typeof o.name === 'string' ? o.name.slice(0, 30) : '';
        const text = typeof o.text === 'string' ? o.text.slice(0, 120) : '';
        if (!name) errors.push(`${w}: missing rank name`);
        out.push({ op: 'rankAdd', name: name || 'Rank', text });
        break;
      }
      case 'ticker': {
        const text = typeof o.text === 'string' ? o.text.slice(0, 120) : '';
        if (!text) errors.push(`${w}: missing ticker text`);
        const priority = typeof o.priority === 'string' && (SCRIPT_PRIORITIES as readonly string[]).includes(o.priority)
          ? (o.priority as ScriptPriority) : 'notable';
        const max = Math.max(1, Math.min(99, Math.round(num(o.max, 1))));
        out.push({ op: 'ticker', text: text || 'News', priority, max });
        break;
      }
      case 'dialog': {
        const text = typeof o.text === 'string' ? o.text.slice(0, 240) : '';
        if (!text) errors.push(`${w}: missing dialog text`);
        const presenter = typeof o.presenter === 'string' ? o.presenter.slice(0, 30) : undefined;
        out.push({ op: 'dialog', text: text || 'Hello.', ...(presenter ? { presenter } : {}) });
        break;
      }
      case 'message': {
        const text = typeof o.text === 'string' ? o.text.slice(0, 120) : '';
        if (!text) errors.push(`${w}: missing message text`);
        out.push({ op: 'message', text: text || 'Message' });
        break;
      }
      case 'disaster': {
        const kind = typeof o.kind === 'string' && SCRIPT_DISASTERS.includes(o.kind as DialogKind) ? (o.kind as DialogKind) : null;
        if (!kind) errors.push(`${w}: unknown disaster "${String(o.kind)}"`);
        out.push({ op: 'disaster', kind: kind ?? 'disaster_fire' });
        break;
      }
      case 'dispatch': {
        const kind = o.kind === 'fire' || o.kind === 'police' || o.kind === 'repair' || o.kind === 'crop' ? o.kind : null;
        if (!kind) errors.push(`${w}: unknown team "${String(o.kind)}"`);
        out.push({ op: 'dispatch', kind: kind ?? 'fire' });
        break;
      }
      case 'reward': out.push({ op: 'reward', amount: cleanArg(o.amount, errors, `${w}.amount`) }); break;
      case 'speed': {
        const speed = o.speed === 2 || o.speed === 3 ? o.speed : o.speed === 1 ? 1 : null;
        if (speed === null) errors.push(`${w}: speed must be 1, 2 or 3`);
        out.push({ op: 'speed', speed: speed ?? 1 });
        break;
      }
      case 'view': {
        const row = Math.max(0, Math.min(999, Math.round(num(o.row, 128))));
        const col = Math.max(0, Math.min(999, Math.round(num(o.col, 128))));
        const zoom = typeof o.zoom === 'number' && Number.isFinite(o.zoom) ? Math.max(0.5, Math.min(2.2, Math.round(o.zoom * 100) / 100)) : undefined;
        out.push({ op: 'view', row, col, ...(zoom !== undefined ? { zoom } : {}) });
        break;
      }
      case 'sound': {
        const kind = typeof o.kind === 'string' && (SCRIPT_SOUNDS as readonly string[]).includes(o.kind) ? (o.kind as ScriptSound) : null;
        if (!kind) errors.push(`${w}: unknown sound "${String(o.kind)}"`);
        out.push({ op: 'sound', kind: kind ?? 'notice' });
        break;
      }
      case 'end': {
        const text = typeof o.text === 'string' ? o.text.slice(0, 160) : undefined;
        out.push({ op: 'end', won: o.won !== false, ...(text ? { text } : {}) });
        break;
      }
      default:
        errors.push(`${w}: unknown command "${op || String(o.op)}"`);
        break;
    }
  }
  return out;
}

/** Valida uno script letto da un salvataggio o da un codice: errori e script ripulito. */
export function validateScenarioScript(raw: unknown): { ok: boolean; errors: string[]; script: ScenarioScript } {
  const errors: string[] = [];
  const script = emptyScript();
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Script must be an object with addGoals, addRanks and main.'], script };
  }
  const r = raw as Record<string, unknown>;
  for (const name of SCRIPT_NAMES) {
    if (r[name] !== undefined && !Array.isArray(r[name])) errors.push(`${name}: must be a list of commands.`);
    script[name] = cleanOps(r[name], errors, name, 0);
  }
  return { ok: errors.length === 0, errors: errors.slice(0, 24), script };
}

/** Nomi di variabili usati dallo script (per il manager Variables). */
export function scriptVariables(script: ScenarioScript): string[] {
  const vars = new Set<string>();
  const visit = (ops: ScriptOp[]) => {
    for (const o of ops) {
      if ('v' in o && typeof o.v === 'string') vars.add(o.v);
      if (o.op === 'if') { visit(o.ops); if (o.elseOps) visit(o.elseOps); }
      else if (o.op === 'after') visit(o.ops);
    }
  };
  for (const name of SCRIPT_NAMES) visit(script[name]);
  return [...vars].sort();
}

/** Goal dichiarati nello script (Add Goals) per il manager Goals. */
export function scriptGoals(script: ScenarioScript): { id: string; text: string; target: ScriptArg }[] {
  const out: { id: string; text: string; target: ScriptArg }[] = [];
  const visit = (ops: ScriptOp[]) => {
    for (const o of ops) {
      if (o.op === 'goalAdd') out.push({ id: o.id, text: o.text, target: o.target });
      else if (o.op === 'if') { visit(o.ops); if (o.elseOps) visit(o.elseOps); }
      else if (o.op === 'after') visit(o.ops);
    }
  };
  for (const name of SCRIPT_NAMES) visit(script[name]);
  return out;
}

/** Ticker dichiarati nello script (Show a Newsticker) per il manager News Tickers. */
export function scriptTickers(script: ScenarioScript): { text: string; priority: ScriptPriority; max: number }[] {
  const out: { text: string; priority: ScriptPriority; max: number }[] = [];
  const visit = (ops: ScriptOp[]) => {
    for (const o of ops) {
      if (o.op === 'ticker') out.push({ text: o.text, priority: o.priority ?? 'notable', max: o.max ?? 1 });
      else if (o.op === 'if') { visit(o.ops); if (o.elseOps) visit(o.elseOps); }
      else if (o.op === 'after') visit(o.ops);
    }
  };
  for (const name of SCRIPT_NAMES) visit(script[name]);
  return out;
}

/** Rank dichiarati nello script (Add Ranks) per il manager Ranks. */
export function scriptRanks(script: ScenarioScript): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  const visit = (ops: ScriptOp[]) => {
    for (const o of ops) {
      if (o.op === 'rankAdd') out.push({ name: o.name, text: o.text });
      else if (o.op === 'if') { visit(o.ops); if (o.elseOps) visit(o.elseOps); }
      else if (o.op === 'after') visit(o.ops);
    }
  };
  for (const name of SCRIPT_NAMES) visit(script[name]);
  return out;
}

/** Testi di dialogo dichiarati nello script (Make Dialog Text) per il manager Dialog Text. */
export function scriptDialogs(script: ScenarioScript): { text: string; presenter: string }[] {
  const out: { text: string; presenter: string }[] = [];
  const visit = (ops: ScriptOp[]) => {
    for (const o of ops) {
      if (o.op === 'dialog') out.push({ text: o.text, presenter: o.presenter ?? 'Advisor' });
      else if (o.op === 'if') { visit(o.ops); if (o.elseOps) visit(o.elseOps); }
      else if (o.op === 'after') visit(o.ops);
    }
  };
  for (const name of SCRIPT_NAMES) visit(script[name]);
  return out;
}

const argText = (a: ScriptArg): string => (typeof a === 'number' ? String(a) : `$${a.v}`);
const condText = (c: ScriptCond): string => {
  if ('all' in c) return c.all.map(condText).join(' and ');
  if ('any' in c) return c.any.map(condText).join(' or ');
  if ('not' in c) return `not (${condText(c.not)})`;
  if ('goal' in c) return `goal "${c.goal}" is done`;
  if ('allGoals' in c) return 'all goals are met';
  const sym = c.cmp === 'eq' ? '=' : c.cmp === 'ne' ? '!=' : c.cmp === 'gt' ? '>' : c.cmp === 'lt' ? '<' : c.cmp === 'ge' ? '>=' : '<=';
  return `${argText(c.a)} ${sym} ${argText(c.b)}`;
};

/** Descrizione leggibile di un comando (riga dell'editor e messaggi). */
export function describeOp(o: ScriptOp): string {
  switch (o.op) {
    case 'set': return `set ${o.v} = ${argText(o.value)}`;
    case 'add': return `add ${argText(o.a)} to ${o.v}`;
    case 'sub': return `subtract ${argText(o.a)} from ${o.v}`;
    case 'mul': return `multiply ${o.v} by ${argText(o.a)}`;
    case 'div': return `divide ${o.v} by ${argText(o.a)}`;
    case 'inc': return `increment ${o.v}`;
    case 'dec': return `decrement ${o.v}`;
    case 'pct': return `${o.v} = ${argText(o.a)} / ${argText(o.b)} × 100`;
    case 'rand': return `${o.v} = random ${argText(o.min)}..${argText(o.max)}`;
    case 'get': return `${o.v} = ${DATA_SOURCES[o.src]}${o.arg ? ` (${o.arg})` : ''}`;
    case 'if': return `if ${condText(o.cond)}`;
    case 'after': return `after ${o.days} days`;
    case 'goalAdd': return `add goal "${o.id}": ${o.text} (${argText(o.target)})`;
    case 'goalDone': return o.ok === false ? `mark goal "${o.id}" failed` : `mark goal "${o.id}" done`;
    case 'rankAdd': return `add rank "${o.name}": ${o.text}`;
    case 'ticker': return `news ticker [${o.priority ?? 'notable'}] ${o.text}${(o.max ?? 1) > 1 ? ` (max ${o.max})` : ''}`;
    case 'dialog': return `dialog${o.presenter ? ` (${o.presenter})` : ''}: ${o.text}`;
    case 'message': return `pop up: ${o.text}`;
    case 'disaster': return `start ${o.kind}`;
    case 'dispatch': return `dispatch ${o.kind === 'crop' ? 'crop duster' : `${o.kind} team`}`;
    case 'reward': return `offer reward ${argText(o.amount)} §`;
    case 'speed': return `set scenario speed ${o.speed}`;
    case 'view': return `move view to (${o.row},${o.col})${o.zoom !== undefined ? ` zoom ${o.zoom}` : ''}`;
    case 'sound': return `play sound ${o.kind}`;
    case 'end': return o.won ? `end scenario: won${o.text ? ` — ${o.text}` : ''}` : `end scenario: lost${o.text ? ` — ${o.text}` : ''}`;
    default: return 'unknown command';
  }
}

/** Righe descritte di uno script con il percorso di ogni comando (per l'editor). */
export function describeScript(script: ScenarioScript, name: ScriptName): { path: string; depth: number; text: string }[] {
  const out: { path: string; depth: number; text: string }[] = [];
  const visit = (ops: ScriptOp[], base: string, depth: number) => {
    ops.forEach((o, i) => {
      const path = `${base}.${i}`;
      out.push({ path, depth, text: describeOp(o) });
      if (o.op === 'if') {
        visit(o.ops, `${path}.ops`, depth + 1);
        if (o.elseOps) {
          out.push({ path: `${path}.else`, depth: depth + 1, text: 'else' });
          visit(o.elseOps, `${path}.elseOps`, depth + 1);
        }
      } else if (o.op === 'after') visit(o.ops, `${path}.ops`, depth + 1);
    });
  };
  visit(script[name], name, 0);
  return out;
}
