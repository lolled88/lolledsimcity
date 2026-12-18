// ---------------------------------------------------------------------------
// Sprite delle strade e delle rotaie (docs/piano-grafica-avanzata.md, punto 2).
// Ogni tile stradale piatto (strada stretta, strada, viale, superstrada, binari)
// con il suo incrocio, le strisce pedonali, le corsie, i cordoli e l'usura si
// disegna una volta in un canvas stretto e poi si blitta con drawImage; sotto
// RENDER_BUDGET.spriteMaxZoom (1,55×) il costo per tile scende a una chiamata
// sola. La geometria usa le stesse funzioni di roadPaint.ts (surfacePoint,
// surfaceRect, laneArms, armPoint, crosswalk) con l'ancora al centro del tile:
// così lo sprite combacia con auto, pedoni, ponti e rampe vettoriali. Ponti,
// rampe, muri di sostegno e imbocchi delle gallerie restano vettoriali.
// Cache LRU condivisa con tetto di pixel (RENDER_BUDGET.roadPx).
// ---------------------------------------------------------------------------
import { DETAILS, ISO, PALETTE, RENDER_BUDGET, ROAD, type Rgb } from '../game/renderSpec';
import {
  armPoint, crosswalk, laneArms, NO_LIFT, surfacePoint, surfaceRect,
  type CornerLifts, type Point, type TileStamp,
} from '../game/roadPaint';
import { makeTightSprite, type Sprite } from './sprites';
import { pixelCache, type CacheInfo } from './spriteStore';

const HA = ISO.halfW;
const HB = ISO.halfH;
const STAMP: TileStamp = { sx: 0, sy: 0, ha: HA, hb: HB };
const LIFT: CornerLifts = NO_LIFT;

type G = CanvasRenderingContext2D;
type P = [number, number];

export type RoadSpriteKind = 'street' | 'road' | 'avenue' | 'highway' | 'rail';

