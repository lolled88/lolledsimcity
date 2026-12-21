// ---------------------------------------------------------------------------
// Volumi in isometria (piano grafica edifici 2, step 2-5): piccoli solidi
// disegnati in prospettiva 2:1 con luce dal sole vera (SUN/sunMul), materiali
// a pezzi (MATERIALS), facciate con vano e vetri, tetti e accessori.
// Tutto deterministico (semi da hash), niente filtri canvas, solo gradienti,
// composizione e passate: il costo sta tutto nel bake, una volta sola.
// ---------------------------------------------------------------------------
import { ISO, MATERIALS, NIGHT, SHADOW, sunMul, type MaterialKey } from '../game/renderSpec';
import { hash2i } from '../game/rng';

const HA = ISO.halfW;
const HB = ISO.halfH;

export type RGB = [number, number, number];
export type P = [number, number];
type G = CanvasRenderingContext2D;

export interface VolFacade {
  /** piani e colonne di finestre (o pannelli della vetrata) */
  floors: number;
  cols: number;
  dark: RGB;
  lit: RGB;
  /** facciata continua in vetro invece delle finestre */
  glass?: boolean;
  seed?: number;
}

export type VolRoofKind = 'flat' | 'gableX' | 'gableY' | 'hip' | 'dome' | 'spire' | 'green' | 'sawtooth';

export interface VolBox {
  kind: 'box';
  /** centro del piede in tile (x a destra, y a sinistra) e misure in tile; z e h in px */
  x: number;
  y: number;
  w: number;
  d: number;
  z: number;
  h: number;
  color: RGB;
  material?: MaterialKey;
  seed?: number;
  /** età del muro: 1 oggi, > 1 stili vecchi (più sporchi e rovinati), < 1 nuovi ed ecologici */
  age?: number;
  facade?: VolFacade | null;
  roof?: VolRoofKind | null;
  roofColor?: RGB;
  /** salita del tetto in px (default: 0,34 della mezza larghezza, 6..22) */
  roofH?: number;
  /** pannelli solari, accessori sul tetto e parapetto (tetti piani) */
  solar?: boolean;
  gear?: boolean;
  parapet?: boolean;
  night?: boolean;
}

export interface VolCyl {
  kind: 'cylinder';
  x: number;
  y: number;
  r: number;
  z: number;
  h: number;
  color: RGB;
  seed?: number;
  bands?: boolean;
}

export type Vol = VolBox | VolCyl;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Colore RGB con i canali in 0..255. */
export const rgb = (c: RGB, a = 1): string => {
  const r = clamp(Math.round(c[0]), 0, 255), g = clamp(Math.round(c[1]), 0, 255), b = clamp(Math.round(c[2]), 0, 255);
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
};
export const shadeC = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
export const mixC = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const darken = (c: RGB, f: number): RGB => shadeC(c, f);

const quad = (g: G, pts: P[]) => {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
};
const line = (g: G, a: P, b: P) => {
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.stroke();
};
const fillQ = (g: G, pts: P[], col: string | CanvasGradient) => {
  g.fillStyle = col;
  quad(g, pts);
  g.fill();
};

/** Proiezione isometrica 2:1: x a destra, y a sinistra, z in alto (px). */
const iso = (x: number, y: number, z: number): P => [(x - y) * HA, (x + y) * HB - z];

/** Punto su una faccia: p = piede sinistro, (ux, uy) = vettore orizzontale, h = altezza in px. */
const fp = (p: P, ux: number, uy: number, h: number, t: number, v: number): P => [p[0] + ux * t, p[1] + uy * t - h * v];
const faceQuad = (p: P, ux: number, uy: number, h: number, t0: number, v0: number, t1: number, v1: number): P[] => [
  fp(p, ux, uy, h, t0, v0), fp(p, ux, uy, h, t1, v0), fp(p, ux, uy, h, t1, v1), fp(p, ux, uy, h, t0, v1),
];

interface BoxG {
  left: P[]; right: P[]; top: P[];
  lp: P; rp: P; x0: number; x1: number; y0: number; y1: number; zb: number; zt: number;
  w: number; d: number;
}

function boxGeom(b: VolBox): BoxG {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.d / 2, y1 = b.y + b.d / 2;
  const zb = b.z, zt = b.z + b.h;
  const left: P[] = [iso(x0, y1, zb), iso(x0, y1, zt), iso(x1, y1, zt), iso(x1, y1, zb)];
  const right: P[] = [iso(x1, y0, zb), iso(x1, y0, zt), iso(x1, y1, zt), iso(x1, y1, zb)];
  const top: P[] = [iso(x0, y0, zt), iso(x1, y0, zt), iso(x1, y1, zt), iso(x0, y1, zt)];
  return { left, right, top, lp: left[0], rp: right[0], x0, x1, y0, y1, zb, zt, w: b.w, d: b.d };
}

const LIGHT_X = sunMul(1, 0, 0);
// tre temperature della luce accesa (fioca, schermo, calda: quella dello stile)
const LIT_DIM: RGB = [NIGHT.windowLitDim[0], NIGHT.windowLitDim[1], NIGHT.windowLitDim[2]];
const LIT_COOL: RGB = [NIGHT.windowLitCool[0], NIGHT.windowLitCool[1], NIGHT.windowLitCool[2]];
const LIGHT_Y = sunMul(0, 1, 0);
const LIGHT_Z = sunMul(0, 0, 1);

