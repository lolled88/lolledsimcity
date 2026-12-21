// ---------------------------------------------------------------------------
// Formato di salvataggio (sempre DEFLATE, per stare comodamente in una colonna
// `bytea` di Postgres anche a mappa piena). Il formato è "knobs" + RLE:
//   4 byte  magic "SC3W"
//   1 byte  versione (8; il decoder accetta anche la 2, la 3, la 4, la 5, la 6 e la 7)
//           dalla 8 i tipi di tile (types) sono a 2 byte (catalogo degli edifici ×10)
//   1 byte  flags (bit0 = deflate, bit1 = knob, bit2 = terreno modificato, bit3 = condutture, bit4 = elettricità, bit5 = metropolitana)
//   se versione 6: varint width, varint height (mappa anche rettangolare, es. 512×256)
//   varint  length(mappa)
//   4 * width*height byte  levA levB levR levC (contatore di livello per tile, 0..3)
//   mappa   = coppie (varint runs, byte valore) di tile
//   se bit3: RLE delle condutture (1 = tubo dell'acqua sotterraneo)
//   se bit4: RLE dell'elettricità (1 = linea elettrica)
//   se bit5: RLE della metropolitana (1 = binario sotterraneo)
//   se bit1: 32 knob * (u16 row, u16 col)
//   se bit2: RLE dei tipi di terreno + RLE delle altezze (0..255)
// A valle: zlib (node) o DecompressionStream (browser).
// ---------------------------------------------------------------------------

import { MAP_W, MAP_H } from './constants';
import { KNOB_COUNT } from './city';

const MAGIC = 0x53433357; // SC3W
const VERSION = 8;
const MAX_DIM = 1024;
const VERSION_MIN = 2;
const F_TERRAIN = 4;
const F_PIPES = 8;
const F_WIRES = 16;
const F_SUBWAY = 32;

export interface SavedTerrain {
  tiles: Uint8Array;
  height: Float32Array;
}

const TYPE_CODES: Record<string, number> = { r: 1, c: 2, i: 3, road: 4, wire: 5, pipe: 6 };
const CODE_TYPES: Record<number, string> = { 1: 'r', 2: 'c', 3: 'i', 4: 'road', 5: 'wire', 6: 'pipe' };

export interface SavedKnob {
  row: number;
  col: number;
}

export function encodeCity(
  types: Uint8Array | Uint16Array, levA: Uint8Array, levB: Uint8Array, levR: Uint8Array, levC: Uint8Array,
  knobs?: SavedKnob[], terrain?: SavedTerrain, pipes?: Uint8Array, wires?: Uint8Array,
  width = MAP_W, height = MAP_H, subway?: Uint8Array,
): Uint8Array {
  const W = Math.max(1, Math.round(width));
  const H = Math.max(1, Math.round(height));
  const TILE = W * H;
  // dimensione massima: header + 4 livelli + RLE peggiore (2 byte per tile) * 5 + knob
  const buf = new Uint8Array(32 + TILE * 16 + KNOB_COUNT * 4);
  let p = 0;
  const u8 = (v: number) => { buf[p++] = v & 0xff; };
  const u16 = (v: number) => { buf[p++] = (v >> 8) & 0xff; buf[p++] = v & 0xff; };
  const varint = (v: number) => {
    while (v >= 0x80) { buf[p++] = (v & 0x7f) | 0x80; v >>>= 7; }
    buf[p++] = v;
  };
  const rle = (vals: ArrayLike<number>, get: (i: number) => number, wide = false) => {
    let i = 0;
    while (i < vals.length) {
      const v = get(i);
      let run = 1;
      while (i + run < vals.length && get(i + run) === v && run < 0x7fffffff) run++;
      varint(run);
      if (wide) u16(v);
      else u8(v);
      i += run;
    }
  };
  buf[p++] = (MAGIC >>> 24) & 0xff;
  buf[p++] = (MAGIC >>> 16) & 0xff;
  buf[p++] = (MAGIC >>> 8) & 0xff;
  buf[p++] = MAGIC & 0xff;
  const includeKnobs = !!knobs && knobs.length > 0;
  const includeTerrain = !!terrain;
  let includePipes = false;
  if (pipes) for (let i = 0; i < TILE; i++) if (pipes[i]) { includePipes = true; break; }
  let includeWires = false;
  if (wires) for (let i = 0; i < TILE; i++) if (wires[i]) { includeWires = true; break; }
  let includeSubway = false;
  if (subway) for (let i = 0; i < TILE; i++) if (subway[i]) { includeSubway = true; break; }
  buf[p++] = VERSION;
  buf[p++] = (includeKnobs ? 2 : 0) | (includeTerrain ? F_TERRAIN : 0) |
    (includePipes ? F_PIPES : 0) | (includeWires ? F_WIRES : 0) | (includeSubway ? F_SUBWAY : 0);
  varint(W);
  varint(H);
  varint(TILE);
  for (const lev of [levA, levB, levR, levC]) {
    for (let i = 0; i < TILE; i++) buf[p++] = lev[i] & 0xff;
  }
  rle(types, (i) => types[i], true);
  if (includePipes) rle(pipes!, (i) => pipes![i]);
  if (includeWires) rle(wires!, (i) => wires![i]);
  if (includeSubway) rle(subway!, (i) => subway![i]);
  if (includeKnobs) {
    for (let k = 0; k < KNOB_COUNT; k++) {
      const kk = knobs![k] ?? { row: 0, col: 0 };
      u16(kk.row);
      u16(kk.col);
    }
  }
  if (terrain) {
    rle(terrain.tiles, (i) => terrain.tiles[i]);
    rle(terrain.height, (i) => Math.max(0, Math.min(255, Math.round(terrain.height[i] * 255))));
  }
  return buf.slice(0, p);
}

