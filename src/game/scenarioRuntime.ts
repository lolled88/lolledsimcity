// ---------------------------------------------------------------------------
// Scenario Creator (WP-10): esecuzione dello script di uno scenario.
// Il runtime tiene le variabili, i goal, i rank, i ticker già mostrati e gli
// eventi a tempo; ogni giorno esegue lo script Main (Repeat Regular) e i
// comandi "after" scaduti. Non conosce la città: parla con ScenarioContext,
// che City implementa con i suoi dati e le sue azioni.
// ---------------------------------------------------------------------------
import {
  SCRIPT_LIMITS, type DataSource, type ScenarioScript, type ScriptArg, type ScriptCond, type ScriptOp,
  type ScriptPriority, type ScriptSound,
} from './scenarioScript';
import type { DialogKind } from './city';

export interface RuntimeGoal { id: string; text: string; target: number; done: boolean; }

export interface ScenarioRuntimeState {
  /** variabili dello script */
  vars: Record<string, number>;
  /** goal aggiunti dai comandi Add Goal */
  goals: RuntimeGoal[];
  /** rank aggiunti dai comandi Add Rank */
  ranks: { name: string; text: string }[];
  /** ticker mostrati (percorso del comando → volte) */
  tickers: Record<string, number>;
  /** eventi a tempo: percorso del comando → giorno in cui scatta (-1 = già scattato) */
  timers: Record<string, number>;
  /** true quando i comandi di avvio sono già stati eseguiti */
  started: boolean;
  /** testo della finestra dei risultati */
  result: string | null;
  /** esito decretato dallo script (null = si decide con goal e scadenza) */
  ended: 'won' | 'lost' | null;
  /** testo dell'ultimo dialogo chiesto dallo script (comando Make Dialog Text) */
  dialogText: string | null;
  /** chi parla nel dialogo dello script */
  dialogPresenter: string | null;
}

export function freshRuntime(): ScenarioRuntimeState {
  return {
    vars: {}, goals: [], ranks: [], tickers: {}, timers: {}, started: false, result: null, ended: null,
    dialogText: null, dialogPresenter: null,
  };
}

/** Valida il runtime letto da un salvataggio (valori rotti riparati). */
export function cleanRuntime(raw: unknown): ScenarioRuntimeState {
  const out = freshRuntime();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Partial<ScenarioRuntimeState>;
  if (r.vars && typeof r.vars === 'object' && !Array.isArray(r.vars)) {
    let n = 0;
    for (const [k, v] of Object.entries(r.vars)) {
      if (n >= SCRIPT_LIMITS.vars) break;
      if (!/^[a-z][a-zA-Z0-9_]{0,15}$/.test(k)) continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      out.vars[k] = v;
      n++;
    }
  }
  if (Array.isArray(r.goals)) {
    for (const g of r.goals) {
      if (out.goals.length >= SCRIPT_LIMITS.goals) break;
      if (!g || typeof g !== 'object') continue;
      const id = typeof g.id === 'string' ? g.id.slice(0, 16) : '';
      if (!id || out.goals.some((x) => x.id === id)) continue;
      out.goals.push({
        id,
        text: typeof g.text === 'string' ? g.text.slice(0, 80) : 'Goal',
        target: typeof g.target === 'number' && Number.isFinite(g.target) ? g.target : 0,
        done: g.done === true,
      });
    }
  }
  if (Array.isArray(r.ranks)) {
    for (const k of r.ranks) {
      if (out.ranks.length >= SCRIPT_LIMITS.ranks) break;
      if (!k || typeof k !== 'object') continue;
      const name = typeof k.name === 'string' ? k.name.slice(0, 30) : '';
      if (!name) continue;
      out.ranks.push({ name, text: typeof k.text === 'string' ? k.text.slice(0, 120) : '' });
    }
  }
  if (r.tickers && typeof r.tickers === 'object' && !Array.isArray(r.tickers)) {
    for (const [k, v] of Object.entries(r.tickers)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;
      out.tickers[k] = Math.round(v);
    }
  }
  if (r.timers && typeof r.timers === 'object' && !Array.isArray(r.timers)) {
    for (const [k, v] of Object.entries(r.timers)) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      out.timers[k] = Math.round(v);
    }
  }
  out.started = r.started === true;
  out.result = typeof r.result === 'string' ? r.result.slice(0, 240) : null;
  out.ended = r.ended === 'won' || r.ended === 'lost' ? r.ended : null;
  out.dialogText = typeof r.dialogText === 'string' && r.dialogText ? r.dialogText.slice(0, 240) : null;
  out.dialogPresenter = typeof r.dialogPresenter === 'string' && r.dialogPresenter ? r.dialogPresenter.slice(0, 30) : null;
  return out;
}