/** Materiale a pezzi su una faccia: corsi e conci (o pannelli) con tono e bisello propri, giunti, riflesso e invecchiamento. */
function paintMaterial(
  g: G, p: P, ux: number, uy: number, h: number, col: RGB, mat: MaterialKey, seed: number, side: 0 | 1, age = 1,
) {
  const m = MATERIALS[mat];
  const rows = Math.max(1, Math.min(24, Math.round(h / m.courseH)));
  const cols = Math.max(1, Math.min(14, Math.round(Math.hypot(ux, uy) / m.pieceW)));
  // corsi: tono per corso (la malta resta visibile nel margine)
  for (let r = 0; r < rows; r++) {
    const v0 = r / rows, v1 = (r + 1) / rows;
    const j = (hash2i(r * 3 + seed, seed * 5 + r + side * 17, 811) - 0.5) * 2 * m.jitter;
    fillQ(g, faceQuad(p, ux, uy, h, 0, v0, 1, v1), rgb(shadeC(col, 1 + j)));
  }
  // pezzi: conci sfalsati con tono proprio e bisello (luce in alto, ombra in basso)
  const pr = Math.min(rows, 16);
  const pc = Math.min(cols, 5);
  const mv = 0.1;
  for (let k = 0; k < pr; k++) {
    const r = pr === rows ? k : Math.floor((k * rows) / pr);
    const v0 = r / rows, v1 = (r + 1) / rows, dv = v1 - v0;
    const vb0 = v0 + dv * mv, vb1 = v1 - dv * mv;
    const off = (hash2i(r * 7 + side * 13, seed + r, 813) * 0.6 + 0.2) / pc;
    for (let c = -1; c < pc; c++) {
      const t0 = Math.max(0, (c + off) / pc), t1 = Math.min(1, (c + 1 + off) / pc);
      if (t1 - t0 < 0.03) continue;
      const j = (hash2i(c * 5 + r * 3 + seed, seed * 7 + c + side * 11, 815) - 0.5) * 1.8 * m.jitter;
      fillQ(g, faceQuad(p, ux, uy, h, t0, vb0, t1, vb1), rgb(shadeC(col, 1 + j)));
      g.lineWidth = 0.55;
      g.strokeStyle = rgb(shadeC(col, side === 0 ? 1.2 : 0.96), m.joint + 0.1);
      line(g, fp(p, ux, uy, h, t0, vb0), fp(p, ux, uy, h, t1, vb0));
      // ombra del giunto sotto il pezzo solo su un corso su due (costa meno, stesso disegno)
      if ((r & 1) === 0) {
        g.strokeStyle = rgb(shadeC(col, side === 0 ? 0.84 : 0.74), m.joint + 0.08);
        line(g, fp(p, ux, uy, h, t0, vb1), fp(p, ux, uy, h, t1, vb1));
      }
    }
  }
  // giunti orizzontali dei corsi
  g.lineWidth = 0.6;
  const sample = Math.min(rows, 10);
  for (let k = 0; k < sample; k++) {
    const r = Math.floor((k / sample) * rows);
    const v = r / rows;
    g.strokeStyle = rgb(shadeC(col, side === 0 ? 0.82 : 0.7), m.joint);
    line(g, fp(p, ux, uy, h, 0, v), fp(p, ux, uy, h, 1, v));
  }
  // riflesso speculare (vetro e metallo): banda diagonale legata al sole
  if (m.specular > 0) {
    const a = m.specular * (side === 0 ? 1 : 0.6);
    const gr = g.createLinearGradient(p[0], p[1], p[0] + ux, p[1] + uy);
    gr.addColorStop(0, 'rgba(255, 255, 255, 0)');
    gr.addColorStop(0.38, rgb([255, 255, 255], a * 0.5));
    gr.addColorStop(0.52, rgb([255, 255, 255], a));
    gr.addColorStop(0.66, rgb([255, 255, 255], a * 0.5));
    gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fillQ(g, faceQuad(p, ux, uy, h, 0, 0, 1, 1), gr);
  }
  // invecchiamento: colature verso il basso e muffa alla base (forza per epoca)
  const wth = m.weather * age;
  if (wth > 0) {
    const baseY = p[1] + uy * 0.5;
    const damp = g.createLinearGradient(0, baseY - h * 0.18, 0, baseY);
    damp.addColorStop(0, 'rgba(28, 34, 30, 0)');
    damp.addColorStop(1, rgb([28, 34, 30], Math.min(0.3, 0.16 * wth)));
    fillQ(g, faceQuad(p, ux, uy, h, 0, 0.82, 1, 1), damp);
    g.strokeStyle = rgb([40, 34, 28], Math.min(0.25, 0.12 * wth));
    g.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) {
      const t = 0.14 + hash2i(k + seed, side * 11 + seed, 815) * 0.72;
      const v0 = 0.12 + hash2i(k + 5, seed + side * 7, 817) * 0.34;
      line(g, fp(p, ux, uy, h, t, v0), fp(p, ux, uy, h, t, 0.97));
    }
  }
  // ruggine attorno ai giunti metallici (stili vecchi e industriali)
  if (mat === 'metal' && age >= 0.8) {
    const rr = Math.min(0.3, 0.18 * age);
    for (let k = 0; k < 2; k++) {
      const t = 0.16 + hash2i(k + 11 + seed, side * 5 + seed, 843) * 0.68;
      const v = 0.1 + hash2i(k + 17, seed + side * 3, 845) * 0.72;
      const dt = 0.06 + hash2i(k + 23, seed + side, 847) * 0.06;
      const dv = Math.min(0.16, h > 0 ? 5 / h : 0.1);
      fillQ(g, faceQuad(p, ux, uy, h, t - dt, v, t + dt, Math.min(1, v + dv + 0.02)), rgb([150, 84, 40], rr));
    }
  }
  // crepe a spezzata deterministica sull'intonaco vecchio
  if (mat === 'stucco' && age >= 0.8) {
    g.strokeStyle = rgb([50, 42, 34], Math.min(0.4, 0.28 * age));
    g.lineWidth = 0.7;
    for (let k = 0; k < 2; k++) {
      const t0 = 0.16 + hash2i(k + seed * 3, side * 7 + seed, 849) * 0.68;
      const v0 = 0.08 + hash2i(k + 5, seed + side * 9, 851) * 0.5;
      const seg = 3;
      let t = t0, v = v0;
      g.beginPath();
      let pt = fp(p, ux, uy, h, t, v);
      g.moveTo(pt[0], pt[1]);
      for (let q = 0; q < seg; q++) {
        t += (hash2i(q + k + seed, seed + side * 3, 853) - 0.5) * 0.12;
        v += 0.05 + hash2i(q + k + 7, seed + side, 855) * 0.06;
        pt = fp(p, ux, uy, h, t, v);
        g.lineTo(pt[0], pt[1]);
      }
      g.stroke();
    }
  }
}

