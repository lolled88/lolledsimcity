import type { CityStats } from './types';

// ---------------------------------------------------------------------------
// Scenari (cap. 32 della guida Prima) ed eventi del calendario (cap. 29):
// obiettivi a tempo con medaglia e premio, e ricorrenze che cambiano umore e
// cassa della città in mesi precisi dell'anno.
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
}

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
    brief: 'Push the average land value to 70%.',
    goal: 'landvalue', target: 70, months: 48, reward: 14000, medal: 'bronze',
  },
  {
    id: 'scholars', name: 'City of Scholars',
    brief: 'Raise the education level of the city to 70%.',
    goal: 'education', target: 70, months: 48, reward: 15000, medal: 'silver',
  },
  {
    id: 'longlife', name: 'A Long Life',
    brief: 'Bring life expectancy to 75 years with hospitals and clean air.',
    goal: 'health', target: 75, months: 60, reward: 16000, medal: 'silver',
  },
  {
    id: 'charming', name: 'Charming City',
    brief: 'Make the neighborhoods charming: reach 60 aura.',
    goal: 'aura', target: 60, months: 60, reward: 18000, medal: 'gold',
  },
];

export function scenarioById(id: string): ScenarioDef | null {
  return SCENARIOS.find((s) => s.id === id) ?? null;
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
