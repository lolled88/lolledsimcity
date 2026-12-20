// ---------------------------------------------------------------------------
// Exchange (WP-11, cap. 30): condivisione di città, scenari ed edifici tra
// sindaci. Un elemento caricato ha tipo, nome, descrizione, payload e un
// riepilogo breve per l'elenco. Le regole e la validazione stanno qui (pure,
// usate dalla API e dai test):
//   - scenario e edificio viaggiano come codice di condivisione M3K1-…,
//     rivalidato e ricodificato (M3K1-S2-… per gli scenari con script);
//   - una città viaggia come mappa DEFLATE in base64 + stato JSON: la mappa
//     deve decodificarsi e combaciare con il lotto (plotW × plotH settori).
// ---------------------------------------------------------------------------
import type { City } from './city';
import type { CityState } from './persist';
import { bytesToBase64, encodeCitySave, stateOf, base64ToBytes } from './persist';
import { decodeCity, inflate } from './codec';
import { MAX_LOT_AREA, MAX_PLOT, SECTOR_H, SECTOR_W } from './constants';
import { cleanScenarioDef } from './scenarios';
import { cleanCustomBuilding } from './customBuilding';
import { decodeShare, encodeBuildingShare, encodeScenarioShare } from './share';

export const EXCHANGE_KINDS = ['city', 'scenario', 'building'] as const;
export type ExchangeKind = (typeof EXCHANGE_KINDS)[number];

/** Limiti di un elemento di Exchange. */
export const EXCHANGE_LIMITS = {
  nameMin: 2,
  nameMax: 40,
  descMax: 160,
  queryMax: 40,
  pageSize: 12,
  codeMax: 24_000,
  blobMax: 1_200_000,
  stateMax: 200_000,
  uploadsPerHour: 20,
} as const;

/** Riepilogo breve di un elemento (per l'elenco e la ricerca). */
export interface ExchangeSummary {
  detail: string;
  months?: number;
  reward?: number;
  script?: boolean;
  size?: number;
  cost?: number;
  population?: number;
  year?: number;
  plotW?: number;
  plotH?: number;
}

/** Contenuto condiviso: codice per scenari/edifici, mappa e stato per le città. */
export interface ExchangePayload {
  code?: string;
  blob?: string;
  state?: Partial<CityState>;
  plotW?: number;
  plotH?: number;
}

export interface ExchangeUpload {
  kind: ExchangeKind;
  name: string;
  description: string;
  payload: ExchangePayload;
  summary: ExchangeSummary;
}

/** Elemento letto dall'elenco della API. */
export interface ExchangeItem {
  id: string;
  kind: ExchangeKind;
  name: string;
  description: string;
  summary: ExchangeSummary;
  downloads: number;
  created_at: string;
  author: string;
  mine: boolean;
}

export function isExchangeKind(v: unknown): v is ExchangeKind {
  return typeof v === 'string' && (EXCHANGE_KINDS as readonly string[]).includes(v);
}

/** Parametri di ricerca e pagina ripuliti (tipo, testo 40 caratteri, pagina 1..500). */
export function cleanExchangeQuery(raw: { kind?: unknown; q?: unknown; page?: unknown }): {
  kind: ExchangeKind | null; q: string; page: number;
} {
  const kind = isExchangeKind(raw.kind) ? raw.kind : null;
  const q = typeof raw.q === 'string' ? raw.q.trim().slice(0, EXCHANGE_LIMITS.queryMax) : '';
  const p = Number(raw.page);
  const page = Number.isFinite(p) && p >= 1 ? Math.min(500, Math.floor(p)) : 1;
  return { kind, q, page };
}

/** Pattern LIKE sicuro per la ricerca (%, _ e \ escapati). */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

/** Pagina dell'elenco riportata in 1..pages (dopo un Delete l'ultima pagina può sparire). */
export function clampExchangePage(page: number, pages: number): number {
  const total = Math.max(1, Math.floor(Number.isFinite(pages) ? pages : 1));
  const p = Math.floor(Number.isFinite(page) ? page : 1);
  return Math.max(1, Math.min(total, p));
}

/** Stato di una città condivisa pronto per l'import: niente legami con i vicini della regione di origine. */
export function cleanSharedCityState(raw: unknown): Partial<CityState> {
  const st = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Partial<CityState>) } : {};
  st.connections = [];
  st.contracts = [];
  st.deals = { power: 0, water: 0, garbage: 0 };
  st.dealsSince = 0;
  st.activeDisaster = null;
  return st;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Valida un caricamento su Exchange (nome, descrizione, payload del tipo scelto)
 * e restituisce l'elemento normalizzato con il suo riepilogo.
 */
