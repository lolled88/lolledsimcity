// ---------------------------------------------------------------------------
// Fase 4 (opzionale) — loader locale "bring your own assets": chiavi logiche e
// regole per usare PNG scelti dall'utente al posto degli sprite procedurali.
// Nessun asset è incluso nel repository: chi gioca carica i propri file da una
// cartella locale, solo in sviluppo e mai attivo di default in produzione.
// L'utente è responsabile di possedere il gioco e di non ridistribuire i file.
// ---------------------------------------------------------------------------

export const ASSET_OVERRIDE_LIMITS = {
  /** numero massimo di immagini di override caricate */
  maxEntries: 512,
  /** lato massimo (px) di ogni PNG */
  maxSide: 1024,
  /** byte massimi per PNG */
  maxBytes: 512 * 1024,
  /** unica estensione ammessa */
  extension: '.png',
} as const;

/** Immagine di override pronta per il disegno (immagine o canvas del browser). */
export interface OverrideBitmap {
  source: CanvasImageSource;
  width: number;
  height: number;
}

const ZONES = ['r', 'c', 'i'];

function intIn(s: string, lo: number, hi: number): boolean {
  if (!/^\d{1,2}$/.test(s)) return false;
  const n = Number(s);
  return n >= lo && n <= hi;
}

/** Chiave logica di zona: zone.<r|c|i>.<1..4>.<0..15>. */
export function zoneOverrideKey(zone: string, level: number, variant: number, variants = 16): string {
  const lvl = Math.max(1, Math.min(4, Math.round(level)));
  const vr = ((Math.round(variant) % variants) + variants) % variants;
  return `zone.${zone}.${lvl}.${vr}`;
}

/** Chiave logica di edificio: building.<chiave>.<1..4>. */
export function buildingOverrideKey(key: string, size: number): string {
  return `building.${key}.${Math.max(1, Math.min(4, Math.round(size)))}`;
}

/** Chiave logica di fattoria: farm.<1..2>.<0..3>. */
export function farmOverrideKey(level: number, variant: number): string {
  const lvl = Math.round(level) <= 1 ? 1 : 2;
  const vr = ((Math.round(variant) % 4) + 4) % 4;
  return `farm.${lvl}.${vr}`;
}

/** Chiave logica di lotto: lot.<r|c|i>.<1..4>.<colonne 1..4>x<righe 1..4>.<0..15>. */
export function lotOverrideKey(
  zone: string, level: number, cols: number, rows: number, variant: number, variants = 16,
): string {
  const lvl = Math.max(1, Math.min(4, Math.round(level)));
  const w = Math.max(1, Math.min(4, Math.round(cols)));
  const h = Math.max(1, Math.min(4, Math.round(rows)));
  const vr = ((Math.round(variant) % variants) + variants) % variants;
  return `lot.${zone}.${lvl}.${w}x${h}.${vr}`;
}

/** Vero se la stringa è una chiave logica valida del loader locale. */
export function isOverrideKey(key: string): boolean {
  if (typeof key !== 'string' || key.length < 6 || key.length > 64) return false;
  const p = key.split('.');
  if (p[0] === 'zone') return p.length === 4 && ZONES.includes(p[1]) && intIn(p[2], 1, 4) && intIn(p[3], 0, 15);
  if (p[0] === 'lot') {
    if (p.length !== 5 || !ZONES.includes(p[1]) || !intIn(p[2], 1, 4) || !intIn(p[4], 0, 15)) return false;
    return /^[1-4]x[1-4]$/.test(p[3]);
  }
  if (p[0] === 'building') return p.length === 3 && /^[a-z0-9_]{1,24}$/.test(p[1]) && intIn(p[2], 1, 4);
  if (p[0] === 'farm') return p.length === 3 && intIn(p[1], 1, 2) && intIn(p[2], 0, 3);
  return false;
}

/** Nome di file sicuro: solo il nome (niente cartelle né risalite) con estensione .png. */
export function safeOverrideFileName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const base = name.trim().split(/[\\/]/).pop() ?? '';
  if (!base || base.length > 96) return null;
  if (!/^[A-Za-z0-9._ -]+$/.test(base)) return null;
  if (base.includes('..')) return null;
  if (!base.toLowerCase().endsWith(ASSET_OVERRIDE_LIMITS.extension)) return null;
  return base;
}

/** Chiave logica ricavata dal nome di un PNG: zone.r.1.0.png → zone.r.1.0. */
export function overrideKeyFromFileName(name: unknown): string | null {
  const base = safeOverrideFileName(name);
  if (!base) return null;
  const key = base.slice(0, base.length - ASSET_OVERRIDE_LIMITS.extension.length);
  return isOverrideKey(key) ? key : null;
}

/**
 * Ripulisce un manifest (oggetto chiave → file, oppure elenco di nomi di file):
 * tiene solo chiavi valide e nomi sicuri, scarta il resto, massimo maxEntries.
 */
export function cleanOverrideManifest(raw: unknown, maxEntries: number = ASSET_OVERRIDE_LIMITS.maxEntries): Record<string, string> {
  const out: Record<string, string> = {};
  const max = Math.max(1, Math.min(ASSET_OVERRIDE_LIMITS.maxEntries, Math.round(maxEntries)));
  const add = (key: string, file: unknown) => {
    if (Object.keys(out).length >= max) return;
    const safe = safeOverrideFileName(file);
    if (!safe || !isOverrideKey(key)) return;
    out[key] = safe;
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const key = overrideKeyFromFileName(item);
      if (key) add(key, item);
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) add(k.trim(), v);
  }
  return out;
}

/**
 * Vero se il loader locale è ammesso: sempre in sviluppo (NODE_ENV diverso da
 * production) e in produzione solo su localhost. Sul sito pubblicato resta spento.
 */
export function overrideAllowed(env: { nodeEnv?: string; host?: string } = {}): boolean {
  if ((env.nodeEnv ?? '') !== 'production') return true;
  const h = (env.host ?? '').trim().toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost');
}

const overrides = new Map<string, OverrideBitmap>();

/** Registra (o sostituisce) l'immagine di override di una chiave logica. */
export function setOverride(key: string, bitmap: OverrideBitmap | null): boolean {
  if (bitmap === null) {
    overrides.delete(key);
    return isOverrideKey(key);
  }
  if (!isOverrideKey(key)) return false;
  if (!overrides.has(key) && overrides.size >= ASSET_OVERRIDE_LIMITS.maxEntries) return false;
  overrides.set(key, bitmap);
  return true;
}

/** Immagine di override per la chiave, oppure null (si usa lo sprite procedurale). */
export function getOverride(key: string): OverrideBitmap | null {
  return overrides.get(key) ?? null;
}

/** Toglie tutti gli override: si torna agli sprite procedurali. */
export function clearOverrides(): void {
  overrides.clear();
}

/** Quante immagini di override sono registrate. */
export function overrideCount(): number {
  return overrides.size;
}
