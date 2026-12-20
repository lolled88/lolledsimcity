// ---------------------------------------------------------------------------
// Tutorial guidato (WP-11, pp. 9-23): 11 passi che seguono il primo giro in
// città — avvio, area, strade, zone, energia, servizi, acqua e rifiuti,
// protezione, finanze, mappe dati, disastro — più lo scenario guidato
// "First Steps". I passi sono dati puri con il selettore del controllo da
// evidenziare; l'avanzamento resta nel browser (localStorage), non nel
// salvataggio della città.
// ---------------------------------------------------------------------------

export interface TutorialStep {
  id: string;
  title: string;
  text: string;
  /** selettore CSS del controllo evidenziato (assente = solo testo) */
  target?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'start',
    title: '1 · Launch and load',
    text: 'Open a region, pick a city lot and found your city: the terrain, the city name and the start options are yours to choose. This tour walks through your first days as mayor.',
    target: '[data-tut="map"]',
  },
  {
    id: 'area',
    title: '2 · Select an area',
    text: 'The map is a grid of city blocks. Drag to pan, use the wheel to zoom and press Space to center the view. The View palette holds hand, query, zoom and rotation tools.',
    target: '[data-tut="view"]',
  },
  {
    id: 'roads',
    title: '3 · Roads',
    text: 'Open Transport and lay a road (R): click or drag a line of tiles where your first district will go. Every zone and every building needs a road connection.',
    target: '[data-tut="transport"]',
  },
  {
    id: 'zones',
    title: '4 · Zones R, C and I',
    text: 'Open Zones and paint residential, commercial or industrial land next to the road. Zones grow once they have road access, power and water and demand is on their side.',
    target: '[data-tut="zones"]',
  },
  {
    id: 'power',
    title: '5 · Power',
    text: 'Open Utilities: place a power plant: it powers the tiles within 96 tiles of its radius. Power lines (L) carry power beyond that radius to any distance and light a small halo around each line.',
    target: '[data-tut="utilities"]',
  },
  {
    id: 'citylife',
    title: '6 · City life',
    text: 'Open Civic: parks, a school, a police station and a fire station raise land value, approval and safety. The City data panel shows how every service is doing.',
    target: '[data-tut="civic"]',
  },
  {
    id: 'water',
    title: '7 · Water and garbage',
    text: 'Add a water tower: it waters the tiles within 40 tiles. Water pipes (I) carry water beyond that radius and are needed by medium and high density zones. Keep trash under control with a landfill or an incinerator, and check power, water and garbage in the City data panel.',
    target: '[data-tut="data"]',
  },
  {
    id: 'protect',
    title: '8 · Protecting cities',
    text: 'Police and fire stations cover a district whose strength follows the budget. The Emergency palette holds the warning siren, emergency teams, crop dusters and disasters.',
    target: '[data-tut="dispatch"]',
  },
  {
    id: 'finance',
    title: '9 · Finances',
    text: 'Open the Budget: set taxes, check what comes in and what goes out, and turn ordinances on or off. Loans and neighbor deals help when the treasury runs low.',
    target: '[data-tut="budget"]',
  },
  {
    id: 'maps',
    title: '10 · Data maps, charts and graphs',
    text: 'Open Layers for the data maps over the city, and click the population figure in the bottom bar for the population chart.',
    target: '[data-tut="layers"]',
  },
  {
    id: 'disaster',
    title: '11 · Disaster',
    text: 'Start a disaster from Emergency: the simulation slows down until it is over. Dispatch the right team, sound the siren or ride it out. The guided scenario First Steps is in the Scenario panel when you are ready.',
    target: '[data-tut="dispatch"]',
  },
];

/** Chiave del tutorial nel browser (localStorage). */
export const TUTORIAL_KEY = 'm3k-tutorial-v1';

export interface TutorialState {
  /** true quando tutti i passi sono stati visti o il tour è stato saltato */
  done: boolean;
  /** passo corrente (0..lunghezza - 1) */
  step: number;
}

export function freshTutorial(): TutorialState {
  return { done: false, step: 0 };
}

export function cleanTutorial(raw: unknown): TutorialState {
  const base = freshTutorial();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const r = raw as Partial<TutorialState>;
  const s = Number(r.step);
  return {
    done: r.done === true,
    step: Number.isInteger(s) && s >= 0 && s < TUTORIAL_STEPS.length ? s : 0,
  };
}

/** Tour finito: done e si riparte dal primo passo. */
export function finishTutorial(): TutorialState {
  return { done: true, step: 0 };
}

/** Tour saltato: done (non riappare da solo) conservando il passo corrente. */
export function skipTutorial(state: TutorialState): TutorialState {
  return { done: true, step: cleanTutorial(state).step };
}

/** Start tutorial: si riparte dal primo passo, done falso finché non finisce. */
export function restartTutorial(): TutorialState {
  return { done: false, step: 0 };
}

/** Avanzamento salvato nel browser (localStorage); senza browser: tutorial nuovo. */
export function readTutorial(): TutorialState {
  if (typeof window === 'undefined') return freshTutorial();
  try {
    const raw = window.localStorage.getItem(TUTORIAL_KEY);
    return cleanTutorial(raw ? (JSON.parse(raw) as unknown) : null);
  } catch {
    return freshTutorial();
  }
}

export function writeTutorial(state: TutorialState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TUTORIAL_KEY, JSON.stringify(cleanTutorial(state)));
  } catch {
    /* niente localStorage: il tutorial riparte la prossima volta */
  }
}

/** Passo del tutorial per indice (clampato nell'intervallo valido). */
export function tutorialStep(index: number): TutorialStep {
  const i = Number.isInteger(index) ? Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, index)) : 0;
  return TUTORIAL_STEPS[i];
}

/** Scenario guidato del tutorial (scritto a script, si avvia dal tutorial o dal pannello Scenarios). */
export const TUTORIAL_SCENARIO_ID = 'firststeps';
