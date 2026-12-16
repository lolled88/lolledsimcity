import { hash2i } from '@/game/rng';
import type { ZoneType } from '@/game/types';

// ---------------------------------------------------------------------------
// Sprite isometrici 2:1 pre-renderizzati (stile SimCity 3000): ogni edificio,
// zona e infrastruttura viene disegnato una volta in un canvas fuori schermo
// con luci, ombre, finestre, tetti e dettagli, poi blittato sul canvas di gioco.
// Scala base: mezza tile HA=32, HB=16 (tile 64×32).
// ---------------------------------------------------------------------------

export const HA = 32;
export const HB = 16;

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** larghezza logica dell'ancora (centro piede a terra) nello sprite */
  ox: number;
  oy: number;
  scale: number;
}

type RGB = [number, number, number];
type P = [number, number];
type G = CanvasRenderingContext2D;

const SCALE = 2;

const hex = (h: string): RGB => {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1): string => {
  const r = Math.max(0, Math.min(255, Math.round(c[0])));
  const g = Math.max(0, Math.min(255, Math.round(c[1])));
  const b = Math.max(0, Math.min(255, Math.round(c[2])));
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
};

// ------------------------------------------------------------------ primitive

function quad(g: G, pts: P[]) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

function diamond(g: G, cx: number, cy: number, ha: number, hb: number) {
  quad(g, [[cx, cy - hb], [cx + ha, cy], [cx, cy + hb], [cx - ha, cy]]);
}

function fillDiamond(g: G, cx: number, cy: number, ha: number, hb: number, fill: string | CanvasGradient) {
  g.fillStyle = fill;
  diamond(g, cx, cy, ha, hb);
  g.fill();
}

function facePoint(side: 0 | 1, cx: number, cyBase: number, ha: number, hb: number, h: number, t: number, v: number): P {
  return side === 0
    ? [cx - ha + t * ha, cyBase - h + t * hb + v * h]
    : [cx + ha - t * ha, cyBase - h + t * hb + v * h];
}

/** Scatola isometrica con facce sfumate (sinistra illuminata, destra in ombra). Ritorna cy del tetto. */
function drawBox(
  g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, body: RGB,
  opts: { top?: RGB | null; leftMul?: number; rightMul?: number } = {},
): number {
  const cyTop = cyBase - h;
  const lm = opts.leftMul ?? 1.1;
  const rm = opts.rightMul ?? 0.78;
  const gl = g.createLinearGradient(cx - ha, cyTop, cx, cyBase + hb);
  gl.addColorStop(0, css(shade(body, lm)));
  gl.addColorStop(1, css(shade(body, lm * 0.84)));
  g.fillStyle = gl;
  quad(g, [[cx - ha, cyBase], [cx - ha, cyTop], [cx, cyTop + hb], [cx, cyBase + hb]]);
  g.fill();
  const gr = g.createLinearGradient(cx, cyTop, cx + ha, cyBase + hb);
  gr.addColorStop(0, css(shade(body, rm * 1.06)));
  gr.addColorStop(1, css(shade(body, rm * 0.82)));
  g.fillStyle = gr;
  quad(g, [[cx + ha, cyBase], [cx + ha, cyTop], [cx, cyTop + hb], [cx, cyBase + hb]]);
  g.fill();
  // material bands and masonry joints on both walls
  if (h >= 8) {
    for (let k = 1; k <= 3; k++) {
      const v = k / 4;
      const a = facePoint(0, cx, cyBase, ha, hb, h, 0, v);
      const b = facePoint(0, cx, cyBase, ha, hb, h, 1, v);
      g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      g.lineWidth = 0.8;
      linef(g, a, b);
      const c2 = facePoint(1, cx, cyBase, ha, hb, h, 0, v);
      const d2 = facePoint(1, cx, cyBase, ha, hb, h, 1, v);
      g.strokeStyle = 'rgba(20, 24, 30, 0.14)';
      linef(g, c2, d2);
    }
  }
  // cornice shadow under the roof and ambient occlusion at ground
  g.strokeStyle = 'rgba(18, 14, 12, 0.32)';
  g.lineWidth = Math.max(1, 1.8);
  linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 0.025), facePoint(0, cx, cyBase, ha, hb, h, 1, 0.025));
  linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 0.025), facePoint(1, cx, cyBase, ha, hb, h, 1, 0.025));
  g.strokeStyle = 'rgba(12, 10, 8, 0.22)';
  g.lineWidth = Math.max(1, 1.4);
  linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 1), facePoint(0, cx, cyBase, ha, hb, h, 1, 1));
  linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 1), facePoint(1, cx, cyBase, ha, hb, h, 1, 1));
  if (opts.top !== null) {
    g.fillStyle = css(opts.top ?? shade(body, 1.24));
    diamond(g, cx, cyTop, ha, hb);
    g.fill();
  }
  return cyTop;
}

function linef(g: G, a: P, b: P) {
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.stroke();
}

function shadowDiamond(g: G, dx: number, dy: number, ha: number, hb: number) {
  g.fillStyle = 'rgba(8, 18, 32, 0.34)';
  diamond(g, dx * 2.8, dy * 2.2, ha * 1.08, hb * 1.08);
  g.fill();
}

function windowGrid(
  g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, cols: number, rows: number,
  opts: { dark: RGB; lit?: RGB; litChance?: number; padT?: number; padV?: number; seed?: number },
) {
  const padT = opts.padT ?? 0.09;
  const padV = opts.padV ?? 0.1;
  const dt = (1 - 2 * padT) / cols;
  const dv = (1 - 2 * padV) / rows;
  const seed = opts.seed ?? 1;
  for (const side of [0, 1] as const) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tc = padT + (c + 0.5) * dt;
        const vc = padV + (r + 0.5) * dv;
        const wt = dt * 0.62;
        const wv = dv * 0.58;
        const p1 = facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv / 2);
        const p2 = facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv / 2);
        const p3 = facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc + wv / 2);
        const p4 = facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc + wv / 2);
        const lit = hash2i(c + seed * 7 + side * 31, r * 13 + seed * 3, 73) < (opts.litChance ?? 0.32);
        // frame
        const ft = wt * 0.16, fv = wv * 0.16;
        quad(g, [
          facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc - wv / 2 - fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc - wv / 2 - fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc + wv / 2 + fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc + wv / 2 + fv),
        ]);
        g.fillStyle = side === 0 ? 'rgba(236, 228, 212, 0.55)' : 'rgba(96, 84, 72, 0.55)';
        g.fill();
        g.fillStyle = css(lit && opts.lit ? opts.lit : opts.dark);
        quad(g, [p1, p2, p3, p4]);
        g.fill();
        // sill and top shadow
        g.strokeStyle = 'rgba(255, 250, 238, 0.35)';
        g.lineWidth = 0.7;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc + wv / 2 + fv + 0.4), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc + wv / 2 + fv + 0.4));
        g.strokeStyle = 'rgba(20, 16, 14, 0.35)';
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv / 2), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv / 2));
      }
    }
    // floor ledges and vertical pilasters
    if (rows > 1) {
      g.strokeStyle = side === 0 ? 'rgba(255, 250, 240, 0.16)' : 'rgba(20, 16, 14, 0.22)';
      g.lineWidth = 0.9;
      for (let r = 0; r <= rows; r++) {
        const v = padV + r * dv;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, v), facePoint(side, cx, cyBase, ha, hb, h, 1, v));
      }
    }
    if (cols > 1) {
      g.strokeStyle = side === 0 ? 'rgba(255, 255, 255, 0.10)' : 'rgba(10, 8, 8, 0.16)';
      g.lineWidth = 0.7;
      for (let c = 0; c <= cols; c++) {
        const tt = padT + c * dt;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, tt, 0), facePoint(side, cx, cyBase, ha, hb, h, tt, 1));
      }
    }
  }
}

/** Facciata continua in vetro (grattacieli moderni) con lastre, montanti e luci accese. */
function glassWall(
  g: G, cx: number, cyBase: number, ha: number, hb: number, h: number,
  top: RGB, bottom: RGB, floors: number, cols: number, seed = 1,
) {
  for (const side of [0, 1] as const) {
    const mul = side === 0 ? 1 : 0.8;
    const p0 = facePoint(side, cx, cyBase, ha, hb, h, 0, 0);
    const p1 = facePoint(side, cx, cyBase, ha, hb, h, 1, 0);
    const p2 = facePoint(side, cx, cyBase, ha, hb, h, 1, 1);
    const p3 = facePoint(side, cx, cyBase, ha, hb, h, 0, 1);
    const gr = g.createLinearGradient(0, cyBase - h, 0, cyBase);
    gr.addColorStop(0, css(shade(mixc(top, [214, 238, 252], 0.3), mul)));
    gr.addColorStop(0.55, css(shade(mixc(top, bottom, 0.55), mul)));
    gr.addColorStop(1, css(shade(bottom, mul)));
    g.fillStyle = gr;
    quad(g, [p0, p1, p2, p3]);
    g.fill();
    // sky reflection streaks
    g.fillStyle = side === 0 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(230, 244, 255, 0.07)';
    quad(g, [
      facePoint(side, cx, cyBase, ha, hb, h, 0.08, 0.05), facePoint(side, cx, cyBase, ha, hb, h, 0.34, 0.05),
      facePoint(side, cx, cyBase, ha, hb, h, 0.56, 0.46), facePoint(side, cx, cyBase, ha, hb, h, 0.3, 0.46),
    ]);
    g.fill();
    g.fillStyle = 'rgba(20, 40, 60, 0.14)';
    quad(g, [
      facePoint(side, cx, cyBase, ha, hb, h, 0.0, 0.48), facePoint(side, cx, cyBase, ha, hb, h, 1.0, 0.48),
      facePoint(side, cx, cyBase, ha, hb, h, 1.0, 0.82), facePoint(side, cx, cyBase, ha, hb, h, 0.0, 0.82),
    ]);
    g.fill();
    g.strokeStyle = 'rgba(12, 16, 20, 0.32)';
    g.lineWidth = Math.max(1, 1.5);
    linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, 0.02), facePoint(side, cx, cyBase, ha, hb, h, 1, 0.02));
    g.strokeStyle = side === 0 ? 'rgba(18, 34, 52, 0.32)' : 'rgba(10, 22, 38, 0.45)';
    g.lineWidth = 0.9;
    for (let f = 1; f < floors; f++) {
      const v = f / floors;
      const a = facePoint(side, cx, cyBase, ha, hb, h, 0, v);
      const b = facePoint(side, cx, cyBase, ha, hb, h, 1, v);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    for (let c = 1; c < cols; c++) {
      const t = c / cols;
      const a = facePoint(side, cx, cyBase, ha, hb, h, t, 0);
      const b = facePoint(side, cx, cyBase, ha, hb, h, t, 1);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        if (hash2i(c + seed * 5 + side * 17, f * 11 + seed, 61) > 0.14) continue;
        const t0 = (c + 0.22) / cols;
        const t1 = (c + 0.78) / cols;
        const v0 = (f + 0.28) / floors;
        const v1 = (f + 0.74) / floors;
        g.fillStyle = side === 0 ? 'rgba(255, 238, 176, 0.72)' : 'rgba(255, 232, 160, 0.45)';
        quad(g, [
          facePoint(side, cx, cyBase, ha, hb, h, t0, v0), facePoint(side, cx, cyBase, ha, hb, h, t1, v0),
          facePoint(side, cx, cyBase, ha, hb, h, t1, v1), facePoint(side, cx, cyBase, ha, hb, h, t0, v1),
        ]);
        g.fill();
      }
    }
  }
}

function roofTiles(g: G, pts: P[], roof: RGB, mul: number) {
  g.fillStyle = css(shade(roof, mul));
  quad(g, pts);
  g.fill();
  g.strokeStyle = 'rgba(40, 24, 16, 0.18)';
  g.lineWidth = 0.7;
  const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let k = 1; k <= 3; k++) {
    const t = k / 4;
    const a = lerp(pts[0], pts[3], t);
    const b = lerp(pts[1], pts[2], t);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
}

/** Tetto a due falde: colmo lungo la diagonale c (ridgeAlongC=true) o r. */
function gableRoof(g: G, cx: number, cyTop: number, ha: number, hb: number, rise: number, roof: RGB, ridgeAlongC = true) {
  const top: P = [cx, cyTop - hb];
  const right: P = [cx + ha, cyTop];
  const bottom: P = [cx, cyTop + hb];
  const left: P = [cx - ha, cyTop];
  if (ridgeAlongC) {
    const r1: P = [cx - ha / 2, cyTop - hb / 2 - rise];
    const r2: P = [cx + ha / 2, cyTop + hb / 2 - rise];
    g.fillStyle = css(shade(roof, 0.66));
    quad(g, [top, left, r1]); g.fill();
    quad(g, [right, bottom, r2]); g.fill();
    roofTiles(g, [top, right, r2, r1], roof, 1.04);
    roofTiles(g, [left, r1, r2, bottom], roof, 0.8);
  } else {
    const r1: P = [cx - ha / 2, cyTop + hb / 2 - rise];
    const r2: P = [cx + ha / 2, cyTop - hb / 2 - rise];
    g.fillStyle = css(shade(roof, 0.66));
    quad(g, [top, right, r2]); g.fill();
    quad(g, [left, bottom, r1]); g.fill();
    roofTiles(g, [top, left, r1, r2], roof, 1.04);
    roofTiles(g, [right, bottom, r1, r2], roof, 0.8);
  }
}

/** Tetto a padiglione (piramidale). */
function pyramidRoof(g: G, cx: number, cyTop: number, ha: number, hb: number, rise: number, roof: RGB) {
  const top: P = [cx, cyTop - hb];
  const right: P = [cx + ha, cyTop];
  const bottom: P = [cx, cyTop + hb];
  const left: P = [cx - ha, cyTop];
  const apex: P = [cx, cyTop - rise];
  g.fillStyle = css(shade(roof, 0.96)); quad(g, [top, left, apex]); g.fill();
  g.fillStyle = css(shade(roof, 0.78)); quad(g, [top, right, apex]); g.fill();
  g.fillStyle = css(shade(roof, 1.08)); quad(g, [left, bottom, apex]); g.fill();
  g.fillStyle = css(shade(roof, 0.84)); quad(g, [bottom, right, apex]); g.fill();
  g.strokeStyle = 'rgba(30, 20, 14, 0.25)';
  g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(left[0], left[1]); g.lineTo(apex[0], apex[1]); g.lineTo(right[0], right[1]); g.stroke();
}