/** Finestra con vano: rientro in ombra, vetro (giorno o luce accesa), tenda o stanza, montante e davanzale. */
function paintWindow(
  g: G, p: P, ux: number, uy: number, h: number, col: RGB, side: 0 | 1,
  tc: number, vc: number, wt: number, wv: number, lit: RGB | null, seed: number, age = 1, spillA = 0.22,
) {
  const t0 = tc - wt / 2, t1 = tc + wt / 2, v0 = vc - wv / 2, v1 = vc + wv / 2;
  const hs = hash2i(Math.round(tc * 97) + seed, Math.round(vc * 53), 821);
  // vano (rientro) più scuro: bordo del muro in luce a sinistra, in ombra a destra
  const grow = Math.min(0.012, wt * 0.18);
  fillQ(g, faceQuad(p, ux, uy, h, t0 - grow, v0 - grow, t1 + grow, v1 + grow), rgb(shadeC(col, side === 0 ? 0.6 : 0.48)));
  // vetro: gradiente cielo in alto, stanza in basso; di notte la luce accesa
  const gTop = fp(p, ux, uy, h, tc, v0), gBot = fp(p, ux, uy, h, tc, v1);
  const gr = g.createLinearGradient(gTop[0], gTop[1], gBot[0], gBot[1]);
  if (lit) {
    gr.addColorStop(0, rgb(mixC(lit, [255, 255, 236], 0.35)));
    gr.addColorStop(0.55, rgb(lit));
    gr.addColorStop(1, rgb(shadeC(lit, 0.62)));
  } else {
    const sky = mixC(col, [206, 230, 248], 0.42);
    const room = mixC(col, [26, 38, 52], 0.55);
    gr.addColorStop(0, rgb(mixC(sky, [255, 255, 255], side === 0 ? 0.1 : 0)));
    gr.addColorStop(0.5, rgb(room));
    gr.addColorStop(1, rgb(shadeC(room, 0.8)));
  }
  fillQ(g, faceQuad(p, ux, uy, h, t0, v0, t1, v1), gr);
  if (lit) {
    // silhouette nella stanza: tenda o mobile scuro davanti alla luce
    const sil = mixC(lit, [24, 20, 18], 0.6 + hs * 0.18);
    if (hs < 0.5) fillQ(g, faceQuad(p, ux, uy, h, t0 + wt * 0.08, v0 + wv * 0.62, t1 - wt * 0.08, v1 - wv * 0.04), rgb(sil));
    else fillQ(g, faceQuad(p, ux, uy, h, t0 + wt * 0.08, v0 + wv * 0.16, t0 + wt * (0.3 + hs * 0.2), v1 - wv * 0.06), rgb(sil));
  } else {
    // tenda o stanza in ombra in basso, diversa in ogni finestra
    const cur = hs < 0.4;
    const tone = cur ? mixC(col, hs < 0.2 ? [214, 200, 176] : [176, 190, 204], 0.55) : mixC(col, [30, 38, 50], 0.7);
    fillQ(g, faceQuad(p, ux, uy, h, t0 + wt * 0.06, v0 + wv * (cur ? 0.42 : 0.62), t1 - wt * 0.06, v1 - wv * 0.05),
      rgb(shadeC(tone, 0.86 + hs * 0.2)));
    // riflesso del sole su una finestra su nove (solo di giorno)
    if (hs < 0.11) {
      fillQ(g, faceQuad(p, ux, uy, h, t0 + wt * 0.12, v0 + wv * 0.1, t0 + wt * 0.42, v1 - wv * 0.2), 'rgba(255, 252, 236, 0.28)');
    }
  }
  // vetri sporchi su una finestra su quattro (di giorno): alone polveroso in basso
  const dh = hash2i(Math.round(tc * 41) + seed * 3 + 7, Math.round(vc * 29) + 13, 836);
  if (!lit && dh > NIGHT.roomLit) {
    const d0 = fp(p, ux, uy, h, tc, v0 + wv * 0.34), d1 = fp(p, ux, uy, h, tc, v1);
    const dg = g.createLinearGradient(d0[0], d0[1], d1[0], d1[1]);
    dg.addColorStop(0, rgb([76, 70, 62], 0));
    dg.addColorStop(1, rgb([76, 70, 62], 0.06 + (dh - NIGHT.roomLit) * 0.4));
    fillQ(g, faceQuad(p, ux, uy, h, t0 + wt * 0.06, v0 + wv * 0.34, t1 - wt * 0.06, v1 - wv * 0.04), dg);
  }
  // montante e davanzale: tono che varia da finestra a finestra
  const frame = 0.54 + hs * 0.14;
  g.strokeStyle = rgb(shadeC(col, side === 0 ? frame : frame + 0.1), 0.72);
  g.lineWidth = 0.6;
  line(g, fp(p, ux, uy, h, tc, v0), fp(p, ux, uy, h, tc, v1));
  g.strokeStyle = side === 0 ? 'rgba(255, 250, 238, 0.4)' : 'rgba(20, 16, 14, 0.35)';
  g.lineWidth = 0.9;
  line(g, fp(p, ux, uy, h, t0 - grow, v1 + grow), fp(p, ux, uy, h, t1 + grow, v1 + grow));
  // architrave in luce sopra il vano e stipiti (chiaro a sinistra, in ombra a destra)
  g.lineWidth = 0.9;
  g.strokeStyle = rgb(shadeC(col, side === 0 ? 1.1 : 0.88), 0.6);
  line(g, fp(p, ux, uy, h, t0 - grow, v0 - grow), fp(p, ux, uy, h, t1 + grow, v0 - grow));
  g.strokeStyle = 'rgba(20, 16, 14, 0.3)';
  g.lineWidth = 0.6;
  line(g, fp(p, ux, uy, h, t0 - grow, v0), fp(p, ux, uy, h, t1 + grow, v0));
  g.strokeStyle = side === 0 ? 'rgba(255, 250, 238, 0.3)' : 'rgba(20, 16, 14, 0.28)';
  line(g, fp(p, ux, uy, h, t0 - grow, v0 - grow), fp(p, ux, uy, h, t0 - grow, v1 + grow));
  // colature sotto il davanzale (stili vecchi): due dita che scendono sul muro
  if (age > 1.02) {
    g.strokeStyle = rgb([40, 34, 28], Math.min(0.22, 0.1 * age));
    g.lineWidth = 0.7;
    for (const tt of [t0 + wt * 0.22, t1 - wt * 0.24]) {
      line(g, fp(p, ux, uy, h, tt, v1 + grow), fp(p, ux, uy, h, tt, Math.min(0.98, v1 + grow + wv * 1.4)));
    }
  }
  // di notte la luce accesa sporca il muro sotto (alone caldo)
  if (lit) {
    const s0 = fp(p, ux, uy, h, t0, v1), s1 = fp(p, ux, uy, h, t0, Math.min(1, v1 + wv * 1.2));
    const sp = g.createLinearGradient(s0[0], s0[1], s1[0], s1[1]);
    sp.addColorStop(0, rgb(lit, spillA));
    sp.addColorStop(1, rgb(lit, 0));
    fillQ(g, faceQuad(p, ux, uy, h, t0, v1, t1, Math.min(1, v1 + wv * 1.2)), sp);
  }
}