/** Quello che lo script può chiedere alla città (City lo implementa). */
export interface ScenarioContext {
  /** valore di una sorgente dati della città */
  data(src: DataSource, arg?: string): number;
  /** numero deterministico 0..1 per il comando (giorno e percorso) */
  random(path: string): number;
  disaster(kind: DialogKind): void;
  dispatch(kind: 'fire' | 'police' | 'repair' | 'crop'): void;
  reward(amount: number): void;
  ticker(text: string, priority: ScriptPriority): void;
  dialog(text: string, presenter?: string): void;
  message(text: string): void;
  speed(speed: 1 | 2 | 3): void;
  view(row: number, col: number, zoom?: number): void;
  sound(kind: ScriptSound): void;
  end(won: boolean, text?: string): void;
  /** giorno simulato (per gli eventi a tempo) */
  day(): number;
}

const round3 = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0);

/** Esegue lo script di uno scenario tenendo lo stato del runtime. */
export class ScenarioRuntime {
  script: ScenarioScript;
  state: ScenarioRuntimeState;

  constructor(script: ScenarioScript, saved?: ScenarioRuntimeState | null) {
    this.script = script;
    this.state = saved ?? freshRuntime();
  }

  /** true se tutti i goal aggiunti sono segnati come fatti (e ce n'è almeno uno). */
  allGoalsMet(): boolean {
    return this.state.goals.length > 0 && this.state.goals.every((g) => g.done);
  }

  /** Esegue i comandi di avvio (Add Goals e Add Ranks); una sola volta. */
  start(ctx: ScenarioContext): void {
    if (this.state.started) return;
    this.state.started = true;
    this.runOps(this.script.addGoals, 'addGoals', ctx);
    this.runOps(this.script.addRanks, 'addRanks', ctx);
  }

  /** Un giorno di simulazione: eventi a tempo scaduti e script Main. */
  tick(ctx: ScenarioContext): void {
    const day = ctx.day();
    // eventi a tempo: si programmano al primo incontro e scattano alla scadenza
    const afters = collectAfters(this.script);
    for (const [path, a] of afters) {
      if (this.state.timers[path] === undefined) this.state.timers[path] = day + a.days;
      const due = this.state.timers[path];
      if (due >= 0 && day >= due) {
        this.state.timers[path] = -1;
        this.runOps(a.ops, `${path}.ops`, ctx);
        if (this.state.ended) return;
      }
    }
    if (this.state.ended) return;
    this.runOps(this.script.main, 'main', ctx);
  }

  private arg(a: ScriptArg): number {
    if (typeof a === 'number') return a;
    const v = this.state.vars[a.v];
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  }

  private setVar(name: string, value: number): void {
    if (typeof this.state.vars[name] !== 'number' && Object.keys(this.state.vars).length >= SCRIPT_LIMITS.vars) return;
    this.state.vars[name] = round3(value);
  }

  private cond(c: ScriptCond): boolean {
    if ('all' in c) return c.all.every((x) => this.cond(x));
    if ('any' in c) return c.any.some((x) => this.cond(x));
    if ('not' in c) return !this.cond(c.not);
    if ('goal' in c) return this.state.goals.some((g) => g.id === c.goal && g.done);
    if ('allGoals' in c) return this.allGoalsMet();
    const a = this.arg(c.a);
    const b = this.arg(c.b);
    if (c.cmp === 'eq') return Math.abs(a - b) < 1e-6;
    if (c.cmp === 'ne') return Math.abs(a - b) >= 1e-6;
    if (c.cmp === 'gt') return a > b;
    if (c.cmp === 'lt') return a < b;
    if (c.cmp === 'ge') return a >= b;
    return a <= b;
  }

  private runOps(ops: ScriptOp[], base: string, ctx: ScenarioContext): void {
    for (let i = 0; i < ops.length; i++) {
      const path = `${base}.${i}`;
      if (this.runOp(ops[i], path, ctx)) return; // end scenario: si ferma tutto
      if (this.state.ended) return;
    }
  }