function tree(g: G, x: number, y: number, r: number, hue = 0) {
  g.fillStyle = 'rgba(10, 22, 36, 0.2)';
  g.beginPath(); g.ellipse(x + r * 0.75, y + r * 0.12, r * 0.95, r * 0.38, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6d4b30';
  g.fillRect(x - r * 0.13, y - r * 0.9, r * 0.26, r * 0.95);
  const greens: RGB[] = [[66, 124, 68], [86, 146, 80], [52, 108, 60]];
  g.fillStyle = css(greens[hue % 3]);
  g.beginPath();
  g.arc(x, y - r * 1.35, r * 0.85, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = css(greens[(hue + 1) % 3]);
  g.beginPath();
  g.arc(x - r * 0.42, y - r * 1.08, r * 0.62, 0, Math.PI * 2);
  g.arc(x + r * 0.45, y - r * 1.02, r * 0.56, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(220, 245, 190, 0.38)';
  g.beginPath(); g.arc(x - r * 0.22, y - r * 1.62, r * 0.3, 0, Math.PI * 2); g.fill();
}

function cylinder(g: G, x: number, yBase: number, rx: number, h: number, body: RGB, opts: { cap?: RGB; bands?: boolean } = {}) {
  const ry = rx * 0.45;
  const gr = g.createLinearGradient(x - rx, 0, x + rx, 0);
  gr.addColorStop(0, css(shade(body, 0.72)));
  gr.addColorStop(0.35, css(shade(body, 1.12)));
  gr.addColorStop(0.68, css(shade(body, 0.94)));
  gr.addColorStop(1, css(shade(body, 0.6)));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(x - rx, yBase - h);
  g.lineTo(x - rx, yBase);
  g.ellipse(x, yBase, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(x + rx, yBase - h);
  g.closePath();
  g.fill();
  if (opts.bands) {
    g.fillStyle = 'rgba(255, 255, 255, 0.55)';
    const step = Math.max(4, h / 4);
    for (let y = yBase - h + step * 0.5; y < yBase - 2; y += step * 2) {
      g.fillRect(x - rx, y, rx * 2, step * 0.6);
    }
  }
  g.fillStyle = css(opts.cap ?? shade(body, 1.15));
  g.beginPath(); g.ellipse(x, yBase - h, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(20, 30, 40, 0.25)';
  g.lineWidth = 0.7;
  g.stroke();
}

function smoke(g: G, x: number, y: number, r: number) {
  g.fillStyle = 'rgba(230, 236, 240, 0.4)';
  g.beginPath();
  g.arc(x, y, r * 0.6, 0, Math.PI * 2);
  g.arc(x + r * 0.55, y - r * 0.5, r * 0.45, 0, Math.PI * 2);
  g.fill();
}

function treeRow(g: G, x: number, y: number, n: number, gap: number, r: number, hue: number) {
  for (let i = 0; i < n; i++) tree(g, x + i * gap, y - i * gap * 0.5, r, hue + i);
}

// ------------------------------------------------------------------ builder

function makeSprite(
  ha: number, hb: number, rise: number,
  draw: (g: G, ha: number, hb: number) => void,
  padTop = 24, padBottom = 18, padLeft = 18, padRight = 30, yScale = 1,
): Sprite {
  const left = ha + padLeft;
  const right = ha + padRight;
  const top = rise * yScale + hb + padTop;
  const bottom = hb + padBottom;
  const w = left + right;
  const h = top + bottom;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * SCALE);
  canvas.height = Math.ceil(h * SCALE);
  const g = canvas.getContext('2d');
  if (!g) return { canvas, ox: left, oy: top, scale: SCALE };
  g.scale(SCALE, SCALE);
  g.translate(left, top);
  if (yScale !== 1) g.scale(1, yScale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g, ha, hb);
  return { canvas, ox: left, oy: top, scale: SCALE };
}

const cache = new Map<string, Sprite>();

// ============================================================================
//  ZONE (residenziale, commerciale, industriale) — 1×1
// ============================================================================

const ZONE_WALLS: Record<ZoneType, RGB[]> = {
  r: [[236, 224, 202], [242, 214, 186], [228, 224, 212], [212, 226, 236], [234, 206, 190], [222, 228, 214], [246, 228, 208], [216, 212, 204]],
  c: [[220, 218, 210], [198, 210, 220], [228, 220, 204], [206, 216, 224], [190, 204, 216], [226, 214, 196], [202, 214, 210], [216, 222, 228]],
  i: [[176, 160, 128], [160, 148, 124], [152, 132, 108], [168, 158, 140], [148, 140, 132], [184, 170, 140], [140, 130, 118], [172, 150, 118]],
};
const ZONE_ROOFS: Record<ZoneType, RGB[]> = {
  r: [[180, 84, 60], [162, 74, 54], [122, 136, 148], [156, 90, 60], [140, 72, 58], [104, 118, 130], [170, 98, 72], [116, 104, 92]],
  c: [[74, 110, 138], [62, 96, 122], [88, 122, 146], [70, 104, 132], [52, 86, 112], [94, 128, 152], [80, 114, 140], [64, 100, 128]],
  i: [[110, 104, 92], [96, 108, 118], [124, 98, 78], [102, 110, 104], [86, 92, 100], [132, 106, 82], [92, 102, 112], [116, 100, 88]],
};

function plinth(g: G, ha: number, hb: number, color: RGB, inset = 0.95) {
  fillDiamond(g, 0, 0, ha * inset, hb * inset, css(color));
}

function house(g: G, ha: number, hb: number, level: number, v: number) {
  const wall = ZONE_WALLS.r[v % 8];
  const roof = ZONE_ROOFS.r[(v + 3) % 8];
  const style = v % 4;
  plinth(g, ha, hb, [146, 192, 106], 0.96);
  // vialetto
  g.fillStyle = 'rgba(216, 204, 178, 0.95)';
  quad(g, [[ha * 0.08, hb * 0.42], [ha * 0.26, hb * 0.56], [ha * 0.5, hb * 0.42], [ha * 0.32, hb * 0.28]]);
  g.fill();
  const w = style === 3 ? 0.6 : 0.56;
  const bh = level === 1 ? 13 + (style === 2 ? 2 : 0) : 22 + (style === 1 ? 4 : 0);
  const cxa = style === 1 ? ha * 0.06 : -ha * 0.1;
  const cya = -hb * 0.08;
  const bha = ha * w;
  const bhb = hb * w;
  shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
  const cyTop = drawBox(g, cxa, cya, bha, bhb, bh, wall, { top: shade(wall, 0.98) });
  windowGrid(g, cxa, cya, bha, bhb, bh, level === 1 ? 2 : 3, level === 1 ? 1 : 2, {
    dark: [88, 112, 132], lit: [255, 232, 160], litChance: 0.42, seed: v + level * 5, padT: 0.14, padV: 0.16,
  });
  // porta
  g.fillStyle = css(shade(roof, 0.66));
  quad(g, [
    facePoint(1, cxa, cya, bha, bhb, bh, 0.45, 0.7), facePoint(1, cxa, cya, bha, bhb, bh, 0.57, 0.7),
    facePoint(1, cxa, cya, bha, bhb, bh, 0.57, 1), facePoint(1, cxa, cya, bha, bhb, bh, 0.45, 1),
  ]);
  g.fill();
  gableRoof(g, cxa, cyTop, bha * 1.04, bhb * 1.04, level === 1 ? 11 + (style === 2 ? 2 : 0) : 12, roof, style % 2 === 0);
  // comignolo
  drawBox(g, cxa - bha * 0.42, cyTop - 2, 3, 1.6, 6, [150, 92, 72], { top: [90, 80, 74] });
  if (style === 2) {
    // veranda con tettoia
    const px = ha * 0.26, py = hb * 0.2;
    const pTop = drawBox(g, px, py, ha * 0.2, hb * 0.2, 8, mixc(wall, [210, 198, 176], 0.4), { top: shade(wall, 0.96) });
    gableRoof(g, px, pTop, ha * 0.21, hb * 0.21, 6, roof, true);
  } else if (style === 3) {
    // annesso/rimessa laterale
    const sx = ha * 0.44, sy = -hb * 0.1;
    const sTop = drawBox(g, sx, sy, ha * 0.26, hb * 0.26, 9, mixc(wall, [190, 180, 166], 0.45), { top: roof });
    windowGrid(g, sx, sy, ha * 0.26, hb * 0.26, 9, 1, 1, { dark: [88, 112, 132], lit: [255, 232, 160], litChance: 0.4, seed: v + 21, padT: 0.18, padV: 0.22 });
    void sTop;
  }
  // giardino
  tree(g, ha * 0.52, hb * 0.04, level === 1 ? 7.5 + (style % 2) : 8.5, v);
  if (level === 2) tree(g, -ha * 0.62, hb * 0.2, 6.5 + (style % 2), v + 1);
}

function apartment(g: G, ha: number, hb: number, v: number) {
  const body = ZONE_WALLS.r[(v + 1) % 8];
  const roofList: RGB[] = [[150, 126, 108], [132, 132, 138], [164, 136, 112], [176, 92, 66], [108, 120, 132]];
  const roof = roofList[v % roofList.length];
  const style = v % 3;
  const bha = ha * (style === 1 ? 0.72 : 0.78);
  const bhb = hb * (style === 1 ? 0.72 : 0.78);
  const cx = style === 1 ? ha * 0.08 : 0;
  const h = 36 + style * 4;
  plinth(g, ha, hb, [146, 192, 106], 0.96);
  // prato e vialetto
  g.fillStyle = 'rgba(216, 204, 178, 0.9)';
  quad(g, [[-ha * 0.08, hb * 0.55], [ha * 0.04, hb * 0.62], [ha * 0.22, hb * 0.5], [ha * 0.1, hb * 0.44]]);
  g.fill();
  shadowDiamond(g, h * 0.3, h * 0.07, bha * 1.12, bhb * 1.12);
  const cyTop = drawBox(g, cx, 0, bha, bhb, h, body);
  drawBox(g, cx, 0, bha * 1.03, bhb * 1.03, 7, shade(body, 0.8), { top: null });
  windowGrid(g, cx, 0, bha, bhb, h, 4, 4, {
    dark: [86, 104, 122], lit: [255, 234, 170], litChance: 0.42, seed: v + 3, padT: 0.1, padV: 0.14,
  });
  // balconi
  for (const side of [0, 1] as const) {
    for (const vRow of [0.32, 0.56]) {
      const a = facePoint(side, cx, 0, bha, bhb, h, 0.12, vRow);
      const b = facePoint(side, cx, 0, bha, bhb, h, 0.42, vRow);
      const d = side === 0 ? [-2.4, 1.5] : [2.4, 1.5];
      g.fillStyle = 'rgba(248, 244, 236, 0.95)';
      quad(g, [a, b, [b[0] + d[0], b[1] + d[1]], [a[0] + d[0], a[1] + d[1]]]);
      g.fill();
      g.strokeStyle = 'rgba(80, 96, 110, 0.55)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(a[0] + d[0], a[1] + d[1] - 3);
      g.lineTo(b[0] + d[0], b[1] + d[1] - 3);
      g.stroke();
    }
  }
  if (style === 2) {
    // tetto a padiglione
    pyramidRoof(g, cx, cyTop - 2.6, bha * 0.94, bhb * 0.94, 10, roof);
  } else {
    drawBox(g, cx, cyTop, bha * 0.97, bhb * 0.97, 2.6, shade(body, 1.06), { top: roof });
  }
  drawBox(g, cx - bha * 0.28, cyTop - 2.4, 7, 3.4, 6, [184, 180, 172], { top: [150, 150, 148] });
  cylinder(g, cx + bha * 0.36, cyTop - 2.4, 5, 8, [166, 194, 212], { cap: [206, 224, 236] });
  if (style === 2) {
    // scala esterna antincendio
    g.strokeStyle = 'rgba(70, 78, 88, 0.85)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) {
      const yy = cyTop + 6 + k * 6;
      g.beginPath();
      g.moveTo(cx + bha * 0.86, yy);
      g.lineTo(cx + bha * 1.06, yy + 2.5);
      g.stroke();
    }
  }
  tree(g, -ha * 0.62, hb * 0.24, 7 + (v % 2), v + 2);
}

function resTower(g: G, ha: number, hb: number, v: number) {
  plinth(g, ha, hb, [140, 186, 108], 0.96);
  const body = ZONE_WALLS.r[v % 8];
  const trims: RGB[] = [[120, 126, 134], [146, 132, 118], [104, 116, 128], [156, 126, 110]];
  const trim = trims[v % 4];
  const style = v % 3;
  const ph = 18 + (style === 1 ? 4 : 0);
  shadowDiamond(g, 28, 7, ha * 0.96, hb * 0.96);
  const podiumTop = drawBox(g, 0, 0, ha * 0.84, hb * 0.84, ph, mixc(body, [196, 188, 174], 0.35));
  windowGrid(g, 0, 0, ha * 0.84, hb * 0.84, ph, 5, 2, {
    dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.5, seed: v + 9, padT: 0.08, padV: 0.12,
  });
  // torre principale
  const th = 44 + (style === 2 ? 8 : 0);
  const tha = ha * (style === 1 ? 0.62 : 0.56);
  const thb = hb * (style === 1 ? 0.62 : 0.56);
  const tBase = podiumTop + hb * 0.18;
  const towerTop = drawBox(g, 0, tBase, tha, thb, th, body, { top: shade(body, 1.08) });
  glassWall(g, 0, tBase, tha, thb, th, [150, 196, 226], [70, 114, 152], 11, 3, v + 2);
  // fascia marcapiano
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1.4;
  for (const side of [0, 1] as const) {
    for (const vv of [0.5, 0.8]) {
      const a = facePoint(side, 0, tBase, tha, thb, th, 0, vv);
      const b = facePoint(side, 0, tBase, tha, thb, th, 1, vv);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
  }
  // coronamento a gradoni + antenna
  const crownTop = style === 2
    ? drawBox(g, 0, towerTop, tha * 0.72, thb * 0.72, 9, mixc(body, trim, 0.4), { top: trim })
    : (pyramidRoof(g, 0, towerTop, tha * 0.8, thb * 0.8, 12, mixc(trim, body, 0.4)), towerTop - 12);
  if (style !== 2) {
    const gx = ha * 0.52;
    const gwTop = drawBox(g, gx, podiumTop + hb * 0.12, ha * 0.26, hb * 0.26, 24 + (style === 1 ? 8 : 0), body);
    glassWall(g, gx, podiumTop + hb * 0.12, ha * 0.26, hb * 0.26, 24 + (style === 1 ? 8 : 0), [150, 196, 226], [76, 120, 158], 7, 2, v + 5);
    drawBox(g, gx, gwTop, ha * 0.26, hb * 0.26, 2, trim, { top: trim });
  } else {
    // giardino pensile sulla sommità
    fillDiamond(g, 0, towerTop - 1, tha * 0.56, thb * 0.56, 'rgba(96, 152, 88, 0.95)');
  }
  // antenna
  g.strokeStyle = '#c9d2da';
  g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(0, crownTop); g.lineTo(0, crownTop - 16); g.stroke();
  g.fillStyle = '#e34b3f';
  g.beginPath(); g.arc(0, crownTop - 16, 1.6, 0, Math.PI * 2); g.fill();
  // tetto verde
  fillDiamond(g, 0, crownTop + 0.5, tha * 0.4, thb * 0.4, 'rgba(96, 152, 88, 0.9)');
  tree(g, ha * 0.6, hb * 0.3, 6.5, v + 1);
}

function shop(g: G, ha: number, hb: number, v: number) {
  const body = ZONE_WALLS.c[v % 8];
  const accents: RGB[] = [[214, 74, 62], [58, 124, 190], [58, 152, 104], [214, 142, 52], [128, 84, 162], [206, 96, 138], [52, 158, 164], [182, 116, 58]];
  const acc = accents[v % 8];
  plinth(g, ha, hb, [214, 206, 190], 0.95);
  const bha = ha * 0.82;
  const bhb = hb * 0.82;
  const h = v === 0 ? 18 : 24;
  shadowDiamond(g, h * 0.3, h * 0.08, bha * 1.08, bhb * 1.08);
  const cyTop = drawBox(g, 0, 0, bha, bhb, h, body);
  // vetrina al piano terra
  windowGrid(g, 0, 0, bha, bhb, h, 3, 2, { dark: [72, 104, 132], lit: [255, 238, 180], litChance: 0.55, seed: v + 4, padT: 0.1, padV: 0.58 });
  // tenda a righe
  g.fillStyle = css(acc);
  const n1 = facePoint(0, 0, 0, bha, bhb, h, 0.08, 0.6);
  const n2 = facePoint(0, 0, 0, bha, bhb, h, 0.92, 0.6);
  quad(g, [[n1[0] - 2.5, n1[1] + 1.5], [n2[0] - 2.5, n2[1] + 1.5], [n2[0], n2[1]], [n1[0], n1[1]]]);
  g.fill();
  const m1 = facePoint(1, 0, 0, bha, bhb, h, 0.08, 0.6);
  const m2 = facePoint(1, 0, 0, bha, bhb, h, 0.92, 0.6);
  g.fillStyle = css(shade(acc, 0.8));
  quad(g, [[m1[0] + 2.5, m1[1] + 1.5], [m2[0] + 2.5, m2[1] + 1.5], [m2[0], m2[1]], [m1[0], m1[1]]]);
  g.fill();
  // insegna
  g.fillStyle = css(shade(acc, 0.9));
  const si1 = facePoint(1, 0, 0, bha, bhb, h, 0.14, 0.12);
  const si2 = facePoint(1, 0, 0, bha, bhb, h, 0.86, 0.12);
  quad(g, [[si1[0], si1[1]], [si2[0], si2[1]], [si2[0], si2[1] + 4], [si1[0], si1[1] + 4]]);
  g.fill();
  // tetto
  drawBox(g, 0, cyTop, bha * 0.95, bhb * 0.95, 2, shade(body, 1.05), { top: shade(body, 1.16) });
  drawBox(g, bha * 0.3, cyTop - 2, 6, 3, 4.5, [170, 174, 178], { top: [140, 146, 152] });
  if (v % 2 === 1) tree(g, ha * 0.56, hb * 0.05, 6.5, v);
}

function officeMid(g: G, ha: number, hb: number, v: number) {
  const body = ZONE_WALLS.c[v % 8];
  const roof: RGB = [[108, 118, 128], [122, 112, 100], [96, 120, 130]][v % 3] as RGB;
  plinth(g, ha, hb, [206, 202, 192], 0.95);
  // podio
  const ph = 14;
  shadowDiamond(g, 22, 6, ha * 0.9, hb * 0.9);
  const podTop = drawBox(g, 0, 0, ha * 0.86, hb * 0.86, ph, mixc(body, [182, 188, 194], 0.4));
  windowGrid(g, 0, 0, ha * 0.86, hb * 0.86, ph, 4, 2, { dark: [78, 106, 132], lit: [255, 238, 178], litChance: 0.5, seed: v + 1, padT: 0.1, padV: 0.16 });
  // torre
  const h = 40;
  const tha = ha * 0.68;
  const thb = hb * 0.68;
  const base = podTop + hb * 0.2;
  const top = drawBox(g, 0, base, tha, thb, h, body, { top: roof });
  const gTops: RGB[] = [[126, 174, 206], [118, 190, 184], [146, 186, 134], [176, 164, 126]];
  const gBots: RGB[] = [[62, 102, 136], [54, 120, 122], [78, 116, 72], [112, 96, 64]];
  glassWall(g, 0, base, tha, thb, h, gTops[v % 4], gBots[v % 4], 9, 4, v + 3);
  drawBox(g, 0, top, tha * 0.94, thb * 0.94, 2.5, shade(body, 1.06), { top: roof });
  drawBox(g, -tha * 0.25, top - 2.5, 8, 4, 5, [176, 180, 184], { top: [144, 150, 156] });
  g.strokeStyle = '#c8d2dc'; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(tha * 0.2, top - 2.5); g.lineTo(tha * 0.2, top - 18); g.stroke();
  g.fillStyle = '#e34b3f';
  g.beginPath(); g.arc(tha * 0.2, top - 18, 1.5, 0, Math.PI * 2); g.fill();
  tree(g, ha * 0.58, hb * 0.12, 6, v + 1);
}

function officeTower(g: G, ha: number, hb: number, v: number) {
  plinth(g, ha, hb, [206, 202, 192], 0.95);
  const body = ZONE_WALLS.c[v % 8];
  const style = v % 3;
  shadowDiamond(g, 34, 9, ha * 0.95, hb * 0.95);
  // podio basso
  const ph = 16;
  const podTop = drawBox(g, 0, 0, ha * 0.9, hb * 0.9, ph, mixc(body, [176, 186, 194], 0.45));
  glassWall(g, 0, 0, ha * 0.9, hb * 0.9, ph, [150, 196, 224], [70, 116, 150], 4, 5, v + 1);
  // primo blocco
  const h1 = 42 + style * 6;
  const tha = ha * (style === 1 ? 0.72 : 0.68);
  const thb = hb * (style === 1 ? 0.72 : 0.68);
  const b1 = podTop + hb * 0.18;
  const gTops: RGB[] = [[142, 190, 222], [130, 206, 198], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[58, 100, 136], [48, 122, 124], [72, 116, 70], [112, 94, 62]];
  const t1 = drawBox(g, 0, b1, tha, thb, h1, body, { top: [112, 124, 136] });
  glassWall(g, 0, b1, tha, thb, h1, gTops[v % 4], gBots[v % 4], 11, 4, v + 4);
  // secondo blocco più stretto
  const b2 = t1;
  const t2 = style === 2
    ? drawBox(g, 0, b2, tha * 0.72, thb * 0.72, 14, mixc(body, [200, 212, 222], 0.5), { top: [188, 198, 208] })
    : drawBox(g, 0, b2, tha * 0.72, thb * 0.72, 16, mixc(body, [200, 212, 222], 0.5), { top: [188, 198, 208] });
  glassWall(g, 0, b2, tha * 0.72, thb * 0.72, 16, [164, 208, 236], [84, 128, 164], 4, 3, v + 6);
  if (style === 1) {
    // coronamento runabout in metallo
    drawBox(g, 0, t2, tha * 0.4, thb * 0.4, 5, [170, 180, 190], { top: [200, 210, 220] });
  }
  // guglia
  g.fillStyle = '#b9c6d2';
  g.beginPath();
  g.moveTo(-tha * 0.14, t2);
  g.lineTo(0, t2 - 20);
  g.lineTo(tha * 0.14, t2);
  g.closePath();
  g.fill();
  g.fillStyle = '#e34b3f';
  g.beginPath(); g.arc(0, t2 - 20, 1.6, 0, Math.PI * 2); g.fill();
  tree(g, ha * 0.62, hb * 0.1, 5.5, v + 2);
}

function warehouse(g: G, ha: number, hb: number, v: number) {
  const body = ZONE_WALLS.i[v % 8];
  const roof: RGB = ZONE_ROOFS.i[v % 8];
  plinth(g, ha, hb, [188, 180, 160], 0.95);
  const bha = ha * 0.86;
  const bhb = hb * 0.86;
  const h = 14;
  shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
  const cyTop = drawBox(g, 0, 0, bha, bhb, h, body);
  // tetto a dente di sega
  for (let k = 0; k < 2; k++) {
    const ox = -bha * 0.5 + k * bha * 0.55;
    g.fillStyle = css(shade(roof, 1.1 - k * 0.14));
    quad(g, [[ox, cyTop], [ox + bha * 0.36, cyTop - 5], [ox + bha * 0.36, cyTop + 1], [ox, cyTop + 6]]);
    g.fill();
  }
  // porte di carico
  for (const t of [0.24, 0.62]) {
    g.fillStyle = 'rgba(52, 58, 66, 0.9)';
    quad(g, [
      facePoint(1, 0, 0, bha, bhb, h, t, 0.42), facePoint(1, 0, 0, bha, bhb, h, t + 0.2, 0.42),
      facePoint(1, 0, 0, bha, bhb, h, t + 0.2, 1), facePoint(1, 0, 0, bha, bhb, h, t, 1),
    ]);
    g.fill();
  }
  windowGrid(g, 0, 0, bha, bhb, h, 4, 1, { dark: [92, 108, 122], lit: [255, 234, 170], litChance: 0.3, seed: v + 6, padT: 0.1, padV: 0.14 });
  cylinder(g, -bha * 0.62, 0, 5, 12, [172, 176, 180], { cap: [198, 202, 206] });
  // camioncino
  const tx = ha * 0.52, ty = hb * 0.28;
  drawBox(g, tx, ty, 6, 3.4, 5, [226, 228, 230], { top: [210, 214, 218] });
  drawBox(g, tx - 7, ty + 3.5, 3.4, 2, 4, [204, 72, 60], { top: [180, 60, 50] });
}

function factory(g: G, ha: number, hb: number, v: number) {
  const body: RGB = [[172, 98, 74], [150, 148, 142], [182, 162, 128], [118, 128, 138], [138, 108, 96], [166, 140, 106], [128, 136, 126], [156, 118, 98]][v % 8] as RGB;
  const roof: RGB = [[104, 104, 100], [92, 100, 108], [116, 100, 88], [96, 112, 104]][v % 4] as RGB;
  plinth(g, ha, hb, [182, 174, 154], 0.95);
  const bha = ha * 0.86;
  const bhb = hb * 0.86;
  const h = 22;
  shadowDiamond(g, 20, 6, bha * 1.08, bhb * 1.08);
  const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { top: roof });
  windowGrid(g, 0, 0, bha, bhb, h, 4, 3, { dark: [70, 92, 112], lit: [255, 226, 150], litChance: 0.38, seed: v + 8, padT: 0.08, padV: 0.1 });
  // tetto a due falde
  gableRoof(g, 0, cyTop, bha * 1.02, bhb * 1.02, 8, roof, v % 2 === 0);
  // ciminiere
  cylinder(g, bha * 0.5, cyTop + 2, 5, 30, [136, 92, 80], { bands: true, cap: [60, 50, 48] });
  smoke(g, bha * 0.5, cyTop - 34, 7);
  cylinder(g, bha * 0.18, cyTop + 4, 4, 22, [146, 100, 86], { bands: true, cap: [60, 50, 48] });
  smoke(g, bha * 0.18, cyTop - 24, 5.5);
  cylinder(g, -bha * 0.52, 0, 8, 16, [190, 196, 200], { cap: [214, 220, 224] });
  cylinder(g, -bha * 0.2, 0, 6, 12, [180, 186, 190], { cap: [206, 212, 216] });
}

function plant(g: G, ha: number, hb: number, v: number) {
  const body: RGB = [[154, 150, 142], [170, 142, 112], [128, 134, 142], [160, 152, 130], [142, 160, 150], [176, 158, 122], [134, 144, 136], [166, 134, 100]][v % 8] as RGB;
  plinth(g, ha, hb, [178, 172, 156], 0.95);
  shadowDiamond(g, 26, 7, ha * 0.94, hb * 0.94);
  // capannone principale
  const h1 = 20;
  const t1 = drawBox(g, -ha * 0.08, 0, ha * 0.68, hb * 0.68, h1, body, { top: [108, 112, 112] });
  windowGrid(g, -ha * 0.08, 0, ha * 0.68, hb * 0.68, h1, 3, 2, { dark: [76, 96, 114], lit: [255, 232, 160], litChance: 0.4, seed: v + 2, padT: 0.1, padV: 0.12 });
  // tetto a denti di sega
  for (let k = 0; k < 3; k++) {
    const ox = -ha * 0.62 + k * ha * 0.34;
    g.fillStyle = css([110 - k * 6, 116 - k * 4, 120]);
    quad(g, [[ox, t1 + hb * 0.05], [ox + ha * 0.24, t1 - 7], [ox + ha * 0.24, t1 + 1], [ox, t1 + hb * 0.42]]);
    g.fill();
  }
  // annesso
  const t2 = drawBox(g, ha * 0.56, hb * 0.22, ha * 0.3, hb * 0.3, 12, mixc(body, [124, 130, 138], 0.5), { top: [100, 106, 112] });
  windowGrid(g, ha * 0.56, hb * 0.22, ha * 0.3, hb * 0.3, 12, 2, 1, { dark: [80, 100, 118], lit: [255, 232, 160], litChance: 0.35, seed: v + 5, padT: 0.12, padV: 0.18 });
  // serbatoi e ciminiere
  cylinder(g, ha * 0.6, -hb * 0.42, 7, 18, [196, 202, 206], { cap: [220, 226, 230] });
  cylinder(g, -ha * 0.62, -hb * 0.05, 4.5, 34, [140, 96, 84], { bands: true, cap: [56, 50, 48] });
  smoke(g, -ha * 0.62, -hb * 0.05 - 38, 8);
  cylinder(g, -ha * 0.36, -hb * 0.3, 3.6, 26, [150, 104, 90], { bands: true, cap: [56, 50, 48] });
  smoke(g, -ha * 0.36, -hb * 0.3 - 30, 6);
  void t2;
}

const zonePainters: Record<ZoneType, Record<number, (g: G, ha: number, hb: number, v: number) => void>> = {
  r: { 1: (g, ha, hb, v) => house(g, ha, hb, 1, v), 2: (g, ha, hb, v) => house(g, ha, hb, 2, v), 3: apartment, 4: resTower },
  c: { 1: shop, 2: officeMid, 3: officeTower, 4: officeTower },
  i: { 1: warehouse, 2: factory, 3: plant, 4: plant },
};

const ZONE_RISE: Record<ZoneType, number[]> = {
  r: [0, 26, 38, 60, 108],
  c: [0, 36, 68, 108, 130],
  i: [0, 36, 64, 80, 80],
};

export function getZoneSprite(zone: ZoneType, level: number, variant: number): Sprite {
  const lvl = Math.max(1, Math.min(4, level));
  const vr = ((variant % 8) + 8) % 8;
  const key = `zone:${zone}:${lvl}:${vr}`;
  let sp = cache.get(key);
  if (!sp) {
    const painter = zonePainters[zone][lvl] ?? zonePainters[zone][1];
    sp = makeSprite(HA, HB, ZONE_RISE[zone][lvl] ?? 60, (g, ha, hb) => painter(g, ha, hb, vr), 26, 18, 18, 34);
    cache.set(key, sp);
  }
  return sp;
}

// ============================================================================
//  EDIFICI SPECIALI
// ============================================================================

function drawCoal(g: G, ha: number, hb: number) {
  const body = hex('#6b5b4b');
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#8e8a80');
  shadowDiamond(g, 26, 8, ha * 0.9, hb * 0.9);
  // sala caldaie
  const t = drawBox(g, -ha * 0.1, -hb * 0.06, ha * 0.62, hb * 0.62, 24, mixc(body, [128, 112, 96], 0.5), { top: [88, 80, 72] });
  windowGrid(g, -ha * 0.1, -hb * 0.06, ha * 0.62, hb * 0.62, 24, 4, 2, { dark: [64, 76, 90], lit: [255, 226, 150], litChance: 0.4, seed: 12, padT: 0.08, padV: 0.12 });
  // tetti a dente di sega
  for (let k = 0; k < 3; k++) {
    const ox = -ha * 0.68 + k * ha * 0.38;
    g.fillStyle = css([96 - k * 5, 92 - k * 4, 86]);
    quad(g, [[ox, t + 3], [ox + ha * 0.3, t - 6], [ox + ha * 0.3, t + 2], [ox, t + 12]]);
    g.fill();
  }
  // cumuli di carbone
  g.fillStyle = '#2c2b2e';
  g.beginPath(); g.ellipse(ha * 0.62, hb * 0.42, ha * 0.2, hb * 0.26, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#403d3c';
  g.beginPath(); g.ellipse(ha * 0.56, hb * 0.36, ha * 0.12, hb * 0.16, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3a3835';
  g.beginPath(); g.ellipse(ha * 0.9, hb * 0.06, ha * 0.13, hb * 0.17, 0, 0, Math.PI * 2); g.fill();
  // ciminiere
  cylinder(g, -ha * 0.52, -hb * 0.04, 6.5, 44, [124, 112, 104], { bands: true, cap: [56, 50, 48] });
  smoke(g, -ha * 0.52, -hb * 0.04 - 48, 9);
  cylinder(g, -ha * 0.24, -hb * 0.3, 5.5, 36, [134, 120, 110], { bands: true, cap: [56, 50, 48] });
  smoke(g, -ha * 0.24, -hb * 0.3 - 40, 7.5);
  // annesso e nastro trasportatore
  drawBox(g, ha * 0.44, hb * 0.1, ha * 0.3, hb * 0.3, 12, mixc(body, [150, 130, 100], 0.4), { top: [86, 80, 72] });
  g.strokeStyle = '#4a4640'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(-ha * 0.02, 8); g.lineTo(ha * 0.5, -10); g.stroke();
}

function drawGas(g: G, ha: number, hb: number) {
  const body = hex('#7c8a96');
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#8e9498');
  shadowDiamond(g, 20, 6, ha * 0.88, hb * 0.88);
  const t = drawBox(g, -ha * 0.12, -hb * 0.1, ha * 0.62, hb * 0.62, 20, mixc(body, [170, 184, 196], 0.5), { top: [110, 122, 134] });
  windowGrid(g, -ha * 0.12, -hb * 0.1, ha * 0.62, hb * 0.62, 20, 3, 2, { dark: [68, 86, 104], lit: [255, 232, 160], litChance: 0.4, seed: 18, padT: 0.1, padV: 0.12 });
  // serbatoi a sfera
  cylinder(g, ha * 0.52, -hb * 0.05, 11, 16, [206, 214, 220], { cap: [228, 234, 238] });
  cylinder(g, ha * 0.56, hb * 0.42, 11, 16, [196, 206, 214], { cap: [222, 230, 234] });
  // tubo
  g.strokeStyle = '#d8e0e6'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(ha * 0.2, 4); g.lineTo(ha * 0.48, 2); g.stroke();
  // camino con fiamma
  cylinder(g, -ha * 0.56, hb * 0.1, 5, 32, [140, 146, 152], { bands: true, cap: [60, 62, 66] });
  g.fillStyle = 'rgba(255, 170, 70, 0.85)';
  g.beginPath(); g.ellipse(-ha * 0.56, hb * 0.1 - 35, 3, 6, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(140, 200, 255, 0.55)';
  g.beginPath(); g.ellipse(-ha * 0.56, hb * 0.1 - 33, 1.6, 3.2, 0, 0, Math.PI * 2); g.fill();
  void t;
}

function drawFusion(g: G, ha: number, hb: number, grand: boolean) {
  const base = hex(grand ? '#cfd8e2' : '#c9d6e3');
  const glow: RGB = [120, 210, 255];
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#7f8a94');
  shadowDiamond(g, 28, 8, ha * 0.88, hb * 0.88);
  // basamento a gradoni
  const t1 = drawBox(g, 0, 0, ha * 0.82, hb * 0.82, 9, mixc(base, [150, 164, 178], 0.5), { top: [176, 190, 202] });
  windowGrid(g, 0, 0, ha * 0.82, hb * 0.82, 9, 5, 1, { dark: [46, 88, 120], lit: [170, 235, 255], litChance: 0.6, seed: 22, padT: 0.06, padV: 0.2 });
  const t2 = drawBox(g, 0, t1 - 1, ha * 0.62, hb * 0.62, 14, mixc(base, [190, 204, 216], 0.5), { top: [196, 210, 222] });
  glassWall(g, 0, t1 - 1, ha * 0.62, hb * 0.62, 14, [150, 220, 250], [60, 130, 180], 3, 4, 6);
  // cupola reattore
  const cx = 0, cy = t2;
  const rx = ha * 0.44, ry = hb * 0.44;
  const domeH = 26;
  const gr = g.createLinearGradient(0, cy - domeH, 0, cy + ry);
  gr.addColorStop(0, 'rgba(236, 250, 255, 0.98)');
  gr.addColorStop(0.5, 'rgba(150, 224, 250, 0.96)');
  gr.addColorStop(1, 'rgba(70, 150, 200, 0.95)');
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0);
  g.bezierCurveTo(cx + rx, cy - domeH * 0.72, cx + rx * 0.6, cy - domeH, cx, cy - domeH);
  g.bezierCurveTo(cx - rx * 0.6, cy - domeH, cx - rx, cy - domeH * 0.72, cx - rx, cy);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.65)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(cx, cy - domeH + 3, rx * 0.42, ry * 0.28, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath(); g.ellipse(cx - rx * 0.36, cy - domeH * 0.5, rx * 0.14, ry * 0.3, -0.5, 0, Math.PI * 2); g.fill();
  // bagliore
  g.fillStyle = 'rgba(120, 220, 255, 0.18)';
  g.beginPath(); g.ellipse(cx, cy - domeH * 0.5, rx * 1.3, domeH * 1.25, 0, 0, Math.PI * 2); g.fill();
  // torri con anelli
  for (const side of [-1, 1]) {
    const tx = side * ha * 0.66;
    const ty = side * hb * 0.2;
    cylinder(g, tx, ty, 6.5, 28, mixc(base, [140, 156, 172], 0.5), { cap: [210, 226, 238] });
    g.strokeStyle = css(glow);
    g.lineWidth = 2.2;
    g.beginPath(); g.ellipse(tx, ty - 22, 7.5, 3.6, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(160, 235, 255, 0.5)';
    g.beginPath(); g.ellipse(tx, ty - 31, 3.5, 7, 0, 0, Math.PI * 2); g.fill();
  }
}

function drawTower(g: G, ha: number, hb: number) {
  shadowDiamond(g, 8, 3, ha * 0.5, hb * 0.5);
  fillDiamond(g, 0, 0, ha * 0.32, hb * 0.32, '#9a9c9e');
  const H = 50;
  const steel = '#8d99a6';
  const w = 6;
  g.strokeStyle = steel;
  g.lineWidth = 1.5;
  for (const [dx, top] of [[-1, 0.22], [1, 0.22]] as const) {
    g.beginPath();
    g.moveTo(dx * w, 0);
    g.lineTo(dx * 1.6, -H * top);
    g.lineTo(dx * 1.3, -H * 0.55);
    g.lineTo(dx * 0.8, -H);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-w, 0); g.lineTo(0, -H); g.lineTo(w, 0);
  g.stroke();
  // crociere
  for (let i = 0; i < 5; i++) {
    const y0 = -(i / 5) * H * 0.94;
    const y1 = -((i + 1) / 5) * H * 0.94;
    const w0 = w * (1 - i / 6);
    const w1 = w * (1 - (i + 1) / 6);
    g.beginPath();
    g.moveTo(-w0, y0); g.lineTo(w1, y1);
    g.moveTo(w0, y0); g.lineTo(-w1, y1);
    g.stroke();
  }
  // bracci
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(-w * 2.6, -H * 0.56); g.lineTo(w * 2.6, -H * 0.56);
  g.moveTo(-w * 2.0, -H * 0.8); g.lineTo(w * 2.0, -H * 0.8);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 0.8;
  for (const dx of [-w * 2.6, -w * 1.3, w * 1.3, w * 2.6]) {
    g.beginPath(); g.moveTo(dx, -H * 0.56); g.lineTo(dx, -H * 0.5); g.stroke();
  }
  g.fillStyle = '#e34b3f';
  g.beginPath(); g.arc(0, -H, 1.5, 0, Math.PI * 2); g.fill();
}

function drawWaterTower(g: G, ha: number, hb: number) {
  shadowDiamond(g, 8, 3, ha * 0.42, hb * 0.42);
  fillDiamond(g, 0, 0, ha * 0.36, hb * 0.36, '#a7a8a6');
  // gambe
  g.strokeStyle = '#78848e';
  g.lineWidth = 2;
  for (const [x, y] of [[-9, 2], [9, 2], [0, -5], [0, 7]] as P[]) {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x * 0.7, -18); g.stroke();
  }
  g.beginPath();
  g.moveTo(-9, -4); g.lineTo(9, -9);
  g.moveTo(-9, -9); g.lineTo(9, -4);
  g.stroke();
  // serbatoio
  cylinder(g, 0, -18, 15, 15, [98, 176, 226], { cap: [150, 208, 244] });
  // tetto conico
  g.fillStyle = '#5d89a8';
  g.beginPath(); g.ellipse(0, -33, 15, 6.5, 0, Math.PI, 0); g.lineTo(0, -43); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(-4, -23, 2.2, 7, -0.2, 0, Math.PI * 2); g.fill();
}

function drawPump(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#8d949a');
  shadowDiamond(g, 16, 5, ha * 0.85, hb * 0.85);
  const body: RGB = [140, 152, 164];
  const t = drawBox(g, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 13, mixc(body, [190, 200, 210], 0.4), { top: [120, 132, 144] });
  windowGrid(g, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 13, 3, 1, { dark: [64, 88, 108], lit: [255, 232, 160], litChance: 0.4, seed: 33, padT: 0.1, padV: 0.2 });
  // grossa conduttura blu
  g.strokeStyle = '#2f78b4';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(ha * 0.1, 2);
  g.bezierCurveTo(ha * 0.6, 6, ha * 0.7, -hb * 0.5, ha * 0.86, -hb * 0.5);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(ha * 0.12, 0);
  g.bezierCurveTo(ha * 0.6, 4, ha * 0.7, -hb * 0.5 - 2, ha * 0.86, -hb * 0.5 - 2);
  g.stroke();
  // valvola
  g.fillStyle = '#d33b32';
  g.beginPath(); g.arc(ha * 0.5, 1.5, 3.2, 0, Math.PI * 2); g.fill();
  cylinder(g, -ha * 0.62, -hb * 0.1, 5, 18, [168, 190, 208], { cap: [206, 222, 236] });
  void t;
}

function civicBox(g: G, ha: number, hb: number, body: RGB, accent: RGB, h: number, opts: { roof?: RGB } = {}) {
  const t = drawBox(g, 0, 0, ha * 0.7, hb * 0.7, h, body, { top: opts.roof ?? shade(body, 1.1) });
  windowGrid(g, 0, 0, ha * 0.7, hb * 0.7, h, 4, Math.max(2, Math.round(h / 12)), { dark: [82, 104, 124], lit: [255, 236, 170], litChance: 0.42, seed: Math.round(h), padT: 0.08, padV: 0.1 });
  // basamento
  drawBox(g, 0, 0, ha * 0.73, hb * 0.73, 4, shade(body, 0.84), { top: null });
  // porta
  g.fillStyle = css(shade(accent, 0.8));
  quad(g, [
    facePoint(1, 0, 0, ha * 0.7, hb * 0.7, h, 0.42, 0.72), facePoint(1, 0, 0, ha * 0.7, hb * 0.7, h, 0.58, 0.72),
    facePoint(1, 0, 0, ha * 0.7, hb * 0.7, h, 0.58, 1), facePoint(1, 0, 0, ha * 0.7, hb * 0.7, h, 0.42, 1),
  ]);
  g.fill();
  return t;
}

function flagpole(g: G, x: number, y: number, h: number, flag: RGB) {
  g.strokeStyle = '#d8dce0'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke();
  g.fillStyle = css(flag);
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + 10, y - h + 3);
  g.lineTo(x, y - h + 7);
  g.closePath();
  g.fill();
}

function drawPolice(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#a8a49a');
  shadowDiamond(g, 16, 5, ha * 0.85, hb * 0.85);
  const body = hex('#5c6bc0');
  const accent = hex('#283593');
  const t = civicBox(g, ha, hb, mixc(body, [210, 216, 228], 0.5), accent, 22);
  // fascia blu e insegna
  g.fillStyle = css(accent);
  quad(g, [
    facePoint(1, 0, 0, ha * 0.7, hb * 0.7, 22, 0.06, 0.06), facePoint(1, 0, 0, ha * 0.7, hb * 0.7, 22, 0.94, 0.06),
    facePoint(1, 0, 0, ha * 0.7, hb * 0.7, 22, 0.94, 0.16), facePoint(1, 0, 0, ha * 0.7, hb * 0.7, 22, 0.06, 0.16),
  ]);
  g.fill();
  drawBox(g, -ha * 0.1, t, 8, 4, 5, [188, 192, 198], { top: [150, 154, 160] });
  flagpole(g, ha * 0.62, hb * 0.1, 26, [46, 96, 200]);
  // stella bianca stilizzata
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.arc(0, t - 1, 2.4, 0, Math.PI * 2); g.fill();
}

function drawFire(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#aaa59a');
  shadowDiamond(g, 16, 5, ha * 0.85, hb * 0.85);
  const body = hex('#b94a3e');
  const accent = hex('#7f1d1d');
  const t = drawBox(g, 0, 0, ha * 0.7, hb * 0.7, 22, body, { top: [126, 54, 48] });
  windowGrid(g, 0, 0, ha * 0.7, hb * 0.7, 22, 3, 2, { dark: [84, 66, 62], lit: [255, 230, 150], litChance: 0.45, seed: 51, padT: 0.08, padV: 0.1 });
  // rimessa
  for (const s of [0, 1] as const) {
    g.fillStyle = css(accent);
    const a = facePoint(s, 0, 0, ha * 0.7, hb * 0.7, 22, 0.16, 0.5);
    const b = facePoint(s, 0, 0, ha * 0.7, hb * 0.7, 22, 0.78, 0.5);
    quad(g, [a, b, facePoint(s, 0, 0, ha * 0.7, hb * 0.7, 22, s === 0 ? 0.78 : 0.16, 1), facePoint(s, 0, 0, ha * 0.7, hb * 0.7, 22, s === 0 ? 0.16 : 0.78, 1)]);
    g.fill();
  }
  // torretta tubi
  const tt = drawBox(g, -ha * 0.56, hb * 0.06, ha * 0.18, hb * 0.18, 32, mixc(body, [220, 200, 190], 0.25), { top: [126, 54, 48] });
  pyramidRoof(g, -ha * 0.56, tt, ha * 0.2, hb * 0.2, 7, [120, 60, 52]);
  drawBox(g, ha * 0.4, t, 8, 4, 4, [190, 190, 190], { top: [150, 150, 150] });
}

function drawHospital(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#c2beb4');
  shadowDiamond(g, 22, 7, ha * 0.86, hb * 0.86);
  const body: RGB = [236, 236, 232];
  const accent: RGB = [205, 58, 54];
  const h = 30;
  const t = drawBox(g, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, body, { top: [206, 210, 214] });
  windowGrid(g, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, 5, 4, { dark: [88, 112, 134], lit: [255, 238, 180], litChance: 0.42, seed: 61, padT: 0.07, padV: 0.1 });
  // ali
  const t2 = drawBox(g, ha * 0.5, hb * 0.28, ha * 0.28, hb * 0.28, 16, mixc(body, [220, 224, 226], 0.4), { top: [198, 204, 208] });
  windowGrid(g, ha * 0.5, hb * 0.28, ha * 0.28, hb * 0.28, 16, 2, 2, { dark: [88, 112, 134], lit: [255, 238, 180], litChance: 0.45, seed: 62, padT: 0.14, padV: 0.16 });
  void t2;
  // croce rossa sul tetto
  const cx = -ha * 0.06, cy = t - 1;
  g.fillStyle = css(accent);
  g.save();
  g.translate(cx, cy);
  g.rotate(0);
  g.fillRect(-1.8, -10, 3.6, 20);
  g.fillRect(-10, -1.8, 20, 3.6);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.ellipse(cx, cy + 4, 12, 6, 0, 0, Math.PI * 2); g.fill();
  // eliporto laterale
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.6;
  g.beginPath(); g.ellipse(ha * 0.5, hb * 0.3, 10, 5, 0, 0, Math.PI * 2); g.stroke();
  // ingresso
  g.fillStyle = 'rgba(80, 110, 136, 0.9)';
  quad(g, [
    facePoint(1, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, 0.4, 0.66), facePoint(1, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, 0.6, 0.66),
    facePoint(1, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, 0.6, 1), facePoint(1, -ha * 0.06, -hb * 0.06, ha * 0.6, hb * 0.6, h, 0.4, 1),
  ]);
  g.fill();
  cylinder(g, -ha * 0.5, -hb * 0.4, 3.4, 24, [220, 222, 224], { cap: [244, 244, 244] });
  g.fillStyle = css(accent);
  g.beginPath(); g.arc(-ha * 0.5, -hb * 0.4 - 24, 2.4, 0, Math.PI * 2); g.fill();
}

function drawSchool(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#b8b09c');
  shadowDiamond(g, 14, 5, ha * 0.84, hb * 0.84);
  const body: RGB = [240, 224, 148];
  const t = drawBox(g, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, body, { top: [196, 172, 96] });
  windowGrid(g, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, 4, 2, { dark: [86, 110, 130], lit: [255, 240, 180], litChance: 0.48, seed: 71, padT: 0.08, padV: 0.12 });
  gableRoof(g, -ha * 0.08, t, ha * 0.67, hb * 0.67, 8, [164, 84, 62], true);
  // ingresso
  g.fillStyle = 'rgba(120, 84, 62, 0.9)';
  quad(g, [
    facePoint(1, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, 0.42, 0.62), facePoint(1, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, 0.58, 0.62),
    facePoint(1, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, 0.58, 1), facePoint(1, -ha * 0.08, -hb * 0.06, ha * 0.64, hb * 0.64, 16, 0.42, 1),
  ]);
  g.fill();
  flagpole(g, ha * 0.56, hb * 0.16, 26, [226, 188, 64]);
  // campetto
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(-ha * 0.5, hb * 0.42, 9, 4.5, 0, 0, Math.PI * 2); g.stroke();
  tree(g, ha * 0.58, -hb * 0.24, 7, 1);
  tree(g, -ha * 0.66, hb * 0.3, 6, 2);
}

function drawUniversity(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#a8b890');
  g.strokeStyle = 'rgba(226, 214, 188, 0.9)'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(-ha * 0.7, hb * 0.5); g.lineTo(ha * 0.3, -hb * 0.1); g.lineTo(ha * 0.75, hb * 0.1); g.stroke();
  shadowDiamond(g, 26, 8, ha * 0.85, hb * 0.85);
  const stone: RGB = [226, 214, 196];
  // ali
  drawBox(g, -ha * 0.44, -hb * 0.05, ha * 0.26, hb * 0.26, 20, mixc(stone, [206, 196, 180], 0.4), { top: [170, 162, 150] });
  windowGrid(g, -ha * 0.44, -hb * 0.05, ha * 0.26, hb * 0.26, 20, 2, 3, { dark: [90, 108, 124], lit: [255, 236, 176], litChance: 0.42, seed: 81, padT: 0.14, padV: 0.1 });
  gableRoof(g, -ha * 0.44, -hb * 0.05 - 20, ha * 0.27, hb * 0.27, 5, [136, 110, 96], true);
  drawBox(g, ha * 0.46, hb * 0.14, ha * 0.26, hb * 0.26, 18, mixc(stone, [206, 196, 180], 0.4), { top: [170, 162, 150] });
  windowGrid(g, ha * 0.46, hb * 0.14, ha * 0.26, hb * 0.26, 18, 2, 2, { dark: [90, 108, 124], lit: [255, 236, 176], litChance: 0.42, seed: 82, padT: 0.14, padV: 0.12 });
  gableRoof(g, ha * 0.46, hb * 0.14 - 18, ha * 0.27, hb * 0.27, 5, [136, 110, 96], false);
  // corpo centrale con portico e cupola
  const t = drawBox(g, 0, -hb * 0.04, ha * 0.36, hb * 0.36, 26, stone, { top: [190, 182, 168] });
  // colonne
  g.fillStyle = 'rgba(248, 242, 228, 0.95)';
  for (const tt of [0.16, 0.3, 0.44, 0.58]) {
    for (const side of [0, 1] as const) {
      const a = facePoint(side, 0, -hb * 0.04, ha * 0.36, hb * 0.36, 26, tt, 0.42);
      const b = facePoint(side, 0, -hb * 0.04, ha * 0.36, hb * 0.36, 26, tt + 0.06, 0.42);
      const c = facePoint(side, 0, -hb * 0.04, ha * 0.36, hb * 0.36, 26, tt + 0.06, 1);
      const d = facePoint(side, 0, -hb * 0.04, ha * 0.36, hb * 0.36, 26, tt, 1);
      g.fillStyle = side === 0 ? 'rgba(250, 244, 230, 0.95)' : 'rgba(214, 206, 190, 0.95)';
      quad(g, [a, b, c, d]); g.fill();
    }
  }
  // frontone
  g.fillStyle = '#d8ccb6';
  g.beginPath();
  g.moveTo(-ha * 0.38, t + hb * 0.1); g.lineTo(0, t - 10); g.lineTo(ha * 0.38, t + hb * 0.1);
  g.closePath(); g.fill();
  // torre dell'orologio
  const towerTop = drawBox(g, 0, t - 4, ha * 0.14, hb * 0.14, 16, mixc(stone, [214, 202, 184], 0.4), { top: [168, 160, 148] });
  g.fillStyle = '#fdf6e3';
  g.beginPath(); g.arc(0, towerTop + 6, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3b3630'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, towerTop + 6); g.lineTo(0, towerTop + 3); g.moveTo(0, towerTop + 6); g.lineTo(2.4, towerTop + 7); g.stroke();
  pyramidRoof(g, 0, towerTop, ha * 0.15, hb * 0.15, 12, [120, 132, 128]);
  // alberi del viale
  treeRow(g, -ha * 0.7, hb * 0.62, 4, 16, 6, 0);
  treeRow(g, ha * 0.2, hb * 0.66, 3, 15, 5.5, 1);
}

function drawPark(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#86b86e');
  fillDiamond(g, 0, 0, ha * 0.7, hb * 0.7, '#97c67c');
  // laghetto
  g.fillStyle = '#4a9bc9';
  g.beginPath(); g.ellipse(-ha * 0.18, hb * 0.14, ha * 0.28, hb * 0.26, 0.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(-ha * 0.24, hb * 0.1, ha * 0.13, hb * 0.08, 0.2, 0, Math.PI * 2); g.fill();
  // vialetti
  g.strokeStyle = 'rgba(228, 216, 190, 0.95)'; g.lineWidth = 4;
  g.beginPath();
  g.moveTo(ha * 0.7, -hb * 0.1);
  g.quadraticCurveTo(ha * 0.2, hb * 0.5, -ha * 0.5, hb * 0.36);
  g.stroke();
  g.beginPath(); g.moveTo(ha * 0.18, hb * 0.56); g.quadraticCurveTo(ha * 0.1, 0, ha * 0.4, -hb * 0.5); g.stroke();
  // fontana
  g.fillStyle = '#c2c8ce';
  g.beginPath(); g.ellipse(ha * 0.24, -hb * 0.14, 7, 3.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7cc4e8';
  g.beginPath(); g.ellipse(ha * 0.24, -hb * 0.16, 4.6, 2.2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.beginPath(); g.ellipse(ha * 0.24, -hb * 0.16 - 5, 1.2, 4.5, 0, 0, Math.PI * 2); g.fill();
  // alberi e fiori
  tree(g, -ha * 0.58, -hb * 0.26, 9, 0);
  tree(g, -ha * 0.2, -hb * 0.54, 8, 1);
  tree(g, ha * 0.52, -hb * 0.42, 8.5, 2);
  tree(g, ha * 0.62, hb * 0.22, 8, 0);
  tree(g, -ha * 0.52, hb * 0.34, 7.5, 1);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(232, 96, 108, 0.9)' : 'rgba(246, 206, 92, 0.9)';
    g.beginPath();
    g.arc(-ha * 0.72 + i * 5.5, hb * 0.06 + (i % 3) * 4, 1.4, 0, Math.PI * 2);
    g.fill();
  }
}

function drawLandfill(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#8b7a5f');
  fillDiamond(g, 0, 0, ha * 0.8, hb * 0.8, '#9c8867');
  // cumuli rifiuti
  const mounds: [number, number, number, number, string][] = [
    [-ha * 0.3, hb * 0.1, 20, 11, '#6c6350'],
    [ha * 0.12, -hb * 0.16, 22, 12, '#7b6f58'],
    [ha * 0.35, hb * 0.28, 16, 9, '#655c4b'],
  ];
  for (const [x, y, rx, ry, c] of mounds) {
    g.fillStyle = c;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(200, 190, 164, 0.5)';
    g.beginPath(); g.ellipse(x - rx * 0.25, y - ry * 0.4, rx * 0.3, ry * 0.28, 0, 0, Math.PI * 2); g.fill();
  }
  // bulldozer
  drawBox(g, -ha * 0.48, hb * 0.34, 8, 4.5, 5.5, [222, 176, 52], { top: [188, 146, 40] });
  // recinzione
  g.strokeStyle = 'rgba(228, 228, 224, 0.7)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-ha * 0.86, hb * 0.16); g.lineTo(0, hb * 0.86); g.lineTo(ha * 0.86, hb * 0.16);
  g.stroke();
}

function drawSeaport(g: G, ha: number, hb: number) {
  // banchina in cemento
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#9aa0a2');
  fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, '#a9adae');
  shadowDiamond(g, 20, 6, ha * 0.85, hb * 0.85);
  // magazzino
  const t = drawBox(g, -ha * 0.36, -hb * 0.18, ha * 0.36, hb * 0.36, 16, [188, 180, 164], { top: [126, 132, 136] });
  gableRoof(g, -ha * 0.36, t, ha * 0.37, hb * 0.37, 6, [104, 128, 148], true);
  windowGrid(g, -ha * 0.36, -hb * 0.18, ha * 0.36, hb * 0.36, 16, 3, 1, { dark: [74, 92, 108], lit: [255, 232, 160], litChance: 0.35, seed: 91, padT: 0.1, padV: 0.18 });
  // container colorati
  const colors: RGB[] = [[196, 74, 62], [64, 120, 176], [82, 152, 104], [222, 166, 58], [176, 106, 62]];
  let k = 0;
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 2; c++) {
      const cx = ha * 0.2 + c * 22 + row * 10;
      const cy = hb * 0.18 + row * 9 - c * 9;
      const col = colors[k++ % colors.length];
      drawBox(g, cx, cy, 10, 5, 7 + (k % 2) * 5, col, { top: shade(col, 1.16) });
    }
  }
  // gru portuale
  g.strokeStyle = '#e2a636';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(ha * 0.62, -hb * 0.3); g.lineTo(ha * 0.62, -58);
  g.moveTo(ha * 0.62, -58); g.lineTo(ha * 0.14, -hb * 1.9);
  g.moveTo(ha * 0.62, -58); g.lineTo(ha * 0.86, -hb * 0.5);
  g.stroke();
  g.strokeStyle = 'rgba(226, 166, 54, 0.8)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(ha * 0.62, -50); g.lineTo(ha * 0.7, -hb * 0.2); g.stroke();
  g.fillStyle = '#55606a';
  g.fillRect(ha * 0.6, -6, 8, 6);
  // cordolo della banchina
  g.strokeStyle = 'rgba(60, 66, 72, 0.8)';
  g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-ha * 0.86, hb * 0.16); g.lineTo(0, hb * 0.86); g.lineTo(ha * 0.86, hb * 0.16); g.stroke();
}

function drawAirport(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.97, hb * 0.97, '#6c747c');
  // pista
  g.strokeStyle = 'rgba(245, 245, 240, 0.85)';
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  g.beginPath(); g.moveTo(-ha * 0.62, hb * 0.62); g.lineTo(ha * 0.62, -hb * 0.62); g.stroke();
  g.setLineDash([]);
  g.lineWidth = 1.5;
  for (const t of [-0.55, -0.45, 0.45, 0.55]) {
    const x = t * ha, y = t * hb;
    g.beginPath(); g.moveTo(x - 6, y - 3); g.lineTo(x + 6, y + 3); g.stroke();
  }
  shadowDiamond(g, 22, 6, ha * 0.6, hb * 0.6);
  // terminal
  const t = drawBox(g, -ha * 0.24, -hb * 0.2, ha * 0.42, hb * 0.42, 11, [208, 214, 220], { top: [168, 178, 188] });
  glassWall(g, -ha * 0.24, -hb * 0.2, ha * 0.42, hb * 0.42, 11, [150, 200, 230], [80, 124, 160], 2, 5, 3);
  void t;
  // torre di controllo
  const tx = ha * 0.42, ty = -hb * 0.16;
  cylinder(g, tx, ty, 5.5, 30, [212, 216, 220], { cap: [236, 238, 240] });
  cylinder(g, tx, ty - 30, 9, 8, [104, 160, 200], { cap: [200, 230, 248] });
  g.fillStyle = '#5e6a76';
  g.fillRect(tx - 1.6, ty - 44, 3.4, 8);
  // aereo
  const px = ha * 0.1, py = hb * 0.32;
  g.fillStyle = '#f2f4f6';
  g.beginPath(); g.ellipse(px, py, 11, 3, -0.35, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d7dde3';
  g.beginPath();
  g.moveTo(px - 2, py - 1); g.lineTo(px - 10, py - 9); g.lineTo(px - 6, py - 1); g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(px + 2, py + 1); g.lineTo(px + 10, py + 9); g.lineTo(px + 6, py + 1); g.closePath(); g.fill();
  g.fillStyle = '#c43c32';
  g.beginPath(); g.arc(px + 10, py - 4, 1.6, 0, Math.PI * 2); g.fill();
  // hangar
  drawBox(g, -ha * 0.56, hb * 0.34, ha * 0.22, hb * 0.22, 13, [176, 186, 196], { top: [142, 154, 166] });
  g.fillStyle = 'rgba(64, 76, 90, 0.9)';
  g.beginPath(); g.ellipse(-ha * 0.56, hb * 0.34 - 4, 9, 4.5, 0, Math.PI, 0); g.fill();
}

function drawRail(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#9a9488');
  // binari
  g.fillStyle = '#6d5a44';
  quad(g, [[-ha * 0.86, hb * 0.04], [-ha * 0.3, -hb * 0.5], [-ha * 0.16, -hb * 0.42], [-ha * 0.72, hb * 0.12]]); g.fill();
  g.strokeStyle = '#c9c4ba'; g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-ha * 0.82, hb * 0.08); g.lineTo(-ha * 0.26, -hb * 0.47);
  g.moveTo(-ha * 0.74, hb * 0.12); g.lineTo(-ha * 0.18, -hb * 0.43);
  g.stroke();
  // marciapiede
  g.fillStyle = '#cfc7b6';
  quad(g, [[-ha * 0.1, hb * 0.2], [ha * 0.48, -hb * 0.12], [ha * 0.66, 0], [ha * 0.08, hb * 0.34]]); g.fill();
  // stazione
  shadowDiamond(g, 16, 5, ha * 0.72, hb * 0.72);
  const body: RGB = [196, 142, 108];
  const t = drawBox(g, ha * 0.18, hb * 0.04, ha * 0.36, hb * 0.36, 17, body, { top: [124, 86, 68] });
  windowGrid(g, ha * 0.18, hb * 0.04, ha * 0.36, hb * 0.36, 17, 3, 2, { dark: [84, 78, 74], lit: [255, 232, 158], litChance: 0.5, seed: 95, padT: 0.1, padV: 0.12 });
  gableRoof(g, ha * 0.18, hb * 0.04 - 17, ha * 0.38, hb * 0.38, 7, [146, 86, 66], true);
  pyramidRoof(g, ha * 0.18, t - 1, ha * 0.14, hb * 0.14, 10, [120, 76, 62]);
  // pensilina
  g.strokeStyle = '#8a8f96'; g.lineWidth = 1.4;
  for (const off of [0, 12]) {
    g.beginPath(); g.moveTo(-ha * 0.4 + off, hb * 0.12); g.lineTo(-ha * 0.4 + off, hb * 0.12 - 9); g.stroke();
  }
  g.fillStyle = '#b9c0c8';
  quad(g, [[-ha * 0.52, hb * 0.12 - 9], [-ha * 0.14, hb * 0.12 - 9], [-ha * 0.02, hb * 0.12 - 3], [-ha * 0.4, hb * 0.12 - 3]]); g.fill();
}

function drawSubway(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#a6a8a4');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#b8bab6');
  shadowDiamond(g, 12, 4, ha * 0.72, hb * 0.72);
  // vano scala
  g.fillStyle = '#2c3238';
  g.beginPath(); g.ellipse(0, hb * 0.16, ha * 0.34, hb * 0.18, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(190, 196, 200, 0.5)'; g.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    g.beginPath(); g.moveTo(i * ha * 0.09 - 8, hb * 0.16 + i * 0.5); g.lineTo(i * ha * 0.09 + 8, hb * 0.16 + i * 0.5); g.stroke();
  }
  // ringhiere
  g.strokeStyle = '#e0e4e8'; g.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * ha * 0.42, hb * 0.1);
    g.lineTo(side * ha * 0.42, hb * 0.1 - 9);
    g.lineTo(side * ha * 0.1, hb * 0.36 - 9);
    g.lineTo(side * ha * 0.1, hb * 0.36);
    g.stroke();
  }
  // tettoia in vetro
  g.fillStyle = 'rgba(150, 206, 236, 0.55)';
  quad(g, [[-ha * 0.46, hb * 0.06], [-ha * 0.16, -hb * 0.3], [ha * 0.46, hb * 0.06], [ha * 0.16, hb * 0.42]]); g.fill();
  g.strokeStyle = 'rgba(90, 130, 160, 0.8)'; g.lineWidth = 1.2;
  g.stroke();
  g.beginPath(); g.moveTo(-ha * 0.16, -hb * 0.3); g.lineTo(ha * 0.16, hb * 0.42); g.moveTo(-ha * 0.46, hb * 0.06); g.lineTo(ha * 0.46, hb * 0.06); g.stroke();
  // cartello M
  g.fillStyle = '#2b6cb0';
  g.beginPath(); g.arc(-ha * 0.52, hb * 0.2 - 12, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 10px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M', -ha * 0.52, hb * 0.2 - 12);
  g.fillStyle = '#8a8f94';
  g.fillRect(-ha * 0.53, hb * 0.2 - 5, 2.4, 12);
}

function drawArco(g: G, ha: number, hb: number) {
  // piazza
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#c9bca4');
  fillDiamond(g, 0, 0, ha * 0.8, hb * 0.8, '#d6cab4');
  g.strokeStyle = 'rgba(170, 156, 132, 0.6)'; g.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    g.beginPath(); g.moveTo(-ha * 0.7, i * hb * 0.2); g.lineTo(ha * 0.7, i * hb * 0.2); g.stroke();
    g.beginPath(); g.moveTo(i * ha * 0.24, -hb * 0.7); g.lineTo(i * ha * 0.24, hb * 0.7); g.stroke();
  }
  shadowDiamond(g, 20, 6, ha * 0.6, hb * 0.6);
  const stone: RGB = [232, 226, 212];
  // piloni
  drawBox(g, -ha * 0.34, hb * 0.08, ha * 0.14, hb * 0.14, 38, stone, { top: [204, 198, 184] });
  drawBox(g, ha * 0.34, -hb * 0.08, ha * 0.14, hb * 0.14, 38, stone, { top: [204, 198, 184] });
  // attico con arco
  const ay = -38 + hb * 0.02;
  drawBox(g, 0, ay, ha * 0.42, hb * 0.42, 12, mixc(stone, [220, 214, 200], 0.5), { top: [210, 204, 190] });
  g.fillStyle = '#c8b896';
  g.beginPath();
  g.moveTo(-ha * 0.3, ay - 2);
  g.lineTo(-ha * 0.3, ay - 12);
  g.bezierCurveTo(-ha * 0.24, ay - 24, ha * 0.24, ay - 24, ha * 0.3, ay - 12);
  g.lineTo(ha * 0.3, ay - 2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(240, 214, 130, 0.95)';
  g.beginPath();
  g.moveTo(-ha * 0.3, ay - 2);
  g.lineTo(-ha * 0.3, ay - 12);
  g.bezierCurveTo(-ha * 0.24, ay - 24, ha * 0.24, ay - 24, ha * 0.3, ay - 12);
  g.lineTo(ha * 0.3, ay - 2);
  g.strokeStyle = '#e8c872'; g.lineWidth = 2.4; g.stroke();
  // scritte / statue stilizzate
  g.fillStyle = '#d8c9a0';
  g.beginPath(); g.arc(0, ay - 26, 4, 0, Math.PI * 2); g.fill();
  tree(g, -ha * 0.68, hb * 0.1, 7, 0);
  tree(g, ha * 0.68, -hb * 0.1, 7, 2);
  tree(g, -ha * 0.56, hb * 0.42, 6, 1);
  tree(g, ha * 0.56, hb * 0.34, 6, 0);
}

function drawWire(g: G, ha: number, hb: number) {
  shadowDiamond(g, 5, 2, ha * 0.3, hb * 0.3);
  fillDiamond(g, 0, 0, ha * 0.24, hb * 0.24, '#9c9c98');
  const steel = '#7e8a96';
  g.strokeStyle = steel; g.lineWidth = 1.6;
  const w = 5, H = 28;
  g.beginPath();
  g.moveTo(-w, 0); g.lineTo(-1.2, -H); g.moveTo(w, 0); g.lineTo(1.2, -H); g.stroke();
  for (let i = 0; i < 4; i++) {
    const y0 = -(i / 4) * H, y1 = -((i + 1) / 4) * H;
    const w0 = w * (1 - i / 5), w1 = w * (1 - (i + 1) / 5);
    g.beginPath(); g.moveTo(-w0, y0); g.lineTo(w1, y1); g.moveTo(w0, y0); g.lineTo(-w1, y1); g.stroke();
  }
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-9, -H * 0.76); g.lineTo(9, -H * 0.76); g.moveTo(-6, -H * 0.94); g.lineTo(6, -H * 0.94); g.stroke();
}

