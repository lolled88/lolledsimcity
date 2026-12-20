import type { CityStats } from './types';
import { validateScenarioScript, type ScenarioScript, type ScriptOp } from './scenarioScript';

// ---------------------------------------------------------------------------
// Scenari (cap. 32 della guida Prima) ed eventi del calendario (cap. 29):
// obiettivi a tempo con medaglia e premio, e ricorrenze che cambiano umore e
// cassa della città in mesi precisi dell'anno.
// WP-10: uno scenario può avere uno script a comandi (Add Goals, Add Ranks e
// Main) e un presentatore; gli scenari semplici restano goal + target.
// ---------------------------------------------------------------------------

/** Un mese di gioco dura 4 giorni simulati (come in CityGame). */
export const DAYS_PER_MONTH = 4;

export type ScenarioGoal = 'population' | 'jobs' | 'approval' | 'funds' | 'clean' | 'landvalue' | 'education' | 'health' | 'aura';
export type ScenarioMedal = 'bronze' | 'silver' | 'gold';

export interface ScenarioDef {
  id: string;
  name: string;
  brief: string;
  goal: ScenarioGoal;
  target: number;
  /** durata massima in mesi di gioco */
  months: number;
  reward: number;
  medal: ScenarioMedal;
  /** WP-10: script a comandi (assente = scenario semplice con goal e target) */
  script?: ScenarioScript;
  /** WP-10: presentatore delle finestre dello scenario (advisor o petitioner) */
  presenter?: string;
  /** WP-10: testo della finestra dei risultati */
  resultsText?: string;
}

