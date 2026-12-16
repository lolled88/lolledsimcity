// ---------------------------------------------------------------------------
// Geometria pura della segnaletica e delle rampe stradali, in coordinate
// schermo del tile isometrico. Usata da iso.ts e verificata dai test Node.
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

/** Carreggiata: fascia centrale dell'arco del tile (20%..80%), il resto è marciapiede. */
export const LANE_IN = 0.2;
export const LANE_OUT = 0.8;

export function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * I 4 archi del rombo nello stesso ordine di conn:
 * 0 = N-E verso (r-1,c), 1 = E-S verso (r,c+1), 2 = S-W verso (r+1,c), 3 = W-N verso (r,c-1).
 * Gli archi 1 e 2 sono quelli visibili in primo piano.
 */
export function edgeOf(st: TileStamp, k: number): [Point, Point] {
  const { sx, sy, ha, hb } = st;
  switch (k & 3) {
    case 0: return [{ x: sx, y: sy - hb }, { x: sx + ha, y: sy }];
    case 1: return [{ x: sx + ha, y: sy }, { x: sx, y: sy + hb }];
    case 2: return [{ x: sx, y: sy + hb }, { x: sx - ha, y: sy }];
    default: return [{ x: sx - ha, y: sy }, { x: sx, y: sy - hb }];
  }
}

/**
 * Strisce pedonali (zebra) sull'arco k: barre allungate lungo la direzione
 * della strada (asse arco→centro) e ripetute lungo il bordo, dentro la carreggiata.
 */
export function crosswalk(st: TileStamp, k: number, count = 4): [Point, Point][] {
  const [a, b] = edgeOf(st, k);
  const mid = lerpPoint(a, b, 0.5);
  const axis = { x: st.sx - mid.x, y: st.sy - mid.y };
  const out: [Point, Point][] = [];
  const spread = 0.4; // larghezza complessiva della zebra, in frazione dell'arco
  const p0 = 0.14; // inizio della striscia dall'arco verso il centro del tile
  const p1 = 0.44; // fine (prima dell'incrocio)
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
    const base = lerpPoint(a, b, 0.5 + u);
    out.push([
      { x: base.x + axis.x * p0, y: base.y + axis.y * p0 },
      { x: base.x + axis.x * p1, y: base.y + axis.y * p1 },
    ]);
  }
  return out;
}

export interface RampFace {
  /** quadrilatero completo della faccia (spalle dei marciapiedi comprese) */
  wall: Point[];
  /** fascia asfaltata centrale, stessa larghezza del braccio di strada sul piano */
  lane: Point[];
  /** linee di separazione marciapiede/asfalto */
  curbs: [Point, Point][];
  /** asse della linea di mezzeria sulla rampa */
  centre: [Point, Point];
}

/** Faccia/rampa del tile verso il vicino più basso sull'arco k (drop = dislivello in px). */
export function rampFace(st: TileStamp, k: number, drop: number): RampFace {
  const [a, b] = edgeOf(st, k);
  const at = (u: number, v: number): Point => {
    const p = lerpPoint(a, b, u);
    return { x: p.x, y: p.y + drop * v };
  };
  return {
    wall: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)],
    lane: [at(LANE_IN, 0), at(LANE_OUT, 0), at(LANE_OUT, 1), at(LANE_IN, 1)],
    curbs: [[at(LANE_IN, 0), at(LANE_IN, 1)], [at(LANE_OUT, 0), at(LANE_OUT, 1)]],
    centre: [at(0.5, 0.04), at(0.5, 0.96)],
  };
}