function drawRecycling(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#8fa89a');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#9eb4a4');
  shadowDiamond(g, 16, 5, ha * 0.82, hb * 0.82);
  const body: RGB = [88, 158, 122];
  const t1 = drawBox(g, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, body, { top: [56, 100, 80] });
  windowGrid(g, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, 3, 2, { dark: [52, 86, 72], lit: [255, 232, 160], litChance: 0.4, seed: 191, padT: 0.1, padV: 0.14 });
  // porta di carico
  g.fillStyle = 'rgba(52, 62, 66, 0.92)';
  quad(g, [
    facePoint(1, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, 0.3, 0.55), facePoint(1, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, 0.74, 0.55),
    facePoint(1, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, 0.74, 1), facePoint(1, -ha * 0.16, -hb * 0.12, ha * 0.56, hb * 0.56, 18, 0.3, 1),
  ]);
  g.fill();
  // logo riciclo sul tetto (frecce circolari)
  g.fillStyle = '#f2f6f4';
  g.beginPath(); g.arc(-ha * 0.16, t1, 6.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2f7a58'; g.lineWidth = 1.8;
  for (let k = 0; k < 3; k++) {
    const a0 = (k * Math.PI * 2) / 3 + 0.3;
    g.beginPath(); g.arc(-ha * 0.16, t1, 4.4, a0, a0 + 1.5); g.stroke();
  }
  // bidoni colorati
  const bins: RGB[] = [[58, 110, 180], [214, 70, 60], [226, 188, 58], [64, 150, 96]];
  for (let k = 0; k < 4; k++) {
    const bx = ha * 0.3 + (k % 2) * 11, by = hb * 0.38 + Math.floor(k / 2) * 8;
    drawBox(g, bx, by, 4.5, 2.6, 5.5, bins[k], { top: shade(bins[k], 0.78) });
  }
  // camioncino verde
  drawBox(g, -ha * 0.56, hb * 0.34, 8, 4.4, 7, [236, 238, 236], { top: [206, 210, 208] });
  drawBox(g, -ha * 0.56 - 9, hb * 0.34 + 4.4, 4.4, 2.6, 6, body, { top: [56, 100, 80] });
  tree(g, ha * 0.56, -hb * 0.2, 7, 1);
}

function paintFarm(g: G, ha: number, hb: number, level: number, v: number) {
  // campi coltivati a righe
  const cropCols: RGB[] = [[206, 184, 92], [150, 186, 96], [188, 168, 84], [134, 170, 84]];
  const crop = cropCols[v % cropCols.length];
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#9ab26a');
  if (level === 1) {
    fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, css(crop));
    g.strokeStyle = 'rgba(96, 86, 48, 0.5)'; g.lineWidth = 1.1;
    for (let k = -4; k <= 4; k++) {
      g.beginPath(); g.moveTo(-ha * 0.8, (k * hb) / 5); g.lineTo(ha * 0.3, (k * hb) / 5 - hb * 0.2); g.stroke();
    }
    // casa colonica
    shadowDiamond(g, -ha * 0.34, -hb * 0.28, ha * 0.24, hb * 0.24);
    const ct = drawBox(g, -ha * 0.4, -hb * 0.32, ha * 0.2, hb * 0.2, 11, [242, 236, 222], { top: [198, 190, 176] });
    gableRoof(g, -ha * 0.4, ct, ha * 0.21, hb * 0.21, 7, [176, 78, 62], v % 2 === 0);
    windowGrid(g, -ha * 0.4, -hb * 0.32, ha * 0.2, hb * 0.2, 11, 2, 1, { dark: [88, 100, 110], lit: [255, 232, 160], litChance: 0.45, seed: v + 201, padT: 0.14, padV: 0.2 });
    // fienile
    const bt = drawBox(g, ha * 0.34, hb * 0.1, ha * 0.22, hb * 0.22, 12, [178, 62, 50], { top: [120, 44, 38] });
    gableRoof(g, ha * 0.34, bt, ha * 0.23, hb * 0.23, 7, [110, 72, 58], true);
    tree(g, ha * 0.56, -hb * 0.34, 7, v);
  } else {
    fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, '#a6bc74');
    // tre appezzamenti
    for (let k = 0; k < 3; k++) {
      g.fillStyle = css(shade(crop, 0.9 + k * 0.08));
      const px = -ha * 0.62 + (k % 2) * ha * 0.62, py = -hb * 0.2 + Math.floor(k / 2) * hb * 0.62;
      quad(g, [[px, py], [px + ha * 0.52, py - hb * 0.5], [px + ha * 0.56, py + hb * 0.1], [px + ha * 0.05, py + hb * 0.6]]);
      g.fill();
      g.strokeStyle = 'rgba(92, 82, 44, 0.45)'; g.lineWidth = 1;
      for (let j = 1; j < 4; j++) {
        const t = j / 4;
        g.beginPath(); g.moveTo(px + ha * 0.52 * t, py - hb * 0.5 * t); g.lineTo(px + ha * 0.05 + ha * 0.5 * t, py + hb * 0.6 + hb * 0.5 * t); g.stroke();
      }
    }
    // grande fienile
    shadowDiamond(g, -ha * 0.42, -hb * 0.36, ha * 0.28, hb * 0.28);
    const bt = drawBox(g, -ha * 0.46, -hb * 0.4, ha * 0.24, hb * 0.24, 16, [182, 64, 52], { top: [124, 46, 40] });
    gableRoof(g, -ha * 0.46, bt, ha * 0.25, hb * 0.25, 9, [112, 70, 56], v % 2 === 0);
    g.strokeStyle = 'rgba(246, 238, 226, 0.85)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-ha * 0.56, bt + 3.5); g.lineTo(-ha * 0.24, bt + 3.5 - hb * 0.16); g.stroke();
    // silo
    cylinder(g, ha * 0.6, hb * 0.2, 7, 22, [214, 212, 204], { cap: [190, 192, 196] });
    // casa colonica
    const ct = drawBox(g, ha * 0.16, -hb * 0.32, ha * 0.16, hb * 0.16, 10, [242, 236, 222], { top: [198, 190, 176] });
    gableRoof(g, ha * 0.16, ct, ha * 0.17, hb * 0.17, 6, [170, 80, 60], true);
    // trattore
    drawBox(g, ha * 0.56, hb * 0.6, 5, 3, 4, [206, 60, 48], { top: [160, 46, 38] });
    // mulino a vento
    const wx = -ha * 0.04, wy = hb * 0.5;
    cylinder(g, wx, wy, 3.4, 22, [214, 208, 192], { cap: [186, 180, 166] });
    g.save(); g.translate(wx, wy - 24);
    for (let k = 0; k < 4; k++) {
      g.rotate(Math.PI / 2 + 0.3);
      g.fillStyle = 'rgba(246, 242, 232, 0.94)';
      g.fillRect(0, -1.4, 13, 2.8);
    }
    g.restore();
    tree(g, ha * 0.66, -hb * 0.36, 7.5, v + 1);
    tree(g, -ha * 0.64, hb * 0.38, 6.5, v + 2);
  }
}