/** Facciata: finestre a griglia per piano (o vetrata continua), luci accese per piano e stanza. */
function paintFacade(
  g: G, p: P, ux: number, uy: number, h: number, col: RGB, side: 0 | 1, fac: VolFacade, night: boolean, age = 1,
) {
  const floors = Math.max(1, Math.min(10, Math.round(fac.floors)));
  const cols = Math.max(1, Math.min(5, Math.round(fac.cols)));
  const seed = (fac.seed ?? 1) + side * 31;
  const padT = 0.1, padV = 0.12;
  const dt = (1 - 2 * padT) / cols;
  const dv = (1 - 2 * padV) / floors;
  // fasce di piano (spandrel) tra i piani, con tono proprio per piano
  g.lineWidth = 1.1;
  for (let f = 1; f < floors; f++) {
    const v = padV + f * dv - dv * 0.1;
    const j = 0.84 + (hash2i(f * 5 + seed, seed + side * 13, 822) - 0.5) * 0.12;
    g.strokeStyle = rgb(shadeC(col, side === 0 ? j : j - 0.14), 0.58);
    line(g, fp(p, ux, uy, h, 0, v), fp(p, ux, uy, h, 1, v));
  }
  if (fac.glass) {
    // vetrata continua: pannelli con giunti, montanti, luce per piano
    const top = mixC(col, [206, 230, 248], side === 0 ? 0.5 : 0.34);
    const bot = mixC(col, [24, 38, 56], 0.5);
    for (let f = 0; f < floors; f++) {
      const v0 = padV + f * dv, v1 = v0 + dv * 0.82;
      const floorLit = night && hash2i(f + seed * 3, seed + side * 19, 823) < NIGHT.floorLit;
      const gr = g.createLinearGradient(p[0], p[1], p[0], p[1] - h);
      if (floorLit) {
        gr.addColorStop(0, rgb(mixC(fac.lit, [255, 255, 240], 0.25), 0.85));
        gr.addColorStop(1, rgb(mixC(fac.lit, [30, 40, 60], 0.4), 0.9));
      } else {
        gr.addColorStop(0, rgb(top));
        gr.addColorStop(1, rgb(bot));
      }
      fillQ(g, faceQuad(p, ux, uy, h, 0.03, v0, 0.97, v1), gr);
      // montanti
      g.lineWidth = 0.7;
      g.strokeStyle = rgb(shadeC(col, side === 0 ? 0.6 : 0.72), 0.7);
      for (let c = 0; c <= cols; c++) {
        const t = 0.03 + (c / cols) * 0.94;
        line(g, fp(p, ux, uy, h, t, v0), fp(p, ux, uy, h, t, v1));
      }
      // fascia in metallo sotto il piano, tono per piano
      const fj = 0.8 + (hash2i(f * 3 + seed, seed + side * 23, 824) - 0.5) * 0.14;
      fillQ(g, faceQuad(p, ux, uy, h, 0.02, v1, 0.98, v0 + dv), rgb(shadeC(col, side === 0 ? fj : fj - 0.14)));
    }
    // riflesso del cielo legato alla normale della faccia: più forte dove batte il
    // sole (+y, faccia sinistra), velo più tenue sulla faccia in ombra
    const skyC = mixC(col, [206, 230, 248], 0.55);
    const sky = g.createLinearGradient(p[0], p[1] - h, p[0] + ux, p[1] + uy - h * 0.4);
    sky.addColorStop(0, rgb(skyC, side === 0 ? 0.26 : 0.12));
    sky.addColorStop(0.45, rgb(skyC, 0.04));
    sky.addColorStop(1, rgb(skyC, 0));
    fillQ(g, faceQuad(p, ux, uy, h, 0.03, 0, 0.97, 1), sky);
    return;
  }
  for (let f = 0; f < floors; f++) {
    const floorLit = night && hash2i(f + seed * 5, seed + side * 17, 825) < NIGHT.floorLit;
    for (let c = 0; c < cols; c++) {
      const tc = padT + (c + 0.5) * dt, vc = padV + (f + 0.5) * dv;
      const wx = hash2i(c + f * 7 + seed, seed + side * 13, 827);
      let lit: RGB | null = null;
      // le finestre del piano terra sono più luminose di quelle alte
      const ground = f === 0;
      const roomChance = ground ? Math.min(1, NIGHT.roomLit + 0.16) : NIGHT.roomLit;
      if (floorLit && wx < roomChance) {
        lit = wx < 0.16 ? LIT_DIM : wx < 0.28 ? LIT_COOL : fac.lit;
      }
      paintWindow(g, p, ux, uy, h, col, side, tc, vc, dt * 0.56, dv * 0.54, lit, seed + f * 5 + c, age, ground ? 0.3 : 0.22);
    }
  }
}

/** Piccolo volume (accessorio del tetto): scatola con tre facce in luce dal sole. */
function miniBox(g: G, x: number, y: number, w: number, d: number, z: number, h: number, col: RGB) {
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2;
  const zb = z, zt = z + h;
  fillQ(g, [iso(x0, y1, zb), iso(x0, y1, zt), iso(x1, y1, zt), iso(x1, y1, zb)], rgb(shadeC(col, LIGHT_Y)));
  fillQ(g, [iso(x1, y0, zb), iso(x1, y0, zt), iso(x1, y1, zt), iso(x1, y1, zb)], rgb(shadeC(col, LIGHT_X)));
  fillQ(g, [iso(x0, y0, zt), iso(x1, y0, zt), iso(x1, y1, zt), iso(x0, y1, zt)], rgb(shadeC(col, LIGHT_Z)));
}

/** Solaio fotovoltaico: file di pannelli scuri con bordo in luce. */
function paintSolar(g: G, cx: number, cy: number, rw: number, rh: number, seed: number) {
  for (let k = 0; k < 3; k++) {
    const ox = cx + (k - 1) * rw * 0.6;
    const pts: P[] = [
      [ox - rw * 0.4, cy + rh * 0.3 - k * 0.6], [ox + rw * 0.4, cy + rh * 0.3 - k * 0.6 + rh * 0.2],
      [ox + rw * 0.4, cy - rh * 0.3 - k * 0.6 + rh * 0.2], [ox - rw * 0.4, cy - rh * 0.3 - k * 0.6],
    ];
    fillQ(g, pts, rgb([26, 44, 78]));
    g.strokeStyle = 'rgba(190, 220, 250, 0.55)';
    g.lineWidth = 0.6;
    line(g, pts[0], pts[1]);
    if (hash2i(k + seed, seed + 3, 829) < 0.5) line(g, pts[1], pts[2]);
  }
}

/**
 * Salita del tetto sopra il corpo (px): serve a torri, antenne e guglie che si
 * appoggiano sul tetto. Falde e padiglioni 0,34 della mezza larghezza (6..22),
 * cupole più basse e larghe, guglie con la punta.
 */