  /** Esegue un comando; true se ha chiuso lo scenario. */
  private runOp(o: ScriptOp, path: string, ctx: ScenarioContext): boolean {
    switch (o.op) {
      case 'set': this.setVar(o.v, this.arg(o.value)); return false;
      case 'add': this.setVar(o.v, (this.state.vars[o.v] ?? 0) + this.arg(o.a)); return false;
      case 'sub': this.setVar(o.v, (this.state.vars[o.v] ?? 0) - this.arg(o.a)); return false;
      case 'mul': this.setVar(o.v, (this.state.vars[o.v] ?? 0) * this.arg(o.a)); return false;
      case 'div': { const d = this.arg(o.a); this.setVar(o.v, d === 0 ? 0 : (this.state.vars[o.v] ?? 0) / d); return false; }
      case 'inc': this.setVar(o.v, (this.state.vars[o.v] ?? 0) + 1); return false;
      case 'dec': this.setVar(o.v, (this.state.vars[o.v] ?? 0) - 1); return false;
      case 'pct': { const b = this.arg(o.b); this.setVar(o.v, b === 0 ? 0 : (this.arg(o.a) / b) * 100); return false; }
      case 'rand': {
        const min = Math.round(this.arg(o.min));
        const max = Math.round(this.arg(o.max));
        if (max < min) { this.setVar(o.v, min); return false; }
        this.setVar(o.v, min + Math.floor(ctx.random(path) * (max - min + 1)));
        return false;
      }
      case 'get':
        this.setVar(o.v, ctx.data(o.src, o.arg));
        return false;
      case 'if':
        if (this.cond(o.cond)) this.runOps(o.ops, `${path}.ops`, ctx);
        else if (o.elseOps) this.runOps(o.elseOps, `${path}.elseOps`, ctx);
        return false;
      case 'after': return false; // gestito da tick()
      case 'goalAdd': {
        if (this.state.goals.length >= SCRIPT_LIMITS.goals) return false;
        if (this.state.goals.some((g) => g.id === o.id)) return false;
        this.state.goals.push({ id: o.id, text: o.text, target: round3(this.arg(o.target)), done: false });
        return false;
      }
      case 'goalDone': {
        const g = this.state.goals.find((x) => x.id === o.id);
        if (g) g.done = o.ok !== false;
        return false;
      }
      case 'rankAdd': {
        if (this.state.ranks.length >= SCRIPT_LIMITS.ranks) return false;
        if (this.state.ranks.some((k) => k.name === o.name)) return false;
        this.state.ranks.push({ name: o.name, text: o.text });
        return false;
      }
      case 'ticker': {
        const n = this.state.tickers[path] ?? 0;
        if (n >= (o.max ?? 1)) return false;
        this.state.tickers[path] = n + 1;
        ctx.ticker(o.text, o.priority ?? 'notable');
        return false;
      }
      case 'dialog':
        // il testo resta nel runtime (salvato con la città): la finestra si apre con dialogs 'news'
        this.state.dialogText = o.text.slice(0, 240);
        this.state.dialogPresenter = o.presenter ? o.presenter.slice(0, 30) : null;
        ctx.dialog(o.text, o.presenter);
        return false;
      case 'message': ctx.message(o.text); return false;
      case 'disaster': ctx.disaster(o.kind); return false;
      case 'dispatch': ctx.dispatch(o.kind); return false;
      case 'reward': ctx.reward(Math.round(this.arg(o.amount))); return false;
      case 'speed': ctx.speed(o.speed); return false;
      case 'view': ctx.view(o.row, o.col, o.zoom); return false;
      case 'sound': ctx.sound(o.kind); return false;
      case 'end': {
        const won = o.won !== false;
        if (o.text) this.state.result = o.text;
        this.state.ended = won ? 'won' : 'lost';
        ctx.end(won, o.text);
        return true;
      }
      default: return false;
    }
  }
}

interface AfterEntry { days: number; ops: ScriptOp[] }

/** Tutti i comandi "after" dello script con il loro percorso (es. "main.2"). */
function collectAfters(script: ScenarioScript): Map<string, AfterEntry> {
  const out = new Map<string, AfterEntry>();
  const visit = (ops: ScriptOp[], base: string) => {
    ops.forEach((o, i) => {
      const path = `${base}.${i}`;
      if (o.op === 'after') {
        out.set(path, { days: o.days, ops: o.ops });
        visit(o.ops, `${path}.ops`);
      } else if (o.op === 'if') {
        visit(o.ops, `${path}.ops`);
        if (o.elseOps) visit(o.elseOps, `${path}.elseOps`);
      }
    });
  };
  visit(script.addGoals, 'addGoals');
  visit(script.addRanks, 'addRanks');
  visit(script.main, 'main');
  return out;
}