// ============================================================================
//  NUOVI EDIFICI SPECIALI
// ============================================================================

function drawWind(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#93b26e');
  fillDiamond(g, 0, 0, ha * 0.78, hb * 0.78, '#a6bd7c');
  g.fillStyle = '#bcb8ac';
  g.strokeStyle = 'rgba(110, 106, 96, 0.6)';
  g.lineWidth = 1;
  quad(g, [[-ha * 0.5, hb * 0.2], [ha * 0.1, -hb * 0.2], [ha * 0.4, hb * 0.1], [-ha * 0.2, hb * 0.5]]);
  g.fill(); g.stroke();
  const turbines: [number, number, number][] = [[-ha * 0.34, hb * 0.02, 45], [ha * 0.42, -hb * 0.14, 39], [ha * 0.06, hb * 0.4, 33]];
  for (const [tx, ty, th] of turbines) {
    g.fillStyle = 'rgba(10, 22, 36, 0.22)';
    g.beginPath(); g.ellipse(tx + 10, ty + 2, 12, 4.5, 0, 0, Math.PI * 2); g.fill();
    cylinder(g, tx, ty, 3.2, th, [238, 242, 246], { cap: [252, 252, 250] });
    // navicella
    drawBox(g, tx, ty - th, 3.6, 2, 4, [226, 230, 236], { top: [248, 248, 246] });
    // pale del rotore
    for (let k = 0; k < 3; k++) {
      g.save();
      g.translate(tx, ty - th - 1);
      g.rotate((k * Math.PI * 2) / 3 + 0.35);
      g.fillStyle = k === 0 ? 'rgba(250, 251, 252, 0.96)' : 'rgba(224, 230, 236, 0.94)';
      g.beginPath();
      g.moveTo(-1.4, 0);
      g.lineTo(-0.5, -th * 0.62);
      g.lineTo(0.9, -th * 0.6);
      g.lineTo(1.3, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.fillStyle = '#e8eaec';
    g.beginPath(); g.arc(tx, ty - th - 1, 1.8, 0, Math.PI * 2); g.fill();
  }
  drawBox(g, ha * 0.36, hb * 0.34, 7, 4, 5, [206, 208, 204], { top: [172, 176, 174] });
  tree(g, -ha * 0.6, hb * 0.38, 6.5, 0);
}

function drawSolar(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#a7a294');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#b5b0a2');
  shadowDiamond(g, 12, 4, ha * 0.84, hb * 0.84);
  // file di pannelli
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const px = -ha * 0.62 + col * ha * 0.34 + row * ha * 0.12;
      const py = -hb * 0.42 + col * hb * 0.12 + row * hb * 0.42;
      const gr = g.createLinearGradient(px, py - 12, px + ha * 0.24, py);
      gr.addColorStop(0, '#2a5f96');
      gr.addColorStop(0.5, '#3f7fb8');
      gr.addColorStop(1, '#234f7e');
      g.fillStyle = gr;
      g.strokeStyle = 'rgba(220, 230, 238, 0.7)';
      g.lineWidth = 0.8;
      quad(g, [[px, py], [px + ha * 0.14, py - hb * 0.26], [px + ha * 0.3, py - hb * 0.2], [px + ha * 0.16, py + hb * 0.04]]);
      g.fill(); g.stroke();
      g.strokeStyle = 'rgba(200, 230, 250, 0.4)';
      g.beginPath();
      g.moveTo(px + ha * 0.07, py - hb * 0.1); g.lineTo(px + ha * 0.23, py - hb * 0.05);
      g.stroke();
    }
  }
  // inverter e trasformatore
  drawBox(g, ha * 0.56, hb * 0.3, 6, 4, 8, [212, 212, 206], { top: [232, 232, 226] });
  windowGrid(g, ha * 0.56, hb * 0.3, 6, 4, 8, 1, 1, { dark: [86, 110, 130], lit: [255, 232, 160], litChance: 0.5, seed: 115, padT: 0.2, padV: 0.2 });
  drawBox(g, -ha * 0.62, hb * 0.34, 5, 3.4, 6, [176, 178, 172], { top: [150, 152, 148] });
  tree(g, ha * 0.5, -hb * 0.4, 7, 2);
}