const withGoals = (addGoals: ScriptOp[], addRanks: ScriptOp[], main: ScriptOp[]): ScenarioScript => ({ addGoals, addRanks, main });

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'boomtown', name: 'Boomtown',
    brief: 'Reach 3,000 residents before the deadline.',
    goal: 'population', target: 3000, months: 60, reward: 12000, medal: 'silver',
  },
  {
    id: 'metropolis', name: 'Metropolis',
    brief: 'Grow the city to 10,000 residents within 8 years.',
    goal: 'population', target: 10000, months: 96, reward: 30000, medal: 'gold',
  },
  {
    id: 'balanced', name: 'Balanced Books',
    brief: 'Put aside a reserve of § 60,000.',
    goal: 'funds', target: 60000, months: 72, reward: 15000, medal: 'silver',
  },
  {
    id: 'working', name: 'Working City',
    brief: 'Offer 3,500 jobs to the region.',
    goal: 'jobs', target: 3500, months: 60, reward: 16000, medal: 'bronze',
  },
  {
    id: 'green', name: 'Clean and Green',
    brief: 'Reach 65% approval while keeping pollution at 30% or less.',
    goal: 'clean', target: 65, months: 48, reward: 20000, medal: 'gold',
  },
  {
    id: 'landrush', name: 'Land Rush',
    brief: 'Push the average land value to 95%.',
    goal: 'landvalue', target: 95, months: 48, reward: 14000, medal: 'bronze',
  },
  {
    id: 'scholars', name: 'City of Scholars',
    brief: 'Raise the education level of the city to 85%.',
    goal: 'education', target: 85, months: 48, reward: 15000, medal: 'silver',
  },
  {
    id: 'longlife', name: 'A Long Life',
    brief: 'Bring life expectancy to 75 years with hospitals and clean air.',
    goal: 'health', target: 75, months: 60, reward: 16000, medal: 'silver',
  },
  {
    id: 'charming', name: 'Charming City',
    brief: 'Make the neighborhoods charming: reach 70 aura.',
    goal: 'aura', target: 70, months: 60, reward: 18000, medal: 'gold',
  },
  // --- WP-11: scenario guidato del tutorial (script originale)
  {
    id: 'firststeps', name: 'First Steps',
    brief: 'A guided start: lay roads, zone land, add services and keep approval at 50% while 250 residents move in.',
    goal: 'population', target: 250, months: 36, reward: 3000, medal: 'bronze', presenter: 'Advisor',
    resultsText: 'The first steps are done: your city is on its way.',
    script: withGoals(
      [
        { op: 'goalAdd', id: 'approval', text: 'Keep approval at 50% or more', target: 50 },
        { op: 'goalAdd', id: 'growth', text: 'Reach 250 residents', target: 250 },
      ],
      [{ op: 'rankAdd', name: 'New Mayor', text: 'Completed the guided start' }],
      [
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 50 }, ops: [{ op: 'goalDone', id: 'approval' }], elseOps: [{ op: 'goalDone', id: 'approval', ok: false }] },
        { op: 'get', v: 'p', src: 'population' },
        { op: 'if', cond: { a: { v: 'p' }, cmp: 'ge', b: 250 }, ops: [{ op: 'goalDone', id: 'growth' }], elseOps: [{ op: 'goalDone', id: 'growth', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'reward', amount: 500 }, { op: 'end', won: true, text: 'First steps done: the city is on its way!' }] },
        { op: 'after', days: 1, ops: [{ op: 'dialog', text: 'Welcome, mayor! Lay a road with R, then zone land next to it.', presenter: 'Advisor' }] },
        { op: 'after', days: 15, ops: [{ op: 'ticker', text: 'Add a power plant and a water tower near your zones', priority: 'notable', max: 1 }] },
        { op: 'after', days: 35, ops: [{ op: 'ticker', text: 'Open the Budget to set taxes and check your services', priority: 'trivial', max: 1 }] },
      ],
    ),
  },
  // --- WP-10: scenari con script a comandi (originali, dalla libreria)
  {
    id: 'floodalert', name: 'Flood Alert',
    brief: 'Keep the city safe through a rough year: hold approval at 50% or more through the fires and storms for 92 days.',
    goal: 'approval', target: 50, months: 60, reward: 18000, medal: 'gold', presenter: 'Advisor',
    resultsText: 'The city stood firm through the storms.',
    script: withGoals(
      [
        { op: 'set', v: 'target', value: 50 },
        { op: 'get', v: 'start', src: 'day' },
        { op: 'set', v: 'hold', value: 92 },
        { op: 'goalAdd', id: 'approval', text: 'Keep approval at 50% or more', target: { v: 'target' } },
        { op: 'goalAdd', id: 'survive', text: 'Hold on through the fires and storms (92 days)', target: { v: 'hold' } },
      ],
      [{ op: 'rankAdd', name: 'Steady Hand', text: 'Kept the city calm through the storms' }],
      [
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'get', v: 'dy', src: 'day' },
        { op: 'sub', v: 'dy', a: { v: 'start' } },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: { v: 'target' } }, ops: [{ op: 'goalDone', id: 'approval' }], elseOps: [{ op: 'goalDone', id: 'approval', ok: false }] },
        { op: 'if', cond: { a: { v: 'dy' }, cmp: 'ge', b: { v: 'hold' } }, ops: [{ op: 'goalDone', id: 'survive' }], elseOps: [{ op: 'goalDone', id: 'survive', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Approval held: the city is safe through the storms!' }] },
        { op: 'after', days: 45, ops: [{ op: 'disaster', kind: 'disaster_fire' }] },
        { op: 'after', days: 90, ops: [{ op: 'disaster', kind: 'disaster_tornado' }] },
        { op: 'after', days: 120, ops: [{ op: 'ticker', text: 'A calm season: keep approval up', priority: 'notable', max: 1 }] },
      ],
    ),
  },
  {
    id: 'powercrunch', name: 'Power Crunch',
    brief: 'Keep the lights on: hold a power surplus of 100 and approval at 60%.',
    goal: 'approval', target: 60, months: 48, reward: 20000, medal: 'gold', presenter: 'Utilities',
    resultsText: 'The grid held and the city kept its cool.',
    script: withGoals(
      [
        { op: 'set', v: 'need', value: 100 },
        { op: 'goalAdd', id: 'surplus', text: 'Keep a power surplus of 100', target: { v: 'need' } },
        { op: 'goalAdd', id: 'keep', text: 'Reach 60% approval', target: 60 },
      ],
      [{ op: 'rankAdd', name: 'Grid Keeper', text: 'Kept the power flowing' }],
      [
        { op: 'get', v: 'sp', src: 'surplusPower' },
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'if', cond: { a: { v: 'sp' }, cmp: 'ge', b: { v: 'need' } }, ops: [{ op: 'goalDone', id: 'surplus' }], elseOps: [{ op: 'goalDone', id: 'surplus', ok: false }] },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 60 }, ops: [{ op: 'goalDone', id: 'keep' }], elseOps: [{ op: 'goalDone', id: 'keep', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'The grid held: the city has power to spare!' }] },
        { op: 'after', days: 10, ops: [{ op: 'ticker', text: 'Power demand is rising: watch the grid', priority: 'critical', max: 1 }] },
        { op: 'after', days: 60, ops: [{ op: 'ticker', text: 'Summer peak: keep a reserve of power', priority: 'notable', max: 1 }] },
      ],
    ),
  },
  {
    id: 'greenhorizon', name: 'Green Horizon',
    brief: 'Make the city clean and green: reach 65 aura while keeping air pollution at 30% or less.',
    goal: 'aura', target: 65, months: 48, reward: 22000, medal: 'gold', presenter: 'Environment',
    resultsText: 'Clean air and proud neighborhoods.',
    script: withGoals(
      [
        { op: 'set', v: 'auraGoal', value: 65 },
        { op: 'set', v: 'pollGoal', value: 30 },
        { op: 'goalAdd', id: 'aura', text: 'Reach 65 aura', target: { v: 'auraGoal' } },
        { op: 'goalAdd', id: 'air', text: 'Keep air pollution at 30% or less', target: { v: 'pollGoal' } },
      ],
      [{ op: 'rankAdd', name: 'Green Mayor', text: 'Clean air and a proud neighborhood' }],
      [
        { op: 'get', v: 'au', src: 'aura' },
        { op: 'get', v: 'po', src: 'pollutionAir' },
        { op: 'if', cond: { a: { v: 'au' }, cmp: 'ge', b: { v: 'auraGoal' } }, ops: [{ op: 'goalDone', id: 'aura' }], elseOps: [{ op: 'goalDone', id: 'aura', ok: false }] },
        { op: 'if', cond: { a: { v: 'po' }, cmp: 'le', b: { v: 'pollGoal' } }, ops: [{ op: 'goalDone', id: 'air' }], elseOps: [{ op: 'goalDone', id: 'air', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Green horizon: clean air and a proud city!' }] },
        { op: 'after', days: 30, ops: [{ op: 'ticker', text: 'Green rules pay off: add parks and clean industry', priority: 'notable', max: 1 }] },
        { op: 'after', days: 60, ops: [{ op: 'message', text: 'Check pollution and aura in City data.' }] },
      ],
    ),
  },
  {
    id: 'tidytown', name: 'Tidy Town',
    brief: 'Get the trash under control: keep garbage at 40% or less and reach 55% approval.',
    goal: 'approval', target: 55, months: 48, reward: 12000, medal: 'silver', presenter: 'Environment',
    resultsText: 'Clean streets and happy citizens.',
    script: withGoals(
      [
        { op: 'goalAdd', id: 'clean', text: 'Keep garbage at 40% or less', target: 40 },
        { op: 'goalAdd', id: 'happy', text: 'Reach 55% approval', target: 55 },
      ],
      [{ op: 'rankAdd', name: 'Tidy Mayor', text: 'Clean streets for everyone' }],
      [
        { op: 'get', v: 'g', src: 'pollutionGarbage' },
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'if', cond: { a: { v: 'g' }, cmp: 'le', b: 40 }, ops: [{ op: 'goalDone', id: 'clean' }], elseOps: [{ op: 'goalDone', id: 'clean', ok: false }] },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 55 }, ops: [{ op: 'goalDone', id: 'happy' }], elseOps: [{ op: 'goalDone', id: 'happy', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Tidy town: the trash is under control!' }] },
        { op: 'after', days: 20, ops: [{ op: 'message', text: 'Trash pickup starts today: watch the garbage level.' }] },
        { op: 'after', days: 25, ops: [{ op: 'sound', kind: 'notice' }] },
        { op: 'after', days: 50, ops: [{ op: 'ticker', text: 'The incinerator is running', priority: 'trivial', max: 1 }] },
      ],
    ),
  },
  {
    id: 'growthspurt', name: 'Growth Spurt',
    brief: 'Grow to 5,000 residents before the deadline: the region pays a bonus and sends advice along the way.',
    goal: 'population', target: 5000, months: 72, reward: 25000, medal: 'gold', presenter: 'Planning',
    resultsText: 'The city grew and the region noticed.',
    script: withGoals(
      [
        { op: 'set', v: 'popGoal', value: 5000 },
        { op: 'goalAdd', id: 'grow', text: 'Reach 5,000 residents', target: { v: 'popGoal' } },
      ],
      [{ op: 'rankAdd', name: 'Boom Town', text: 'Reached the growth goal' }],
      [
        { op: 'get', v: 'p', src: 'population' },
        { op: 'if', cond: { a: { v: 'p' }, cmp: 'ge', b: { v: 'popGoal' } }, ops: [{ op: 'goalDone', id: 'grow' }], elseOps: [{ op: 'goalDone', id: 'grow', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'reward', amount: 2500 }, { op: 'end', won: true, text: 'The city grew: the region pays a bonus!' }] },
        { op: 'after', days: 1, ops: [{ op: 'speed', speed: 2 }] },
        { op: 'after', days: 30, ops: [{ op: 'message', text: 'Halfway checkpoint: zone new land and add services.' }] },
        { op: 'after', days: 45, ops: [{ op: 'ticker', text: 'Growth is slowing: check RCI demand', priority: 'notable', max: 1 }] },
      ],
    ),
  },
  {
    id: 'quietstreets', name: 'Quiet Streets',
    brief: 'Keep traffic at 30% or less while the city reaches 3,000 residents.',
    goal: 'population', target: 3000, months: 48, reward: 16000, medal: 'silver', presenter: 'Transport',
    resultsText: 'Quiet streets and a growing city.',
    script: withGoals(
      [
        { op: 'goalAdd', id: 'calm', text: 'Keep traffic at 30% or less', target: 30 },
        { op: 'goalAdd', id: 'grow', text: 'Reach 3,000 residents', target: 3000 },
      ],
      [{ op: 'rankAdd', name: 'Quiet Planner', text: 'Calm streets, busy city' }],
      [
        { op: 'get', v: 'tr', src: 'traffic' },
        { op: 'get', v: 'p', src: 'population' },
        { op: 'if', cond: { a: { v: 'tr' }, cmp: 'le', b: 30 }, ops: [{ op: 'goalDone', id: 'calm' }], elseOps: [{ op: 'goalDone', id: 'calm', ok: false }] },
        { op: 'if', cond: { a: { v: 'p' }, cmp: 'ge', b: 3000 }, ops: [{ op: 'goalDone', id: 'grow' }], elseOps: [{ op: 'goalDone', id: 'grow', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Quiet streets and a growing city!' }] },
        { op: 'after', days: 15, ops: [{ op: 'ticker', text: 'Transit is the answer: add bus stops and subways', priority: 'notable', max: 1 }] },
        { op: 'after', days: 20, ops: [{ op: 'sound', kind: 'notice' }] },
        { op: 'after', days: 35, ops: [{ op: 'view', row: 128, col: 128, zoom: 1 }] },
      ],
    ),
  },
  {
    id: 'parkparadise', name: 'Park Paradise',
    brief: 'Build 6 parks and reach 2,000 residents: a city that lives outdoors.',
    goal: 'population', target: 2000, months: 48, reward: 14000, medal: 'silver', presenter: 'Planning',
    resultsText: 'Parks everywhere and a city that lives outdoors.',
    script: withGoals(
      [
        { op: 'goalAdd', id: 'parks', text: 'Build 6 parks', target: 6 },
        { op: 'goalAdd', id: 'people', text: 'Reach 2,000 residents', target: 2000 },
      ],
      [{ op: 'rankAdd', name: 'Park Maker', text: 'Six parks and a happy city' }],
      [
        { op: 'get', v: 'pk', src: 'count', arg: 'park' },
        { op: 'get', v: 'p', src: 'population' },
        { op: 'if', cond: { a: { v: 'pk' }, cmp: 'ge', b: 6 }, ops: [{ op: 'goalDone', id: 'parks' }], elseOps: [{ op: 'goalDone', id: 'parks', ok: false }] },
        { op: 'if', cond: { a: { v: 'p' }, cmp: 'ge', b: 2000 }, ops: [{ op: 'goalDone', id: 'people' }], elseOps: [{ op: 'goalDone', id: 'people', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Parks everywhere: the city lives outdoors!' }] },
        { op: 'after', days: 30, ops: [{ op: 'ticker', text: 'Parks raise land value and approval', priority: 'trivial', max: 1 }] },
      ],
    ),
  },
];

export function scenarioById(id: string): ScenarioDef | null {
  return SCENARIOS.find((s) => s.id === id) ?? null;
}

/** Vero se lo scenario usa lo script a comandi (WP-10). */
export function scenarioHasScript(def: ScenarioDef): boolean {
  return !!def.script;
}

/** Valida e ripulisce uno scenario (semplice o con script); valori rotti riparati. */
export function cleanScenarioDef(raw: Omit<Partial<ScenarioDef>, 'script'> & { script?: unknown }):
  { ok: boolean; message?: string; def?: ScenarioDef } {
  const goals: ScenarioGoal[] = ['population', 'jobs', 'approval', 'funds', 'clean', 'landvalue', 'education', 'health', 'aura'];
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length < 2 || name.length > 40) return { ok: false, message: 'Scenario name must be 2-40 characters.' };
  const goal = goals.includes(raw.goal as ScenarioGoal) ? (raw.goal as ScenarioGoal) : 'population';
  const target = Number(raw.target);
  if (!Number.isFinite(target) || target <= 0 || target > 10_000_000) {
    return { ok: false, message: 'Scenario target must be a positive number.' };
  }
  const months = Number(raw.months);
  if (!Number.isFinite(months) || months < 1 || months > 240) {
    return { ok: false, message: 'Scenario months must be between 1 and 240.' };
  }
  const reward = Number(raw.reward);
  if (!Number.isFinite(reward) || reward < 0 || reward > 100000) {
    return { ok: false, message: 'Scenario reward must be between 0 and 100,000 §.' };
  }
  let script: ScenarioScript | undefined;
  if (raw.script !== undefined && raw.script !== null) {
    const v = validateScenarioScript(raw.script);
    if (!v.ok) return { ok: false, message: v.errors[0] ?? 'Invalid scenario script.' };
    script = v.script;
  }
  const def: ScenarioDef = {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 24) : 'custom',
    name,
    brief: typeof raw.brief === 'string' && raw.brief.trim() ? raw.brief.trim().slice(0, 160) : 'Reach the goal before the deadline.',
    goal,
    target: Math.round(target),
    months: Math.round(months),
    reward: Math.round(reward),
    medal: raw.medal === 'gold' || raw.medal === 'silver' ? raw.medal : 'bronze',
    ...(script ? { script } : {}),
    ...(typeof raw.presenter === 'string' && raw.presenter.trim() ? { presenter: raw.presenter.trim().slice(0, 30) } : {}),
    ...(typeof raw.resultsText === 'string' && raw.resultsText.trim() ? { resultsText: raw.resultsText.trim().slice(0, 160) } : {}),
  };
  return { ok: true, def };
}

/** Avanzamento dello scenario rispetto alle statistiche della città (0..1). */
export function scenarioProgress(def: ScenarioDef, stats: CityStats): { current: number; target: number; ratio: number } {
  let current = 0;
  if (def.goal === 'population') current = stats.population;
  else if (def.goal === 'jobs') current = stats.jobs;
  else if (def.goal === 'approval') current = stats.approval;
  else if (def.goal === 'funds') current = stats.funds;
  else if (def.goal === 'landvalue') current = stats.landValue;
  else if (def.goal === 'education') current = stats.education;
  else if (def.goal === 'health') current = stats.lifeExpectancy;
  else if (def.goal === 'aura') current = stats.aura;
  else if (def.goal === 'clean') current = stats.pollution <= 30 ? stats.approval : 0;
  const ratio = Math.max(0, Math.min(1, current / Math.max(1, def.target)));
  return { current: Math.round(current), target: def.target, ratio };
}

// --- eventi del calendario (cap. 29) ---------------------------------------

export interface CalendarEvent {
  id: string;
  /** mese dell'anno 0..11 (0 = gennaio) */
  month: number;
  name: string;
  headline: string;
  body: string;
  approval: number;
  cash: number;
}

export const CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'new_year', month: 0, name: 'New Year Festival',
    headline: 'New Year festival fills the plazas',
    body: 'Citizens celebrate the new year: approval rises and shops have a good day.',
    approval: 4, cash: 900,
  },
  {
    id: 'spring_cleanup', month: 3, name: 'Spring Cleanup',
    headline: 'Spring cleanup in the neighborhoods',
    body: 'Volunteers clear parks and gardens: the city looks better and approval rises.',
    approval: 3, cash: 0,
  },
  {
    id: 'summer_festival', month: 5, name: 'Summer Festival',
    headline: 'Summer festival: visitors crowd the waterfront',
    body: 'Shows, music and food stalls bring visitors and cash.',
    approval: 3, cash: 1400,
  },
  {
    id: 'harvest_fair', month: 8, name: 'Harvest Fair',
    headline: 'Harvest fair in the city',
    body: 'Farmers and markets bring a good harvest and a small bonus.',
    approval: 2, cash: 1000,
  },
  {
    id: 'costume_night', month: 9, name: 'Costume Night',
    headline: 'Costume night: streets full of families',
    body: 'A night of costumes and parades: approval rises a little.',
    approval: 2, cash: 500,
  },
  {
    id: 'elections', month: 10, name: 'City Elections',
    headline: 'City elections: the mayor faces the voters',
    body: 'A confident city re-elects its mayor; an unhappy one protests at city hall.',
    approval: 0, cash: 0,
  },
  {
    id: 'winter_lights', month: 11, name: 'Winter Lights',
    headline: 'Winter lights across the city',
    body: 'Holiday lights and markets bring a little warmth and cash.',
    approval: 3, cash: 700,
  },
];
