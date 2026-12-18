// ---------------------------------------------------------------------------
// Building Architect Plus (WP-08, cap. 34): progetto di edificio a blocchi.
// Un progetto ha un footprint 1..4 tile, fino a 6 livelli e tre piani di
// modifica (Bottom = base, Left e Right = fianchi). Ogni blocco ha un
// materiale fra 14 tipi e una rotazione fra 4 texture; si aggiungono decal
// (Detail) e props (arredi). Tutto è originale e procedurale: nessun asset
// esterno, nessun nome o dato preso dal gioco originale.
// ---------------------------------------------------------------------------

/** Livelli verticali di un progetto (0..5). */
export const DESIGN_MAX_LEVELS = 6;
/** Misura massima del footprint di un progetto (4×4 tile). */
export const DESIGN_MAX_SIZE = 4;
/** Tetti di blocchi, decal e props per progetto. */
export const DESIGN_MAX_BLOCKS = 192;
export const DESIGN_MAX_DECALS = 48;
export const DESIGN_MAX_PROPS = 16;

export interface DesignMaterial {
  key: string;
  label: string;
  /** colore della parete */
  color: string;
  /** colore del tetto e delle fasce */
  accent: string;
}

/** I 14 materiali dei blocchi (stile, colore e accento). */
export const DESIGN_MATERIALS: DesignMaterial[] = [
  { key: 'brick', label: 'Brick', color: '#a4553e', accent: '#7a3a28' },
  { key: 'stone', label: 'Stone', color: '#9a958c', accent: '#6a655c' },
  { key: 'concrete', label: 'Concrete', color: '#b9b9b4', accent: '#8a8a85' },
  { key: 'glass', label: 'Glass', color: '#8cc4e0', accent: '#4a7a9a' },
  { key: 'steel', label: 'Steel', color: '#7d8a96', accent: '#4e5a66' },
  { key: 'wood', label: 'Wood', color: '#9b6b3e', accent: '#6a4526' },
  { key: 'plaster', label: 'Plaster', color: '#e5dcc8', accent: '#b6ad98' },
  { key: 'tile', label: 'Tile', color: '#c2d6dc', accent: '#8ea6b0' },
  { key: 'metal', label: 'Metal', color: '#6f7b85', accent: '#454f58' },
  { key: 'marble', label: 'Marble', color: '#ece8e0', accent: '#b8b2a6' },
  { key: 'sandstone', label: 'Sandstone', color: '#cdb58a', accent: '#9c845a' },
  { key: 'slate', label: 'Slate', color: '#5c6670', accent: '#38404a' },
  { key: 'terracotta', label: 'Terracotta', color: '#c46a44', accent: '#8e4426' },
  { key: 'modern', label: 'Modern blue', color: '#2f5f8a', accent: '#1c3a58' },
];

/** I 6 decal di Detail. */
export const DESIGN_DECALS = ['windows', 'door', 'awning', 'sign', 'vent', 'frame'] as const;
export type DesignDecalKind = (typeof DESIGN_DECALS)[number];

/** I 5 arredi di Props. */
export const DESIGN_PROPS = ['tree', 'lamp', 'bench', 'car', 'flag'] as const;
export type DesignPropKind = (typeof DESIGN_PROPS)[number];

/** I tre piani di modifica: Bottom (base), Left e Right (fianchi). */
export const DESIGN_PLANES = ['bottom', 'left', 'right'] as const;
export type DesignPlaneName = (typeof DESIGN_PLANES)[number];

export interface DesignBlock {
  /** piano: 0 = Bottom, 1 = Left, 2 = Right */
  p: 0 | 1 | 2;
  /** cella del footprint 0..size-1 */
  r: number;
  c: number;
  /** livello verticale 0..5 */
  l: number;
  /** indice del materiale 0..13 */
  m: number;
  /** rotazione 0..3 (texture del blocco) */
  rot: 0 | 1 | 2 | 3;
}

export interface DesignDecal {
  p: 0 | 1 | 2;
  r: number;
  c: number;
  l: number;
  /** indice del decal 0..5 */
  d: number;
  rot: 0 | 1 | 2 | 3;
}

export interface DesignProp {
  r: number;
  c: number;
  /** indice dell'arredo 0..4 */
  k: number;
  rot: 0 | 1 | 2 | 3;
}

export interface BuildingDesign {
  /** misura del footprint 1..4 tile */
  size: number;
  blocks: DesignBlock[];
  decals: DesignDecal[];
  props: DesignProp[];
}

export interface DesignCell {
  p: 0 | 1 | 2;
  r: number;
  c: number;
  l: number;
}

const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback);
const clampInt = (v: unknown, a: number, b: number, fallback = a): number => Math.max(a, Math.min(b, int(v, fallback)));

/** Progetto vuoto: footprint `size` e nessun blocco. */
export function emptyDesign(size = 1): BuildingDesign {
  return { size: clampInt(size, 1, DESIGN_MAX_SIZE, 1), blocks: [], decals: [], props: [] };
}

