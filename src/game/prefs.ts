// ---------------------------------------------------------------------------
// Preferenze del giocatore (pp. 35-36): stanno solo nel browser (localStorage),
// non nel database e non viaggiano con i salvataggi. Se localStorage non c'è
// (test in Node, rendering fuori browser) valgono i valori di riserva.
// ---------------------------------------------------------------------------

export interface SoundPrefs {
  /** musica procedurale di sottofondo */
  music: boolean;
  /** suoni d'ambiente (acqua, vento, strada) */
  ambient: boolean;
  /** effetti: clic, costruzioni, avvisi */
  effects: boolean;
  /** volume generale 0..100 */
  volume: number;
}

export interface Prefs {
  /** zoom minimo per vedere le auto (0,5..2,2, cioè 50%..220%) */
  trafficZoom: number;
  /** zoom minimo per vedere i pedoni (0,5..2,2) */
  pedZoom: number;
  /** animazioni non essenziali: ombre delle nuvole, uccelli, fumo, cantieri, dirigibile */
  animations: boolean;
  /** mostra un consiglio all'apertura della città */
  showTips: boolean;
  /** porta la vista sul disastro appena si scatena */
  autoDisaster: boolean;
  /** Fase 4 (opzionale): usa i PNG di override locali invece degli sprite procedurali */
  assetOverrides: boolean;
  /** punto 6: qualità grafica — auto (segue i frame), high (piena) o performance (essenziale) */
  graphics: 'auto' | 'high' | 'performance';
  /** punto 6 (opzionale): ciclo giorno/notte con velatura e finestre accese, spento di default */
  dayNight: boolean;
  sound: SoundPrefs;
}

export const PREFS_KEY = 'm3k-prefs';
export const ZOOM_MIN_PREF = 0.5;
export const ZOOM_MAX_PREF = 2.2;

export const DEFAULT_PREFS: Prefs = {
  trafficZoom: 0.5,
  pedZoom: 0.75,
  animations: true,
  showTips: true,
  autoDisaster: false,
  assetOverrides: false,
  graphics: 'auto',
  dayNight: false,
  sound: { music: true, ambient: true, effects: true, volume: 60 },
};

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return v < lo ? lo : v > hi ? hi : v;
}

function clonePrefs(p: Prefs): Prefs {
  return { ...p, sound: { ...p.sound } };
}

/** Valori validi: un campo rotto o mancante prende la riserva. */
export function cleanPrefs(raw: unknown, base: Prefs = DEFAULT_PREFS): Prefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clonePrefs(base);
  const r = raw as Record<string, unknown>;
  const snd = r.sound && typeof r.sound === 'object' && !Array.isArray(r.sound) ? (r.sound as Record<string, unknown>) : null;
  return {
    trafficZoom: Math.round(clampNum(r.trafficZoom, ZOOM_MIN_PREF, ZOOM_MAX_PREF, base.trafficZoom) * 100) / 100,
    pedZoom: Math.round(clampNum(r.pedZoom, ZOOM_MIN_PREF, ZOOM_MAX_PREF, base.pedZoom) * 100) / 100,
    animations: typeof r.animations === 'boolean' ? r.animations : base.animations,
    showTips: typeof r.showTips === 'boolean' ? r.showTips : base.showTips,
    autoDisaster: typeof r.autoDisaster === 'boolean' ? r.autoDisaster : base.autoDisaster,
    assetOverrides: typeof r.assetOverrides === 'boolean' ? r.assetOverrides : base.assetOverrides,
    graphics: r.graphics === 'auto' || r.graphics === 'high' || r.graphics === 'performance'
      ? r.graphics : base.graphics,
    dayNight: typeof r.dayNight === 'boolean' ? r.dayNight : base.dayNight,
    sound: {
      music: snd && typeof snd.music === 'boolean' ? snd.music : base.sound.music,
      ambient: snd && typeof snd.ambient === 'boolean' ? snd.ambient : base.sound.ambient,
      effects: snd && typeof snd.effects === 'boolean' ? snd.effects : base.sound.effects,
      volume: Math.round(clampNum(snd?.volume, 0, 100, base.sound.volume)),
    },
  };
}

/** Archivio minimo: localStorage nel browser, memoria nei test. */
export interface PrefsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

let store: PrefsStore | null = null;
let storeSet = false;
let cache: Prefs | null = null;

function activeStore(): PrefsStore | null {
  if (storeSet) return store;
  try {
    // solo nel browser: in Node (test, scenecheck) non c'è window
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* accesso negato */ }
  return null;
}

/** Per i test: sostituisce l'archivio (null = localStorage se c'è). */
export function setPrefsStore(s: PrefsStore | null): void {
  store = s;
  storeSet = true;
  cache = null;
}

/** Preferenze correnti: lette una volta dall'archivio, poi tenute in memoria. */
export function getPrefs(): Prefs {
  if (cache) return cache;
  let raw: unknown = null;
  try {
    const txt = activeStore()?.getItem(PREFS_KEY) ?? null;
    if (txt) raw = JSON.parse(txt);
  } catch { raw = null; }
  cache = cleanPrefs(raw);
  return cache;
}

/** Salva le preferenze ripulite (campi mancanti = valore corrente) e aggiorna la cache. */
export function savePrefs(raw: unknown): Prefs {
  const next = cleanPrefs(raw, getPrefs());
  cache = next;
  try { activeStore()?.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* spazio pieno o accesso negato */ }
  return next;
}

/** Riporta le preferenze ai valori di riserva. */
export function resetPrefs(): Prefs {
  return savePrefs(DEFAULT_PREFS);
}