export async function validateExchangeUpload(raw: unknown):
Promise<{ ok: boolean; message?: string; item?: ExchangeUpload }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, message: 'Invalid upload.' };
  const r = raw as Record<string, unknown>;
  if (!isExchangeKind(r.kind)) return { ok: false, message: 'Choose what to share: a city, a scenario or a building.' };
  const kind = r.kind;
  const name = typeof r.name === 'string' ? r.name.trim() : '';
  if (name.length < EXCHANGE_LIMITS.nameMin || name.length > EXCHANGE_LIMITS.nameMax) {
    return { ok: false, message: `Name must be ${EXCHANGE_LIMITS.nameMin}-${EXCHANGE_LIMITS.nameMax} characters.` };
  }
  const description = typeof r.description === 'string' ? r.description.trim().slice(0, EXCHANGE_LIMITS.descMax) : '';
  const payload = r.payload && typeof r.payload === 'object' && !Array.isArray(r.payload)
    ? (r.payload as Record<string, unknown>) : {};

  if (kind === 'scenario') {
    const code = typeof payload.code === 'string' ? payload.code.trim() : '';
    if (!code || code.length > EXCHANGE_LIMITS.codeMax) return { ok: false, message: 'Scenario share code is missing or too long.' };
    const item = decodeShare(code);
    if (!item || item.kind !== 'scenario') return { ok: false, message: 'Invalid scenario share code.' };
    const clean = cleanScenarioDef(item.data);
    if (!clean.ok || !clean.def) return { ok: false, message: clean.message ?? 'Invalid scenario.' };
    const finalCode = encodeScenarioShare(clean.def);
    if (finalCode.length > EXCHANGE_LIMITS.codeMax) return { ok: false, message: 'Scenario share code is too long.' };
    return {
      ok: true,
      item: {
        kind, name, description,
        payload: { code: finalCode },
        summary: {
          detail: `${clean.def.months} months · reward § ${clean.def.reward.toLocaleString('en-US')}${clean.def.script ? ' · script' : ''}`,
          months: clean.def.months,
          reward: clean.def.reward,
          script: !!clean.def.script,
        },
      },
    };
  }

  if (kind === 'building') {
    const code = typeof payload.code === 'string' ? payload.code.trim() : '';
    if (!code || code.length > EXCHANGE_LIMITS.codeMax) return { ok: false, message: 'Building share code is missing or too long.' };
    const item = decodeShare(code);
    if (!item || item.kind !== 'building') return { ok: false, message: 'Invalid building share code.' };
    const clean = cleanCustomBuilding(item.data);
    if (!clean.ok || !clean.value) return { ok: false, message: clean.message ?? 'Invalid building design.' };
    const finalCode = encodeBuildingShare(clean.value);
    if (finalCode.length > EXCHANGE_LIMITS.codeMax) return { ok: false, message: 'Building share code is too long.' };
    return {
      ok: true,
      item: {
        kind, name, description,
        payload: { code: finalCode },
        summary: {
          detail: `${clean.value.size}×${clean.value.size} · height ${clean.value.height} · § ${clean.value.cost.toLocaleString('en-US')}${clean.value.design ? ' · block design' : ''}`,
          size: clean.value.size,
          cost: clean.value.cost,
        },
      },
    };
  }

  // città: mappa DEFLATE in base64 + stato JSON + misura del lotto
  const blob = typeof payload.blob === 'string' ? payload.blob.trim() : '';
  if (!blob || blob.length > EXCHANGE_LIMITS.blobMax || !BASE64_RE.test(blob)) {
    return { ok: false, message: 'City map data is missing or invalid.' };
  }
  const st = payload.state && typeof payload.state === 'object' && !Array.isArray(payload.state)
    ? (payload.state as Partial<CityState>) : null;
  if (!st) return { ok: false, message: 'City state is missing.' };
  if (JSON.stringify(st).length > EXCHANGE_LIMITS.stateMax) return { ok: false, message: 'City state is too large.' };
  const plotW = Number(payload.plotW);
  const plotH = Number(payload.plotH);
  if (!Number.isInteger(plotW) || !Number.isInteger(plotH) || plotW < 1 || plotH < 1 ||
      plotW > MAX_PLOT || plotH > MAX_PLOT || plotW * plotH > MAX_LOT_AREA) {
    return { ok: false, message: 'Invalid city lot size.' };
  }
  let width = 0, height = 0;
  try {
    const bytes = base64ToBytes(blob);
    if (!bytes.length || bytes.length > 3_000_000) return { ok: false, message: 'City map data is too large.' };
    const decoded = decodeCity(await inflate(bytes));
    width = decoded.width;
    height = decoded.height;
  } catch {
    return { ok: false, message: 'Invalid city map data.' };
  }
  if (width !== plotW * SECTOR_W || height !== plotH * SECTOR_H) {
    return { ok: false, message: 'The city map does not match its lot size.' };
  }
  const popRaw = st.stats && typeof st.stats === 'object' ? st.stats.population : 0;
  const population = typeof popRaw === 'number' && Number.isFinite(popRaw) ? Math.round(popRaw) : 0;
  const year = typeof st.year === 'number' && Number.isFinite(st.year) ? Math.round(st.year) : 0;
  return {
    ok: true,
    item: {
      kind, name, description,
      payload: { blob, state: st, plotW, plotH },
      summary: {
        detail: `${plotW}×${plotH} sectors · ${population.toLocaleString('en-US')} residents · ${year}`,
        population, year, plotW, plotH,
      },
    },
  };
}

/** Mappa DEFLATE in base64 + stato di una città, pronti per il caricamento su Exchange. */
export async function buildCityShare(city: City): Promise<{ blob: string; state: CityState; plotW: number; plotH: number }> {
  const bytes = await encodeCitySave(city);
  return { blob: bytesToBase64(bytes), state: stateOf(city), plotW: city.plotW, plotH: city.plotH };
}

/** Mappa di una città condivisa decodificata (larghezza e altezza in tile) o null. */
export async function cityShareSize(blob: string): Promise<{ width: number; height: number } | null> {
  try {
    const decoded = decodeCity(await inflate(base64ToBytes(blob)));
    return { width: decoded.width, height: decoded.height };
  } catch {
    return null;
  }
}