function drawIncinerator(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#9b9a94');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#aba9a2');
  shadowDiamond(g, 24, 7, ha * 0.86, hb * 0.86);
  const body: RGB = [156, 152, 144];
  const t1 = drawBox(g, -ha * 0.12, -hb * 0.08, ha * 0.58, hb * 0.58, 20, mixc(body, [176, 170, 160], 0.4), { top: [118, 116, 112] });
  windowGrid(g, -ha * 0.12, -hb * 0.08, ha * 0.58, hb * 0.58, 20, 4, 2, { dark: [72, 88, 100], lit: [255, 220, 140], litChance: 0.36, seed: 121, padT: 0.08, padV: 0.14 });
  // tetto a dente di sega
  for (let k = 0; k < 3; k++) {
    const ox = -ha * 0.66 + k * ha * 0.32;
    g.fillStyle = css([98 - k * 5, 96 - k * 4, 92 - k * 3]);
    quad(g, [[ox, t1 + 3], [ox + ha * 0.26, t1 - 7], [ox + ha * 0.26, t1 + 1], [ox, t1 + 11]]); g.fill();
  }
  // forno con bagliore arancione
  const ft = drawBox(g, ha * 0.5, hb * 0.22, ha * 0.26, hb * 0.26, 26, mixc(body, [190, 150, 120], 0.5), { top: [110, 96, 86] });
  g.fillStyle = 'rgba(255, 152, 64, 0.9)';
  g.beginPath(); g.ellipse(ha * 0.5, ft + 5, 6, 3, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255, 214, 120, 0.8)';
  g.beginPath(); g.ellipse(ha * 0.5, ft + 5, 3, 1.4, 0, 0, Math.PI * 2); g.fill();
  // camino
  cylinder(g, ha * 0.54, hb * 0.06, 5.5, 38, [130, 122, 114], { bands: true, cap: [64, 58, 56] });
  smoke(g, ha * 0.54, hb * 0.06 - 42, 7.5);
  // fossato rifiuti
  drawBox(g, -ha * 0.6, hb * 0.42, ha * 0.24, hb * 0.24, 6, [102, 90, 72], { top: [78, 68, 54] });
  // camion
  drawBox(g, -ha * 0.6, hb * 0.02, 7, 4, 6, [216, 220, 222], { top: [186, 190, 194] });
  drawBox(g, -ha * 0.6 - 8, hb * 0.02 + 4, 4, 2.4, 5, [62, 132, 196], { top: [50, 108, 164] });
}

