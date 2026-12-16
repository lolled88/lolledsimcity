// ---------------------------------------------------------------------------
// Formato di salvataggio (sempre DEFLATE, per stare comodamente in una colonna
// `bytea` di Postgres anche a mappa piena). Il formato è "knobs" + RLE:
//   4 byte  magic "SC3W"
//   1 byte  versione (2)
//   1 byte  flags (bit0 = deflate, bit1 = knob positions incluse)
//   varint  length(mappa)
//   4 * 65536 byte  levA levB levR levC (contatore di livello per tile, 0..3)
//   mappa   = coppie (varint runs, byte valore) di tile
//   se bit1: 32 knob * (u16 row, u16 col)
// A valle: zlib (node) o DecompressionStream (browser).
// ---------------------------------------------------------------------------

import { TILE } from './constants';
import { KNOB_COUNT } from './city';

const MAGIC = 0x53433357; // SC3W
const VERSION = 2;

const TYPE_CODES: Record<string, number> = { r: 1, c: 2, i: 3, road: 4, wire: 5, pipe: 6 };
const CODE_TYPES: Record<number, string> = { 1: 'r', 2: 'c', 3: 'i', 4: 'road', 5: 'wire', 6: 'pipe' };

export interface SavedKnob {
  row: number;
  col: number;
}

export function encodeCity(types: Uint8Array, levA: Uint8Array, levB: Uint8Array, levR: Uint8Array, levC: Uint8Array, knobs?: SavedKnob[]): Uint8Array {
  // dimensione massima: header + 4 livelli + RLE peggiore (2 byte per tile) + knob
  const buf = new Uint8Array(16 + TILE * 6 + KNOB_COUNT * 4);
  let p = 0;
  const u8 = (v: number) => { buf[p++] = v & 0xff; };
  const u16 = (v: number) => { buf[p++] = (v >> 8) & 0xff; buf[p++] = v & 0xff; };
  const varint = (v: number) => {
    while (v >= 0x80) { buf[p++] = (v & 0x7f) | 0x80; v >>>= 7; }
    buf[p++] = v;
  };
  buf[p++] = (MAGIC >>> 24) & 0xff;
  buf[p++] = (MAGIC >>> 16) & 0xff;
  buf[p++] = (MAGIC >>> 8) & 0xff;
  buf[p++] = MAGIC & 0xff;
  const includeKnobs = !!knobs && knobs.length > 0;
  buf[p++] = VERSION;
  buf[p++] = includeKnobs ? 2 : 0;
  varint(TILE);
  for (const lev of [levA, levB, levR, levC]) {
    for (let i = 0; i < TILE; i++) buf[p++] = lev[i] & 0xff;
  }
  let i = 0;
  while (i < TILE) {
    const v = types[i];
    let run = 1;
    while (i + run < TILE && types[i + run] === v && run < 0x7fffffff) run++;
    varint(run);
    u8(v);
    i += run;
  }
  if (includeKnobs) {
    for (let k = 0; k < KNOB_COUNT; k++) {
      const kk = knobs![k] ?? { row: 0, col: 0 };
      u16(kk.row);
      u16(kk.col);
    }
  }
  return buf.slice(0, p);
}

export interface DecodedCity {
  types: Uint8Array;
  levA: Uint8Array;
  levB: Uint8Array;
  levR: Uint8Array;
  levC: Uint8Array;
  knobs: SavedKnob[];
}

export function decodeCity(buf: Uint8Array): DecodedCity {
  let p = 0;
  const u8 = () => {
    if (p >= buf.length) throw new Error('Salvataggio troncato');
    return buf[p++];
  };
  const readVarint = () => {
    let shift = 0;
    let v = 0;
    for (;;) {
      const b = u8();
      v |= (b & 0x7f) << shift;
      if (!(b & 0x80)) return v >>> 0;
      shift += 7;
      if (shift > 35) throw new Error('Salvataggio corrotto');
    }
  };
  const magic = (u8() << 24) | (u8() << 16) | (u8() << 8) | u8();
  if (magic >>> 0 !== MAGIC) throw new Error('Formato salvataggio non valido');
  const version = u8();
  if (version !== VERSION) throw new Error('Versione salvataggio non supportata: ' + version);
  const flags = u8();
  const len = readVarint();
  if (len !== TILE) throw new Error('Dimensione mappa non compatibile');
  const levels = [new Uint8Array(TILE), new Uint8Array(TILE), new Uint8Array(TILE), new Uint8Array(TILE)];
  for (const lev of levels) {
    for (let i = 0; i < TILE; i++) lev[i] = u8();
  }
  const [levA, levB, levR, levC] = levels;
  const types = new Uint8Array(TILE);
  let i = 0;
  while (i < TILE) {
    const run = readVarint();
    const v = u8();
    if (run === 0) throw new Error('Salvataggio corrotto');
    const end = Math.min(TILE, i + run);
    types.fill(v, i, end);
    i = end;
  }
  const knobs: SavedKnob[] = [];
  if (flags & 2) {
    for (let k = 0; k < KNOB_COUNT; k++) {
      const row = (u8() << 8) | u8();
      const col = (u8() << 8) | u8();
      knobs.push({ row, col });
    }
  }
  return { types, levA, levB, levR, levC, knobs };
}

export function typeToCode(t: string): number {
  return TYPE_CODES[t] ?? 0;
}

export function codeToType(c: number): string {
  return CODE_TYPES[c] ?? 'none';
}

// --- Deflate con API standard (browser + Edge + Node 18+) ------------------
async function throughStream(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const blob = new Blob([data as BlobPart]);
  const res = new Response(blob.stream().pipeThrough(stream));
  const ab = await res.arrayBuffer();
  return new Uint8Array(ab);
}

export async function deflate(data: Uint8Array): Promise<Uint8Array> {
  return throughStream(data, new CompressionStream('deflate'));
}

export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  return throughStream(data, new DecompressionStream('deflate'));
}