interface RectA {
  a0: number;
  b0: number;
  a1: number;
  b1: number;
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function css(a: Rgb, alpha = 1): string {
  const r = clamp255(a[0]);
  const g = clamp255(a[1]);
  const b = clamp255(a[2]);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

const SIDEWALK = css(PALETTE.sidewalk);
const CURB = css(PALETTE.curb);
const ASPHALT = css(PALETTE.asphalt);
const BALLAST = css(PALETTE.railBallast);

/** Punto della superficie del tile in coordinate sprite (centro del tile a 0,0). */
const sp = (a: number, b: number): Point => surfacePoint(STAMP, LIFT, a, b);
/** Punto sul braccio k a distanza s dall'arco con offset w lungo l'arco. */
const ap = (k: number, s: number, w: number): Point => armPoint(STAMP, LIFT, k, s, w);

// ------------------------------------------------------------------ cache

const roadCache = pixelCache<Sprite>(RENDER_BUDGET.roadPx);

/** I binari senza collegamenti disegnano il tratto dritto est-ovest (archi 1 e 3). */
function normalizeMask(kind: RoadSpriteKind, mask: number): number {
  const m = mask & 15;
  if (kind === 'rail' && m === 0) return 0b1010;
  return m;
}

/** Chiave stabile dello sprite stradale (tipo, connessioni, usura, variante). */
export function roadSpriteKey(kind: RoadSpriteKind, connMask: number, wear: number, variant: number): string {
  const m = normalizeMask(kind, connMask);
  return `${kind}:${m}:${Math.max(0, Math.min(3, wear))}:${Math.max(0, Math.min(ROAD.variants - 1, variant))}`;
}

/** Vero se a questo zoom le strade usano gli sprite (sotto 1,55×). */
export function roadSpritesFor(zoom: number): boolean {
  return zoom <= RENDER_BUDGET.spriteMaxZoom;
}

/** Fascia di usura 0..3: 0 nuova, 1 segni leggeri, 2 crepe e rattoppi, 3 buche. */
export function roadWearBucket(wear: number): number {
  if (!Number.isFinite(wear) || wear >= ROAD.wearFull) return 0;
  if (wear >= ROAD.wearLight) return 1;
  if (wear >= ROAD.wearHeavy) return 2;
  return 3;
}

/** Variante 0..3 dei dettagli dell'asfalto dal sorteggio del tile (hash 0..1). */
export function roadSpriteVariant(hash: number): number {
  return Math.max(0, Math.min(ROAD.variants - 1, Math.floor(hash * ROAD.variants)));
}

/** Statistiche della cache delle strade (tetto di pixel e LRU). */
export function roadSpriteInfo(): CacheInfo {
  return roadCache.info();
}

/** Svuota la cache delle strade (misure e test). */
export function clearRoadSprites(): void {
  roadCache.clear();
}

// ------------------------------------------------------------- disegno base

/** Generatore deterministico legato alla variante e a un seme (tipo e maschera). */
function spriteRng(variant: number, salt: number): () => number {
  let s = (Math.imul((variant & 3) + 1, 2654435761) ^ Math.imul((salt | 0) + 11, 40503)) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Punto a caso dentro il rombo del tile (frazione `inset` del raggio). */
function tilePoint(rng: () => number, inset: number): P {
  for (let k = 0; k < 5; k++) {
    const dx = (rng() * 2 - 1) * HA * inset;
    const dy = (rng() * 2 - 1) * HB * inset;
    if (Math.abs(dx) / HA + Math.abs(dy) / HB <= inset) return [dx, dy];
  }
  return [(rng() * 2 - 1) * HA * inset * 0.4, (rng() * 2 - 1) * HB * inset * 0.4];
}

/** Offset vicino al centro del tile (come i sorteggi delle macchie d'olio). */
function centerOffset(rng: () => number): P {
  return [(rng() - 0.5) * HA * 0.5, (rng() - 0.5) * HB * 0.5];
}

function pathPts(g: G, pts: Point[]) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

function addRectPath(g: G, r: RectA) {
  const pts = surfaceRect(STAMP, LIFT, r.a0, r.b0, r.a1, r.b1);
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

/** Rettangolo sulla superficie stradale riempito col fillStyle corrente. */
function fillRectA(g: G, a0: number, b0: number, a1: number, b1: number) {
  pathPts(g, surfaceRect(STAMP, LIFT, a0, b0, a1, b1));
  g.fill();
}

/** Segmento singolo (beginPath, moveTo, lineTo, stroke). */
function seg(g: G, x0: number, y0: number, x1: number, y1: number) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

const CORNERS: P[] = [[0, 0], [0, 1], [1, 1], [1, 0]];

function kindSalt(kind: RoadSpriteKind): number {
  return kind === 'street' ? 1 : kind === 'road' ? 2 : kind === 'avenue' ? 3 : kind === 'highway' ? 4 : 5;
}

// ------------------------------------------------------- strada urbana piatta

function paintUrban(g: G, kind: 'street' | 'road' | 'avenue' | 'highway', mask: number, wear: number, variant: number) {
  const rk = kind;
  const laneW = rk === 'street' ? 0.68 : rk === 'highway' ? 1.1 : 1;
  const asphaltCol = rk === 'street' ? '#5f6369' : rk === 'highway' ? '#3e4249' : ASPHALT;
  const conn = [!!(mask & 1), !!(mask & 2), !!(mask & 4), !!(mask & 8)];
  const degree = (conn[0] ? 1 : 0) + (conn[1] ? 1 : 0) + (conn[2] ? 1 : 0) + (conn[3] ? 1 : 0);
  const opposite = (conn[0] && conn[2]) || (conn[1] && conn[3]);
  const alongC = conn[1] && conn[3];
  const turning = degree === 2 && !opposite;
  const junction = degree >= 3;
  const fullAsphalt = junction || (turning && (rk === 'highway' || rk === 'avenue'));
  const rng = spriteRng(variant, kindSalt(rk) * 19 + mask);

  // --- marciapiede / impalcato di base
  g.fillStyle = SIDEWALK;
  fillRectA(g, -0.012, -0.012, 1.012, 1.012);
  // giunti dei lastroni negli angoli esposti del marciapiede
  const inset = DETAILS.slabInset;
  g.lineWidth = 0.9;
  for (let j = 0; j < 4; j++) {
    if (conn[(j + 3) % 4] || conn[j]) continue;
    const [ca, cb] = CORNERS[j];
    const sa = ca === 0 ? 1 : -1;
    const sb = cb === 0 ? 1 : -1;
    g.strokeStyle = DETAILS.slabJoint;
    for (const s of [inset, inset * 1.7]) {
      const p1 = sp(ca + sa * s, cb);
      const p2 = sp(ca, cb + sb * s);
      seg(g, p1.x, p1.y, p2.x, p2.y);
    }
  }
  // grana dei lastroni del marciapiede (coperta dall'asfalto dove c'è la strada)
  for (let i = 0; i < 6; i++) {
    const [dx, dy] = tilePoint(rng, 0.9);
    g.fillStyle = rng() > 0.5 ? 'rgba(255, 252, 244, 0.10)' : 'rgba(60, 54, 46, 0.10)';
    g.beginPath();
    g.ellipse(dx, dy, 1.2 + rng() * 0.5, 0.6, 0, 0, Math.PI * 2);
    g.fill();
  }

  // --- cordolo lungo gli archi senza continuazione stradale
  g.strokeStyle = CURB;
  g.lineWidth = 1.6;
  for (let k = 0; k < 4; k++) {
    if (conn[k]) continue;
    const c1 = CORNERS[k];
    const c2 = CORNERS[(k + 1) % 4];
    const p1 = sp(c1[0], c1[1]);
    const p2 = sp(c2[0], c2[1]);
    seg(g, p1.x, p1.y, p2.x, p2.y);
  }
  // bisello del cordolo: luce chiara spostata verso l'interno del marciapiede
  g.lineWidth = 0.9;
  for (let k = 0; k < 4; k++) {
    if (conn[k]) continue;
    const c1 = CORNERS[k];
    const c2 = CORNERS[(k + 1) % 4];
    const p1 = sp(c1[0] + (0.5 - c1[0]) * 0.07, c1[1] + (0.5 - c1[1]) * 0.07);
    const p2 = sp(c2[0] + (0.5 - c2[0]) * 0.07, c2[1] + (0.5 - c2[1]) * 0.07);
    g.strokeStyle = ROAD.curbBevel;
    seg(g, p1.x, p1.y, p2.x, p2.y);
  }
  // bordo del cordolo negli angoli esposti: lato destro in ombra, sinistro illuminato
  g.lineWidth = 1.8;
  const rim = (lit: boolean, a0: number, b0: number, a1: number, b1: number) => {
    g.strokeStyle = lit ? DETAILS.kerbLight : DETAILS.kerbShade;
    const p1 = sp(a0, b0);
    const p2 = sp(a1, b1);
    seg(g, p1.x, p1.y, p2.x, p2.y);
  };
  if (!conn[0] && !conn[1]) rim(false, 0, 1, inset, 1);
  if (!conn[1] && !conn[2]) {
    rim(false, 1 - inset, 1, 1, 1);
    rim(true, 1, 1, 1, 1 - inset);
  }
  if (!conn[2] && !conn[3]) rim(true, 1, inset, 1, 0);

  // --- forme dell'asfalto (bracci, incrocio o toppa centrale)
  const dhw = 0.21 * laneW;
  const centerPatch: RectA = { a0: 0.5 - dhw, b0: 0.5 - dhw, a1: 0.5 + dhw, b1: 0.5 + dhw };
  const arms = degree > 0 && !fullAsphalt ? laneArms(conn, laneW) : [];
  const shapes: RectA[] = degree === 0
    ? [centerPatch]
    : fullAsphalt
      ? [{ a0: 0, b0: 0, a1: 1, b1: 1 }]
      : [
          ...arms.map((arm) => ({ a0: arm.a0, b0: arm.b0, a1: arm.a1, b1: arm.b1 })),
          centerPatch,
        ];
  g.fillStyle = asphaltCol;
  g.beginPath();
  for (const sh of shapes) addRectPath(g, sh);
  g.fill();
  // bordi scuri tra asfalto e marciapiede (solo i lati lunghi dei bracci)
  if (degree > 0 && !fullAsphalt) {
    g.strokeStyle = 'rgba(30, 34, 40, 0.55)';
    g.lineWidth = 0.9;
    for (const arm of arms) {
      const { k, a0, b0, a1, b1 } = arm;
      const e1 = sp(a0, b0), e2 = sp(a1, b0), e3 = sp(a0, b1), e4 = sp(a1, b1);
      if (k % 2 === 0) {
        seg(g, e1.x, e1.y, e2.x, e2.y);
        seg(g, e3.x, e3.y, e4.x, e4.y);
      } else {
        seg(g, e1.x, e1.y, e3.x, e3.y);
        seg(g, e2.x, e2.y, e4.x, e4.y);
      }
    }
  }

  // --- dettagli dell'asfalto ritagliati sulle superfici asfaltate:
  //     grana, venature, rattoppi, crepe, buche, pozzanghere, olio e tombino
  g.save();
  g.beginPath();
  for (const sh of shapes) addRectPath(g, sh);
  g.clip();
  // grana: puntini chiari e scuri sparsi
  const grains = 18 + Math.floor(rng() * 8);
  for (let i = 0; i < grains; i++) {
    const [dx, dy] = tilePoint(rng, 0.85);
    g.fillStyle = rng() > 0.5 ? ROAD.grainLight : ROAD.grainShade;
    g.beginPath();
    g.ellipse(dx, dy, 1.1 + rng() * 0.7, 0.55 + rng() * 0.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // venature sottili: sempre presenti, più numerose con l'usura
  const veins = 2 + Math.min(2, wear);
  g.strokeStyle = ROAD.vein;
  g.lineWidth = 0.8;
  for (let i = 0; i < veins; i++) {
    const [dx, dy] = tilePoint(rng, 0.6);
    const len = 5 + rng() * 7;
    g.beginPath();
    g.moveTo(dx - len, dy + (rng() - 0.5) * 3);
    g.quadraticCurveTo(dx, dy - 2 + (rng() - 0.5) * 3, dx + len, dy + (rng() - 0.5) * 3);
    g.stroke();
  }
  // rattoppi: toppe chiare e scure (dall'usura leggera, o rare su strada nuova)
  const patches = (wear >= 1 ? 1 : 0) + (wear >= 2 ? 1 : 0) + (rng() > 0.62 ? 1 : 0);
  for (let i = 0; i < patches; i++) {
    const a0 = 0.18 + rng() * 0.48;
    const b0 = 0.18 + rng() * 0.48;
    const wa = 0.1 + rng() * 0.12;
    const wb = 0.1 + rng() * 0.12;
    g.fillStyle = rng() > 0.5 ? ROAD.patchShade : ROAD.patchLight;
    fillRectA(g, Math.max(0, a0), Math.max(0, b0), Math.min(1, a0 + wa), Math.min(1, b0 + wb));
  }
  // crepe: spezzate scure (usura 2 e 3, o qualche volta a usura 1)
  if (wear >= 2 || (wear === 1 && variant % 2 === 0)) {
    g.strokeStyle = ROAD.crack;
    g.lineWidth = 0.9;
    const cracks = wear >= 3 ? 2 : 1;
    for (let i = 0; i < cracks; i++) {
      let [dx, dy] = tilePoint(rng, 0.55);
      g.beginPath();
      g.moveTo(dx, dy);
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        dx += (rng() - 0.5) * 11;
        dy += 2.5 + rng() * 3.2;
        g.lineTo(dx, dy);
      }
      g.stroke();
    }
  }
  // buche: solo sulle strade molto usurate (1 a usura 3, rara a usura 2)
  if (wear >= 3 || (wear === 2 && variant === 0)) {
    const holes = wear >= 3 ? 1 + (rng() > 0.5 ? 1 : 0) : 1;
    for (let i = 0; i < holes; i++) {
      const [dx, dy] = centerOffset(rng);
      g.fillStyle = ROAD.pothole;
      g.beginPath();
      g.ellipse(dx, dy, 4.2, 2.4, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = ROAD.potholeRim;
      g.lineWidth = 0.9;
      g.stroke();
    }
  }
  // pozzanghere ferme: chiazza d'acqua con bordo chiaro e riflesso del cielo
  if (rng() < ROAD.puddleChance * (wear >= 2 ? 1.5 : 1)) {
    const [dx, dy] = tilePoint(rng, 0.5);
    const pw = 5 + rng() * 4;
    const ph = 2 + rng() * 1.4;
    g.fillStyle = ROAD.puddle;
    g.beginPath();
    g.ellipse(dx, dy, pw, ph, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = ROAD.puddleRim;
    g.lineWidth = 0.8;
    g.beginPath();
    g.ellipse(dx, dy, pw, ph, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = ROAD.puddleGlint;
    g.beginPath();
    g.ellipse(dx - pw * 0.3, dy - ph * 0.3, pw * 0.34, ph * 0.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // usura: tombino o macchia d'olio (stessa probabilità del vettoriale)
  if (degree >= 1) {
    if (rng() > 0.72) {
      const mp = sp(0.5, 0.5);
      g.fillStyle = 'rgba(38, 42, 48, 0.92)';
      g.beginPath();
      g.ellipse(mp.x, mp.y, 3, 1.7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(120, 126, 132, 0.6)';
      g.lineWidth = 0.7;
      g.stroke();
      g.beginPath();
      g.moveTo(mp.x - 2, mp.y);
      g.lineTo(mp.x + 2, mp.y);
      g.moveTo(mp.x, mp.y - 1.2);
      g.lineTo(mp.x, mp.y + 1.2);
      g.stroke();
      g.fillStyle = ROAD.manholeLight;
      g.beginPath();
      g.ellipse(mp.x - 0.7, mp.y - 0.4, 1.1, 0.45, 0, 0, Math.PI * 2);
      g.fill();
    } else if (rng() > 0.82) {
      const [ox, oy] = centerOffset(rng);
      g.fillStyle = 'rgba(22, 24, 28, 0.25)';
      g.beginPath();
      g.ellipse(ox, oy, 3.2, 1.6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(120, 150, 180, 0.16)';
      g.beginPath();
      g.ellipse(ox - 0.8, oy - 0.4, 1.4, 0.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();

  // --- caditoie lungo il cordolo (griglie scure con feritoie)
  if (degree >= 1) {
    for (let k = 0; k < 4; k++) {
      if (!conn[k] || rng() > ROAD.drainChance) continue;
      const side = rng() > 0.5 ? 1 : -1;
      const dp = ap(k, 0.12, side * (0.3 * laneW - 0.05));
      g.fillStyle = ROAD.drain;
      g.beginPath();
      g.ellipse(dp.x, dp.y, 2.1, 1, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = ROAD.drainSlit;
      g.lineWidth = 0.8;
      for (const o of [-0.8, 0.8]) seg(g, dp.x - 1.2, dp.y + o * 0.4, dp.x + 1.2, dp.y + o * 0.4);
    }
  }

  // --- strisce pedonali sugli archi aperti all'incrocio (consumate dall'usura)
  if (junction) {
    g.strokeStyle = 'rgba(240, 240, 236, 0.82)';
    g.lineWidth = 2.2;
    const bars: [Point, Point][][] = [];
    for (let k = 0; k < 4; k++) {
      if (!conn[k]) continue;
      const cb = crosswalk(STAMP, LIFT, k, 4, laneW);
      bars.push(cb);
      for (const [p0, p1] of cb) seg(g, p0.x, p0.y, p1.x, p1.y);
    }
    // tacche scure sopra alcune strisce: vernice consumata dal traffico
    if (wear >= 1 || variant % 2 === 1) {
      g.fillStyle = ROAD.wornNick;
      const nickP = 0.2 + wear * 0.14;
      for (const cb of bars) {
        for (const [p0, p1] of cb) {
          if (rng() > nickP) continue;
          const t = 0.25 + rng() * 0.5;
          g.beginPath();
          g.ellipse(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, 1.7, 0.6, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  // --- segnaletica orizzontale secondo il tipo di strada
  if (degree > 0) {
    g.lineWidth = 1.3;
    // viale: spartitraffico verde con alberi al centro
    if (rk === 'avenue' && degree === 2 && opposite) {
      const m0 = 0.5 - 0.05;
      const m1 = 0.5 + 0.05;
      g.fillStyle = '#4d8a56';
      if (alongC) fillRectA(g, m0, 0.04, m1, 0.96);
      else fillRectA(g, 0.04, m0, 0.96, m1);
      g.strokeStyle = 'rgba(30, 70, 40, 0.5)';
      g.lineWidth = 0.8;
      if (alongC) {
        const q0 = sp(m0, 0.04), q1 = sp(m0, 0.96), q2 = sp(m1, 0.96), q3 = sp(m1, 0.04);
        seg(g, q0.x, q0.y, q1.x, q1.y);
        seg(g, q2.x, q2.y, q3.x, q3.y);
      } else {
        const q0 = sp(0.04, m0), q1 = sp(0.96, m0), q2 = sp(0.96, m1), q3 = sp(0.04, m1);
        seg(g, q0.x, q0.y, q1.x, q1.y);
        seg(g, q2.x, q2.y, q3.x, q3.y);
      }
      for (const t of [0.25, 0.75]) {
        const tp = alongC ? sp(0.5, t) : sp(t, 0.5);
        g.fillStyle = 'rgba(26, 62, 40, 0.35)';
        g.beginPath();
        g.ellipse(tp.x + 1.5, tp.y + 1.5, 5, 2.4, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(64, 46, 30, 0.85)';
        g.fillRect(tp.x - 0.7, tp.y - 1.6, 1.4, 2.8);
        g.fillStyle = '#2f6b3c';
        g.beginPath();
        g.arc(tp.x, tp.y - 3, 5.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#4f9257';
        g.beginPath();
        g.arc(tp.x - 1.2, tp.y - 4.6, 3.2, 0, Math.PI * 2);
        g.fill();
      }
    }
    // punto (a,b) all'arco k a s=0 con offset w lungo l'arco
    const abArm = (k: number, w: number): P => {
      switch (k & 3) {
        case 0: return [0, 0.5 + w];
        case 1: return [0.5 + w, 1];
        case 2: return [1, 0.5 + w];
        default: return [0.5 + w, 0];
      }
    };
    const cornerCurve = (k0: number, k1: number, w: number, n = 10): Point[] => {
      const cIdx = k1 === (k0 + 1) % 4 ? k1 : k0;
      const cnr = CORNERS[cIdx];
      const p0 = abArm(k0, w);
      const p2 = abArm(k1, -w);
      const sh = Math.max(0, Math.min(0.65, (0.5 - w) * 0.74));
      const ctrl = [cnr[0] + (0.5 - cnr[0]) * sh, cnr[1] + (0.5 - cnr[1]) * sh];
      const pts: Point[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        const a = u * u * p0[0] + 2 * u * t * ctrl[0] + t * t * p2[0];
        const b = u * u * p0[1] + 2 * u * t * ctrl[1] + t * t * p2[1];
        pts.push(sp(a, b));
      }
      return pts;
    };
    const strokePts = (pts: Point[]) => {
      g.beginPath();
      pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.stroke();
    };
    if (rk === 'highway') {
      if (turning) {
        // curva della superstrada: doppia linea gialla e corsie bianche morbide
        const open: number[] = [];
        for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
        g.lineWidth = 1.2;
        g.strokeStyle = 'rgba(244, 220, 120, 0.92)';
        for (const w of [-0.035, 0.035]) strokePts(cornerCurve(open[0], open[1], w));
        g.strokeStyle = 'rgba(240, 240, 236, 0.8)';
        g.lineWidth = 1.1;
        g.setLineDash([4, 4]);
        for (const w of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) strokePts(cornerCurve(open[0], open[1], w));
        g.setLineDash([]);
      } else if (degree === 2 && opposite) {
        // tratto dritto: doppia linea gialla continua e corsie bianche
        g.strokeStyle = 'rgba(244, 220, 120, 0.92)';
        g.lineWidth = 1.2;
        for (const off of [-0.022, 0.022]) {
          const p1 = alongC ? sp(0.5 + off, 0) : sp(0, 0.5 + off);
          const p2 = alongC ? sp(0.5 + off, 1) : sp(1, 0.5 + off);
          seg(g, p1.x, p1.y, p2.x, p2.y);
        }
        g.strokeStyle = 'rgba(240, 240, 236, 0.78)';
        g.lineWidth = 1.1;
        for (const off of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) {
          const p1 = alongC ? sp(0.5 + off, 0.04) : sp(0.04, 0.5 + off);
          const p2 = alongC ? sp(0.5 + off, 0.96) : sp(0.96, 0.5 + off);
          seg(g, p1.x, p1.y, p2.x, p2.y);
        }
      } else if (junction) {
        // incrocio: corsie e bordi si fermano prima del riquadro centrale
        const s1 = 0.66;
        for (const k of [0, 1, 2, 3]) {
          if (!conn[k]) continue;
          g.strokeStyle = 'rgba(244, 220, 120, 0.92)';
          g.lineWidth = 1.2;
          for (const w of [-0.035, 0.035]) {
            const p1 = ap(k, 0.05, w);
            const p2 = ap(k, s1, w);
            seg(g, p1.x, p1.y, p2.x, p2.y);
          }
          g.strokeStyle = 'rgba(240, 240, 236, 0.78)';
          g.lineWidth = 1.1;
          for (const w of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) {
            const p1 = ap(k, 0.05, w);
            const p2 = ap(k, s1, w);
            seg(g, p1.x, p1.y, p2.x, p2.y);
          }
        }
        // riquadro giallo tratteggiato dell'incrocio
        g.strokeStyle = 'rgba(244, 220, 120, 0.9)';
        g.lineWidth = 1.4;
        g.setLineDash([3, 2.5]);
        const q0 = sp(0.26, 0.26), q1 = sp(0.26, 0.74), q2 = sp(0.74, 0.74), q3 = sp(0.74, 0.26);
        g.beginPath();
        g.moveTo(q0.x, q0.y);
        g.lineTo(q1.x, q1.y);
        g.lineTo(q2.x, q2.y);
        g.lineTo(q3.x, q3.y);
        g.closePath();
        g.stroke();
        g.setLineDash([]);
      }
    } else if (rk === 'avenue') {
      if (turning) {
        const open: number[] = [];
        for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
        g.strokeStyle = 'rgba(238, 238, 228, 0.72)';
        g.lineWidth = 1.3;
        g.setLineDash([4, 4]);
        for (const w of [-0.16, 0.16]) strokePts(cornerCurve(open[0], open[1], w));
        g.setLineDash([]);
      } else {
        const s1 = junction ? 0.66 : 0.9;
        for (const k of [0, 1, 2, 3]) {
          if (!conn[k]) continue;
          g.strokeStyle = 'rgba(238, 238, 228, 0.72)';
          g.lineWidth = 1.3;
          g.setLineDash([4, 4]);
          for (const w of [-0.16, 0.16]) {
            const p1 = ap(k, 0.08, w);
            const p2 = ap(k, s1, w);
            seg(g, p1.x, p1.y, p2.x, p2.y);
          }
          g.setLineDash([]);
        }
      }
    } else if (rk === 'road') {
      g.strokeStyle = 'rgba(244, 226, 150, 0.82)';
      g.lineWidth = 1.3;
      if (degree === 2 && opposite) {
        // strada dritta: mezzeria tratteggiata da un arco all'altro passando per il centro
        const p1 = alongC ? sp(0.5, 0) : sp(0, 0.5);
        const p2 = alongC ? sp(0.5, 1) : sp(1, 0.5);
        g.setLineDash([5, 4]);
        seg(g, p1.x, p1.y, p2.x, p2.y);
        g.setLineDash([]);
      } else if (degree === 2) {
        // angolo: mezzeria curva tra i due archi aperti
        const open: number[] = [];
        for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
        const p1 = ap(open[0], 0, 0);
        const p2 = ap(open[1], 0, 0);
        const pc = sp(0.5, 0.5);
        g.setLineDash([3.5, 3.5]);
        g.beginPath();
        g.moveTo(p1.x, p1.y);
        g.quadraticCurveTo(pc.x, pc.y, p2.x, p2.y);
        g.stroke();
        g.setLineDash([]);
      } else if (degree === 1) {
        // vicolo cieco: mezzeria dal bordo al centro
        const k = conn.findIndex(Boolean);
        const p1 = ap(k, 0, 0);
        const pc = sp(0.5, 0.5);
        g.setLineDash([5, 4]);
        seg(g, p1.x, p1.y, pc.x, pc.y);
        g.setLineDash([]);
      }
    }

    // --- segnaletica più ricca: linea di arresto e frecce di corsia all'incrocio
    if (junction && rk !== 'street') {
      for (let k = 0; k < 4; k++) {
        if (!conn[k]) continue;
        // linea di arresto poco prima del centro
        const s0 = ap(k, 0.5, -0.26 * laneW);
        const s1 = ap(k, 0.5, 0.26 * laneW);
        g.strokeStyle = ROAD.stopBar;
        g.lineWidth = 2.4;
        seg(g, s0.x, s0.y, s1.x, s1.y);
        // freccia di corsia sulla metà destra del braccio (una volta sì e una no)
        if (variant % 2 === 0) {
          const p0 = ap(k, 0.56, 0.15 * laneW);
          const p1 = ap(k, 0.74, 0.15 * laneW);
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const bx = p1.x - ux * 3.4;
          const by = p1.y - uy * 3.4;
          g.strokeStyle = ROAD.arrow;
          g.lineWidth = 1.4;
          seg(g, p0.x, p0.y, p1.x, p1.y);
          seg(g, p1.x, p1.y, bx - uy * 1.5, by + ux * 1.5);
          seg(g, p1.x, p1.y, bx + uy * 1.5, by - ux * 1.5);
        }
      }
    }
  }

  // --- segni di pneumatici lungo i bracci
  if (degree >= 1) {
    g.strokeStyle = 'rgba(24, 26, 30, 0.10)';
    g.lineWidth = 2;
    for (const arm of laneArms(conn, laneW)) {
      for (const w of [-0.13, 0.13]) {
        const a0 = ap(arm.k, 0.04, w);
        const a1 = ap(arm.k, 0.96, w);
        seg(g, a0.x, a0.y, a1.x, a1.y);
      }
    }
  }
}

// -------------------------------------------------------------------- binari

function paintRail(g: G, mask: number, variant: number) {
  const conn = [!!(mask & 1), !!(mask & 2), !!(mask & 4), !!(mask & 8)];
  const degree = (conn[0] ? 1 : 0) + (conn[1] ? 1 : 0) + (conn[2] ? 1 : 0) + (conn[3] ? 1 : 0);
  const rng = spriteRng(variant, 211);
  // massicciata di ghiaia
  g.fillStyle = BALLAST;
  fillRectA(g, -0.03, -0.03, 1.03, 1.03);
  // grana della ghiaia: sassolini chiari e scuri
  for (let i = 0; i < 16; i++) {
    const [dx, dy] = tilePoint(rng, 0.85);
    g.fillStyle = rng() > 0.5 ? 'rgba(255, 244, 226, 0.10)' : 'rgba(40, 30, 20, 0.28)';
    g.beginPath();
    g.ellipse(dx, dy, 1.2 + rng() * 0.5, 0.75, 0, 0, Math.PI * 2);
    g.fill();
  }
  // bordo della massicciata lungo gli archi senza binario
  g.strokeStyle = 'rgba(70, 56, 40, 0.55)';
  g.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) {
    if (conn[k]) continue;
    const c1 = CORNERS[k];
    const c2 = CORNERS[(k + 1) % 4];
    const p1 = sp(c1[0], c1[1]);
    const p2 = sp(c2[0], c2[1]);
    seg(g, p1.x, p1.y, p2.x, p2.y);
  }
  // traversine e rotaie
  const drawRail = (k: number) => {
    g.strokeStyle = 'rgba(46, 34, 22, 0.85)';
    g.lineWidth = 1.8;
    for (let sIdx = 1; sIdx < 8; sIdx++) {
      const s = sIdx / 8;
      const p0 = ap(k, s, -0.2);
      const p1 = ap(k, s, 0.2);
      seg(g, p0.x, p0.y, p1.x, p1.y);
    }
    for (const w of [-0.12, 0.12]) {
      const r0 = ap(k, 0, w);
      const r1 = ap(k, 1, w);
      g.strokeStyle = 'rgba(40, 46, 54, 0.95)';
      g.lineWidth = 2.4;
      seg(g, r0.x, r0.y, r1.x, r1.y);
      g.strokeStyle = 'rgba(200, 212, 224, 0.95)';
      g.lineWidth = 1.1;
      seg(g, r0.x, r0.y, r1.x, r1.y);
    }
  };
  if (degree === 0) {
    drawRail(1);
    drawRail(3);
  } else {
    for (let k = 0; k < 4; k++) if (conn[k]) drawRail(k);
  }
}

// ------------------------------------------------------------------- sprite

/** Sprite del tile stradale o dei binari: centro del tile a (0,0), blittato con blit(). */
export function getRoadSprite(kind: RoadSpriteKind, connMask: number, wear: number, variant: number): Sprite {
  const key = roadSpriteKey(kind, connMask, wear, variant);
  let spd = roadCache.get(key);
  if (!spd) {
    const mask = normalizeMask(kind, connMask);
    const wr = Math.max(0, Math.min(3, wear));
    const vr = Math.max(0, Math.min(ROAD.variants - 1, variant));
    spd = makeTightSprite(HA, HB, (g) => {
      if (kind === 'rail') paintRail(g, mask, vr);
      else paintUrban(g, kind, mask, wr, vr);
    });
    roadCache.set(key, spd);
  }
  return spd;
}