function drawStadium(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.97, hb * 0.97, '#b7b3a8');
  shadowDiamond(g, 20, 6, ha * 0.9, hb * 0.9);
  // campo verde con linee
  fillDiamond(g, 0, 0, ha * 0.56, hb * 0.56, '#5f9e5c');
  g.strokeStyle = 'rgba(245, 245, 238, 0.85)';
  g.lineWidth = 1.2;
  g.save();
  g.translate(0, 0);
  g.beginPath(); g.ellipse(0, 0, ha * 0.18, hb * 0.18, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-ha * 0.42, hb * 0.14); g.lineTo(ha * 0.42, -hb * 0.14); g.stroke();
  g.restore();
  // gradinate
  const stand: RGB = [204, 200, 190];
  drawBox(g, -ha * 0.22, -hb * 0.02, ha * 0.62, hb * 0.2, 16, stand, { top: [168, 164, 158] });
  drawBox(g, ha * 0.3, hb * 0.24, ha * 0.2, hb * 0.56, 16, mixc(stand, [190, 188, 182], 0.5), { top: [160, 158, 152] });
  drawBox(g, -ha * 0.54, hb * 0.3, ha * 0.2, hb * 0.5, 14, [196, 192, 184], { top: [158, 156, 150] });
  // tribunette a righe colorate (seggiolini)
  for (let k = 0; k < 3; k++) {
    g.fillStyle = k % 2 ? 'rgba(196, 72, 62, 0.85)' : 'rgba(228, 224, 214, 0.8)';
    quad(g, [
      facePoint(1, -ha * 0.22, -hb * 0.02, ha * 0.62, hb * 0.2, 16, 0.1 + k * 0.28, 0.4),
      facePoint(1, -ha * 0.22, -hb * 0.02, ha * 0.62, hb * 0.2, 16, 0.2 + k * 0.28, 0.4),
      facePoint(1, -ha * 0.22, -hb * 0.02, ha * 0.62, hb * 0.2, 16, 0.2 + k * 0.28, 0.52),
      facePoint(1, -ha * 0.22, -hb * 0.02, ha * 0.62, hb * 0.2, 16, 0.1 + k * 0.28, 0.52),
    ]);
    g.fill();
  }
  // torri faro
  for (const [lx, ly] of [[-ha * 0.72, hb * 0.08], [ha * 0.72, -hb * 0.12], [-ha * 0.06, hb * 0.72], [ha * 0.1, -hb * 0.74]] as P[]) {
    g.fillStyle = '#8d98a2';
    g.fillRect(lx - 1.4, ly - 46, 2.8, 46);
    g.fillStyle = '#b8c2cc';
    g.fillRect(lx - 6, ly - 49, 12, 4.5);
    g.fillStyle = '#fff3b0';
    for (const dx of [-4.5, 0, 4.5]) g.fillRect(lx + dx - 1.2, ly - 45, 2.4, 2.4);
    g.fillStyle = 'rgba(255, 240, 170, 0.16)';
    g.beginPath(); g.ellipse(lx, ly - 44, 14, 7, 0, 0, Math.PI * 2); g.fill();
  }
  // tabellone e bandiere
  drawBox(g, ha * 0.32, -hb * 0.5, 9, 5, 10, [80, 88, 96], { top: [56, 62, 68] });
  g.fillStyle = 'rgba(255, 212, 90, 0.9)';
  g.fillRect(ha * 0.32 - 7, -hb * 0.5 - 26, 14, 6);
  flagpole(g, -ha * 0.66, -hb * 0.46, 30, [226, 188, 64]);
  flagpole(g, -ha * 0.52, -hb * 0.56, 26, [62, 126, 194]);
}