export interface DecodedCity {
  types: Uint16Array;
  levA: Uint8Array;
  levB: Uint8Array;
  levR: Uint8Array;
  levC: Uint8Array;
  knobs: SavedKnob[];
  terrain?: SavedTerrain;
  /** condutture dell'acqua sotterranee (1 = tubo) */
  pipes?: Uint8Array;
  /** linee elettriche (1 = palo/linea) */
  wires?: Uint8Array;
  /** binari della metropolitana sotterranea (1 = binario) */
  subway?: Uint8Array;
  /** dimensioni della mappa decodificata (in tile) */
  width: number;
  height: number;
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
  if (version < VERSION_MIN || version > VERSION) throw new Error('Versione salvataggio non supportata: ' + version);
  const flags = u8();
  let width = 256;
  let height = 256;
  if (version >= 6) {
    width = readVarint();
    height = readVarint();
    if (width < 16 || height < 16 || width > MAX_DIM || height > MAX_DIM) throw new Error('Dimensione mappa non valida');
  }
  const TILE = width * height;
  const len = readVarint();
  if (len !== TILE) throw new Error('Dimensione mappa non compatibile');
  const levels = [new Uint8Array(TILE), new Uint8Array(TILE), new Uint8Array(TILE), new Uint8Array(TILE)];
  for (const lev of levels) {
    for (let i = 0; i < TILE; i++) lev[i] = u8();
  }
  const [levA, levB, levR, levC] = levels;
  const readRle = (out: { [i: number]: number }, wide = false) => {
    let i = 0;
    while (i < TILE) {
      const run = readVarint();
      const v = wide ? ((u8() << 8) | u8()) : u8();
      if (run === 0) throw new Error('Salvataggio corrotto');
      const end = Math.min(TILE, i + run);
      for (let k = i; k < end; k++) out[k] = v;
      i = end;
    }
  };
  // dalla versione 8 i tipi sono a 2 byte; i blob vecchi (1 byte) si leggono lo stesso
  const types = new Uint16Array(TILE);
  readRle(types, version >= 8);
  let pipes: Uint8Array | undefined;
  if (version >= 4 && (flags & F_PIPES)) {
    pipes = new Uint8Array(TILE);
    readRle(pipes);
  }
  let wires: Uint8Array | undefined;
  if (version >= 5 && (flags & F_WIRES)) {
    wires = new Uint8Array(TILE);
    readRle(wires);
  }
  let subway: Uint8Array | undefined;
  if (version >= 7 && (flags & F_SUBWAY)) {
    subway = new Uint8Array(TILE);
    readRle(subway);
  }
  const knobs: SavedKnob[] = [];
  if (flags & 2) {
    for (let k = 0; k < KNOB_COUNT; k++) {
      const row = (u8() << 8) | u8();
      const col = (u8() << 8) | u8();
      knobs.push({ row, col });
    }
  }
  let terrain: SavedTerrain | undefined;
  if (version >= 3 && (flags & F_TERRAIN)) {
    const tiles = new Uint8Array(TILE);
    readRle(tiles);
    const hq = new Uint8Array(TILE);
    readRle(hq);
    const height = new Float32Array(TILE);
    for (let i = 0; i < TILE; i++) height[i] = hq[i] / 255;
    terrain = { tiles, height };
  }
  return { types, levA, levB, levR, levC, knobs, terrain, pipes, wires, subway, width, height };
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
