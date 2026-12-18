import type { CustomBuilding } from './city';
import type { ScenarioDef } from './scenarios';

// ---------------------------------------------------------------------------
// Comunità (cap. 35 della guida Prima): codici di condivisione per scambiare
// progetti dell'architetto e scenari tra sindaci, senza server né account.
// Formato: M3K1-B-<base64 JSON> per un edificio semplice, M3K1-B2-<base64 JSON>
// per un progetto a blocchi (Building Architect Plus, WP-08), M3K1-S-<base64
// JSON> per uno scenario semplice, M3K1-S2-<base64 JSON> per uno scenario con
// script a comandi (Scenario Creator, WP-10). I dati vengono sempre rivalidati
// da City al momento dell'import.
// ---------------------------------------------------------------------------

export const SHARE_PREFIX = 'M3K1-';

function b64encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64decode(text: string): string {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Codice di condivisione per un progetto di edificio (Building Architect Plus). */
export function encodeBuildingShare(b: Omit<CustomBuilding, 'id'>): string {
  const prefix = b.design ? `${SHARE_PREFIX}B2-` : `${SHARE_PREFIX}B-`;
  return prefix + b64encode(JSON.stringify(b));
}

/** Codice di condivisione per uno scenario (anche personalizzato); S2- se ha lo script. */
export function encodeScenarioShare(def: ScenarioDef): string {
  const prefix = def.script ? `${SHARE_PREFIX}S2-` : `${SHARE_PREFIX}S-`;
  return prefix + b64encode(JSON.stringify(def));
}

export type SharedItem =
  | { kind: 'building'; data: Partial<CustomBuilding> }
  | { kind: 'scenario'; data: Partial<ScenarioDef> };

/** Decodifica un codice di condivisione; null se il codice non è valido. */
export function decodeShare(code: string): SharedItem | null {
  const text = code.trim().replace(/\s+/g, '');
  if (!text.startsWith(SHARE_PREFIX)) return null;
  const rest = text.slice(SHARE_PREFIX.length);
  let kind: 'building' | 'scenario' | null = null;
  let body = '';
  if (rest.startsWith('B2-')) { kind = 'building'; body = rest.slice(3); }
  else if (rest.startsWith('B-')) { kind = 'building'; body = rest.slice(2); }
  else if (rest.startsWith('S2-')) { kind = 'scenario'; body = rest.slice(3); }
  else if (rest.startsWith('S-')) { kind = 'scenario'; body = rest.slice(2); }
  else return null;
  try {
    const parsed = JSON.parse(b64decode(body)) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (kind === 'building') return { kind, data: parsed as Partial<CustomBuilding> };
    return { kind, data: parsed as Partial<ScenarioDef> };
  } catch {
    return null;
  }
}