export function cloneDesign(d: BuildingDesign): BuildingDesign {
  return {
    size: d.size,
    blocks: d.blocks.map((b) => ({ ...b })),
    decals: d.decals.map((b) => ({ ...b })),
    props: d.props.map((b) => ({ ...b })),
  };
}

/** Chiave di un blocco: piano, cella e livello. */
export function blockKey(b: DesignCell): string {
  return `${b.p}:${b.r}:${b.c}:${b.l}`;
}

/** Valida un progetto letto da un salvataggio, da un codice o da un file: valori rotti riparati. */
export function cleanDesign(raw: unknown, fallbackSize = 1): BuildingDesign {
  const out = emptyDesign(fallbackSize);
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Partial<BuildingDesign>;
  const size = clampInt(r.size, 1, DESIGN_MAX_SIZE, out.size);
  out.size = size;
  const seen = new Set<string>();
  if (Array.isArray(r.blocks)) {
    for (const raw2 of r.blocks) {
      if (!raw2 || typeof raw2 !== 'object') continue;
      const b = raw2 as Partial<DesignBlock>;
      const cell: DesignBlock = {
        p: clampInt(b.p, 0, 2) as 0 | 1 | 2,
        r: clampInt(b.r, 0, size - 1),
        c: clampInt(b.c, 0, size - 1),
        l: clampInt(b.l, 0, DESIGN_MAX_LEVELS - 1),
        m: clampInt(b.m, 0, DESIGN_MATERIALS.length - 1),
        rot: clampInt(b.rot, 0, 3) as 0 | 1 | 2 | 3,
      };
      const k = blockKey(cell);
      if (seen.has(k)) continue;
      if (out.blocks.length >= DESIGN_MAX_BLOCKS) break;
      seen.add(k);
      out.blocks.push(cell);
    }
  }
  if (Array.isArray(r.decals)) {
    const seenD = new Set<string>();
    for (const raw2 of r.decals) {
      if (!raw2 || typeof raw2 !== 'object') continue;
      const d = raw2 as Partial<DesignDecal>;
      const dec: DesignDecal = {
        p: clampInt(d.p, 0, 2) as 0 | 1 | 2,
        r: clampInt(d.r, 0, size - 1),
        c: clampInt(d.c, 0, size - 1),
        l: clampInt(d.l, 0, DESIGN_MAX_LEVELS - 1),
        d: clampInt(d.d, 0, DESIGN_DECALS.length - 1),
        rot: clampInt(d.rot, 0, 3) as 0 | 1 | 2 | 3,
      };
      const k = blockKey(dec);
      if (seenD.has(k)) continue;
      if (out.decals.length >= DESIGN_MAX_DECALS) break;
      seenD.add(k);
      out.decals.push(dec);
    }
  }
  if (Array.isArray(r.props)) {
    for (const raw2 of r.props) {
      if (!raw2 || typeof raw2 !== 'object') continue;
      const p = raw2 as Partial<DesignProp>;
      if (out.props.length >= DESIGN_MAX_PROPS) break;
      out.props.push({
        r: clampInt(p.r, 0, size - 1),
        c: clampInt(p.c, 0, size - 1),
        k: clampInt(p.k, 0, DESIGN_PROPS.length - 1),
        rot: clampInt(p.rot, 0, 3) as 0 | 1 | 2 | 3,
      });
    }
    // un solo arredo per cella: vince il primo
    const seenP = new Set<string>();
    out.props = out.props.filter((p) => {
      const k = `${p.r}:${p.c}`;
      if (seenP.has(k)) return false;
      seenP.add(k);
      return true;
    });
  }
  return out;
}

/** Chiave stabile del progetto (per la cache degli sprite). */
export function designKey(d: BuildingDesign): string {
  const bl = [...d.blocks].sort((a, b) => a.p - b.p || a.r - b.r || a.c - b.c || a.l - b.l)
    .map((b) => `${b.p}${b.r}${b.c}${b.l}${b.m}${b.rot}`).join(',');
  const dc = [...d.decals].sort((a, b) => a.p - b.p || a.r - b.r || a.c - b.c || a.l - b.l)
    .map((b) => `${b.p}${b.r}${b.c}${b.l}${b.d}${b.rot}`).join(',');
  const pr = [...d.props].sort((a, b) => a.r - b.r || a.c - b.c)
    .map((b) => `${b.r}${b.c}${b.k}${b.rot}`).join(',');
  return `${d.size}~${bl}~${dc}~${pr}`;
}

/** Blocco in una cella (piano, riga, colonna, livello), null se vuota. */
export function blockAt(d: BuildingDesign, p: number, r: number, c: number, l: number): DesignBlock | null {
  return d.blocks.find((b) => b.p === p && b.r === r && b.c === c && b.l === l) ?? null;
}

/** Massimo livello usato + 1 (0 se non ci sono blocchi). */
export function designLevelsUsed(d: BuildingDesign): number {
  let max = -1;
  for (const b of d.blocks) if (b.l > max) max = b.l;
  return max + 1;
}