export function volRoofRise(b: VolBox): number {
  const kind = b.roof ?? 'flat';
  if (kind === 'flat' || kind === 'green' || kind === 'sawtooth') return kind === 'sawtooth' ? 7 : 0;
  const ha = ((b.w + b.d) * HA) / 2, hb = ((b.w + b.d) * HB) / 2;
  const riseH = b.roofH ?? clamp(Math.round(ha * 0.34), 6, 22);
  if (kind === 'gableX' || kind === 'gableY' || kind === 'hip') return riseH;
  if (kind === 'spire') return Math.round(riseH * 2.4) + 2;
  const lantern = b.gear !== false ? Math.max(3, Math.round(riseH * 0.22)) : 0;
  return Math.round(hb * 0.8 + riseH * 1.05) + lantern;
}

/** Tetto del volume: piano con parapetto e accessori, a falde, a padiglione, a cupola, a guglia, verde o a denti di sega. Ritorna la salita sopra il corpo. */
function paintRoof(g: G, bg: BoxG, b: VolBox, night: boolean): number {
  const age = b.age ?? 1;
  const kind = b.roof ?? 'flat';
  const base = b.roofColor ?? shadeC(b.color, 0.72);
  const seed = b.seed ?? 1;
  const [T, R, F, L] = bg.top;
  const cx = (T[0] + F[0]) / 2, cy = (T[1] + F[1]) / 2;
  const ha = (R[0] - L[0]) / 2, hb = (F[1] - T[1]) / 2; // semiasse del rombo del tetto
  const riseH = b.roofH ?? clamp(Math.round(ha * 0.34), 6, 22);
  if (kind === 'gableX' || kind === 'gableY') {
    // colmo lungo x (gableX) o lungo y (gableY): falda in vista in luce dal sole
    // e timpano (il muro sotto il colmo) in ombra; file di tegole sul pendio
    const rA: P = kind === 'gableX' ? iso(bg.x0, b.y, bg.zt + riseH) : iso(b.x, bg.y0, bg.zt + riseH);
    const rB: P = kind === 'gableX' ? iso(bg.x1, b.y, bg.zt + riseH) : iso(b.x, bg.y1, bg.zt + riseH);
    const e0 = kind === 'gableX' ? L : R, e1 = F;
    const slopeN = kind === 'gableX' ? sunMul(0, 0.62, 0.78) : sunMul(0.62, 0, 0.78);
    // punto sulla falda: a = 0 gronda, 1 colmo; u = 0 e 1 i due lati del pendio
    const at = (a: number, u: number): P => {
      const p0x = e0[0] + (rA[0] - e0[0]) * a, p0y = e0[1] + (rA[1] - e0[1]) * a;
      const p1x = e1[0] + (rB[0] - e1[0]) * a, p1y = e1[1] + (rB[1] - e1[1]) * a;
      return [p0x + (p1x - p0x) * u, p0y + (p1y - p0y) * u];
    };
    // file di tegole parallele al colmo: fasce con tono proprio, tre tegole
    // per fascia con tono proprio e bordo in ombra
    const bands = 5;
    for (let k = 0; k < bands; k++) {
      const a0 = k / bands, a1 = (k + 1) / bands;
      const jb = 0.93 + hash2i(k + seed, seed + bands * 7, 841) * 0.14;
      for (let j = 0; j < 2; j++) {
        const u0 = j / 2, u1 = (j + 1) / 2;
        const jt = 0.94 + hash2i(k * 3 + j + seed, seed + 61, 859) * 0.12;
        fillQ(g, [at(a0, u0), at(a0, u1), at(a1, u1), at(a1, u0)], rgb(shadeC(base, slopeN * jb * jt)));
      }
      if (k > 0) {
        g.strokeStyle = rgb(shadeC(base, 0.62), 0.34);
        g.lineWidth = 0.9;
        line(g, at(a0, 0), at(a0, 1));
      }
    }
    // gronda con gocciolatoio in luce
    g.strokeStyle = rgb([210, 226, 240], 0.3);
    g.lineWidth = 0.8;
    line(g, at(0, 0), at(0, 1));
    if (b.gear !== false) {
      // abbaino: volume sul pendio con vetro scuro e cappellotto in luce
      if (ha >= 12) {
        const wallC = kind === 'gableX' ? sunMul(0, 1, 0) * 0.94 : sunMul(1, 0, 0) * 0.92;
        fillQ(g, [at(0.16, 0.38), at(0.16, 0.62), at(0.52, 0.62), at(0.52, 0.38)], rgb(shadeC(b.color, wallC)));
        fillQ(g, [at(0.24, 0.44), at(0.24, 0.56), at(0.4, 0.56), at(0.4, 0.44)], rgb(mixC(b.color, [24, 38, 56], 0.55)));
        fillQ(g, [at(0.52, 0.34), at(0.52, 0.66), at(0.62, 0.5)], rgb(shadeC(base, slopeN * 1.04)));
        g.strokeStyle = 'rgba(20, 16, 14, 0.3)';
        g.lineWidth = 0.8;
        line(g, at(0.16, 0.38), at(0.16, 0.62));
      }
      // comignolo in muratura con cappello e comignoli multipli
      const cxh = b.x + (hash2i(seed, 43, 861) - 0.5) * bg.w * 0.36;
      const cyh = b.y + (hash2i(seed, 47, 863) - 0.5) * bg.d * 0.36;
      const chW = Math.max(0.07, Math.min(0.12, bg.w * 0.09));
      const chZ = bg.zt + Math.round(riseH * 0.5);
      miniBox(g, cxh, cyh, chW, chW, chZ, 6 + (seed % 2) * 2, mixC(b.color, [128, 100, 88], 0.5));
      miniBox(g, cxh, cyh, chW * 1.3, chW * 1.3, chZ + 6 + (seed % 2) * 2, 1.6, [72, 68, 66]);
      if (night) {
        // faro rosso acceso sul comignolo con alone
        const cp = iso(cxh, cyh, chZ + 8 + (seed % 2) * 2);
        g.fillStyle = rgb([230, 70, 60], 0.3);
        g.beginPath(); g.arc(cp[0], cp[1], 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = rgb([230, 70, 60]);
        g.beginPath(); g.arc(cp[0], cp[1], 1.6, 0, Math.PI * 2); g.fill();
      }
      if (seed % 3 === 0) miniBox(g, cxh + chW * 0.8, cyh + chW * 0.6, chW * 0.7, chW * 0.7, chZ, 5, mixC(b.color, [128, 100, 88], 0.5));
    }
    // patina verde su rame e ardesia negli stili vecchi (tetto caldo-rossastro)
    if (age > 1.05 && base[0] > base[2] * 1.25) {
      fillQ(g, [at(0.1, 0.1), at(0.1, 0.9), at(0.7, 0.9), at(0.7, 0.1)], rgb([96, 150, 128], Math.min(0.2, 0.1 * age)));
    }
    // timpano: gableX sul lato +x (in ombra), gableY sul lato +y (in luce)
    if (kind === 'gableX') fillQ(g, [R, F, rB], rgb(shadeC(b.color, sunMul(1, 0, 0) * 0.92)));
    else fillQ(g, [L, F, rB], rgb(shadeC(b.color, sunMul(0, 1, 0) * 0.94)));
    // colmo in luce e gronda in ombra
    g.strokeStyle = 'rgba(255, 245, 224, 0.36)';
    g.lineWidth = 1;
    line(g, rA, rB);
    g.strokeStyle = 'rgba(26, 20, 16, 0.4)';
    g.lineWidth = 1.2;
    line(g, e0, e1);
    return riseH;
  }
  if (kind === 'hip' || kind === 'spire' || kind === 'dome') {
    const topY = kind === 'dome' ? riseH * 1.05 : kind === 'spire' ? riseH * 1.9 : riseH;
    const apex: P = [cx, cy - topY];
    if (kind === 'dome') {
      // cupola a spicchi sul rombo del tetto: arco in luce (sinistra) e in ombra
      // (destra) appoggiato alla metà davanti dell'ellisse di base, costole e
      // lanterna in cima
      const topH = Math.round(hb * 0.8 + topY);
      const rx = ha * 0.8, ry = hb * 0.8;
      const gr = g.createLinearGradient(cx - rx, cy, cx + rx, cy);
      gr.addColorStop(0, rgb(shadeC(base, 1.16)));
      gr.addColorStop(0.55, rgb(shadeC(base, 0.94)));
      gr.addColorStop(1, rgb(shadeC(base, 0.7)));
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry + topY, 0, Math.PI, 2 * Math.PI);
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
      g.closePath();
      g.fill();
      // fascia di base in ombra e costole che salgono alla lanterna
      g.strokeStyle = rgb(shadeC(base, 0.6), 0.45);
      g.lineWidth = 0.8;
      for (const a of [0.28, 0.5, 0.72]) {
        line(g, [cx + Math.cos(a * Math.PI) * rx, cy + Math.sin(a * Math.PI) * ry], [cx, cy - topH]);
      }
      g.lineWidth = 1.1;
      g.strokeStyle = 'rgba(255, 245, 224, 0.3)';
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      g.stroke();
      const lanH = b.gear !== false ? Math.max(3, Math.round(riseH * 0.22)) : 0;
      if (lanH > 0) {
        miniBox(g, b.x, b.y, Math.max(0.12, bg.w * 0.14), Math.max(0.12, bg.d * 0.14), bg.zt + topH - 2, lanH, shadeC(base, 1.12));
      }
      return topH + (lanH > 0 ? lanH - 2 : 0);
    }
    // padiglione o guglia: due falde, l'una in luce e l'altra in ombra
    fillQ(g, [L, F, apex], rgb(shadeC(base, sunMul(0, 0.7, 0.72) * 0.9)));
    fillQ(g, [F, R, apex], rgb(shadeC(base, sunMul(0.7, 0, 0.72) * 0.9)));
    // patina verde su rame e ardesia negli stili vecchi
    if (kind === 'hip' && age > 1.05 && base[0] > base[2] * 1.25) {
      fillQ(g, [L, F, apex], rgb([96, 150, 128], Math.min(0.2, 0.1 * age)));
    }
    if (kind === 'hip' && b.gear !== false && b.h >= 34) {
      // corona a gradoni: due ripiani rastremati, guglia e faro rosso di notte
      const cr = Math.max(0.07, Math.min(0.2, bg.w * 0.14));
      const crZ = bg.zt + Math.round(riseH) - 1;
      miniBox(g, b.x, b.y, cr * 2, cr * 2, crZ, 4, shadeC(b.color, 1.06));
      miniBox(g, b.x, b.y, cr, cr, crZ + 4, 3, shadeC(base, LIGHT_Z));
      g.strokeStyle = rgb([80, 86, 94]);
      g.lineWidth = 1.4;
      line(g, [cx, cy - riseH - 7], [cx, cy - riseH - 18]);
      g.fillStyle = rgb([230, 232, 236]);
      g.beginPath();
      g.arc(cx, cy - riseH - 18, 1.7, 0, Math.PI * 2);
      g.fill();
      if (night) {
        g.fillStyle = rgb([230, 70, 60], 0.3);
        g.beginPath();
        g.arc(cx, cy - riseH - 18, 4.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgb([230, 70, 60]);
        g.beginPath();
        g.arc(cx, cy - riseH - 18, 1.8, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = 'rgba(255, 245, 224, 0.32)';
    g.lineWidth = 1;
    line(g, L, apex);
    line(g, apex, R);
    if (kind === 'spire' && b.gear !== false) {
      const mast = Math.round(riseH * 0.5);
      g.strokeStyle = rgb(shadeC(base, 1.15));
      g.lineWidth = 1.4;
      line(g, apex, [apex[0], apex[1] - mast]);
      g.fillStyle = rgb([230, 232, 236]);
      g.beginPath();
      g.arc(apex[0], apex[1] - mast, 1.8, 0, Math.PI * 2);
      g.fill();
      return Math.round(topY) + mast + 2;
    }
    return Math.round(topY);
  }
  if (kind === 'sawtooth') {
    fillQ(g, bg.top, rgb(shadeC(base, LIGHT_Z)));
    const n = 3;
    for (let k = 0; k < n; k++) {
      const t0 = 0.08 + k * 0.31, t1 = t0 + 0.24;
      const a = fp(L, R[0] - L[0], R[1] - L[1], 0, t0, 0), b2 = fp(L, R[0] - L[0], R[1] - L[1], 0, t1, 0);
      fillQ(g, [a, b2, [b2[0], b2[1] - 7], [a[0], a[1] - 3]], rgb(shadeC(base, 0.78)));
      g.strokeStyle = 'rgba(180, 214, 240, 0.5)';
      g.lineWidth = 0.8;
      line(g, [b2[0], b2[1] - 7], [b2[0], b2[1]]);
    }
    return 7;
  }
  if (kind === 'green') {
    fillQ(g, bg.top, rgb([96, 142, 88]));
    for (let k = 0; k < 5; k++) {
      const px = cx + (hash2i(k + seed, seed + 7, 831) - 0.5) * ha * 1.2;
      const py = cy + (hash2i(k + 3, seed + 11, 833) - 0.5) * hb * 1.1;
      g.fillStyle = rgb(k % 2 === 0 ? [74, 128, 70] : [110, 158, 96]);
      g.beginPath();
      g.ellipse(px, py, 3.4, 1.8, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (b.solar) paintSolar(g, cx, cy, ha * 0.5, hb * 0.5, seed);
    return 0;
  }
  // tetto piano: membrana, ghiaia a zone, parapetto con copertina, accessori raggruppati, pannelli solari
  fillQ(g, bg.top, rgb(shadeC(base, LIGHT_Z)));
  g.strokeStyle = rgb(shadeC(base, 0.7), 0.5);
  g.lineWidth = 0.6;
  for (const t of [0.3, 0.6]) {
    line(g, [T[0] + (R[0] - T[0]) * t, T[1] + (R[1] - T[1]) * t], [L[0] + (F[0] - L[0]) * t, L[1] + (F[1] - L[1]) * t]);
  }
  // zone di ghiaia (tono proprio per zona) o di membrana più chiara
  for (let k = 0; k < 2; k++) {
    const gx = (hash2i(k + seed, seed + 53, 865) - 0.5) * 0.6, gy = (hash2i(k + 7, seed + 59, 867) - 0.5) * 0.6;
    const jx = shadeC(base, LIGHT_Z * (0.94 + hash2i(k + seed * 3, 71, 869) * 0.1));
    fillQ(g, [
      [cx + ha * gx - ha * 0.16, cy + hb * gy], [cx + ha * gx, cy + hb * gy - hb * 0.18],
      [cx + ha * gx + ha * 0.16, cy + hb * gy], [cx + ha * gx, cy + hb * gy + hb * 0.18],
    ], rgb(jx));
  }
  if (b.parapet !== false) {
    g.lineWidth = 1.2;
    g.strokeStyle = rgb([255, 250, 240], 0.42);
    line(g, T, L);
    line(g, L, F);
    g.strokeStyle = rgb([14, 12, 10], 0.38);
    line(g, T, R);
    line(g, R, F);
    // copertina del parapetto in luce e ombra interna del muro
    g.lineWidth = 1;
    g.strokeStyle = rgb([255, 250, 240], 0.55);
    line(g, [T[0] + (L[0] - T[0]) * 0.07, T[1] + (L[1] - T[1]) * 0.07], [L[0] + (F[0] - L[0]) * 0.07, L[1] + (F[1] - L[1]) * 0.07]);
    line(g, [L[0] + (T[0] - L[0]) * 0.07, L[1] + (T[1] - L[1]) * 0.07], [F[0] + (L[0] - F[0]) * 0.07, F[1] + (L[1] - F[1]) * 0.07]);
    g.strokeStyle = rgb([14, 12, 10], 0.45);
    g.lineWidth = 0.9;
    line(g, [T[0] + (R[0] - T[0]) * 0.07, T[1] + (R[1] - T[1]) * 0.07], [R[0] + (F[0] - R[0]) * 0.07, R[1] + (F[1] - R[1]) * 0.07]);
  }
  if (b.gear !== false) {
    // impianti raggruppati in un angolo: unità, valvola, condotto e scala di servizio
    const ux = b.x + bg.w * 0.16, uy = b.y + bg.d * 0.16;
    const vx = b.x + bg.w * 0.02, vy = b.y + bg.d * 0.3;
    miniBox(g, ux, uy, bg.w * 0.2, bg.d * 0.2, bg.zt, 6, mixC([176, 182, 188], base, 0.35));
    miniBox(g, vx, vy, bg.w * 0.11, bg.d * 0.11, bg.zt, 3.6, mixC([150, 156, 164], base, 0.35));
    if (night) {
      // luce di servizio accesa sul tetto: alone e punto caldo
      const lp = iso(ux, uy, bg.zt + 6);
      g.fillStyle = rgb([255, 226, 150], 0.24);
      g.beginPath(); g.arc(lp[0], lp[1], 5.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgb([255, 236, 170]);
      g.beginPath(); g.arc(lp[0], lp[1], 1.6, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = rgb([120, 126, 134], 0.85);
    g.lineWidth = 1.2;
    line(g, iso(ux, uy, bg.zt + 3), iso(vx, vy, bg.zt + 2.6));
    // scala di servizio al bordo del tetto: due montanti e pioli
    g.strokeStyle = rgb([96, 102, 110], 0.85);
    g.lineWidth = 0.9;
    const l0 = fp(L, F[0] - L[0], F[1] - L[1], 0, 0.7, 0), l1 = fp(L, F[0] - L[0], F[1] - L[1], 0, 0.76, 0);
    line(g, l0, [l0[0], l0[1] - 9]);
    line(g, l1, [l1[0], l1[1] - 9]);
    for (let k = 0; k < 3; k++) line(g, [l0[0], l0[1] - 2 - k * 2.6], [l1[0], l1[1] - 2 - k * 2.6]);
    // parafulmine o antenna con punta in luce
    if (hash2i(seed, 19, 839) < 0.7) {
      g.strokeStyle = rgb([60, 66, 74]);
      g.lineWidth = 1.2;
      line(g, [cx + ha * 0.5, cy - hb * 0.1], [cx + ha * 0.5, cy - hb * 0.1 - 16]);
      g.fillStyle = rgb([220, 70, 60]);
      g.beginPath();
      g.arc(cx + ha * 0.5, cy - hb * 0.1 - 16, 1.7, 0, Math.PI * 2);
      g.fill();
      if (night) {
        g.fillStyle = rgb([220, 70, 60], 0.28);
        g.beginPath();
        g.arc(cx + ha * 0.5, cy - hb * 0.1 - 16, 4.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // muschio sui tetti esposti degli stili vecchi: macchie al bordo di nord-ovest
  if (age > 1.05) {
    for (let k = 0; k < 2; k++) {
      const t = 0.12 + hash2i(k + seed, seed + 31, 857) * 0.3;
      const px = cx + (T[0] - cx) * (1 - t) + (R[0] - T[0]) * (0.1 + t * 0.5);
      const py = cy + (T[1] - cy) * (1 - t) + (R[1] - T[1]) * (0.1 + t * 0.5);
      g.fillStyle = rgb([72, 104, 60], Math.min(0.24, 0.14 * age));
      g.beginPath();
      g.ellipse(px, py, 2.6 + k * 0.8, 1.4 + k * 0.4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (b.solar) paintSolar(g, cx, cy, ha * 0.5, hb * 0.5, seed);
  if (night) {
    // lucernario acceso di notte
    g.fillStyle = 'rgba(255, 226, 150, 0.36)';
    g.beginPath();
    g.ellipse(cx - ha * 0.2, cy + hb * 0.1, ha * 0.16, hb * 0.1, 0, 0, Math.PI * 2);
    g.fill();
  }
  return 0;
}

/**
 * Occlusione fra volumi: se il solido poggia su un volume più largo (podio,
 * basamento, terrazza) la base va in ombra di contatto; ritorna la forza 0..1.
 */
function volContactAO(b: VolBox, all: Vol[]): number {
  let ao = 0;
  for (const o of all) {
    if (o === b || o.kind !== 'box') continue;
    if (Math.abs(o.x - b.x) >= (o.w + b.w) / 2 || Math.abs(o.y - b.y) >= (o.d + b.d) / 2) continue;
    if (Math.abs(o.z + o.h - b.z) <= 1.5 && (o.w > b.w + 0.05 || o.d > b.d + 0.05)) ao = 0.16;
  }
  return ao;
}

/** Velo di occlusione alla base di una faccia (gradiente, non filtro): 12% dell'altezza. */
function paintAO(g: G, p: P, ux: number, uy: number, h: number, ao: number) {
  if (ao <= 0) return;
  const top = fp(p, ux, uy, h, 0.5, 0.88), base = fp(p, ux, uy, h, 0.5, 1);
  const gr = g.createLinearGradient(top[0], top[1], base[0], base[1]);
  gr.addColorStop(0, rgb([8, 18, 32], 0));
  gr.addColorStop(1, rgb([8, 18, 32], ao));
  fillQ(g, faceQuad(p, ux, uy, h, 0, 0.88, 1, 1), gr);
}

function paintBox(g: G, b: VolBox, night: boolean, ao = 0) {
  const bg = boxGeom(b);
  const col = b.color;
  const mat = b.material ?? 'concrete';
  // faccia sinistra (+y) in luce dal sole e destra (+x) in ombra
  const lc = shadeC(col, LIGHT_Y);
  const rc = shadeC(col, LIGHT_X);
  const uxL = bg.left[3][0] - bg.left[0][0], uyL = bg.left[3][1] - bg.left[0][1];
  const uxR = bg.right[3][0] - bg.right[0][0], uyR = bg.right[3][1] - bg.right[0][1];
  const seed = b.seed ?? 1;
  const age = b.age ?? 1;
  // ombra di contatto alla base
  g.strokeStyle = 'rgba(8, 18, 32, 0.22)';
  g.lineWidth = 1.6;
  line(g, bg.left[0], bg.left[3]);
  line(g, bg.right[0], bg.right[3]);
  // facciata continua in vetro: niente parete sotto, solo i pannelli
  const veil = mat === 'glass' && b.facade?.glass === true;
  if (!veil) {
    fillQ(g, bg.left, rgb(lc));
    fillQ(g, bg.right, rgb(rc));
    // materiale a pezzi (corsi, giunti, riflesso, invecchiamento) sotto le finestre
    paintMaterial(g, bg.lp, uxL, uyL, b.h, lc, mat, seed, 0, age);
    paintMaterial(g, bg.rp, uxR, uyR, b.h, rc, mat, seed + 7, 1, age);
  }
  if (b.facade) {
    const lit = night && b.night !== false;
    paintFacade(g, bg.lp, uxL, uyL, b.h, lc, 0, b.facade, lit, age);
    paintFacade(g, bg.rp, uxR, uyR, b.h, rc, 1, b.facade, lit, age);
  }
  // ombra di occlusione del volume sotto (podio o basamento più largo)
  paintAO(g, bg.lp, uxL, uyL, b.h, ao);
  paintAO(g, bg.rp, uxR, uyR, b.h, ao);
  // bordo esterno chiaro a sinistra e scuro a destra
  g.lineWidth = 1.1;
  g.strokeStyle = rgb([255, 250, 238], 0.34);
  line(g, bg.left[0], bg.left[1]);
  g.strokeStyle = rgb([10, 12, 18], 0.3);
  line(g, bg.right[0], bg.right[1]);
  if (b.roof !== null) paintRoof(g, bg, b, night);
}

function paintCyl(g: G, c: VolCyl) {
  const [cx, cy0] = iso(c.x, c.y, c.z);
  const cy = cy0;
  const rxp = c.r * HA;
  const ry = rxp * 0.45;
  const gr = g.createLinearGradient(cx - rxp, 0, cx + rxp, 0);
  gr.addColorStop(0, rgb(shadeC(c.color, LIGHT_Y)));
  gr.addColorStop(0.55, rgb(shadeC(c.color, 0.9)));
  gr.addColorStop(1, rgb(shadeC(c.color, LIGHT_X)));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(cx - rxp, cy - c.h);
  g.lineTo(cx - rxp, cy);
  g.ellipse(cx, cy, rxp, ry, 0, Math.PI, 0, true);
  g.lineTo(cx + rxp, cy - c.h);
  g.closePath();
  g.fill();
  if (c.bands) {
    g.fillStyle = 'rgba(255, 255, 255, 0.5)';
    const step = Math.max(5, c.h / 4);
    for (let y = cy - c.h + step * 0.5; y < cy - 2; y += step * 2) g.fillRect(cx - rxp, y, rxp * 2, step * 0.5);
  }
  g.fillStyle = rgb(shadeC(c.color, 1.12));
  g.beginPath();
  g.ellipse(cx, cy - c.h, rxp, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(30, 28, 26, 0.5)';
  g.beginPath();
  g.ellipse(cx, cy - c.h, rxp * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
  g.fill();
}

/** Profondità di un volume per l'ordine di disegno (prima i lontani, poi gli alti). */
const volDepth = (v: Vol) => v.x + v.y + (v.kind === 'box' ? v.z * 0.002 + (v.w + v.d) * 0.001 : 0) + v.z * 0.0005;

/** Disegna i volumi in ordine di profondità (painter's algorithm), con luce dal sole. */
export function paintVolumes(g: G, vols: Vol[], opts: { night?: boolean; shadow?: boolean } = {}): void {
  const night = opts.night === true;
  const sorted = [...vols].sort((a, b) => volDepth(a) - volDepth(b));
  // ombra della sagoma (proiettata in basso a destra) dai volumi più alti
  if (opts.shadow !== false) {
    for (const v of sorted) {
      if (v.kind !== 'box') continue;
      const len = Math.min(SHADOW.castMax, v.h * SHADOW.castX);
      if (len < 6) continue;
      const bg = boxGeom(v);
      const dx = len * 0.9, dy = len * SHADOW.castY / SHADOW.castX * 0.9;
      const g0 = g.createLinearGradient(bg.rp[0], bg.rp[1], bg.rp[0] + dx, bg.rp[1] + dy);
      g0.addColorStop(0, 'rgba(8, 18, 32, 0.24)');
      g0.addColorStop(1, 'rgba(8, 18, 32, 0)');
      fillQ(g, [[bg.left[0][0], bg.left[0][1]], [bg.right[0][0], bg.right[0][1]], [bg.right[0][0] + dx, bg.right[0][1] + dy], [bg.left[0][0] + dx, bg.left[0][1] + dy]], g0);
    }
  }
  for (const v of sorted) {
    if (v.kind === 'box') paintBox(g, v, night, volContactAO(v, sorted));
    else paintCyl(g, v);
  }
}