function drawCathedral(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#b2ab9a');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#c2baa8');
  shadowDiamond(g, 30, 8, ha * 0.86, hb * 0.86);
  const stone: RGB = [222, 212, 194];
  const accent: RGB = [146, 122, 96];
  // navata
  const t1 = drawBox(g, 0, hb * 0.04, ha * 0.44, hb * 0.44, 26, stone, { top: [170, 162, 148] });
  gableRoof(g, 0, t1, ha * 0.46, hb * 0.46, 13, [122, 108, 96], true);
  windowGrid(g, 0, hb * 0.04, ha * 0.44, hb * 0.44, 26, 3, 2, { dark: [72, 92, 116], lit: [255, 226, 150], litChance: 0.55, seed: 131, padT: 0.08, padV: 0.12 });
  // contrafforti
  for (const side of [0, 1] as const) {
    for (const tt of [0.18, 0.42, 0.66, 0.86]) {
      const a = facePoint(side, 0, hb * 0.04, ha * 0.44, hb * 0.44, 26, tt, 0.1);
      const b = facePoint(side, 0, hb * 0.04, ha * 0.44, hb * 0.44, 26, tt, 1);
      const d = side === 0 ? -4 : 4;
      g.fillStyle = css(mixc(stone, accent, 0.25));
      quad(g, [a, b, [b[0] + d * 0.7, b[1] + 1], [a[0] + d * 0.7, a[1] + 1]]);
      g.fill();
    }
  }
  // torri gemelle
  for (const side of [-1, 1]) {
    const tx = side * ha * 0.42;
    const ty = hb * 0.34;
    const tw = drawBox(g, tx, ty, ha * 0.18, hb * 0.18, 40, stone, { top: [170, 162, 148] });
    g.fillStyle = 'rgba(64, 84, 108, 0.92)';
    quad(g, [[tx - 5, tw + 4], [tx + 5, tw + 4], [tx + 5, tw + 14], [tx - 5, tw + 14]]);
    g.fill();
    pyramidRoof(g, tx, tw, ha * 0.2, hb * 0.2, 22, [110, 100, 94]);
    g.fillStyle = '#d8c27a';
    g.fillRect(tx - 0.8, tw - 24, 1.6, 7);
    g.fillRect(tx - 3.2, tw - 22, 6.4, 1.6);
  }
  // rosone
  const rx = 0, ry = t1 + hb * 0.28;
  g.fillStyle = '#3f5874';
  g.beginPath(); g.arc(rx, ry, 7, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(226, 212, 180, 0.9)'; g.lineWidth = 1.6;
  g.beginPath(); g.arc(rx, ry, 7, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + Math.cos(a) * 7, ry + Math.sin(a) * 7); g.stroke();
  }
  g.fillStyle = 'rgba(238, 206, 120, 0.75)';
  g.beginPath(); g.arc(rx, ry, 2.2, 0, Math.PI * 2); g.fill();
  // portale
  g.fillStyle = '#6a523a';
  quad(g, [[-8, hb * 0.04 + 1], [8, hb * 0.04 + 1], [6, hb * 0.04 - 12], [0, hb * 0.04 - 17]]);
  g.quadraticCurveTo(0, 0, 0, 0);
  g.fill();
  // croce centrale
  g.fillStyle = '#d8c27a';
  g.fillRect(-0.9, t1 - 44, 1.8, 16);
  g.fillRect(-4, t1 - 40, 8, 1.8);
  tree(g, -ha * 0.68, hb * 0.24, 7, 0);
  tree(g, ha * 0.68, hb * 0.24, 7, 2);
}

function drawMuseum(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#bfb8a6');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#cfc7b4');
  shadowDiamond(g, 22, 6, ha * 0.86, hb * 0.86);
  const stone: RGB = [230, 222, 204];
  const accent: RGB = [146, 108, 82];
  // scalinata
  g.fillStyle = 'rgba(214, 208, 194, 0.96)';
  for (let k = 0; k < 3; k++) {
    quad(g, [
      [-ha * 0.34, hb * 0.34 + k * 3], [ha * 0.16, hb * 0.62 + k * 3],
      [ha * 0.46, hb * 0.42 + k * 3], [-ha * 0.04, hb * 0.14 + k * 3],
    ]);
    g.fill();
  }
  // corpo principale
  const cx = 0, cy = -hb * 0.06;
  const bha = ha * 0.54, bhb = hb * 0.54;
  const t1 = drawBox(g, cx, cy, bha, bhb, 22, stone, { top: [188, 180, 166] });
  windowGrid(g, cx, cy, bha, bhb, 22, 4, 2, { dark: [76, 96, 118], lit: [255, 234, 170], litChance: 0.45, seed: 141, padT: 0.08, padV: 0.12 });
  // frontone con colonne
  g.fillStyle = 'rgba(244, 238, 226, 0.96)';
  for (const tt of [0.24, 0.36, 0.48, 0.6, 0.72]) {
    for (const side of [0, 1] as const) {
      const a = facePoint(side, cx, cy, bha, bhb, 22, tt, 0.4);
      const b = facePoint(side, cx, cy, bha, bhb, 22, tt + 0.05, 0.4);
      const c2 = facePoint(side, cx, cy, bha, bhb, 22, tt + 0.05, 1);
      const d2 = facePoint(side, cx, cy, bha, bhb, 22, tt, 1);
      g.fillStyle = side === 0 ? 'rgba(248, 242, 230, 0.96)' : 'rgba(210, 202, 186, 0.96)';
      quad(g, [a, b, c2, d2]); g.fill();
    }
  }
  g.fillStyle = css(mixc(stone, accent, 0.3));
  g.beginPath();
  g.moveTo(cx - bha * 1.04, t1 + 2); g.lineTo(cx, t1 - 13); g.lineTo(cx + bha * 1.04, t1 + 2);
  g.closePath();
  g.fill();
  // cupola di vetro
  const dg = g.createLinearGradient(0, t1 - 20, 0, t1 + 6);
  dg.addColorStop(0, 'rgba(236, 246, 252, 0.96)');
  dg.addColorStop(1, 'rgba(120, 152, 176, 0.94)');
  g.fillStyle = dg;
  g.beginPath(); g.ellipse(cx, t1 - 3, bha * 0.34, bhb * 0.34, 0, Math.PI, 0); g.fill();
  g.strokeStyle = 'rgba(90, 108, 124, 0.7)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(cx, t1 - 3, bha * 0.34, bhb * 0.34, 0, 0, Math.PI * 2); g.stroke();
  // stendardi
  for (const side of [-1, 1]) {
    g.fillStyle = css(accent);
    g.fillRect(cx + side * bha * 0.9, t1 - 12, 2, 14);
    g.fillStyle = '#d8b458';
    g.fillRect(cx + side * bha * 0.9 - 2, t1 - 14, 6, 4);
  }
  tree(g, -ha * 0.66, hb * 0.2, 7.5, 0);
  tree(g, ha * 0.64, hb * 0.16, 7, 2);
}

function drawTheater(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#b4aea0');
  shadowDiamond(g, 18, 5, ha * 0.85, hb * 0.85);
  const body: RGB = [216, 196, 176];
  const accent: RGB = [154, 58, 78];
  drawBox(g, -ha * 0.08, -hb * 0.06, ha * 0.6, hb * 0.6, 22, t1Body(body), { top: [150, 122, 108] });
  windowGrid(g, -ha * 0.08, -hb * 0.06, ha * 0.6, hb * 0.6, 22, 3, 2, { dark: [80, 76, 86], lit: [255, 226, 150], litChance: 0.55, seed: 151, padT: 0.1, padV: 0.12 });
  // pensilina marquee
  g.fillStyle = css(accent);
  quad(g, [[-ha * 0.44, hb * 0.14], [ha * 0.06, hb * 0.5], [ha * 0.3, hb * 0.36], [-ha * 0.2, hb * 0.04]]);
  g.fill();
  g.fillStyle = 'rgba(255, 226, 150, 0.96)';
  for (let k = 0; k < 5; k++) {
    const x = -ha * 0.34 + k * ha * 0.09, y = hb * 0.16 + k * hb * 0.06;
    g.beginPath(); g.arc(x, y, 1.5, 0, Math.PI * 2); g.fill();
  }
  // torre d'angolo con insegna verticale
  const tx = ha * 0.46, ty = -hb * 0.18;
  const tw = drawBox(g, tx, ty, ha * 0.16, hb * 0.16, 30, mixc(body, [196, 186, 172], 0.4), { top: [120, 110, 104] });
  g.fillStyle = css(accent);
  g.fillRect(tx - 3, tw + 4, 6, 22);
  g.fillStyle = 'rgba(255, 232, 170, 0.95)';
  for (let k = 0; k < 4; k++) g.fillRect(tx - 1.6, tw + 6 + k * 5, 3.2, 2.6);
  pyramidRoof(g, tx, tw, ha * 0.17, hb * 0.17, 8, [96, 100, 108]);
  g.fillStyle = '#e8c85a';
  g.beginPath(); g.arc(tx, tw - 9, 2, 0, Math.PI * 2); g.fill();
  tree(g, -ha * 0.62, hb * 0.34, 6.5, 1);
}
function t1Body(c: RGB): RGB { return c; }

function drawLibrary(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#b2a99a');
  shadowDiamond(g, 16, 5, ha * 0.85, hb * 0.85);
  const body: RGB = [206, 178, 148];
  const roof: RGB = [112, 108, 102];
  // corpo principale a L
  const t1 = drawBox(g, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, body, { top: roof });
  windowGrid(g, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, 4, 2, { dark: [82, 98, 114], lit: [255, 232, 160], litChance: 0.5, seed: 161, padT: 0.08, padV: 0.14 });
  // ala lettura
  const t2 = drawBox(g, ha * 0.44, hb * 0.2, ha * 0.26, hb * 0.26, 12, mixc(body, [190, 160, 130], 0.5), { top: roof });
  windowGrid(g, ha * 0.44, hb * 0.2, ha * 0.26, hb * 0.26, 12, 2, 1, { dark: [82, 98, 114], lit: [255, 232, 160], litChance: 0.5, seed: 162, padT: 0.1, padV: 0.2 });
  // lucernai sul tetto
  for (const t of [-ha * 0.3, 0, ha * 0.12]) {
    g.fillStyle = 'rgba(186, 214, 232, 0.9)';
    diamond(g, -ha * 0.12 + t, t1 - 0.5, 6, 3);
    g.fill();
    g.strokeStyle = 'rgba(70, 84, 96, 0.7)'; g.lineWidth = 0.7;
    diamond(g, -ha * 0.12 + t, t1 - 0.5, 6, 3);
    g.stroke();
  }
  // ingresso e pensilina
  g.fillStyle = 'rgba(120, 86, 62, 0.92)';
  quad(g, [
    facePoint(1, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, 0.42, 0.7), facePoint(1, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, 0.58, 0.7),
    facePoint(1, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, 0.58, 1), facePoint(1, -ha * 0.12, -hb * 0.08, ha * 0.56, hb * 0.56, 18, 0.42, 1),
  ]);
  g.fill();
  g.fillStyle = '#b9bcc0';
  quad(g, [[-ha * 0.22, hb * 0.22], [ha * 0.06, hb * 0.42], [ha * 0.18, hb * 0.34], [-ha * 0.1, hb * 0.14]]);
  g.fill();
  tree(g, -ha * 0.64, hb * 0.26, 7, 0);
  tree(g, ha * 0.62, -hb * 0.36, 6.5, 2);
  void t2;
}