/** Copia il progetto cambiando un blocco (null = toglielo); non modifica l'originale. */
export function withBlock(d: BuildingDesign, cell: DesignCell, block: Omit<DesignBlock, 'p' | 'r' | 'c' | 'l'> | null): BuildingDesign {
  const out = cloneDesign(d);
  const k = blockKey(cell);
  out.blocks = out.blocks.filter((b) => blockKey(b) !== k);
  if (block && out.blocks.length < DESIGN_MAX_BLOCKS) {
    out.blocks.push({
      p: cell.p, r: cell.r, c: cell.c, l: cell.l,
      m: Math.max(0, Math.min(DESIGN_MATERIALS.length - 1, int(block.m))),
      rot: (Math.max(0, Math.min(3, int(block.rot))) as 0 | 1 | 2 | 3),
    });
  }
  return out;
}

/** Riempi un'intera linea della griglia con lo stesso blocco. */
export function withBlockLine(d: BuildingDesign, cells: DesignCell[], block: Omit<DesignBlock, 'p' | 'r' | 'c' | 'l'>): BuildingDesign {
  let out = d;
  for (const cell of cells) out = withBlock(out, cell, block);
  return out;
}

/** Cambia il materiale di più blocchi (Paint fill o pennello). */
export function paintBlocks(d: BuildingDesign, cells: DesignCell[], m: number): BuildingDesign {
  const keys = new Set(cells.map(blockKey));
  const mat = Math.max(0, Math.min(DESIGN_MATERIALS.length - 1, int(m)));
  const out = cloneDesign(d);
  for (const b of out.blocks) if (keys.has(blockKey(b))) b.m = mat;
  return out;
}

/** Mette o toglie un decal nella cella. */
export function withDecal(d: BuildingDesign, cell: DesignCell, decal: { d: number; rot?: number } | null): BuildingDesign {
  const out = cloneDesign(d);
  const k = blockKey(cell);
  out.decals = out.decals.filter((x) => blockKey(x) !== k);
  if (decal && out.decals.length < DESIGN_MAX_DECALS) {
    out.decals.push({
      p: cell.p, r: cell.r, c: cell.c, l: cell.l,
      d: Math.max(0, Math.min(DESIGN_DECALS.length - 1, int(decal.d))),
      rot: (Math.max(0, Math.min(3, int(decal.rot))) as 0 | 1 | 2 | 3),
    });
  }
  return out;
}

/** Mette o toglie un arredo nella cella. */
export function withProp(d: BuildingDesign, r: number, c: number, prop: { k: number; rot?: number } | null): BuildingDesign {
  const out = cloneDesign(d);
  out.props = out.props.filter((x) => x.r !== r || x.c !== c);
  if (prop && out.props.length < DESIGN_MAX_PROPS) {
    out.props.push({
      r, c,
      k: Math.max(0, Math.min(DESIGN_PROPS.length - 1, int(prop.k))),
      rot: (Math.max(0, Math.min(3, int(prop.rot))) as 0 | 1 | 2 | 3),
    });
  }
  return out;
}

/** Ruota il progetto di 90° in senso orario (blocchi, decal e props). */
export function rotateDesign(d: BuildingDesign, dir: 1 | -1 = 1): BuildingDesign {
  const n = d.size;
  const tf = (r: number, c: number): [number, number] => (
    dir === 1 ? [c, n - 1 - r] : [n - 1 - c, r]);
  const out = cloneDesign(d);
  for (const b of out.blocks) { const [r, c] = tf(b.r, b.c); b.r = r; b.c = c; b.rot = ((b.rot + dir + 4) % 4) as 0 | 1 | 2 | 3; }
  for (const x of out.decals) { const [r, c] = tf(x.r, x.c); x.r = r; x.c = c; x.rot = ((x.rot + dir + 4) % 4) as 0 | 1 | 2 | 3; }
  for (const p of out.props) { const [r, c] = tf(p.r, p.c); p.r = r; p.c = c; p.rot = ((p.rot + dir + 4) % 4) as 0 | 1 | 2 | 3; }
  return out;
}

/** Ridimensiona il progetto: taglia blocchi, decal e props fuori dal nuovo footprint. */
export function resizeDesign(d: BuildingDesign, size: number): BuildingDesign {
  const n = clampInt(size, 1, DESIGN_MAX_SIZE, 1);
  const out = cloneDesign(d);
  out.size = n;
  out.blocks = out.blocks.filter((b) => b.r < n && b.c < n);
  out.decals = out.decals.filter((b) => b.r < n && b.c < n);
  out.props = out.props.filter((b) => b.r < n && b.c < n);
  return out;
}

/** Materiale più usato (per il colore dell'icona e degli edifici senza blocchi). */
export function designMainMaterial(d: BuildingDesign): DesignMaterial | null {
  const count = new Map<number, number>();
  for (const b of d.blocks) count.set(b.m, (count.get(b.m) ?? 0) + 1);
  let best = -1, bestN = 0;
  for (const [m, n] of count) if (n > bestN) { best = m; bestN = n; }
  return best >= 0 ? DESIGN_MATERIALS[best] ?? null : null;
}
