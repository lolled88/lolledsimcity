// ---------------------------------------------------------------------------
// Geometria pura delle strade in coordinate schermo del tile isometrico:
// superfici inclinate (rampa/ponte obliquo) verso le strade vicine più alte,
// rami dell'asfalto, strisce pedonali, muri di sostegno e forme del
// trascinamento (linee e rettangoli). Usata da iso.ts e dai test Node.
// ---------------------------------------------------------------------------

export interface Point {
  x: number;
  y: number;
}

export interface TileStamp {
  /** centro del rombo del tile (alla quota del tile) */
  sx: number;
  sy: number;
  ha: number;
  hb: number;
}

/** Sollevamento degli angoli del tile in px (positivo verso l'alto). */
export interface CornerLifts {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_LIFT: CornerLifts = { top: 0, right: 0, bottom: 0, left: 0 };

/** Carreggiata: fascia centrale dell'arco del tile (20%..80%), il resto è marciapiede. */
export const LANE_IN = 0.2;
export const LANE_OUT = 0.8;

/** Angoli toccati da ciascun arco: ordine conn 0=(r-1,c), 1=(r,c+1), 2=(r+1,c), 3=(r,c-1). */
const EDGE_CORNERS: [keyof CornerLifts, keyof CornerLifts][] = [
  ['top', 'right'], ['right', 'bottom'], ['bottom', 'left'], ['left', 'top'],
];

/**
 * Rampa/ponte obliquo: l'arco condiviso con una strada vicina più alta sale
 * alla quota del vicino (il massimo tra i due archi che toccano l'angolo), così
 * la strada scende/sale inclinata invece di andare giù verticalmente.
 */
export function cornerLifts(
  step: number,
  conn: boolean[],
  neighborSteps: [number, number, number, number],
  elevStep: number,
): CornerLifts {
  const l: CornerLifts = { top: 0, right: 0, bottom: 0, left: 0 };
  for (let k = 0; k < 4; k++) {
    if (!conn[k]) continue;
    const d = Math.max(0, neighborSteps[k] - step) * elevStep;
    if (d <= 0) continue;
    const [c1, c2] = EDGE_CORNERS[k];
    l[c1] = Math.max(l[c1], d);
    l[c2] = Math.max(l[c2], d);
  }
  return l;
}

/** Il tile è inclinato (almeno un angolo sollevato)? */
export function isLifted(lift: CornerLifts): boolean {
  return lift.top > 0.2 || lift.right > 0.2 || lift.bottom > 0.2 || lift.left > 0.2;
}

/**
 * Punto della superficie stradale in coordinate (a,b) del tile:
 * a va da 0 (lato Nord) a 1 (lato Sud), b da 0 (lato Ovest) a 1 (lato Est).
 * I quattro angoli: top (0,0), right (0,1), bottom (1,1), left (1,0).
 */
export function surfacePoint(st: TileStamp, lift: CornerLifts, a: number, b: number): Point {
  const l0 = lift.top + (lift.right - lift.top) * b;
  const l1 = lift.left + (lift.bottom - lift.left) * b;
  const l = l0 + (l1 - l0) * a;
  return { x: st.sx + (b - a) * st.ha, y: st.sy + (a + b - 1) * st.hb - l };
}

/** Rettangolo [a0..a1] × [b0..b1] sulla superficie stradale. */
export function surfaceRect(st: TileStamp, lift: CornerLifts, a0: number, b0: number, a1: number, b1: number): Point[] {
  return [
    surfacePoint(st, lift, a0, b0),
    surfacePoint(st, lift, a0, b1),
    surfacePoint(st, lift, a1, b1),
    surfacePoint(st, lift, a1, b0),
  ];
}

export interface LaneArm {
  k: number;
  /** estremi in coordinate (a,b) del rettangolo dell'asfalto */
  a0: number;
  b0: number;
  a1: number;
  b1: number;
}

/**
 * Rami dell'asfalto verso gli archi collegati (dal bordo al centro del tile).
 * `width` scala la larghezza della carreggiata (1 = strada normale, <1 strada
 * stretta, >1 superstrada) lasciando il centro della corsia fermo a 0.5.
 */
export function laneArms(conn: boolean[], width = 1): LaneArm[] {
  const w0 = 0.5 - (0.5 - LANE_IN) * width;
  const w1 = 0.5 + (LANE_OUT - 0.5) * width;
  const defs: [number, number, number, number][] = [
    [0, w0, 0.5, w1],
    [w0, 0.5, w1, 1],
    [0.5, w0, 1, w1],
    [w0, 0, w1, 0.5],
  ];
  const out: LaneArm[] = [];
  for (let k = 0; k < 4; k++) {
    if (!conn[k]) continue;
    const [a0, b0, a1, b1] = defs[k];
    out.push({ k, a0, b0, a1, b1 });
  }
  return out;
}

/** Punto sul braccio k: s = 0 sull'arco, s = 1 al centro del tile; w lungo l'arco. */
export function armPoint(st: TileStamp, lift: CornerLifts, k: number, s: number, w: number): Point {
  let a: number;
  let b: number;
  switch (k & 3) {
    case 0: a = 0.5 * s; b = 0.5 + w; break;
    case 1: a = 0.5 + w; b = 1 - 0.5 * s; break;
    case 2: a = 1 - 0.5 * s; b = 0.5 + w; break;
    default: a = 0.5 + w; b = 0.5 * s; break;
  }
  return surfacePoint(st, lift, a, b);
}

/**
 * Strisce pedonali (zebra) sull'arco k: barre allungate lungo la direzione
 * della strada, ripetute lungo il bordo dentro la carreggiata.
 */
export function crosswalk(st: TileStamp, lift: CornerLifts, k: number, count = 4, width = 1): [Point, Point][] {
  const out: [Point, Point][] = [];
  const spread = 0.4 * width;
  const s0 = 0.14;
  const s1 = 0.44;
  for (let i = 0; i < count; i++) {
    const w = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
    out.push([armPoint(st, lift, k, s0, w), armPoint(st, lift, k, s1, w)]);
  }
  return out;
}

/** Muro di sostegno lungo l'arco k (verso un vicino più basso non stradale), giù di drop px. */
export function wallFace(st: TileStamp, k: number, drop: number): [Point, Point, Point, Point] {
  const corners: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
  const c1 = corners[k & 3];
  const c2 = corners[(k + 1) & 3];
  const p1 = surfacePoint(st, NO_LIFT, c1[0], c1[1]);
  const p2 = surfacePoint(st, NO_LIFT, c2[0], c2[1]);
  return [p1, p2, { x: p2.x, y: p2.y + drop }, { x: p1.x, y: p1.y + drop }];
}

/** Forme del trascinamento: linea (strade, reti, paesaggio) o rettangolo (zone, ruspa). */
export function dragTiles(shape: 'line' | 'rect', r0: number, c0: number, r1: number, c1: number): [number, number][] {
  const out: [number, number][] = [];
  if (shape === 'rect') {
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) out.push([r, c]);
    }
    return out;
  }
  // linea orthogonale connessa (a gradini): mai tile isolati in diagonale
  const dr = Math.abs(r1 - r0);
  const dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1;
  const sc = c0 < c1 ? 1 : -1;
  let err = dc - dr;
  let r = r0;
  let c = c0;
  for (;;) {
    out.push([r, c]);
    if (r === r1 && c === c1) break;
    const e2 = 2 * err;
    const stepC = e2 > -dr;
    const stepR = e2 < dc;
    if (stepC) { err -= dr; c += sc; }
    if (stepR) {
      if (stepC) out.push([r, c]);
      err += dc;
      r += sr;
    }
  }
  return out;
}