function drawPlaza(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#cfc3a8');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#ded2b8');
  // motivo a lastre
  g.strokeStyle = 'rgba(176, 160, 132, 0.6)';
  g.lineWidth = 1;
  for (let k = -2; k <= 2; k++) {
    g.beginPath();
    g.moveTo(-ha * 0.72, (k * hb) / 2.6); g.lineTo(ha * 0.72, (k * hb) / 2.6);
    g.moveTo((k * ha) / 2.6, -hb * 0.72); g.lineTo((k * ha) / 2.6, hb * 0.72);
    g.stroke();
  }
  // fontana centrale
  g.fillStyle = '#b7bcc2';
  g.beginPath(); g.ellipse(0, 2, ha * 0.42, hb * 0.42, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4f9fd4';
  g.beginPath(); g.ellipse(0, 1, ha * 0.34, hb * 0.34, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.beginPath(); g.ellipse(-ha * 0.1, -hb * 0.06, ha * 0.16, hb * 0.12, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c8ccd0';
  g.beginPath(); g.ellipse(0, -1, ha * 0.1, hb * 0.1, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(226, 246, 255, 0.85)';
  g.beginPath(); g.ellipse(0, -9, 2.2, 9, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(226, 246, 255, 0.7)';
  g.beginPath(); g.ellipse(-6, -6, 1.8, 7, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(6, -6, 1.8, 7, 0.3, 0, Math.PI * 2); g.fill();
  // panchine e lampioni
  for (const [bx, by] of [[-ha * 0.56, hb * 0.1], [ha * 0.52, -hb * 0.12], [ha * 0.24, hb * 0.44], [-ha * 0.32, -hb * 0.36]] as P[]) {
    g.fillStyle = '#7a5a3a';
    g.fillRect(bx - 5, by - 2.5, 10, 2.5);
    g.fillStyle = '#96928a';
    g.fillRect(bx - 4.4, by, 1.4, 2.4);
    g.fillRect(bx + 3, by, 1.4, 2.4);
  }
  for (const [lx, ly] of [[-ha * 0.7, -hb * 0.1], [ha * 0.7, hb * 0.1]] as P[]) {
    g.strokeStyle = '#6e7a84'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly - 20); g.stroke();
    g.fillStyle = 'rgba(255, 228, 150, 0.95)';
    g.beginPath(); g.arc(lx, ly - 22, 3, 0, Math.PI * 2); g.fill();
  }
  tree(g, -ha * 0.44, hb * 0.42, 8, 0);
  tree(g, ha * 0.46, -hb * 0.42, 8, 1);
  tree(g, -ha * 0.56, -hb * 0.42, 7, 2);
  tree(g, ha * 0.5, hb * 0.4, 7, 0);
}

function drawTvTower(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, '#a9a9a4');
  fillDiamond(g, 0, 0, ha * 0.76, hb * 0.76, '#bcbab4');
  shadowDiamond(g, 34, 8, ha * 0.7, hb * 0.7);
  // atrio vetrato
  const t0 = drawBox(g, 0, 0, ha * 0.42, hb * 0.42, 14, [198, 204, 210], { top: [150, 158, 166] });
  glassWall(g, 0, 0, ha * 0.42, hb * 0.42, 14, [150, 190, 214], [74, 110, 140], 3, 4, 171);
  // fusto in cemento
  const sx = 0, sy = t0; // base del fusto sul tetto dell'atrio
  const shaftH = 72;
  const w0 = 9, w1 = 6;
  const gr = g.createLinearGradient(-w0, 0, w0, 0);
  gr.addColorStop(0, '#8d8f92');
  gr.addColorStop(0.4, '#d7d9db');
  gr.addColorStop(0.65, '#b9bbbd');
  gr.addColorStop(1, '#737679');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(sx - w0, sy);
  g.lineTo(sx - w1, sy - shaftH);
  g.lineTo(sx + w1, sy - shaftH);
  g.lineTo(sx + w0, sy);
  g.closePath(); g.fill();
  for (let k = 1; k < 4; k++) {
    const yy = sy - (shaftH * k) / 4;
    const ww = w0 + (w1 - w0) * (k / 4);
    g.strokeStyle = 'rgba(60, 66, 72, 0.4)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(sx - ww, yy); g.lineTo(sx + ww, yy); g.stroke();
  }
  // pod di osservazione
  const podY = sy - shaftH;
  cylinder(g, sx, podY + 2, 13, 10, [206, 214, 222], { cap: [232, 238, 242] });
  g.fillStyle = 'rgba(84, 150, 190, 0.92)';
  g.beginPath(); g.ellipse(sx, podY - 3, 11, 5.4, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(236, 244, 250, 0.7)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(sx, podY - 3, 11, 5.4, 0, 0, Math.PI * 2); g.stroke();
  // seconda piattaforma e antenna
  cylinder(g, sx, podY - 10, 6.5, 8, [192, 198, 204], { cap: [216, 222, 226] });
  const topY = podY - 18;
  g.fillStyle = '#c3c9cf';
  g.fillRect(sx - 1.2, topY - 26, 2.4, 26);
  g.fillStyle = '#e34b3f';
  g.beginPath(); g.arc(sx, topY - 27, 2.2, 0, Math.PI * 2); g.fill();
  tree(g, -ha * 0.5, hb * 0.5, 6.5, 0);
  tree(g, ha * 0.52, hb * 0.42, 6.5, 2);
}

function drawNuclear(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#9aa0a4');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#aeb2b4');
  shadowDiamond(g, 30, 8, ha * 0.86, hb * 0.86);
  const body: RGB = [184, 190, 194];
  // edificio reattore con cupola
  const t1 = drawBox(g, -ha * 0.08, -hb * 0.1, ha * 0.52, hb * 0.52, 24, body, { top: [150, 156, 162] });
  windowGrid(g, -ha * 0.08, -hb * 0.1, ha * 0.52, hb * 0.52, 24, 4, 2, { dark: [76, 92, 104], lit: [255, 224, 150], litChance: 0.36, seed: 181, padT: 0.08, padV: 0.12 });
  const rx = ha * 0.18, ry = hb * 0.18, cy = t1 + hb * 0.2;
  const dg = g.createLinearGradient(0, cy - 34, 0, cy + ry);
  dg.addColorStop(0, '#eef2f4');
  dg.addColorStop(0.5, '#c6ced4');
  dg.addColorStop(1, '#8f9aa2');
  g.fillStyle = dg;
  g.beginPath();
  g.ellipse(rx, cy, ha * 0.3, hb * 0.3, 0, Math.PI, 0);
  g.bezierCurveTo(rx + ha * 0.3, cy - 30, rx + ha * 0.14, cy - 40, rx, cy - 40);
  g.bezierCurveTo(rx - ha * 0.14, cy - 40, rx - ha * 0.3, cy - 30, rx - ha * 0.3, cy);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(80, 96, 108, 0.55)'; g.lineWidth = 1;
  g.stroke();
  // torri di raffreddamento
  for (const side of [-1, 1]) {
    const tx = side * ha * 0.58, ty = hb * 0.28;
    cylinder(g, tx, ty, 14, 34, [202, 198, 190], { cap: [110, 112, 114] });
    g.fillStyle = 'rgba(60, 66, 70, 0.75)';
    g.beginPath(); g.ellipse(tx, ty - 34, 10, 4.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(226, 232, 236, 0.34)';
    g.beginPath(); g.ellipse(tx, ty - 46, 9, 5, 0, 0, Math.PI * 2); g.fill();
  }
  // recinzione e cartello
  g.strokeStyle = 'rgba(210, 210, 204, 0.8)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-ha * 0.84, hb * 0.22); g.lineTo(0, hb * 0.84); g.lineTo(ha * 0.84, hb * 0.2); g.stroke();
  g.fillStyle = '#e0c040';
  g.beginPath(); g.arc(-ha * 0.5, hb * 0.46, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3a3630';
  g.beginPath(); g.arc(-ha * 0.5, hb * 0.46, 2.4, 0, Math.PI * 2); g.fill();
}

function drawOil(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.94, hb * 0.94, '#989c98');
  shadowDiamond(g, 22, 6, ha * 0.84, hb * 0.84);
  const body: RGB = [116, 126, 134];
  const t1 = drawBox(g, -ha * 0.12, -hb * 0.1, ha * 0.6, hb * 0.6, 20, mixc(body, [150, 164, 176], 0.45), { top: [86, 94, 102] });
  windowGrid(g, -ha * 0.12, -hb * 0.1, ha * 0.6, hb * 0.6, 20, 3, 2, { dark: [66, 80, 94], lit: [255, 228, 156], litChance: 0.35, seed: 183, padT: 0.08, padV: 0.12 });
  gableRoof(g, -ha * 0.12, t1, ha * 0.62, hb * 0.62, 8, [90, 96, 102], true);
  // serbatoi e camino
  cylinder(g, ha * 0.5, hb * 0.1, 10, 18, [206, 212, 216], { cap: [230, 234, 236] });
  cylinder(g, ha * 0.52, hb * 0.44, 9, 16, [196, 204, 210], { cap: [224, 230, 234] });
  cylinder(g, -ha * 0.54, hb * 0.04, 6, 36, [120, 112, 104], { bands: true, cap: [58, 54, 52] });
  smoke(g, -ha * 0.54, hb * 0.04 - 40, 7.5);
  g.strokeStyle = '#3f4850'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-ha * 0.54, hb * 0.04 - 12); g.lineTo(ha * 0.5, hb * 0.08 - 10); g.stroke();
  // trivella
  g.strokeStyle = '#5d646a'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(ha * 0.62, hb * 0.6); g.lineTo(ha * 0.62, hb * 0.6 - 32); g.stroke();
  g.fillStyle = '#c8ccd0';
  g.fillRect(ha * 0.62 - 7, hb * 0.6 - 34, 14, 4);
}

function drawFerris(g: G, ha: number, hb: number) {
  // piazza
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#c9bfa8');
  fillDiamond(g, 0, 0, ha * 0.84, hb * 0.84, '#d8ccb4');
  shadowDiamond(g, 26, 8, ha * 0.6, hb * 0.6);
  // ruota
  const cx = 0, cy = -42, R = 34;
  g.strokeStyle = '#8e98a2'; g.lineWidth = 3;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.8;
  const cabins: RGB[] = [[214, 74, 62], [226, 188, 58], [58, 152, 104], [58, 124, 190], [128, 84, 162], [226, 130, 60]];
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI * 2) / 12 + 0.2;
    const ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
    g.strokeStyle = 'rgba(150, 160, 170, 0.85)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
    g.fillStyle = css(cabins[k % cabins.length]);
    g.beginPath(); g.roundRect(ex - 4.5, ey - 1, 9, 6.5, 1.6); g.fill();
    g.fillStyle = 'rgba(240, 246, 250, 0.75)';
    g.fillRect(ex - 3.4, ey + 0.4, 6.8, 1.8);
  }
  // mozzo
  g.fillStyle = '#e8c85a';
  g.beginPath(); g.arc(cx, cy, 5.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f2f4f6';
  g.beginPath(); g.arc(cx, cy, 2.4, 0, Math.PI * 2); g.fill();
  // sostegni a V
  g.strokeStyle = '#7e8a94'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx - 22, 4); g.lineTo(cx, cy);
  g.moveTo(cx + 22, 4); g.lineTo(cx, cy);
  g.stroke();
  g.fillStyle = '#a8b0b8';
  g.beginPath(); g.roundRect(cx - 28, 2, 12, 5, 1.4); g.fill();
  g.beginPath(); g.roundRect(cx + 16, 2, 12, 5, 1.4); g.fill();
  // biglietteria
  const t1 = drawBox(g, ha * 0.56, hb * 0.3, ha * 0.16, hb * 0.16, 9, [226, 214, 190], { top: [176, 92, 70] });
  windowGrid(g, ha * 0.56, hb * 0.3, ha * 0.16, hb * 0.16, 9, 2, 1, { dark: [88, 102, 116], lit: [255, 232, 160], litChance: 0.6, seed: 197, padT: 0.14, padV: 0.2 });
  void t1;
  tree(g, -ha * 0.62, hb * 0.34, 7, 0);
  tree(g, ha * 0.26, hb * 0.6, 6.5, 2);
}

function drawPyramid(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#b8b4a8');
  fillDiamond(g, 0, 0, ha * 0.82, hb * 0.82, '#cfc8b8');
  shadowDiamond(g, 28, 8, ha * 0.72, hb * 0.72);
  // piramide di vetro
  const bx = 0, by = 0;
  const w = ha * 0.56, d = hb * 0.56, H = 58;
  const apex: P = [bx, by - H];
  const base: P[] = [[bx - w, by], [bx, by + d], [bx + w, by], [bx, by - d]];
  const g1 = g.createLinearGradient(bx - w, by - H, bx, by);
  g1.addColorStop(0, 'rgba(236, 248, 252, 0.96)');
  g1.addColorStop(0.5, 'rgba(150, 210, 228, 0.9)');
  g1.addColorStop(1, 'rgba(86, 156, 186, 0.92)');
  g.fillStyle = g1;
  quad(g, [base[0], base[1], apex]); g.fill();
  g.fillStyle = 'rgba(130, 194, 214, 0.9)';
  quad(g, [base[1], base[2], apex]); g.fill();
  g.fillStyle = 'rgba(196, 232, 242, 0.86)';
  quad(g, [base[2], base[3], apex]); g.fill();
  g.fillStyle = 'rgba(104, 172, 200, 0.88)';
  quad(g, [base[3], base[0], apex]); g.fill();
  // montanti
  g.strokeStyle = 'rgba(250, 252, 252, 0.6)'; g.lineWidth = 1.1;
  for (const k of [0.25, 0.5, 0.75]) {
    const p0 = [base[3][0] + (base[0][0] - base[3][0]) * k, base[3][1] + (base[0][1] - base[3][1]) * k];
    const p1 = [base[1][0] + (base[2][0] - base[1][0]) * k, base[1][1] + (base[2][1] - base[1][1]) * k];
    g.beginPath();
    g.moveTo(apex[0] + (p0[0] - apex[0]) * 0.6, apex[1] + (p0[1] - apex[1]) * 0.6);
    g.lineTo(apex[0] + (p1[0] - apex[0]) * 0.6, apex[1] + (p1[1] - apex[1]) * 0.6);
    g.stroke();
  }
  // ingresso
  g.fillStyle = '#3a4650';
  quad(g, [[-12, 3], [12, 3], [9, 14], [-9, 14]]); g.fill();
  // fontane ai lati
  for (const side of [-1, 1]) {
    g.fillStyle = '#58a8d4';
    g.beginPath(); g.ellipse(side * ha * 0.62, hb * 0.26, 9, 4.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.ellipse(side * ha * 0.62 - 2, hb * 0.22 - 2, 1.4, 5, 0, 0, Math.PI * 2); g.fill();
  }
  tree(g, -ha * 0.6, -hb * 0.24, 7, 1);
  tree(g, ha * 0.58, -hb * 0.2, 6.5, 2);
}

// ------------------------------------------------------------------ builders
type Painter = (g: G, ha: number, hb: number) => void;

function buildingSpec(key: string, _n: number): { rise: number; paint: Painter } {
  void _n;
  switch (key) {
    case 'coal': return { rise: 80, paint: drawCoal };
    case 'gas': return { rise: 66, paint: drawGas };
    case 'fusion': return { rise: 86, paint: (g, a, b) => drawFusion(g, a, b, false) };
    case 'fusion_plant': return { rise: 94, paint: (g, a, b) => drawFusion(g, a, b, true) };
    case 'tower': return { rise: 60, paint: drawTower };
    case 'water': return { rise: 54, paint: drawWaterTower };
    case 'pump': return { rise: 34, paint: drawPump };
    case 'police': return { rise: 40, paint: drawPolice };
    case 'fire': return { rise: 54, paint: drawFire };
    case 'hospital': return { rise: 52, paint: drawHospital };
    case 'school': return { rise: 46, paint: drawSchool };
    case 'university': return { rise: 74, paint: drawUniversity };
    case 'park': return { rise: 26, paint: drawPark };
    case 'landfill': return { rise: 24, paint: drawLandfill };
    case 'seaport': return { rise: 70, paint: drawSeaport };
    case 'airport': return { rise: 58, paint: drawAirport };
    case 'rail': return { rise: 42, paint: drawRail };
    case 'subway': return { rise: 30, paint: drawSubway };
    case 'arco': return { rise: 72, paint: drawArco };
    case 'wire': return { rise: 40, paint: drawWire };
    case 'wind': return { rise: 78, paint: drawWind };
    case 'solar': return { rise: 34, paint: drawSolar };
    case 'incinerator': return { rise: 78, paint: drawIncinerator };
    case 'stadium': return { rise: 82, paint: drawStadium };
    case 'cathedral': return { rise: 100, paint: drawCathedral };
    case 'museum': return { rise: 66, paint: drawMuseum };
    case 'theater': return { rise: 62, paint: drawTheater };
    case 'library': return { rise: 46, paint: drawLibrary };
    case 'plaza': return { rise: 38, paint: drawPlaza };
    case 'tv_tower': return { rise: 128, paint: drawTvTower };
    case 'nuclear': return { rise: 100, paint: drawNuclear };
    case 'oil': return { rise: 76, paint: drawOil };
    case 'ferris': return { rise: 92, paint: drawFerris };
    case 'pyramid': return { rise: 82, paint: drawPyramid };
    case 'recycling': return { rise: 50, paint: drawRecycling };
    default: return { rise: 40, paint: drawCoal };
  }
}

export function getBuildingSprite(key: string, size: number): Sprite {
  const n = Math.max(1, Math.min(4, size));
  const ck = `b:${key}:${n}`;
  let sp = cache.get(ck);
  if (!sp) {
    const spec = buildingSpec(key, n);
    sp = makeSprite(n * HA, n * HB, spec.rise, spec.paint, 26, 20, 20, 34);
    cache.set(ck, sp);
  }
  return sp;
}

const farmCache = new Map<string, Sprite>();

export function getFarmSprite(level: number, variant: number): Sprite {
  const lvl = level <= 1 ? 1 : 2;
  const vr = ((variant % 4) + 4) % 4;
  const key = `farm:${lvl}:${vr}`;
  let sp = farmCache.get(key);
  if (!sp) {
    sp = makeSprite(HA, HB, lvl === 1 ? 42 : 58, (g, ha, hb) => paintFarm(g, ha, hb, lvl, vr), 26, 18, 18, 30);
    farmCache.set(key, sp);
  }
  return sp;
}

const lotCache = new Map<string, Sprite>();
const LOT_PAINTERS: Record<ZoneType, Record<number, (g: G, ha: number, hb: number, v: number) => void>> = zonePainters;

/** Lotto di zona con superficie 1×1, 2×2 o 3×3 (stessa architettura, più grande e alta). */
export function getLotSprite(zone: ZoneType, level: number, tiles: number, variant: number): Sprite {
  const lvl = Math.max(1, Math.min(4, level));
  const size = tiles >= 3 ? 3 : tiles === 2 ? 2 : 1;
  const vr = ((variant % 8) + 8) % 8;
  const base = size === 1 ? null : `lot:${zone}:${lvl}:${size}:${vr}`;
  if (base) {
    const hit = lotCache.get(base);
    if (hit) return hit;
  }
  const painter = LOT_PAINTERS[zone][lvl] ?? LOT_PAINTERS[zone][1];
  const ha = size * HA, hb = size * HB;
  const rise = (zone === 'r' ? [0, 20, 34, 52, 84] : zone === 'c' ? [0, 34, 60, 92, 112] : [0, 34, 58, 74, 74])[lvl] ?? 60;
  const sp = makeSprite(ha, hb, rise, (g, a, b) => painter(g, a, b, vr), 26, 20, 20, 36, size === 3 ? 1.55 : size === 2 ? 1.32 : 1);
  if (base) lotCache.set(base, sp);
  return sp;
}
