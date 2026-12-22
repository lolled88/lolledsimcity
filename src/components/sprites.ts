import { hash2i } from '../game/rng';
import { BAKE, DETAILS, EFFECTS, FACADE, ISO, LIGHT, NIGHT, SHADOW, SPRITE_LOD, SPRITE_LOD_BUDGET, roofShade, shadowOffset, type MaterialKey } from '../game/renderSpec';
import { paintVolumes, volRoofRise, type Vol, type VolBox, type VolRoofKind } from './buildingVolumes';
import {
  buildingOverrideKey, farmOverrideKey, getOverride, lotOverrideKey, zoneOverrideKey, type OverrideBitmap,
} from '../game/assetOverride';
import { DESIGN_DECALS, DESIGN_MATERIALS, DESIGN_PROPS, designKey, designLevelsUsed, type BuildingDesign } from '../game/design';
import type { StyleIndex, ZoneType } from '../game/types';
import { BUILDINGS } from '../game/buildingTypes';
import { baseKeyOf, eraOf, splitStyleKey } from '../game/buildingStyles';
import type { EraStyle } from '../game/buildingStyles';
import { pixelCache, type BoundedCache } from './spriteStore';

// ---------------------------------------------------------------------------
// Sprite isometrici 2:1 pre-renderizzati (stile SimCity 3000): ogni edificio,
// zona e infrastruttura viene disegnato una volta in un canvas fuori schermo
// con luci, ombre, finestre, tetti e dettagli, poi blittato sul canvas di gioco.
// Scala base: mezza tile HA=32, HB=16 (tile 64×32).
// ---------------------------------------------------------------------------

export const HA = ISO.halfW;
export const HB = ISO.halfH;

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

/**
 * Tinte dei 10 temi degli edifici di zona: ogni tema sposta i colori di muri,
 * tetti e vetri verso una famiglia (mattone, ardesia, salvia, ocra, malva,
 * pietra scura, bianco moderno, legno, blu notte). Il tema 0 è la variante base.
 */
const THEME_TINTS: RGB[] = [
  [0, 0, 0],
  [206, 142, 92],
  [118, 148, 186],
  [122, 158, 104],
  [224, 202, 142],
  [174, 122, 168],
  [92, 106, 124],
  [228, 228, 226],
  [200, 166, 130],
  [68, 82, 100],
];
const THEME_ALPHA = [0, 0.26, 0.24, 0.24, 0.26, 0.22, 0.26, 0.3, 0.24, 0.3];

/** Tinta attiva durante il disegno di uno sprite di zona (null = colori base). */
let themeGrade: { tint: RGB; alpha: number } | null = null;

/** Disegna con la tinta del tema (0 = colori base, 1..9 = temi). */
function withTheme(theme: number, draw: () => void) {
  const t = Math.max(0, Math.min(THEME_TINTS.length - 1, Math.round(theme)));
  const prev = themeGrade;
  themeGrade = t > 0 ? { tint: THEME_TINTS[t], alpha: THEME_ALPHA[t] } : null;
  try { draw(); } finally { themeGrade = prev; }
}

/** Materiale di facciata scelto automaticamente nel bake (pietra, cemento, metallo, intonaco). */
type FacadeMaterial = 'brick' | 'stone' | 'concrete' | 'metal' | 'stucco';

/** Contesto del bake (zona, stile, pregio, tema) per i materiali automatici. */
let bakeFinish: { zone: ZoneType; style: number; rich: boolean; theme: number } | null = null;

/** Disegna lo sprite con il contesto di bake attivo (materiali automatici). */
function withBake<T>(zone: ZoneType, variant: number, draw: () => T): T {
  const prev = bakeFinish;
  bakeFinish = { zone, style: variantStyle(variant), rich: variantRich(variant), theme: variantTheme(variant) };
  try { return draw(); } finally { bakeFinish = prev; }
}

/**
 * Bake notturno (punto 6 del piano grafico): finestre e vetrate più accese
 * con luce calda. Gli sprite notturni hanno la chiave con suffisso `:n` e
 * stanno nella stessa cache LRU (solo edifici visibili).
 */
let nightBake = false;

/** Disegna con il bake notturno attivo (finestre accese cotte nello sprite). */
function withNight<T>(night: boolean, draw: () => T): T {
  const prev = nightBake;
  nightBake = night;
  try { return draw(); } finally { nightBake = prev; }
}

const css = (c: RGB, a = 1): string => {
  const g2 = themeGrade ? mixc(c, themeGrade.tint, themeGrade.alpha) : c;
  const r = Math.max(0, Math.min(255, Math.round(g2[0])));
  const g = Math.max(0, Math.min(255, Math.round(g2[1])));
  const b = Math.max(0, Math.min(255, Math.round(g2[2])));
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
  opts: { top?: RGB | null; leftMul?: number; rightMul?: number; foundation?: RGB; material?: FacadeMaterial } = {},
): number {
  const cyTop = cyBase - h;
  const lm = opts.leftMul ?? LIGHT.leftMul;
  const rm = opts.rightMul ?? LIGHT.rightMul;
  const gl = g.createLinearGradient(cx - ha, cyTop, cx, cyBase + hb);
  gl.addColorStop(0, css(shade(body, lm)));
  gl.addColorStop(1, css(shade(body, lm * LIGHT.leftFalloff)));
  g.fillStyle = gl;
  quad(g, [[cx - ha, cyBase], [cx - ha, cyTop], [cx, cyTop + hb], [cx, cyBase + hb]]);
  g.fill();
  const gr = g.createLinearGradient(cx, cyTop, cx + ha, cyBase + hb);
  gr.addColorStop(0, css(shade(body, rm * 1.06)));
  gr.addColorStop(1, css(shade(body, rm * 0.82)));
  g.fillStyle = gr;
  quad(g, [[cx + ha, cyBase], [cx + ha, cyTop], [cx, cyTop + hb], [cx, cyBase + hb]]);
  g.fill();
  // zoccolo: fascia alla base del muro, più scura del corpo
  if (opts.foundation) {
    for (const side of [0, 1] as const) {
      g.fillStyle = css(shade(opts.foundation, side === 0 ? lm : rm * 0.84));
      quad(g, [
        facePoint(side, cx, cyBase, ha, hb, h, 0, 0.86), facePoint(side, cx, cyBase, ha, hb, h, 1, 0.86),
        facePoint(side, cx, cyBase, ha, hb, h, 1, 1), facePoint(side, cx, cyBase, ha, hb, h, 0, 1),
      ]);
      g.fill();
    }
    // ombra di contatto morbida alla base dello zoccolo
    g.strokeStyle = BAKE.contactShadow;
    g.lineWidth = 2.2;
    linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 0.985), facePoint(0, cx, cyBase, ha, hb, h, 1, 0.985));
    linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 0.985), facePoint(1, cx, cyBase, ha, hb, h, 1, 0.985));
  }
  // rivestimento delle facciate: mattoni (default), pietra, cemento, metallo o intonaco
  const autoMat: FacadeMaterial | undefined = bakeFinish
    ? (bakeFinish.rich
      ? (bakeFinish.zone === 'r' ? 'stone' : bakeFinish.zone === 'c' ? 'concrete' : 'metal')
      : (bakeFinish.zone === 'i' ? 'metal'
        : bakeFinish.zone === 'c' && (bakeFinish.style === 4 || bakeFinish.style === 7) ? 'concrete'
        : bakeFinish.zone === 'r' && (bakeFinish.theme === 4 || bakeFinish.theme === 6) ? 'stucco' : undefined))
    : undefined;
  const mat = opts.material ?? autoMat ?? 'brick';
  if (h >= 8) {
    if (mat === 'brick') {
      // corsi di mattoni e conci sfalsati su entrambe le facciate
      const rows = Math.max(1, Math.floor(h / FACADE.courseStep));
      for (const side of [0, 1] as const) {
        // corsi alternati: ogni terzo corso è più marcato (due tinte di mattone)
        for (let k = 1; k < rows; k++) {
          const v = k / rows;
          g.lineWidth = k % 3 === 0 ? 0.8 : 0.6;
          g.strokeStyle = k % 3 === 0
            ? (side === 0 ? 'rgba(80, 60, 44, 0.1)' : 'rgba(16, 12, 10, 0.14)')
            : (side === 0 ? FACADE.courseLight : FACADE.courseShade);
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, v), facePoint(side, cx, cyBase, ha, hb, h, 1, v));
        }
        // conci sfalsati: trattini verticali brevi a metà di ogni corso
        g.lineWidth = 0.55;
        g.strokeStyle = side === 0 ? FACADE.courseShade : FACADE.courseLight;
        for (let k = 0; k < rows; k++) {
          const v0 = k / rows;
          const v1 = (k + 0.56) / rows;
          const off = (k % 2) * 0.11;
          for (let t = 0.1 + off; t < 0.92; t += 0.22) {
            linef(g, facePoint(side, cx, cyBase, ha, hb, h, t, v0), facePoint(side, cx, cyBase, ha, hb, h, t, v1));
          }
        }
      }
    } else if (mat === 'stone') {
      // pietra a blocchi: corsi alti, giunti sfalsati e velo di tinta
      const rows = Math.max(1, Math.floor(h / 5));
      for (const side of [0, 1] as const) {
        g.fillStyle = css(BAKE.stoneTint, side === 0 ? 0.16 : 0.1);
        quad(g, [
          facePoint(side, cx, cyBase, ha, hb, h, 0, 0), facePoint(side, cx, cyBase, ha, hb, h, 1, 0),
          facePoint(side, cx, cyBase, ha, hb, h, 1, 1), facePoint(side, cx, cyBase, ha, hb, h, 0, 1),
        ]);
        g.fill();
        // conci di tono diverso: un corso su due più scuro
        for (let k = 0; k < rows; k++) {
          if (hash2i(k + 3, side + 7, 613) > 0.5) continue;
          const v0 = k / rows, v1 = (k + 1) / rows;
          g.fillStyle = css(BAKE.stoneTint, side === 0 ? 0.05 : 0.035);
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, 0, v0), facePoint(side, cx, cyBase, ha, hb, h, 1, v0),
            facePoint(side, cx, cyBase, ha, hb, h, 1, v1), facePoint(side, cx, cyBase, ha, hb, h, 0, v1),
          ]);
          g.fill();
        }
        g.lineWidth = 0.7;
        g.strokeStyle = side === 0 ? BAKE.stoneJointLight : BAKE.stoneJointShade;
        for (let k = 1; k < rows; k++) {
          const v = k / rows;
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, v), facePoint(side, cx, cyBase, ha, hb, h, 1, v));
        }
        g.lineWidth = 0.6;
        g.strokeStyle = side === 0 ? BAKE.stoneJointShade : BAKE.stoneJointLight;
        for (let k = 0; k < rows; k++) {
          const v0 = k / rows;
          const v1 = (k + 0.82) / rows;
          const off = (k % 2) * 0.17;
          for (let t = 0.08 + off; t < 0.9; t += 0.34) {
            linef(g, facePoint(side, cx, cyBase, ha, hb, h, t, v0), facePoint(side, cx, cyBase, ha, hb, h, t, v1));
          }
        }
        g.strokeStyle = side === 0 ? BAKE.stoneJointLight : BAKE.stoneJointShade;
        g.lineWidth = 0.7;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0.02, 0.03), facePoint(side, cx, cyBase, ha, hb, h, 0.98, 0.03));
      }
    } else if (mat === 'concrete') {
      // cemento con giunti dei pannelli, fori dei tiranti e macchie
      const rows = Math.max(1, Math.floor(h / 9));
      for (const side of [0, 1] as const) {
        g.strokeStyle = BAKE.concreteJoint;
        g.lineWidth = 0.7;
        for (const t of [0.25, 0.5, 0.75]) {
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, t, 0), facePoint(side, cx, cyBase, ha, hb, h, t, 1));
        }
        for (let k = 1; k <= rows; k++) {
          const v = k / (rows + 1);
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, v), facePoint(side, cx, cyBase, ha, hb, h, 1, v));
        }
        g.fillStyle = BAKE.concreteTie;
        for (let k = 0; k <= rows; k++) {
          const v = (k + 0.5) / (rows + 1);
          for (const t of [0.25, 0.5, 0.75]) {
            const p = facePoint(side, cx, cyBase, ha, hb, h, t, v);
            g.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1);
          }
        }
        for (let k = 0; k < 2; k++) {
          const p = facePoint(side, cx, cyBase, ha, hb, h, 0.24 + k * 0.4 + side * 0.1, 0.28 + k * 0.34);
          g.fillStyle = BAKE.concreteStain;
          g.beginPath();
          g.ellipse(p[0], p[1], 2.4, 1.9, 0, 0, Math.PI * 2);
          g.fill();
        }
        // strisce verticali di sporco che scendono dall'alto
        for (let k = 0; k < 3; k++) {
          const tt = 0.12 + hash2i(k + (side ? 5 : 0), Math.round(h), 619) * 0.76;
          const v0 = hash2i(k + 9, side + Math.round(ha), 621) * 0.4;
          g.fillStyle = BAKE.concreteStain;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tt - 0.016, v0), facePoint(side, cx, cyBase, ha, hb, h, tt + 0.016, v0),
            facePoint(side, cx, cyBase, ha, hb, h, tt + 0.01, 1), facePoint(side, cx, cyBase, ha, hb, h, tt - 0.01, 1),
          ]);
          g.fill();
        }
      }
    } else if (mat === 'metal') {
      // pannelli metallici: coste verticali, giunti orizzontali e riflesso in alto
      for (const side of [0, 1] as const) {
        g.lineWidth = 0.6;
        let n = 0;
        for (let t = 0.07; t < 0.95; t += 0.09) {
          g.strokeStyle = (n + side) % 2 === 0 ? BAKE.metalRibLight : BAKE.metalRibShade;
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, t, 0), facePoint(side, cx, cyBase, ha, hb, h, t, 1));
          n++;
        }
        g.strokeStyle = BAKE.metalSeam;
        g.lineWidth = 0.9;
        const seams = Math.max(1, Math.floor(h / 14));
        for (let k = 1; k <= seams; k++) {
          const v = k / (seams + 1);
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, 0, v), facePoint(side, cx, cyBase, ha, hb, h, 1, v));
        }
        g.fillStyle = BAKE.metalRibLight;
        quad(g, [
          facePoint(side, cx, cyBase, ha, hb, h, 0.03, 0.06), facePoint(side, cx, cyBase, ha, hb, h, 0.97, 0.06),
          facePoint(side, cx, cyBase, ha, hb, h, 0.97, 0.16), facePoint(side, cx, cyBase, ha, hb, h, 0.03, 0.16),
        ]);
        g.fill();
        // ruggine: due colature sotto i giunti dei pannelli
        for (let k = 0; k < 2; k++) {
          const tt = 0.18 + hash2i(k + (side ? 7 : 0), Math.round(h / 4), 623) * 0.64;
          const v0 = 0.2 + hash2i(k + 3, side + Math.round(ha), 625) * 0.3;
          g.fillStyle = BAKE.rust;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tt - 0.01, v0), facePoint(side, cx, cyBase, ha, hb, h, tt + 0.012, v0),
            facePoint(side, cx, cyBase, ha, hb, h, tt + 0.008, 1), facePoint(side, cx, cyBase, ha, hb, h, tt - 0.008, 1),
          ]);
          g.fill();
        }
      }
    } else {
      // intonaco con macchie e crepe
      for (const side of [0, 1] as const) {
        for (let k = 0; k < 2; k++) {
          const p = facePoint(side, cx, cyBase, ha, hb, h, 0.22 + k * 0.42 + side * 0.08, 0.24 + k * 0.36);
          g.fillStyle = BAKE.stuccoStain;
          g.beginPath();
          g.ellipse(p[0], p[1], 3.2, 2.2, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = BAKE.stuccoCrack;
        g.lineWidth = 0.6;
        const p1 = facePoint(side, cx, cyBase, ha, hb, h, 0.64 - side * 0.12, 0.22);
        const p2 = facePoint(side, cx, cyBase, ha, hb, h, 0.7 - side * 0.12, 0.35);
        const p3 = facePoint(side, cx, cyBase, ha, hb, h, 0.62 - side * 0.12, 0.5);
        g.beginPath();
        g.moveTo(p1[0], p1[1]);
        g.lineTo(p2[0], p2[1]);
        g.lineTo(p3[0], p3[1]);
        g.stroke();
      }
    }
  }
  // pioggia e tempo: muffa e umidità salgono dalla base (piano grafica edifici)
  if (h >= 8) {
    const dmp = g.createLinearGradient(0, cyBase - h * 0.16, 0, cyBase);
    dmp.addColorStop(0, 'rgba(28, 34, 30, 0)');
    dmp.addColorStop(1, BAKE.damp);
    g.fillStyle = dmp;
    for (const side of [0, 1] as const) {
      quad(g, [
        facePoint(side, cx, cyBase, ha, hb, h, 0, 0.84), facePoint(side, cx, cyBase, ha, hb, h, 1, 0.84),
        facePoint(side, cx, cyBase, ha, hb, h, 1, 1), facePoint(side, cx, cyBase, ha, hb, h, 0, 1),
      ]);
      g.fill();
    }
  }
  // biselli e occlusioni (piano grafica edifici): occlusione sotto il tetto e
  // luce del cielo in alto, rimbalzo del prato sulla fascia bassa, bordo esterno
  // chiaro sulla faccia sinistra e scuro sulla destra
  if (h >= 6) {
    const band = Math.min(0.22, 10 / h);
    for (const side of [0, 1] as const) {
      const a0 = facePoint(side, cx, cyBase, ha, hb, h, 0, 0);
      const a1 = facePoint(side, cx, cyBase, ha, hb, h, 1, 0);
      const gTop = g.createLinearGradient(0, a0[1], 0, a0[1] + h * band);
      gTop.addColorStop(0, `rgba(10, 14, 22, ${LIGHT.aoTop})`);
      gTop.addColorStop(0.55, `rgba(10, 14, 22, ${LIGHT.aoTop * 0.35})`);
      gTop.addColorStop(1, 'rgba(10, 14, 22, 0)');
      g.fillStyle = gTop;
      quad(g, [a0, a1, facePoint(side, cx, cyBase, ha, hb, h, 1, band), facePoint(side, cx, cyBase, ha, hb, h, 0, band)]);
      g.fill();
      const b0 = facePoint(side, cx, cyBase, ha, hb, h, 0, 1);
      const b1 = facePoint(side, cx, cyBase, ha, hb, h, 1, 1);
      const gBot = g.createLinearGradient(0, b0[1] - h * band, 0, b0[1]);
      gBot.addColorStop(0, 'rgba(120, 160, 96, 0)');
      gBot.addColorStop(1, `rgba(120, 160, 96, ${LIGHT.groundBounce})`);
      g.fillStyle = gBot;
      quad(g, [b0, b1, facePoint(side, cx, cyBase, ha, hb, h, 1, 1 - band), facePoint(side, cx, cyBase, ha, hb, h, 0, 1 - band)]);
      g.fill();
    }
    g.lineWidth = Math.max(1, 1.2);
    g.strokeStyle = `rgba(255, 250, 238, ${LIGHT.edgeLight})`;
    linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 0.02), facePoint(0, cx, cyBase, ha, hb, h, 0, 0.98));
    g.strokeStyle = `rgba(10, 12, 18, ${LIGHT.edgeShade})`;
    linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 0.02), facePoint(1, cx, cyBase, ha, hb, h, 0, 0.98));
    g.strokeStyle = `rgba(214, 238, 252, ${LIGHT.skyRim})`;
    linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0.03, 0), facePoint(0, cx, cyBase, ha, hb, h, 1, 0));
  }
  // cornice sporgente sotto il tetto: fascia chiara a sinistra e in ombra a destra
  if (h >= 10) {
    const dv = Math.min(0.22, FACADE.corniceDrop / h);
    g.fillStyle = FACADE.corniceLight;
    quad(g, [
      facePoint(0, cx, cyBase, ha, hb, h, 0, 0), facePoint(0, cx, cyBase, ha, hb, h, 1, 0),
      facePoint(0, cx, cyBase, ha, hb, h, 1, dv), facePoint(0, cx, cyBase, ha, hb, h, 0, dv),
    ]);
    g.fill();
    g.fillStyle = FACADE.corniceShade;
    quad(g, [
      facePoint(1, cx, cyBase, ha, hb, h, 0, 0), facePoint(1, cx, cyBase, ha, hb, h, 1, 0),
      facePoint(1, cx, cyBase, ha, hb, h, 1, dv), facePoint(1, cx, cyBase, ha, hb, h, 0, dv),
    ]);
    g.fill();
    g.strokeStyle = 'rgba(16, 12, 10, 0.42)';
    g.lineWidth = 0.9;
    linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, dv + 0.03), facePoint(0, cx, cyBase, ha, hb, h, 1, dv + 0.03));
  }
  // cornice shadow under the roof and ambient occlusion at ground
  g.strokeStyle = `rgba(18, 14, 12, ${LIGHT.corniceAlpha})`;
  g.lineWidth = Math.max(1, 1.8);
  linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 0.025), facePoint(0, cx, cyBase, ha, hb, h, 1, 0.025));
  linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 0.025), facePoint(1, cx, cyBase, ha, hb, h, 1, 0.025));
  g.strokeStyle = `rgba(12, 10, 8, ${LIGHT.aoAlpha})`;
  g.lineWidth = Math.max(1, 1.4);
  linef(g, facePoint(0, cx, cyBase, ha, hb, h, 0, 1), facePoint(0, cx, cyBase, ha, hb, h, 1, 1));
  linef(g, facePoint(1, cx, cyBase, ha, hb, h, 0, 1), facePoint(1, cx, cyBase, ha, hb, h, 1, 1));
  if (opts.top !== null) {
    g.fillStyle = css(opts.top ?? roofShade(body));
    diamond(g, cx, cyTop, ha, hb);
    g.fill();
    // parapetto sul bordo del tetto: luce a sinistra, ombra a destra e ombra interna
    if (h >= 10) {
      g.lineWidth = Math.max(1, 1.4);
      g.strokeStyle = FACADE.parapetLight;
      linef(g, [cx, cyTop - hb], [cx - ha, cyTop]);
      linef(g, [cx - ha, cyTop], [cx, cyTop + hb]);
      g.strokeStyle = FACADE.parapetShade;
      linef(g, [cx + ha, cyTop], [cx, cyTop + hb]);
      linef(g, [cx, cyTop - hb], [cx + ha, cyTop]);
      g.lineWidth = 0.8;
      const pia = ha * 0.9, pib = hb * 0.9;
      linef(g, [cx, cyTop - pib], [cx + pia, cyTop]);
      linef(g, [cx, cyTop + pib], [cx - pia, cyTop]);
      // manto del tetto piano: membrana con giunti, riflesso e ghiaia
      g.strokeStyle = BAKE.membraneSeam;
      g.lineWidth = 0.6;
      linef(g, [cx - ha * 0.56, cyTop - hb * 0.27], [cx + ha * 0.56, cyTop - hb * 0.27]);
      linef(g, [cx - ha * 0.56, cyTop + hb * 0.27], [cx + ha * 0.56, cyTop + hb * 0.27]);
      linef(g, [cx - ha * 0.16, cyTop - hb * 0.62], [cx - ha * 0.16, cyTop + hb * 0.62]);
      g.fillStyle = BAKE.membraneHighlight;
      quad(g, [
        [cx - ha * 0.46, cyTop - hb * 0.42], [cx + ha * 0.04, cyTop - hb * 0.64],
        [cx + ha * 0.28, cyTop - hb * 0.54], [cx - ha * 0.22, cyTop - hb * 0.32],
      ]);
      g.fill();
      for (let k = 0; k < 4; k++) {
        const hx = hash2i(k + 3, Math.round(Math.abs(cx) + Math.abs(cyBase) + ha), 617);
        const hy = hash2i(k + 11, Math.round(Math.abs(cyTop) + hb), 619);
        g.fillStyle = k % 2 === 0 ? BAKE.gravelLight : BAKE.gravelShade;
        g.beginPath();
        g.ellipse(cx + (hx - 0.5) * ha * 0.9, cyTop + (hy - 0.5) * hb * 0.85, 1.5, 0.75, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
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
  const [ox, oy] = shadowOffset(dx, dy);
  // bordo morbido dell'ombra e nucleo più scuro
  g.fillStyle = 'rgba(8, 18, 32, 0.15)';
  diamond(g, ox + 1.6, oy + 1.2, ha * SHADOW.scale * 1.06, hb * SHADOW.scale * 1.06);
  g.fill();
  g.fillStyle = SHADOW.color;
  diamond(g, ox, oy, ha * SHADOW.scale, hb * SHADOW.scale);
  g.fill();
}

function windowGrid(
  g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, cols: number, rows: number,
  opts: { dark: RGB; lit?: RGB; litChance?: number; padT?: number; padV?: number; seed?: number; shutters?: RGB; box?: boolean; curtains?: boolean },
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
        const litChance = nightBake ? NIGHT.windowLitChance : (opts.litChance ?? LIGHT.windowLitChance);
        const lit = hash2i(c + seed * 7 + side * 31, r * 13 + seed * 3, 73) < litChance;
        const litNight = hash2i(c * 3 + seed + side * 7, r * 5 + seed, 71);
        const litCol = opts.lit
          ? (nightBake
            ? (litNight < 0.22 ? NIGHT.windowLitDim : litNight < 0.4 ? NIGHT.windowLitCool : NIGHT.windowLit)
            : opts.lit)
          : undefined;
        // frame
        const ft = wt * LIGHT.windowFrameInset, fv = wv * LIGHT.windowFrameInset;
        quad(g, [
          facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc - wv / 2 - fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc - wv / 2 - fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc + wv / 2 + fv),
          facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc + wv / 2 + fv),
        ]);
        g.fillStyle = side === 0 ? LIGHT.windowFrameLight : LIGHT.windowFrameShade;
        g.fill();
        const glassCol = lit && litCol ? litCol : opts.dark;
        g.fillStyle = css(glassCol);
        quad(g, [p1, p2, p3, p4]);
        g.fill();
        // velo in gradiente sul vetro: cielo chiaro in alto e stanza scura in basso (piano grafica edifici)
        if (wt > 0.02) {
          const gg = g.createLinearGradient(p1[0], p1[1], p4[0], p4[1]);
          gg.addColorStop(0, css(BAKE.paneSky, lit ? 0.22 : 0.4));
          gg.addColorStop(0.5, css(BAKE.paneSky, 0.06));
          gg.addColorStop(1, css(BAKE.paneRoom, 0.42));
          g.fillStyle = gg;
          quad(g, [p1, p2, p3, p4]);
          g.fill();
        }
        // riflesso del cielo in alto a sinistra, sole su una finestra ogni nove e montanti
        if (wt > 0.014) {
          g.fillStyle = FACADE.paneReflect;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.42, vc - wv * 0.4),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.08, vc - wv * 0.4),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.22, vc - wv * 0.04),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.46, vc - wv * 0.04),
          ]);
          g.fill();
          if (hash2i(c + seed * 9, r * 11 + side * 5, 89) < 0.12) {
            g.fillStyle = 'rgba(255, 250, 230, 0.2)';
            quad(g, [
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.3, vc - wv * 0.42),
              facePoint(side, cx, cyBase, ha, hb, h, tc + wt * 0.05, vc - wv * 0.42),
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.05, vc - wv * 0.12),
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.4, vc - wv * 0.12),
            ]);
            g.fill();
          }
          g.strokeStyle = FACADE.paneDivide;
          g.lineWidth = 0.8;
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc, vc - wv / 2), facePoint(side, cx, cyBase, ha, hb, h, tc, vc + wv / 2));
          linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc));
        }
        // tapparella a metà su una finestra su tre (di giorno)
        if (!nightBake && wt > 0.03 && hash2i(c + seed * 13 + side * 7, r * 5 + seed, 87) < BAKE.blindChance) {
          g.fillStyle = BAKE.blind;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv / 2),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv / 2),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv * 0.06),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv * 0.06),
          ]);
          g.fill();
          g.strokeStyle = BAKE.blindSlat;
          g.lineWidth = 0.5;
          for (const k of [0.16, 0.3, 0.44]) {
            const vv = vc - wv / 2 + wv * k;
            linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vv), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vv));
          }
        }
        // di notte la luce della finestra sporca il muro sotto (alone caldo)
        if (nightBake && lit && wt > 0.02) {
          const sp = g.createLinearGradient(p4[0], p4[1], p4[0], p4[1] + wv * 1.1);
          sp.addColorStop(0, NIGHT.windowSpill);
          sp.addColorStop(1, 'rgba(255, 214, 128, 0)');
          g.fillStyle = sp;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc + wv / 2),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc + wv / 2),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc + wv / 2 + wv * 1.1),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc + wv / 2 + wv * 1.1),
          ]);
          g.fill();
        }
        // tende: due bande laterali su alcune finestre
        if (opts.curtains && wt > 0.045) {
          const drape = hash2i(c + seed * 3 + side * 11, r * 5 + seed, 83);
          if (drape < 0.6) {
            const ct = wt * 0.26;
            g.fillStyle = side === 0 ? BAKE.curtainLight : BAKE.curtainShade;
            quad(g, [
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 + ct, vc - wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 + ct, vc + wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc + wv / 2),
            ]);
            g.fill();
            quad(g, [
              facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 - ct, vc - wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc + wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 - ct, vc + wv / 2),
            ]);
            g.fill();
          }
        }
        // sill and top shadow
        g.strokeStyle = LIGHT.windowSill;
        g.lineWidth = 0.7;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2 - ft, vc + wv / 2 + fv + 0.4), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2 + ft, vc + wv / 2 + fv + 0.4));
        // striscia di sporco sotto il davanzale (pioggia e tempo)
        if (!nightBake && hash2i(c + seed * 17, r * 3 + side * 11, 91) < BAKE.streakChance) {
          const dv = Math.min(0.12, wv * 0.6);
          g.fillStyle = BAKE.streak;
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.34, vc + wv / 2 + fv + 0.01),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt * 0.34, vc + wv / 2 + fv + 0.01),
            facePoint(side, cx, cyBase, ha, hb, h, tc + wt * 0.14, vc + wv / 2 + fv + 0.01 + dv),
            facePoint(side, cx, cyBase, ha, hb, h, tc - wt * 0.18, vc + wv / 2 + fv + 0.01 + dv),
          ]);
          g.fill();
        }
        g.strokeStyle = LIGHT.windowTopShade;
        linef(g, facePoint(side, cx, cyBase, ha, hb, h, tc - wt / 2, vc - wv / 2), facePoint(side, cx, cyBase, ha, hb, h, tc + wt / 2, vc - wv / 2));
        // persiane: due ante ai lati della finestra con stecche orizzontali
        if (opts.shutters) {
          const sw = wt * 0.34;
          g.fillStyle = css(shade(opts.shutters, side === 0 ? 1 : 0.82));
          for (const sign of [-1, 1] as const) {
            const t0 = sign < 0 ? tc - wt / 2 - ft - sw : tc + wt / 2 + ft;
            const t1 = t0 + sw;
            quad(g, [
              facePoint(side, cx, cyBase, ha, hb, h, t0, vc - wv / 2), facePoint(side, cx, cyBase, ha, hb, h, t1, vc - wv / 2),
              facePoint(side, cx, cyBase, ha, hb, h, t1, vc + wv / 2), facePoint(side, cx, cyBase, ha, hb, h, t0, vc + wv / 2),
            ]);
            g.fill();
          }
          g.strokeStyle = DETAILS.shutterSlat;
          g.lineWidth = 0.6;
          for (const sign of [-1, 1] as const) {
            const t0 = sign < 0 ? tc - wt / 2 - ft - sw : tc + wt / 2 + ft;
            const t1 = t0 + sw;
            for (let k = 1; k <= DETAILS.shutterSlats; k++) {
              const vv = vc - wv / 2 + (wv * k) / (DETAILS.shutterSlats + 1);
              const a = facePoint(side, cx, cyBase, ha, hb, h, t0 + sw * 0.12, vv);
              const b = facePoint(side, cx, cyBase, ha, hb, h, t1 - sw * 0.12, vv);
              g.beginPath();
              g.moveTo(a[0], a[1]);
              g.lineTo(b[0], b[1]);
              g.stroke();
            }
          }
        }
        // fioriera sotto la finestra del piano terra: legno, foglie e fiori
        if (opts.box && r === rows - 1) {
          // misure in frazioni dell'altezza del muro (v 0 in cima, 1 alla base)
          const bv0 = vc + wv / 2 + fv + 0.03;
          const bv1 = Math.min(0.98, bv0 + Math.max(0.08, wv * 0.3));
          const bt0 = tc - wt / 2 - ft * 0.4;
          const bt1 = tc + wt / 2 + ft * 0.4;
          const bw = bt1 - bt0;
          g.fillStyle = side === 0 ? css(FACADE.planterWood) : css(FACADE.planterShade);
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, bt0, bv0), facePoint(side, cx, cyBase, ha, hb, h, bt1, bv0),
            facePoint(side, cx, cyBase, ha, hb, h, bt1, bv1), facePoint(side, cx, cyBase, ha, hb, h, bt0, bv1),
          ]);
          g.fill();
          const lv0 = bv0 - Math.max(0.12, wv * 0.32);
          g.fillStyle = css(FACADE.planterLeaf);
          quad(g, [
            facePoint(side, cx, cyBase, ha, hb, h, bt0 + bw * 0.06, lv0), facePoint(side, cx, cyBase, ha, hb, h, bt1 - bw * 0.06, lv0),
            facePoint(side, cx, cyBase, ha, hb, h, bt1 - bw * 0.06, bv0 + 0.02), facePoint(side, cx, cyBase, ha, hb, h, bt0 + bw * 0.06, bv0 + 0.02),
          ]);
          g.fill();
          const bloom = FACADE.planterBlooms[Math.floor(hash2i(c + seed * 13 + side * 7, r * 5 + seed, 97) * FACADE.planterBlooms.length) % FACADE.planterBlooms.length];
          g.fillStyle = bloom;
          for (const f of [0.32, 0.68]) {
            const tf = bt0 + bw * f;
            quad(g, [
              facePoint(side, cx, cyBase, ha, hb, h, tf - wt * 0.09, lv0 - Math.max(0.08, wv * 0.18)),
              facePoint(side, cx, cyBase, ha, hb, h, tf + wt * 0.09, lv0 - Math.max(0.08, wv * 0.18)),
              facePoint(side, cx, cyBase, ha, hb, h, tf + wt * 0.09, bv0 + 0.02),
              facePoint(side, cx, cyBase, ha, hb, h, tf - wt * 0.09, bv0 + 0.02),
            ]);
            g.fill();
          }
        }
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
    const mul = side === 0 ? LIGHT.glassLeftMul : LIGHT.glassRightMul;
    const p0 = facePoint(side, cx, cyBase, ha, hb, h, 0, 0);
    const p1 = facePoint(side, cx, cyBase, ha, hb, h, 1, 0);
    const p2 = facePoint(side, cx, cyBase, ha, hb, h, 1, 1);
    const p3 = facePoint(side, cx, cyBase, ha, hb, h, 0, 1);
    const gr = g.createLinearGradient(0, cyBase - h, 0, cyBase);
    gr.addColorStop(0, css(shade(mixc(top, LIGHT.glassSky, 0.3), mul)));
    gr.addColorStop(0.55, css(shade(mixc(top, bottom, 0.55), mul)));
    gr.addColorStop(1, css(shade(bottom, mul)));
    g.fillStyle = gr;
    quad(g, [p0, p1, p2, p3]);
    g.fill();
    // sky reflection streaks
    g.fillStyle = side === 0 ? LIGHT.glassReflectLeft : LIGHT.glassReflectRight;
    quad(g, [
      facePoint(side, cx, cyBase, ha, hb, h, 0.08, 0.05), facePoint(side, cx, cyBase, ha, hb, h, 0.34, 0.05),
      facePoint(side, cx, cyBase, ha, hb, h, 0.56, 0.46), facePoint(side, cx, cyBase, ha, hb, h, 0.3, 0.46),
    ]);
    g.fill();
    g.fillStyle = LIGHT.glassBand;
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
        const litChance = nightBake ? NIGHT.glassLitChance : LIGHT.glassLitChance;
        if (hash2i(c + seed * 5 + side * 17, f * 11 + seed, 61) > litChance) continue;
        const t0 = (c + 0.22) / cols;
        const t1 = (c + 0.78) / cols;
        const v0 = (f + 0.28) / floors;
        const v1 = (f + 0.74) / floors;
        g.fillStyle = nightBake
          ? (side === 0 ? NIGHT.glassLitLeft : NIGHT.glassLitRight)
          : (side === 0 ? LIGHT.glassLitLeft : LIGHT.glassLitRight);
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
  g.strokeStyle = `rgba(${LIGHT.roofBandColor[0]}, ${LIGHT.roofBandColor[1]}, ${LIGHT.roofBandColor[2]}, ${LIGHT.roofBandAlpha})`;
  g.lineWidth = 0.7;
  const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // muschio sui tetti esposti (pioggia e tempo)
  if (hash2i(Math.round(pts[0][0] * 7), Math.round(pts[0][1] * 5 + roof[1]), 631) < 0.4) {
    g.fillStyle = BAKE.moss;
    for (const k of [0.3, 0.62]) {
      const c = lerp(lerp(pts[0], pts[3], k), lerp(pts[1], pts[2], k), 0.5);
      g.beginPath();
      g.ellipse(c[0], c[1], 2.4, 1.1, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let k = 1; k < LIGHT.roofBands; k++) {
    const t = k / LIGHT.roofBands;
    const a = lerp(pts[0], pts[3], t);
    const b = lerp(pts[1], pts[2], t);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // finitura del tetto: ardesia a scaglie, rame con patina o tegole a file sfalsate
  const sel = hash2i(Math.round(roof[0] * 7 + roof[1] * 5 + roof[2] * 3 + pts[0][0] * 11), Math.round(pts[0][1] * 13 + pts[2][0] * 7), 611);
  if (sel < 0.34) {
    g.lineWidth = 0.6;
    for (let k = 0; k < 4; k++) {
      g.strokeStyle = k % 2 === 0 ? BAKE.slateLight : BAKE.slateShade;
      const tt = ((k + 0.5) / 4) * 0.94 + 0.03;
      const a0 = lerp(pts[0], pts[3], tt);
      const b0 = lerp(pts[1], pts[2], tt);
      for (const q of [0.24, 0.74]) {
        linef(g, lerp(a0, b0, q - 0.11), lerp(a0, b0, q + 0.11));
      }
    }
  } else if (sel < 0.5) {
    g.fillStyle = BAKE.copperPatina;
    quad(g, pts);
    g.fill();
    g.strokeStyle = BAKE.copperSeam;
    g.lineWidth = 0.6;
    for (let k = 1; k < 4; k++) {
      const t = k / 4;
      linef(g, lerp(pts[0], pts[3], t), lerp(pts[1], pts[2], t));
    }
  } else {
    g.strokeStyle = BAKE.slateLight;
    g.lineWidth = 0.5;
    for (let k = 1; k < LIGHT.roofBands; k++) {
      const t = Math.max(0.02, (k - 0.35) / LIGHT.roofBands);
      const a = lerp(pts[0], pts[3], t);
      const b = lerp(pts[1], pts[2], t);
      linef(g, lerp(a, b, 0.06), lerp(a, b, 0.2));
      linef(g, lerp(a, b, 0.56), lerp(a, b, 0.7));
    }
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
    roofEdge(g, [top, right], [left, bottom], r1, r2);
  } else {
    const r1: P = [cx - ha / 2, cyTop + hb / 2 - rise];
    const r2: P = [cx + ha / 2, cyTop - hb / 2 - rise];
    g.fillStyle = css(shade(roof, 0.66));
    quad(g, [top, right, r2]); g.fill();
    quad(g, [left, bottom, r1]); g.fill();
    roofTiles(g, [top, left, r1, r2], roof, 1.04);
    roofTiles(g, [right, bottom, r1, r2], roof, 0.8);
    roofEdge(g, [top, left], [bottom, right], r1, r2);
  }
}

/** Gronda in ombra lungo i bordi bassi del tetto e luce sul colmo. */
function roofEdge(g: G, eave1: [P, P], eave2: [P, P], ridgeA: P, ridgeB: P) {
  g.strokeStyle = DETAILS.eaveShadow;
  g.lineWidth = 1.3;
  linef(g, eave1[0], eave1[1]);
  linef(g, eave2[0], eave2[1]);
  g.strokeStyle = DETAILS.ridgeLight;
  g.lineWidth = 0.9;
  linef(g, ridgeA, ridgeB);
  // bordo del tetto: luce sulla costa illuminata, ombra su quella in ombra
  const litR = ridgeA[1] <= ridgeB[1] ? ridgeA : ridgeB;
  const darkR = litR === ridgeA ? ridgeB : ridgeA;
  g.lineWidth = 1;
  g.strokeStyle = `rgba(255, 250, 238, ${LIGHT.edgeLight})`;
  linef(g, eave1[0], litR);
  g.strokeStyle = `rgba(10, 12, 18, ${LIGHT.edgeShade})`;
  linef(g, eave2[1], darkR);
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
  g.strokeStyle = DETAILS.eaveShadow;
  g.lineWidth = 1.3;
  linef(g, left, bottom);
  linef(g, bottom, right);
  g.strokeStyle = DETAILS.ridgeLight;
  g.lineWidth = 0.9;
  linef(g, apex, top);
  // costa del padiglione: luce a sinistra, ombra a destra
  g.lineWidth = 1;
  g.strokeStyle = `rgba(255, 250, 238, ${LIGHT.edgeLight})`;
  linef(g, apex, left);
  g.strokeStyle = `rgba(10, 12, 18, ${LIGHT.edgeShade})`;
  linef(g, apex, right);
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

/** Ingombro del disegno rispetto all'ancora (per il ritaglio stretto degli sprite). */
interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Contesto con misura: ogni chiamata di disegno aggiorna l'ingombro del
 * contenuto (coordinate logiche relative all'ancora) senza toccare il disegno.
 */
function trackBounds(g: G, b: Bounds): G {
  const pt = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < b.minX) b.minX = x;
    if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y;
    if (y > b.maxY) b.maxY = y;
  };
  const call = (fn: unknown, args: unknown[]) => (fn as (...a: unknown[]) => void).apply(g, args);
  return new Proxy(g, {
    get(target, prop) {
      const v = Reflect.get(target, prop) as unknown;
      if (typeof v !== 'function') return v;
      if (prop === 'moveTo' || prop === 'lineTo') {
        return (x: number, y: number) => { pt(x, y); call(v, [x, y]); };
      }
      if (prop === 'rect' || prop === 'fillRect' || prop === 'strokeRect') {
        return (x: number, y: number, w: number, h: number) => { pt(x, y); pt(x + w, y + h); call(v, [x, y, w, h]); };
      }
      if (prop === 'roundRect') {
        return (x: number, y: number, w: number, h: number, ...rest: unknown[]) => {
          pt(x, y); pt(x + w, y + h); call(v, [x, y, w, h, ...rest]);
        };
      }
      if (prop === 'arc') {
        return (x: number, y: number, r: number, ...rest: unknown[]) => {
          pt(x - r, y - r); pt(x + r, y + r); call(v, [x, y, r, ...rest]);
        };
      }
      if (prop === 'ellipse') {
        return (x: number, y: number, rx: number, ry: number, ...rest: unknown[]) => {
          const m = Math.max(Math.abs(rx), Math.abs(ry));
          pt(x - m, y - m); pt(x + m, y + m); call(v, [x, y, rx, ry, ...rest]);
        };
      }
      if (prop === 'quadraticCurveTo') {
        return (cx: number, cy: number, x: number, y: number) => {
          pt(cx, cy); pt(x, y); call(v, [cx, cy, x, y]);
        };
      }
      if (prop === 'bezierCurveTo') {
        return (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
          pt(c1x, c1y); pt(c2x, c2y); pt(x, y); call(v, [c1x, c1y, c2x, c2y, x, y]);
        };
      }
      return (v as (...a: unknown[]) => unknown).bind(g);
    },
    set(target, prop, value) {
      // le proprietà (fillStyle, font, ...) vanno scritte direttamente sul contesto vero
      Reflect.set(target, prop, value);
      return true;
    },
  }) as G;
}

let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: G | null = null;

/** Spostamento dell'ombra della sagoma (px logici): 0 sotto la soglia di altezza. */
function castShift(rise: number): [number, number] {
  if (!(rise >= SHADOW.castMin)) return [0, 0];
  return [Math.min(SHADOW.castMax, rise * SHADOW.castX), Math.min(SHADOW.castMax, rise * SHADOW.castY)];
}

/**
 * Ombra portata della sagoma: il costruito si dipinge in un canvas di lavoro,
 * si colora di SHADOW.castColor (source-in) e si disegna sul canvas finale in
 * basso a destra, in SHADOW.castPasses passate morbide; poi il corpo va sopra.
 */
function paintWithCast(
  g: G, canvas: HTMLCanvasElement, left: number, top: number, dx: number, dy: number, yScale: number,
  draw: (g: G, ha: number, hb: number) => void, ha: number, hb: number, scale = SCALE,
) {
  const tmp = document.createElement('canvas');
  tmp.width = canvas.width;
  tmp.height = canvas.height;
  const tg = tmp.getContext('2d');
  if (!tg) { draw(g, ha, hb); return; }
  tg.scale(scale, scale);
  tg.translate(left, top);
  if (yScale !== 1) tg.scale(1, yScale);
  tg.lineJoin = 'round';
  tg.lineCap = 'round';
  draw(tg, ha, hb);
  tg.globalCompositeOperation = 'source-in';
  tg.fillStyle = SHADOW.castColor;
  tg.fillRect(0, 0, tmp.width, tmp.height);
  tg.globalCompositeOperation = 'source-over';
  const n = Math.max(1, Math.round(SHADOW.castPasses));
  const soft = SHADOW.castSoft * scale;
  const mid = (n - 1) / 2;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let k = 0; k < n; k++) {
    const o = n === 1 ? 0 : (k - mid) * soft;
    g.globalAlpha = SHADOW.castAlpha * (n === 1 ? 1 : k === mid ? 0.55 : 0.225);
    g.drawImage(tmp, dx * scale + o, dy * scale + o);
  }
  g.restore();
  draw(g, ha, hb);
}

/**
 * Sprite ritagliato sull'ingombro effettivo del disegno: prima passata su un
 * canvas 1×1 per misurare, poi il canvas vero della sola area disegnata.
 * Risparmia oltre metà della memoria di zona e lotti.
 */
export function makeTightSprite(
  ha: number, hb: number,
  draw: (g: G, ha: number, hb: number) => void,
  yScale = 1,
  rise = 0,
  scale = SCALE,
): Sprite {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 1;
    measureCanvas.height = 1;
  }
  if (!measureCtx) measureCtx = measureCanvas.getContext('2d');
  const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  if (measureCtx) {
    const gm = trackBounds(measureCtx, b);
    gm.lineJoin = 'round';
    gm.lineCap = 'round';
    draw(gm, ha, hb);
  }
  if (!Number.isFinite(b.minX) || !Number.isFinite(b.maxX) || !Number.isFinite(b.minY) || !Number.isFinite(b.maxY)) {
    b.minX = -ha; b.maxX = ha; b.minY = -hb; b.maxY = hb;
  }
  // l'ombra della sagoma esce dal costruito in basso a destra: l'ingombro si allarga a mano
  // (trackBounds non vede drawImage)
  const [csx, csy] = castShift(rise);
  if (csx > 0 || csy > 0) { b.maxX += csx; b.maxY += csy; }
  const pad = 3;
  const left = pad - b.minX;
  const top = pad - b.minY;
  const w = Math.max(4, b.maxX - b.minX + pad * 2);
  const h = Math.max(4, b.maxY - b.minY + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext('2d');
  if (g) {
    g.scale(scale, scale);
    g.translate(left, top);
    if (yScale !== 1) g.scale(1, yScale);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (csx > 0 || csy > 0) paintWithCast(g, canvas, left, top, csx, csy, yScale, draw, ha, hb, scale);
    else draw(g, ha, hb);
  }
  return { canvas, ox: left, oy: top, scale };
}

function makeSprite(
  ha: number, hb: number, rise: number,
  draw: (g: G, ha: number, hb: number) => void,
  padTop = 24, padBottom = 18, padLeft = 18, padRight = 30, yScale = 1, tight = false, scale = SCALE,
): Sprite {
  if (tight) return makeTightSprite(ha, hb, draw, yScale, rise, scale);
  const [csx, csy] = castShift(rise);
  const left = ha + padLeft;
  const right = ha + padRight + csx;
  const top = rise * yScale + hb + padTop;
  const bottom = hb + padBottom + csy;
  const w = left + right;
  const h = top + bottom;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext('2d');
  if (!g) return { canvas, ox: left, oy: top, scale };
  g.scale(scale, scale);
  g.translate(left, top);
  if (yScale !== 1) g.scale(1, yScale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (csx > 0 || csy > 0) paintWithCast(g, canvas, left, top, csx, csy, yScale, draw, ha, hb, scale);
  else draw(g, ha, hb);
  return { canvas, ox: left, oy: top, scale };
}

// ---------------------------------------------------------------------------
// Cache degli sprite con tetto di pixel: quando si supera il budget si
// scartano gli sprite usati meno di recente e si libera subito il canvas
// (larghezza e altezza a 0). Le 160 varianti di zona e i lotti possono
// valere centinaia di MB: così la memoria resta limitata.
// ---------------------------------------------------------------------------
export const SPRITE_CACHE_BUDGET = {
  /** pixel totali (4 byte ciascuno: circa 64 MB di canvas tenuti in memoria per famiglia) */
  zone: 20 * 1024 * 1024,
  building: 12 * 1024 * 1024,
  lot: 24 * 1024 * 1024,
  farm: 2 * 1024 * 1024,
  design: 8 * 1024 * 1024,
} as const;

const cache = pixelCache<Sprite>(SPRITE_CACHE_BUDGET.zone);
const buildingCache = pixelCache<Sprite>(SPRITE_CACHE_BUDGET.building);
// livello nitido (step 1 del piano grafica edifici 2): stessi sprite a scala 3,
// in cache separate con il proprio tetto di pixel, popolate solo a zoom alto
const crispCache = pixelCache<Sprite>(SPRITE_LOD_BUDGET.zone);
const crispBuildingCache = pixelCache<Sprite>(SPRITE_LOD_BUDGET.building);

/** Scala del livello (0 base a 2×, 1 nitido a 3×) e suffisso della chiave. */
const lodScale = (lod: boolean) => (lod ? SPRITE_LOD.crispScale : SPRITE_LOD.baseScale);
const lodSuffix = (lod: boolean) => (lod ? ':l1' : '');

/**
 * Fase 4 (opzionale): sprite da un PNG di override scelto dall'utente. Si disegna
 * 1:1 a zoom 1, con il centro del bordo inferiore sull'ancora del tile (piede a terra).
 */
function makeOverrideSprite(bm: OverrideBitmap, hb: number): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bm.width));
  canvas.height = Math.max(1, Math.round(bm.height));
  const g = canvas.getContext('2d');
  if (g) g.drawImage(bm.source, 0, 0);
  return { canvas, ox: canvas.width / 2, oy: Math.max(0, canvas.height - hb), scale: 1 };
}

// ============================================================================
//  ZONE (residenziale, commerciale, industriale) — 1×1
// ============================================================================

const ZONE_WALLS: Record<ZoneType, RGB[]> = {
  r: [[210, 190, 158], [202, 170, 136], [216, 202, 176], [186, 170, 150], [200, 156, 128], [188, 180, 162], [212, 194, 164], [174, 152, 128]],
  c: [[178, 174, 162], [160, 172, 184], [186, 174, 152], [164, 174, 182], [146, 160, 176], [182, 164, 140], [162, 172, 166], [174, 180, 186]],
  i: [[158, 140, 110], [144, 130, 108], [136, 116, 94], [150, 140, 122], [132, 124, 116], [166, 150, 120], [126, 114, 102], [154, 132, 102]],
};
const ZONE_ROOFS: Record<ZoneType, RGB[]> = {
  r: [[172, 78, 54], [152, 68, 48], [108, 120, 134], [146, 84, 54], [130, 66, 50], [94, 108, 122], [160, 92, 66], [104, 94, 82]],
  c: [[66, 98, 124], [56, 84, 108], [80, 110, 132], [62, 92, 116], [48, 76, 100], [86, 114, 136], [72, 102, 126], [58, 90, 114]],
  i: [[102, 96, 84], [88, 100, 110], [114, 90, 70], [94, 102, 96], [78, 84, 92], [122, 98, 74], [84, 94, 104], [106, 92, 80]],
};

/**
 * Base del lotto: lastra di cemento con cordolo chiaro a sinistra e in ombra a
 * destra, terreno interno (prato, piazza o cortile) e qualche macchia.
 */
function plinth(g: G, ha: number, hb: number, color: RGB, inset = 0.95) {
  fillDiamond(g, 0, 0, ha * inset, hb * inset, css(FACADE.apronColor));
  const ia = ha * inset * FACADE.innerInset;
  const ib = hb * inset * FACADE.innerInset;
  fillDiamond(g, 0, 0, ia, ib, css(color));
  // macchie e graniglia sul terreno interno
  for (let k = 0; k < 5; k++) {
    const ang = k * 1.26 + 0.4;
    const rad = 0.32 + (k % 3) * 0.18;
    const x = Math.cos(ang) * ia * rad;
    const y = Math.sin(ang) * ib * rad;
    g.fillStyle = k % 2 === 0 ? FACADE.speckLight : FACADE.speckShade;
    g.beginPath();
    g.ellipse(x, y, Math.max(1.2, ia * 0.16), Math.max(0.7, ib * 0.16), 0, 0, Math.PI * 2);
    g.fill();
  }
  // ombra di contatto morbida lungo il bordo interno del cordolo
  g.strokeStyle = BAKE.contactShadow;
  g.lineWidth = Math.max(1.2, ha * 0.07);
  diamond(g, 0, 0, ha * inset * 0.94, hb * inset * 0.94);
  g.stroke();
  // cordolo: luce sui lati a sinistra, ombra su quelli a destra
  g.lineWidth = Math.max(1, ha * 0.05);
  g.strokeStyle = FACADE.kerbLight;
  linef(g, [0, -hb * inset], [-ha * inset, 0]);
  linef(g, [-ha * inset, 0], [0, hb * inset]);
  g.strokeStyle = FACADE.kerbShade;
  linef(g, [ha * inset, 0], [0, hb * inset]);
  linef(g, [0, -hb * inset], [ha * inset, 0]);
}

// --- dettagli di contorno (piscine, parcheggi, tetti verdi, insegne, container)

/** Piscina con bordo chiaro e acqua azzurra. */
function pool(g: G, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = 'rgba(236, 230, 216, 0.95)';
  g.beginPath(); g.ellipse(x, y, rx * 1.22, ry * 1.32, 0, 0, Math.PI * 2); g.fill();
  const gr = g.createLinearGradient(x, y - ry, x, y + ry);
  gr.addColorStop(0, '#74c8ea');
  gr.addColorStop(1, '#2f7fb4');
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(242, 252, 255, 0.75)';
  g.lineWidth = 0.8;
  g.beginPath(); g.ellipse(x - rx * 0.2, y - ry * 0.25, rx * 0.42, ry * 0.3, 0, 0, Math.PI * 2); g.stroke();
}

/** Parcheggio con stalli e qualche auto. */
function parkingLot(g: G, cx: number, cy: number, ha: number, hb: number, cols: number, seed: number) {
  fillDiamond(g, cx, cy, ha, hb, 'rgba(70, 74, 80, 0.94)');
  g.strokeStyle = 'rgba(228, 228, 220, 0.5)';
  g.lineWidth = 0.7;
  for (let k = 1; k < cols; k++) {
    const t = k / cols;
    linef(g, [cx - ha * 0.8 + ha * 1.6 * t, cy - hb * 0.8 + hb * 1.6 * t], [cx - ha * 0.35 + ha * 1.6 * t, cy - hb * 0.35 + hb * 1.6 * t]);
  }
  for (let k = 0; k < cols; k++) {
    if (hash2i(k + seed, seed * 3 + 1, 91) > 0.58) continue;
    const t = (k + 0.5) / cols - 0.5;
    parkedCar(g, cx + ha * 1.1 * t, cy + hb * 1.1 * t, Math.PI / 2, Math.floor(k + seed), 0.55);
  }
}

/** Tetto verde con alberelli e prato. */
function roofGarden(g: G, x: number, y: number, ha: number, hb: number, seed: number) {
  fillDiamond(g, x, y, ha, hb, 'rgba(80, 140, 82, 0.96)');
  fillDiamond(g, x, y, ha * 0.74, hb * 0.74, 'rgba(102, 162, 92, 0.96)');
  const r = Math.max(3.4, ha * 0.3);
  tree(g, x + ha * 0.3, y + hb * 0.08, r, seed);
  tree(g, x - ha * 0.34, y - hb * 0.12, r * 0.82, seed + 1);
  g.fillStyle = 'rgba(214, 204, 180, 0.75)';
  quad(g, [[x - ha * 0.1, y + hb * 0.34], [x + ha * 0.1, y + hb * 0.24], [x + ha * 0.16, y + hb * 0.36], [x - ha * 0.04, y + hb * 0.46]]);
  g.fill();
}

/** Lucernario vetrato sul tetto piano con telaio scuro e montante. */
function skylight(g: G, x: number, y: number, w: number) {
  const h = Math.max(2, w * 0.5);
  g.fillStyle = FACADE.skylightFrame;
  quad(g, [[x, y - h], [x + w, y], [x, y + h], [x - w, y]]);
  g.fill();
  g.fillStyle = FACADE.skylightGlass;
  quad(g, [[x, y - h * 0.68], [x + w * 0.72, y], [x, y + h * 0.68], [x - w * 0.72, y]]);
  g.fill();
  g.strokeStyle = FACADE.paneDivide;
  g.lineWidth = 0.6;
  linef(g, [x - w * 0.72, y], [x + w * 0.72, y]);
}

/** Pannelli solari inclinati su un tetto piano. */
function solarRoof(g: G, cx: number, cy: number, ha: number, hb: number, seed: number) {
  for (let k = 0; k < 4; k++) {
    const ox = ((k % 2) - 0.5) * ha * 0.86;
    const oy = (Math.floor(k / 2) - 0.5) * hb * 0.86;
    g.fillStyle = k % 2 === 0 ? '#22385f' : '#1d3154';
    quad(g, [[ox - ha * 0.36, oy + hb * 0.04], [ox - ha * 0.02, oy - hb * 0.24], [ox + ha * 0.36, oy - hb * 0.04], [ox + ha * 0.02, oy + hb * 0.26]]);
    g.fill();
    g.strokeStyle = 'rgba(130, 180, 226, 0.6)';
    g.lineWidth = 0.6;
    linef(g, [ox - ha * 0.36, oy + hb * 0.04], [ox + ha * 0.02, oy + hb * 0.26]);
    linef(g, [ox - ha * 0.19, oy - hb * 0.1], [ox + ha * 0.19, oy + hb * 0.12]);
    void seed;
  }
}

/** Ingresso con pensilina sulla facciata in ombra: porta scura, tettoia vetrata e telaio colorato. */
function entrance(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, col: RGB) {
  g.fillStyle = DETAILS.entranceDoor;
  quad(g, [
    facePoint(1, cx, cyBase, ha, hb, h, 0.42, 0.72), facePoint(1, cx, cyBase, ha, hb, h, 0.58, 0.72),
    facePoint(1, cx, cyBase, ha, hb, h, 0.58, 1), facePoint(1, cx, cyBase, ha, hb, h, 0.42, 1),
  ]);
  g.fill();
  const a = facePoint(1, cx, cyBase, ha, hb, h, 0.34, 0.64);
  const b = facePoint(1, cx, cyBase, ha, hb, h, 0.66, 0.64);
  const d = 3;
  g.fillStyle = DETAILS.entranceShadow;
  quad(g, [[a[0] + 1, a[1] + d + 1.4], [b[0] + 1, b[1] + d + 1.4], [b[0] + 1, b[1] + 1.4], [a[0] + 1, a[1] + 1.4]]);
  g.fill();
  g.fillStyle = DETAILS.entranceGlass;
  quad(g, [[a[0] + d * 0.4, a[1] + d * 0.4], [b[0] + d * 0.4, b[1] + d * 0.4], [b[0], b[1]], [a[0], a[1]]]);
  g.fill();
  g.strokeStyle = css(col);
  g.lineWidth = 0.8;
  linef(g, a, b);
  // pannelli della porta e maniglia
  g.fillStyle = BAKE.doorPanel;
  for (const [v0, v1] of [[0.78, 0.86], [0.9, 0.97]]) {
    quad(g, [
      facePoint(1, cx, cyBase, ha, hb, h, 0.46, v0), facePoint(1, cx, cyBase, ha, hb, h, 0.54, v0),
      facePoint(1, cx, cyBase, ha, hb, h, 0.54, v1), facePoint(1, cx, cyBase, ha, hb, h, 0.46, v1),
    ]);
    g.fill();
  }
  g.fillStyle = BAKE.doorHandle;
  const hd = facePoint(1, cx, cyBase, ha, hb, h, 0.565, 0.85);
  g.fillRect(hd[0], hd[1], 1.1, 1.1);
  // ombra morbida sotto la pensilina
  g.fillStyle = BAKE.contactShadow;
  quad(g, [
    [a[0] + 1, a[1] + d + 1.4], [b[0] + 1, b[1] + d + 1.4],
    [b[0] + 1, b[1] + d + 0.4], [a[0] + 1, a[1] + d + 0.4],
  ]);
  g.fill();
}

/** Insegna luminosa su paline. */

function signBoard(g: G, x: number, y: number, w: number, h: number, col: RGB) {
  // ombra sotto il cartellone e bordo luminoso in alto
  g.fillStyle = DETAILS.signShadow;
  g.fillRect(x - w * 0.58, y + h, w * 1.16, 2.2);
  g.fillStyle = '#3a3f46';
  g.fillRect(x - w * 0.42, y, 2, h * 0.5);
  g.fillRect(x + w * 0.42 - 2, y, 2, h * 0.5);
  g.fillStyle = '#2c3138';
  g.fillRect(x - w * 0.56, y - 2, w * 1.12, h + 2);
  g.fillStyle = css(col);
  g.fillRect(x - w * 0.5, y, w, h);
  g.fillStyle = DETAILS.signGlow;
  g.fillRect(x - w * 0.52, y - 1.4, w * 1.04, 1.4);
  for (let k = 0; k < 3; k++) g.fillRect(x - w * 0.36 + k * w * 0.27, y + h * 0.32, w * 0.16, h * 0.36);
  // alone caldo del cartellone
  g.fillStyle = BAKE.signHalo;
  g.fillRect(x - w * 0.56, y - 1.8, w * 1.12, h + 4.4);
}

/** Portico d'ingresso: tettoia spiovente, pali, ringhiera e gradini sulla facciata in ombra. */
function porch(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, wall: RGB, roof: RGB) {
  const P = (t: number, v: number, out = 0): P => {
    const p = facePoint(1, cx, cyBase, ha, hb, h, t, v);
    return [p[0] + out * 1.6, p[1] + out * 2.8];
  };
  // tettoia spiovente
  g.fillStyle = css(shade(roof, 0.92));
  quad(g, [P(0.28, 0.56, 0), P(0.72, 0.56, 0), P(0.72, 0.62, 1), P(0.28, 0.62, 1)]);
  g.fill();
  g.strokeStyle = 'rgba(24, 18, 14, 0.4)';
  g.lineWidth = 0.9;
  linef(g, P(0.28, 0.62, 1), P(0.72, 0.62, 1));
  // pali, ringhiera e gradini
  g.strokeStyle = css(shade(wall, 0.72));
  g.lineWidth = 1.5;
  linef(g, P(0.3, 0.62, 1), P(0.3, 1, 1));
  linef(g, P(0.7, 0.62, 1), P(0.7, 1, 1));
  g.lineWidth = 1;
  linef(g, P(0.3, 0.78, 1), P(0.7, 0.78, 1));
  g.fillStyle = FACADE.porchStep;
  quad(g, [P(0.36, 0.98, 0), P(0.64, 0.98, 0), P(0.64, 1.05, 0.5), P(0.36, 1.05, 0.5)]);
  g.fill();
}

/** Staccionata lungo i due lati in primo piano del lotto. */
function picketFence(g: G, ha: number, hb: number, inset = 0.86) {
  const x0 = ha * inset, x2 = -ha * inset, ym = hb * inset;
  g.strokeStyle = css(FACADE.fence);
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(x2, 0);
  g.lineTo(0, ym);
  g.lineTo(x0, 0);
  g.stroke();
  g.strokeStyle = css(FACADE.fenceShade);
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(x2, -2.4);
  g.lineTo(0, ym - 2.4);
  g.lineTo(x0, -2.4);
  g.stroke();
  g.fillStyle = css(FACADE.fenceShade);
  for (let k = 0; k <= 8; k++) {
    const rightSide = k <= 4;
    const f = (k % 4) / 4;
    const px = rightSide ? x0 + (0 - x0) * f : 0 + (x2 - 0) * f;
    const py = rightSide ? ym * f : ym * (1 - f);
    g.fillRect(px - 0.6, py - 3.2, 1.2, 3.4);
  }
}

/** Scala antincendio in ghisa sul lato in ombra: ballatoi, ringhiere e rampe a zigzag. */
function fireEscape(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, floors: number) {
  const t0 = 0.58, t1 = 0.84;
  const fOf = (f: number) => (f + 0.6) / (floors + 1.4);
  g.strokeStyle = FACADE.iron;
  g.lineWidth = 1.1;
  for (let f = 1; f <= floors; f++) {
    const v = fOf(f);
    const a = facePoint(1, cx, cyBase, ha, hb, h, t0, v);
    const b = facePoint(1, cx, cyBase, ha, hb, h, t1, v);
    g.beginPath();
    g.moveTo(a[0] + 2.4, a[1] + 2);
    g.lineTo(b[0] + 2.4, b[1] + 2);
    g.moveTo(a[0] + 2.4, a[1] - 2.8);
    g.lineTo(b[0] + 2.4, b[1] - 2.8);
    g.stroke();
    for (const t of [t0 + 0.03, t1 - 0.03]) {
      const p = facePoint(1, cx, cyBase, ha, hb, h, t, v);
      g.beginPath();
      g.moveTo(p[0] + 2.4, p[1] + 2);
      g.lineTo(p[0] + 2.4, p[1] - 2.8);
      g.stroke();
    }
    if (f > 1) {
      const c = facePoint(1, cx, cyBase, ha, hb, h, t0 + 0.04, v);
      const d = facePoint(1, cx, cyBase, ha, hb, h, t1 - 0.04, fOf(f - 1));
      g.beginPath();
      g.moveTo(c[0] + 2.4, c[1] - 2.4);
      g.lineTo(d[0] + 2.4, d[1] + 1.4);
      g.stroke();
    }
  }
}

/** Tenda a righe del negozio sulla facciata in ombra. */
function stripedAwning(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, col1: RGB, col2: RGB) {
  const stripes = 6;
  const a0 = 0.06, a1 = 0.94, v0 = 0.6, d = 2.6;
  for (let k = 0; k < stripes; k++) {
    const t0 = a0 + (a1 - a0) * (k / stripes);
    const t1 = a0 + (a1 - a0) * ((k + 1) / stripes);
    const p0 = facePoint(1, cx, cyBase, ha, hb, h, t0, v0);
    const p1 = facePoint(1, cx, cyBase, ha, hb, h, t1, v0);
    g.fillStyle = css(k % 2 === 0 ? col1 : col2);
    quad(g, [[p0[0] + d, p0[1] + 1.5], [p1[0] + d, p1[1] + 1.5], [p1[0], p1[1]], [p0[0], p0[1]]]);
    g.fill();
  }
  g.strokeStyle = 'rgba(24, 18, 14, 0.35)';
  g.lineWidth = 0.8;
  const e0 = facePoint(1, cx, cyBase, ha, hb, h, a0, v0);
  const e1 = facePoint(1, cx, cyBase, ha, hb, h, a1, v0);
  linef(g, [e0[0] + d, e0[1] + 1.5], [e1[0] + d, e1[1] + 1.5]);
}

/** Insegna al neon: riquadro scuro, lettere accese e bordo luminoso (anche a colonna). */
function neonSign(g: G, x: number, y: number, w: number, h: number, col: RGB, vertical = false) {
  g.fillStyle = FACADE.neonFrame;
  g.fillRect(x - w / 2 - 1.4, y - h - 1.4, w + 2.8, h + 2.8);
  g.fillStyle = css(col);
  if (vertical) {
    const n = Math.max(2, Math.round(h / Math.max(2.4, w * 0.8)));
    for (let k = 0; k < n; k++) g.fillRect(x - w * 0.3, y - h + (k + 0.2) * (h / n), w * 0.6, (h / n) * 0.6);
  } else {
    g.fillRect(x - w * 0.36, y - h * 0.66, w * 0.72, h * 0.32);
  }
  g.fillStyle = DETAILS.signGlow;
  g.fillRect(x - w / 2 - 1.8, y - h - 1.8, w + 3.6, 1.2);
  // alone caldo attorno alle lettere accese
  g.fillStyle = BAKE.signHalo;
  g.fillRect(x - w / 2 - 1.2, y - h - 1.2, w + 2.4, h + 2.4);
}

/** Serbatoio d'acqua in legno su gambe d'acciaio (tetti di palazzi e capannoni). */
function waterTower(g: G, x: number, y: number, r: number, h: number) {
  g.fillStyle = 'rgba(8, 18, 32, 0.18)';
  g.beginPath(); g.ellipse(x + 2, y + 1, r * 1.1, r * 0.5, 0, 0, Math.PI * 2); g.fill();
  // gambe e tiranti
  g.strokeStyle = '#5a6068';
  g.lineWidth = 1.2;
  for (const dx of [-r * 0.62, r * 0.62]) {
    g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx * 0.82, y - h * 0.42); g.stroke();
  }
  g.beginPath();
  g.moveTo(x - r * 0.62, y); g.lineTo(x + r * 0.5, y - h * 0.42);
  g.moveTo(x + r * 0.62, y); g.lineTo(x - r * 0.5, y - h * 0.42);
  g.stroke();
  // serbatoio con cerchi e tetto conico
  cylinder(g, x, y - h * 0.42, r, h * 0.58, FACADE.tankWood, { cap: shade(FACADE.tankWood, 0.8) });
  g.strokeStyle = 'rgba(40, 30, 24, 0.6)';
  g.lineWidth = 1;
  for (const k of [0.3, 0.62]) {
    g.beginPath(); g.ellipse(x, y - h * 0.42 - h * 0.58 * k, r, r * 0.36, 0, Math.PI, 0, true); g.stroke();
  }
  g.fillStyle = css(FACADE.tankRoof);
  g.beginPath();
  g.moveTo(x - r, y - h);
  g.lineTo(x, y - h * 1.3);
  g.lineTo(x + r, y - h);
  g.closePath();
  g.fill();
}

/** Aiuola fiorita: terra, foglie e fiori colorati (giardini, piazze e cortili). */
function flowerBed(g: G, x: number, y: number, ha: number, hb: number, seed: number) {
  fillDiamond(g, x, y, ha, hb, css(BAKE.flowerSoil));
  fillDiamond(g, x, y - hb * 0.1, ha * 0.78, hb * 0.72, css(BAKE.flowerLeaf, 0.9));
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + seed * 0.7;
    const px = x + Math.cos(a) * ha * 0.5;
    const py = y + Math.sin(a) * hb * 0.44;
    g.fillStyle = BAKE.flowerBlooms[(k + Math.floor(seed)) % BAKE.flowerBlooms.length];
    g.beginPath();
    g.arc(px, py, Math.max(0.9, ha * 0.2), 0, Math.PI * 2);
    g.fill();
  }
}

/** Automobile ferma dipinta nel lotto (non è un attore delle animazioni). */
function parkedCar(g: G, x: number, y: number, angle: number, colorIdx: number, size = 1) {
  const len = 6.4 * size;
  const wid = 3.1 * size;
  const c = Math.cos(angle);
  const sn = Math.sin(angle);
  const pt = (lx: number, ly: number): P => [x + lx * c - ly * sn, y + lx * sn + ly * c];
  const poly = (pts: P[]) => { quad(g, pts); g.fill(); };
  const box = (x0: number, y0: number, w: number, h: number) =>
    poly([pt(x0, y0), pt(x0 + w, y0), pt(x0 + w, y0 + h), pt(x0, y0 + h)]);
  const oct = (x0: number, y0: number, w: number, h: number, r: number) =>
    poly([pt(x0 + r, y0), pt(x0 + w - r, y0), pt(x0 + w, y0 + r), pt(x0 + w, y0 + h - r),
      pt(x0 + w - r, y0 + h), pt(x0 + r, y0 + h), pt(x0, y0 + h - r), pt(x0, y0 + r)]);
  // ombra a terra
  g.fillStyle = BAKE.carShadow;
  g.beginPath();
  g.ellipse(x - 0.6 * size, y + 1.2 * size, len * 0.62, wid * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  // carrozzeria, tetto chiaro, vetri e ruote
  g.fillStyle = BAKE.carBody[((colorIdx % BAKE.carBody.length) + BAKE.carBody.length) % BAKE.carBody.length];
  oct(-len / 2, -wid / 2, len, wid, 1.1 * size);
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  box(-len * 0.4, -wid * 0.32, len * 0.8, wid * 0.24);
  g.fillStyle = BAKE.carGlass;
  box(-len * 0.14, -wid * 0.36, len * 0.34, wid * 0.72);
  g.fillStyle = BAKE.carTyre;
  for (const wx of [-len * 0.3, len * 0.26]) {
    box(wx, -wid * 0.62, len * 0.15, wid * 0.22);
    box(wx, wid * 0.4, len * 0.15, wid * 0.22);
  }
}

/** Unità esterna di climatizzazione sul tetto: scatola, ventola e ombra. */
function hvacUnit(g: G, x: number, y: number, w: number) {
  const h = Math.max(2.6, w * 0.42);
  g.fillStyle = 'rgba(8, 18, 32, 0.22)';
  g.beginPath();
  g.ellipse(x + 1.4, y + 1.2, w * 0.62, h * 0.5, 0, 0, Math.PI * 2);
  g.fill();
  const top = drawBox(g, x, y, w * 0.55, w * 0.32, h, BAKE.hvacBody, { top: shade(BAKE.hvacBody, 1.12) });
  g.fillStyle = BAKE.hvacShade;
  g.beginPath();
  g.ellipse(x, top + 0.4, w * 0.28, w * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = BAKE.hvacLight;
  g.beginPath();
  g.ellipse(x - w * 0.06, top, w * 0.16, w * 0.09, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = BAKE.hvacShade;
  g.lineWidth = 0.5;
  linef(g, [x - w * 0.2, top + 0.4], [x + w * 0.2, top + 0.4]);
}

/** Valvola della conduttura: volantino rosso, stelo e razze. */
function roofValve(g: G, x: number, y: number, r: number) {
  g.strokeStyle = FACADE.pipeShade;
  g.lineWidth = Math.max(0.9, r * 0.5);
  linef(g, [x, y], [x, y - r * 2.2]);
  g.strokeStyle = css(BAKE.valveWheel);
  g.lineWidth = Math.max(0.9, r * 0.55);
  g.beginPath();
  g.arc(x, y - r * 2.4, r, 0, Math.PI * 2);
  g.stroke();
  linef(g, [x - r, y - r * 2.4], [x + r, y - r * 2.4]);
  linef(g, [x, y - r * 3.4], [x, y - r * 1.4]);
}

/** Vetrina del negozio sul lato in ombra: cornice, vetro, oggetti e luce calda. */
function shopFront(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, col: RGB, seed: number) {
  const a0 = 0.1, a1 = 0.9, v0 = 0.58, v1 = 0.9;
  const fp = (t: number, v: number) => facePoint(1, cx, cyBase, ha, hb, h, t, v);
  g.fillStyle = 'rgba(26, 32, 40, 0.85)';
  quad(g, [fp(a0 - 0.03, v0 - 0.04), fp(a1 + 0.03, v0 - 0.04), fp(a1 + 0.03, v1 + 0.03), fp(a0 - 0.03, v1 + 0.03)]);
  g.fill();
  g.fillStyle = 'rgba(206, 232, 246, 0.82)';
  quad(g, [fp(a0, v0), fp(a1, v0), fp(a1, v1), fp(a0, v1)]);
  g.fill();
  for (let k = 0; k < 4; k++) {
    const t = a0 + (a1 - a0) * (0.16 + k * 0.22);
    g.fillStyle = k % 2 === 0 ? css(col) : BAKE.flowerBlooms[(k + Math.floor(seed)) % BAKE.flowerBlooms.length];
    quad(g, [fp(t - 0.04, v1 - 0.18), fp(t + 0.04, v1 - 0.18), fp(t + 0.04, v1 - 0.04), fp(t - 0.04, v1 - 0.04)]);
    g.fill();
  }
  g.fillStyle = DETAILS.signGlow;
  quad(g, [fp(a0, v0 - 0.05), fp(a1, v0 - 0.05), fp(a1, v0 - 0.01), fp(a0, v0 - 0.01)]);
  g.fill();
}

/** Tetto a denti di sega: vetrate inclinate e falde scure alternate. */
function sawtoothRoof(g: G, cx: number, cyTop: number, ha: number, hb: number, teeth: number, col: RGB) {
  for (let k = 0; k < teeth; k++) {
    const f0 = k / teeth, f1 = (k + 1) / teeth;
    const a: P = [cx - ha + 2 * ha * f0, cyTop - hb + 2 * hb * f0];
    const b: P = [cx - ha + 2 * ha * f1, cyTop - hb + 2 * hb * f1];
    const lift = 7;
    g.fillStyle = 'rgba(150, 196, 224, 0.72)';
    quad(g, [a, b, [b[0], b[1] - lift], [a[0], a[1] - lift]]);
    g.fill();
    g.fillStyle = css(shade(col, k % 2 === 0 ? 0.9 : 0.78));
    quad(g, [a, [a[0], a[1] - lift], [b[0], b[1] - lift], b]);
    g.fill();
  }
}

/** Siepe lungo un percorso. */
function hedge(g: G, pts: P[], col: RGB = [58, 116, 64], thick = 3) {
  g.strokeStyle = css(col);
  g.lineWidth = thick;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke();
}

/** Container colorati impilati (depositi e porti secchi). */
function containers(g: G, x: number, y: number, ha: number, hb: number, seed: number, rows = 2, cols = 3) {
  const cols5: RGB[] = [[200, 92, 60], [58, 118, 174], [72, 148, 96], [224, 176, 72], [190, 190, 184], [140, 92, 140]];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (hash2i(c + seed * 3, r + seed, 151) > 0.74) continue;
    const col = cols5[(c * 2 + r + seed) % cols5.length];
    const bx = x + ((cols <= 1 ? 0 : c / (cols - 1) - 0.5)) * ha * 1.4;
    const by = y + ((rows <= 1 ? 0 : r / (rows - 1) - 0.5)) * hb * 1.4;
    drawBox(g, bx, by, ha * 0.2, hb * 0.2, 5.5, col, { top: shade(col, 1.14) });
  }
}

/** Porta d'ingresso sulla facciata in ombra. */
function door(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, roof: RGB, t = 0.45) {
  g.fillStyle = css(shade(roof, 0.66));
  quad(g, [
    facePoint(1, cx, cyBase, ha, hb, h, t, 0.68), facePoint(1, cx, cyBase, ha, hb, h, t + 0.12, 0.68),
    facePoint(1, cx, cyBase, ha, hb, h, t + 0.12, 1), facePoint(1, cx, cyBase, ha, hb, h, t, 1),
  ]);
  g.fill();
}

/** Balconi su file di finestre (faccia chiara o vetro). */
function balconies(
  g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, vRows: number[],
  col = 'rgba(248, 244, 236, 0.95)',
) {
  for (const side of [0, 1] as const) {
    for (const vr of vRows) {
      const a = facePoint(side, cx, cyBase, ha, hb, h, 0.1, vr);
      const b = facePoint(side, cx, cyBase, ha, hb, h, 0.46, vr);
      const d: P = side === 0 ? [-2.6, 1.6] : [2.6, 1.6];
      g.fillStyle = col;
      quad(g, [a, b, [b[0] + d[0], b[1] + d[1]], [a[0] + d[0], a[1] + d[1]]]);
      g.fill();
      g.strokeStyle = 'rgba(80, 96, 110, 0.55)';
      g.lineWidth = 0.7;
      linef(g, [a[0] + d[0], a[1] + d[1] - 3], [b[0] + d[0], b[1] + d[1] - 3]);
      // ringhiera con montanti in ombra e corrimano illuminato
      g.strokeStyle = BAKE.railColor;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(a[0] + d[0], a[1] + d[1] - 3);
      g.lineTo(b[0] + d[0], b[1] + d[1] - 3);
      for (const k of [1, 2]) {
        const t = k / 3;
        const px = a[0] + (b[0] - a[0]) * t + d[0];
        const py = a[1] + (b[1] - a[1]) * t + d[1] - 3;
        g.moveTo(px, py);
        g.lineTo(px, py - 2.4);
      }
      g.stroke();
      g.strokeStyle = BAKE.railLight;
      g.lineWidth = 0.5;
      linef(g, [a[0] + d[0], a[1] + d[1] - 5.4], [b[0] + d[0], b[1] + d[1] - 5.4]);
      // piante e fiori su alcuni balconi
      if (hash2i(Math.round(cx + a[0] * 3 + b[0] * 5), Math.round(cyBase + a[1] * 7 + vr * 31 + side * 13), 623) < BAKE.plantChance) {
        const mx = (a[0] + b[0]) / 2 + d[0];
        const my = (a[1] + b[1]) / 2 + d[1];
        g.fillStyle = css(BAKE.balconyPlant);
        g.beginPath();
        g.ellipse(mx, my - 1.8, 2.2, 1.3, 0, 0, Math.PI * 2);
        g.fill();
        if (hash2i(Math.round(mx * 3), Math.round(my * 5), 627) < 0.5) {
          g.fillStyle = BAKE.balconyBloom;
          g.beginPath();
          g.arc(mx - 0.6, my - 2.4, 0.9, 0, Math.PI * 2);
          g.arc(mx + 1, my - 2.1, 0.8, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }
}

/** Pluviale in ghisa sul cantonale visibile: tubo con luce, fascette e curva in basso. */
function downspout(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, side: 0 | 1 = 1) {
  if (h < 9) return;
  const t = side === 0 ? 0.08 : 0.92;
  const a = facePoint(side, cx, cyBase, ha, hb, h, t, 0.04);
  const b = facePoint(side, cx, cyBase, ha, hb, h, t, 0.96);
  g.strokeStyle = FACADE.pipeShade;
  g.lineWidth = Math.max(1, Math.min(2.2, ha * 0.05));
  linef(g, a, b);
  g.strokeStyle = FACADE.pipeLight;
  g.lineWidth = Math.max(0.5, Math.min(1, ha * 0.022));
  linef(g, [a[0] - 0.6, a[1]], [b[0] - 0.6, b[1]]);
  g.strokeStyle = FACADE.pipeBracket;
  g.lineWidth = 1;
  for (const v of [0.24, 0.68]) {
    const p = facePoint(side, cx, cyBase, ha, hb, h, t, v);
    linef(g, [p[0] - 1.5, p[1] - 0.4], [p[0] + 1.5, p[1] + 0.5]);
  }
  const e = facePoint(side, cx, cyBase, ha, hb, h, t + (side === 0 ? 0.07 : -0.07), 0.98);
  linef(g, b, e);
}

/** Capanno degli attrezzi del cortile: porta scura, tetto a due falde e ombra. */
function yardShed(g: G, x: number, y: number, seed: number) {
  const ha = HA * 0.46, hb = HB * 0.46, h = 9;
  g.fillStyle = 'rgba(8, 18, 32, 0.22)';
  diamond(g, x + 2, y + 1.6, ha * 1.08, hb * 1.08);
  g.fill();
  const top = drawBox(g, x, y, ha, hb, h, FACADE.shedWall, { top: shade(FACADE.shedWall, 0.9) });
  g.fillStyle = css(FACADE.shedShade);
  quad(g, [
    facePoint(1, x, y, ha, hb, h, 0.34, 0.3), facePoint(1, x, y, ha, hb, h, 0.66, 0.3),
    facePoint(1, x, y, ha, hb, h, 0.66, 1), facePoint(1, x, y, ha, hb, h, 0.34, 1),
  ]);
  g.fill();
  gableRoof(g, x, top, ha * 1.06, hb * 1.06, 5.5, FACADE.shedRoof, seed % 2 === 0);
}

/** Stendino del cortile: due pali, la corda e i panni colorati appesi. */
function clothesline(g: G, x: number, y: number, seed: number) {
  const wgt = HA * 0.52, hgt = 12;
  const ax = x - wgt, bx = x + wgt;
  g.strokeStyle = FACADE.clothesPole;
  g.lineWidth = 1.2;
  linef(g, [ax, y], [ax, y - hgt]);
  linef(g, [bx, y], [bx, y - hgt]);
  g.strokeStyle = FACADE.clothesLine;
  g.lineWidth = 0.7;
  linef(g, [ax, y - hgt + 1.2], [bx, y - hgt + 1.2]);
  for (let k = 0; k < 4; k++) {
    const cx = ax + (bx - ax) * (0.18 + k * 0.22);
    const cw = 3.4 + ((seed + k) % 2);
    const ch = 5.5 + ((seed + k * 3) % 3);
    g.fillStyle = FACADE.clothes[(seed + k) % FACADE.clothes.length];
    quad(g, [[cx - cw / 2, y - hgt + 1.4], [cx + cw / 2, y - hgt + 1.4], [cx + cw / 2, y - hgt + 1.4 + ch], [cx - cw / 2, y - hgt + 1.4 + ch]]);
    g.fill();
  }
}

/** Orto del cortile: terra smossa e file di verdure. */
function veggiePatch(g: G, x: number, y: number, seed: number) {
  const ha = HA * 0.56, hb = HB * 0.5;
  fillDiamond(g, x, y, ha, hb, css(FACADE.veggieSoil));
  g.fillStyle = css(FACADE.veggieRow);
  for (let r = -1; r <= 1; r++) {
    const rw = ha * (0.62 - Math.abs(r) * 0.18);
    for (let k = -1; k <= 1; k++) {
      const px = x + k * rw * 0.72 + (r % 2) * 1.4;
      const py = y + r * hb * 0.34;
      g.beginPath();
      g.ellipse(px, py, 2 + ((k + r + seed) % 2), 1.3, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** Tetto piano con accessori (unità aria, lucernario, serbatoio, antenna). */
function roofParts(g: G, top: number, bha: number, bhb: number, seed: number, mast = true) {
  // graniglia chiara e macchie scure del tetto bituminoso
  for (let k = 0; k < 6; k++) {
    const hx = hash2i(k + seed * 7, seed + 3, 601);
    const hy = hash2i(k + 5, seed * 3 + 1, 603);
    g.fillStyle = k % 3 === 0 ? FACADE.tarShade : FACADE.tarLight;
    g.beginPath();
    g.ellipse(
      (hx - 0.5) * bha * 1.3, top + (hy - 0.5) * bhb * 1.2,
      Math.max(1, bha * (0.08 + hx * 0.08)), Math.max(0.6, bhb * (0.07 + hy * 0.07)), 0, 0, Math.PI * 2,
    );
    g.fill();
  }
  // lucernario vetrato e condotto dell'aria
  skylight(g, bha * 0.14, top + bhb * 0.04, Math.max(3, bha * 0.16));
  drawBox(g, bha * 0.08, top - bhb * 0.66, 5.4, 2.6, 4.4, FACADE.vent, { top: shade(FACADE.vent, 1.12) });
  drawBox(g, -bha * 0.28, top - 2.4, 7, 3.4, 6, [184, 180, 174], { top: [150, 150, 148] });
  cylinder(g, bha * 0.36, top - 2.4, 5, 8, [166, 194, 212], { cap: [206, 224, 236] });
  if (mast) {
    g.strokeStyle = '#c9d2da';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-bha * 0.1, top - 2); g.lineTo(-bha * 0.1, top - 18 - (seed % 5)); g.stroke();
    g.fillStyle = '#e34b3f';
    g.beginPath(); g.arc(-bha * 0.1, top - 18 - (seed % 5), 1.6, 0, Math.PI * 2); g.fill();
  }
  // unità di climatizzazione con condotto verso il bordo del tetto
  if (hash2i(Math.round(seed * 13) + 1, Math.round(bha * 3 + bhb * 5), 613) < BAKE.hvacChance) {
    const hx = -bha * 0.06, hy = top + bhb * 0.22;
    const hw = Math.max(4, bha * 0.22);
    hvacUnit(g, hx, hy, hw);
    g.strokeStyle = css(BAKE.ductColor);
    g.lineWidth = Math.max(1.1, bha * 0.045);
    linef(g, [hx + hw * 0.3, hy + 0.6], [bha * 0.52, top - bhb * 0.05]);
    g.strokeStyle = BAKE.ductBand;
    g.lineWidth = 0.6;
    linef(g, [hx + hw * 0.52, hy - 0.2], [hx + hw * 0.52, hy + 1.4]);
  }
  // valvola rossa della conduttura accanto al serbatoio
  if (hash2i(Math.round(seed * 5) + 2, 3, 631) < 0.5) {
    roofValve(g, bha * 0.36, top - 3.2, Math.max(1.3, bha * 0.045));
  }
}

// ============================================================================
//  RESIDENZIALE
// ============================================================================

/** Antenna TV sul tetto: palo, due traversini e punta rossa. */
function antenna(g: G, x: number, yTop: number, h: number) {
  g.strokeStyle = DETAILS.antennaColor;
  g.lineWidth = 1.1;
  linef(g, [x, yTop], [x, yTop - h]);
  for (let k = 0; k < 2; k++) {
    const yy = yTop - h * (0.62 + k * 0.24);
    const w = 4.6 - k * 1.5;
    g.beginPath();
    g.moveTo(x - w, yy);
    g.lineTo(x + w, yy);
    g.stroke();
  }
  g.fillStyle = DETAILS.antennaTip;
  g.beginPath(); g.arc(x, yTop - h, 1.4, 0, Math.PI * 2); g.fill();
}

/** Abbaino sul tetto: piccolo volume con tetto a falde e vetro acceso. */
function dormer(g: G, cx: number, cy: number, ha: number, hb: number, roof: RGB, wall: RGB) {
  const dw = ha * DETAILS.dormerWidth;
  const dh = Math.max(4.2, hb * DETAILS.dormerWidth * 1.1);
  const top = drawBox(g, cx, cy, dw, dw * 0.55, dh, wall, { top: roof });
  gableRoof(g, cx, top, dw * 1.1, dw * 0.62, DETAILS.dormerHeight, roof, true);
  g.fillStyle = DETAILS.dormerPane;
  quad(g, [
    facePoint(1, cx, cy, dw, dw * 0.55, dh, 0.24, 0.3), facePoint(1, cx, cy, dw, dw * 0.55, dh, 0.76, 0.3),
    facePoint(1, cx, cy, dw, dw * 0.55, dh, 0.76, 0.74), facePoint(1, cx, cy, dw, dw * 0.55, dh, 0.24, 0.74),
  ]);
  g.fill();
}

/** Case unifamiliari (livello 1) e ville a due piani (livello 2): 8 stili x 2 fasce di pregio. */
function house(g: G, ha: number, hb: number, level: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const wall = ZONE_WALLS.r[(style + (rich ? 3 : 0)) % 8];
  const roof = ZONE_ROOFS.r[(style + 3 + (rich ? 2 : 0)) % 8];
  const two = level === 2;
  plinth(g, ha, hb, rich ? [128, 184, 104] : [146, 192, 106], 0.96);
  // vialetto dal bordo
  g.fillStyle = 'rgba(216, 204, 178, 0.95)';
  quad(g, [[ha * 0.08, hb * 0.42], [ha * 0.26, hb * 0.56], [ha * 0.5, hb * 0.42], [ha * 0.32, hb * 0.28]]);
  g.fill();
  const baseCol = mixc(wall, DETAILS.foundationColor, DETAILS.foundationMix);
  const shutters = mixc(roof, DETAILS.shutterColor, DETAILS.shutterMix);
  const winOpts = (seed: number) => ({ dark: [88, 112, 132] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.44, seed, padT: 0.16, padV: 0.18, shutters, box: true, curtains: true });
  if (style === 0) {
    // villetta con tetto a due falde
    const bh = two ? 22 : 13;
    const bha = ha * 0.56, bhb = hb * 0.56;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, -ha * 0.1, -hb * 0.08, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, -ha * 0.1, -hb * 0.08, bha, bhb, bh, two ? 3 : 2, two ? 2 : 1, winOpts(v + level * 5));
    door(g, -ha * 0.1, -hb * 0.08, bha, bhb, bh, roof);
    porch(g, -ha * 0.1, -hb * 0.08, bha, bhb, bh, wall, roof);
    downspout(g, -ha * 0.1, -hb * 0.08, bha, bhb, bh);
    gableRoof(g, -ha * 0.1, cyTop, bha * 1.04, bhb * 1.04, two ? 12 : 10, roof, true);
    if (two || rich) antenna(g, -ha * 0.1 + bha * 0.22, cyTop - (two ? 12 : 10), DETAILS.antennaHeight);
    if (rich) dormer(g, -ha * 0.1 + bha * 0.25, cyTop - bhb * 0.25 - 6, bha, bhb, roof, wall);
    drawBox(g, -ha * 0.1 - bha * 0.42, cyTop - 2, 3, 1.6, 6, [150, 92, 72], { top: [90, 80, 74] });
    if (rich) drawBox(g, -ha * 0.1 + bha * 0.3, cyTop - 2.6, 2.6, 1.6, 5, [150, 92, 72], { top: [90, 80, 74] });
  } else if (style === 1) {
    // casa bassa e larga con falda lungo l'asse r
    const bh = two ? 20 : 12;
    const bha = ha * 0.7, bhb = hb * 0.44;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.06, bhb * 1.06);
    const cyTop = drawBox(g, ha * 0.06, -hb * 0.06, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, ha * 0.06, -hb * 0.06, bha, bhb, bh, 4, two ? 2 : 1, winOpts(v + 3));
    door(g, ha * 0.06, -hb * 0.06, bha, bhb, bh, roof);
    downspout(g, ha * 0.06, -hb * 0.06, bha, bhb, bh);
    gableRoof(g, ha * 0.06, cyTop, bha * 1.03, bhb * 1.06, 9, roof, false);
    if (two || rich) antenna(g, ha * 0.06 + bha * 0.3, cyTop - 9, DETAILS.antennaHeight);
    const pTop = drawBox(g, ha * 0.06 + bha * 0.74, hb * 0.16, ha * 0.16, hb * 0.2, 8, mixc(wall, [210, 198, 176], 0.4), { top: roof });
    void pTop;
  } else if (style === 2) {
    // villetta con veranda
    const bh = two ? 22 : 13;
    const bha = ha * 0.5, bhb = hb * 0.5;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, -ha * 0.18, -hb * 0.1, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, -ha * 0.18, -hb * 0.1, bha, bhb, bh, 2, two ? 2 : 1, winOpts(v + 5));
    door(g, -ha * 0.18, -hb * 0.1, bha, bhb, bh, roof);
    porch(g, -ha * 0.18, -hb * 0.1, bha, bhb, bh, wall, roof);
    downspout(g, -ha * 0.18, -hb * 0.1, bha, bhb, bh);
    gableRoof(g, -ha * 0.18, cyTop, bha * 1.04, bhb * 1.04, 11, roof, true);
    if (two || rich) antenna(g, -ha * 0.18 + bha * 0.22, cyTop - 11, DETAILS.antennaHeight);
    if (rich) dormer(g, -ha * 0.18 + bha * 0.25, cyTop - bhb * 0.25 - 5.5, bha, bhb, roof, wall);
    const px = ha * 0.26, py = hb * 0.16;
    const pTop = drawBox(g, px, py, ha * 0.22, hb * 0.22, 8, mixc(wall, [214, 204, 184], 0.45), { top: shade(wall, 0.96) });
    windowGrid(g, px, py, ha * 0.22, hb * 0.22, 8, 2, 1, { ...winOpts(v + 9), litChance: 0.52, padT: 0.12, padV: 0.2 });
    gableRoof(g, px, pTop, ha * 0.23, hb * 0.23, 5.5, roof, true);
  } else if (style === 3) {
    // casa con rimessa laterale
    const bh = two ? 22 : 13;
    const bha = ha * 0.54, bhb = hb * 0.54;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, ha * 0.08, -hb * 0.08, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, ha * 0.08, -hb * 0.08, bha, bhb, bh, 3, two ? 2 : 1, winOpts(v + 7));
    door(g, ha * 0.08, -hb * 0.08, bha, bhb, bh, roof);
    downspout(g, ha * 0.08, -hb * 0.08, bha, bhb, bh);
    gableRoof(g, ha * 0.08, cyTop, bha * 1.04, bhb * 1.04, 10, roof, false);
    if (two || rich) antenna(g, ha * 0.08 + bha * 0.26, cyTop - 10, DETAILS.antennaHeight);
    const sx = -ha * 0.46, sy = hb * 0.12;
    const sTop = drawBox(g, sx, sy, ha * 0.26, hb * 0.26, 9, mixc(wall, [190, 180, 166], 0.45), { top: roof });
    void sTop;
    g.fillStyle = 'rgba(70, 78, 88, 0.85)';
    quad(g, [
      facePoint(1, sx, sy, ha * 0.26, hb * 0.26, 9, 0.2, 0.3), facePoint(1, sx, sy, ha * 0.26, hb * 0.26, 9, 0.8, 0.3),
      facePoint(1, sx, sy, ha * 0.26, hb * 0.26, 9, 0.8, 1), facePoint(1, sx, sy, ha * 0.26, hb * 0.26, 9, 0.2, 1),
    ]);
    g.fill();
  } else if (style === 4) {
    // casa a due volumi sfalsati (split-level)
    const bh = two ? 24 : 16;
    const bha = ha * 0.42, bhb = hb * 0.42;
    shadowDiamond(g, bh * 0.3, bh * 0.08, ha * 0.72, hb * 0.72);
    const cyTop = drawBox(g, -ha * 0.26, -hb * 0.1, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, -ha * 0.26, -hb * 0.1, bha, bhb, bh, 2, 2, winOpts(v + 11));
    downspout(g, -ha * 0.26, -hb * 0.1, bha, bhb, bh);
    gableRoof(g, -ha * 0.26, cyTop, bha * 1.04, bhb * 1.04, 9, roof, true);
    if (two || rich) antenna(g, -ha * 0.26 + bha * 0.2, cyTop - 9, DETAILS.antennaHeight);
    const wh = two ? 10 : 9;
    drawBox(g, ha * 0.24, hb * 0.16, ha * 0.32, hb * 0.32, wh, mixc(wall, [200, 190, 172], 0.35), { top: roof });
    windowGrid(g, ha * 0.24, hb * 0.16, ha * 0.32, hb * 0.32, wh, 2, 1, winOpts(v + 13));
  } else if (style === 5) {
    // case a schiera: due unità strette affiancate
    const bh1 = two ? 24 : 15;
    const bha = ha * 0.32, bhb = hb * 0.44;
    shadowDiamond(g, bh1 * 0.3, bh1 * 0.08, ha * 0.66, hb * 0.76);
    for (let k = 0; k < 2; k++) {
      const cx = -ha * 0.26 + k * ha * 0.44;
      const cy = -hb * 0.02 - k * hb * 0.08;
      const bh = bh1 - k * (two ? 3 : 1);
      const w2 = mixc(wall, k === 0 ? [255, 250, 240] : [150, 140, 126], 0.22);
      const cyTop = drawBox(g, cx, cy, bha, bhb, bh, w2, { top: shade(w2, 0.98), foundation: baseCol });
      windowGrid(g, cx, cy, bha, bhb, bh, 1, two ? 2 : 1, { ...winOpts(v + k * 3), litChance: 0.52, padT: 0.24 });
      if (k === 0) downspout(g, cx, cy, bha, bhb, bh);
      gableRoof(g, cx, cyTop, bha * 1.04, bhb * 1.04, 10, roof, false);
      if ((two || rich) && k === 0) antenna(g, cx, cyTop - 10, DETAILS.antennaHeight);
      drawBox(g, cx - bha * 0.3, cyTop - 2, 2.6, 1.4, 5, [150, 92, 72], { top: [90, 80, 74] });
    }
  } else if (style === 6) {
    // casa con abbaino e tetto a padiglione
    const bh = two ? 22 : 14;
    const bha = ha * 0.58, bhb = hb * 0.58;
    const cx = -ha * 0.04, cy = -hb * 0.08;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, cx, cy, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    windowGrid(g, cx, cy, bha, bhb, bh, 3, two ? 2 : 1, winOpts(v + 15));
    door(g, cx, cy, bha, bhb, bh, roof);
    porch(g, cx, cy, bha, bhb, bh, wall, roof);
    downspout(g, cx, cy, bha, bhb, bh);
    pyramidRoof(g, cx, cyTop, bha * 1.06, bhb * 1.06, 11, roof);
    if (two || rich) antenna(g, cx + bha * 0.24, cyTop - 5, DETAILS.antennaHeight);
    if (rich) dormer(g, cx + bha * 0.22, cyTop - bhb * 0.3 - 4.5, bha, bhb, roof, wall);
    drawBox(g, cx + bha * 0.24, cyTop - 4, 4.4, 3, 5, shade(wall, 1.04), { top: roof });
  } else {
    // bungalow con tetto ampio
    const bh = two ? 18 : 11;
    const bha = ha * 0.6, bhb = hb * 0.6;
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, 0, -hb * 0.06, bha, bhb, bh, wall, { top: shade(wall, 0.98), foundation: baseCol });
    porch(g, 0, -hb * 0.06, bha, bhb, bh, wall, roof);
    windowGrid(g, 0, -hb * 0.06, bha, bhb, bh, 3, 1, { ...winOpts(v + 17), padT: 0.12, padV: 0.22 });
    downspout(g, 0, -hb * 0.06, bha, bhb, bh);
    gableRoof(g, 0, cyTop, bha * 1.12, bhb * 1.12, 12, roof, true);
    if (two || rich) antenna(g, bha * 0.24, cyTop - 12, DETAILS.antennaHeight);
    cylinder(g, bha * 0.4, cyTop - 3, 2.4, 8, [150, 92, 72], { cap: [90, 80, 74] });
  }
  // giardino: aiuola fiorita e automobile ferma sul vialetto
  if (rich) {
    flowerBed(g, -ha * 0.32, hb * 0.36, ha * 0.15, hb * 0.09, v + 3);
    parkedCar(g, ha * 0.3, hb * 0.42, 0, v + style, 0.7);
  } else if ((style + level + v) % 2 === 0) {
    flowerBed(g, -ha * 0.32, hb * 0.34, ha * 0.14, hb * 0.085, v + 5);
    if (level === 2) parkedCar(g, ha * 0.3, hb * 0.42, 0, v + style, 0.68);
  }
  // staccionata lungo i lati in primo piano e cassetta della posta sul vialetto
  picketFence(g, ha, hb, rich ? 0.9 : 0.86);
  drawBox(g, ha * 0.32, hb * 0.46, 1.8, 1.4, 3.4, [186, 74, 62], { top: [140, 58, 50] });
  // giardino: nelle case di pregio piscina, siepe e più alberi
  if (rich) {
    pool(g, ha * 0.52, hb * 0.36, ha * 0.13, hb * 0.09);
    hedge(g, [[-ha * 0.84, hb * 0.3], [-ha * 0.56, hb * 0.52]], [56, 112, 62], 2.6);
    tree(g, -ha * 0.62, hb * 0.2, 7.5, v);
    tree(g, ha * 0.66, hb * 0.02, 6.2, v + 1);
  } else {
    tree(g, ha * 0.52, hb * 0.04, level === 1 ? 7.5 + (style % 2) : 8.5, v);
    if (level === 2) tree(g, -ha * 0.62, hb * 0.2, 6.5 + (style % 2), v + 1);
  }
}

/** Palazzine (livello 3): 8 stili x 2 fasce di pregio. */
function apartment(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.r[style];
  const roofList: RGB[] = [[150, 126, 108], [132, 132, 138], [164, 136, 112], [176, 92, 66], [108, 120, 132], [140, 96, 82], [120, 134, 120], [158, 130, 100]];
  const roof = roofList[(style + (rich ? 3 : 0)) % 8];
  plinth(g, ha, hb, rich ? [128, 182, 102] : [146, 192, 106], 0.96);
  g.fillStyle = 'rgba(216, 204, 178, 0.9)';
  quad(g, [[-ha * 0.08, hb * 0.55], [ha * 0.04, hb * 0.62], [ha * 0.22, hb * 0.5], [ha * 0.1, hb * 0.44]]);
  g.fill();
  const winOpts = (seed: number, padT = 0.1, padV = 0.14) => ({ dark: [86, 104, 122] as RGB, lit: [255, 234, 170] as RGB, litChance: 0.44, seed, padT, padV, box: rich, curtains: true });
  if (style === 0) {
    // blocco con balconi
    const bha = ha * 0.78, bhb = hb * 0.78, h = 36;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.12, bhb * 1.12);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body);
    drawBox(g, 0, 0, bha * 1.03, bhb * 1.03, 7, shade(body, 0.8), { top: null });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 4, winOpts(v + 3));
    balconies(g, 0, 0, bha, bhb, h, [0.32, 0.56]);
    downspout(g, 0, 0, bha, bhb, h);
    fireEscape(g, 0, 0, bha, bhb, h, 4);
    drawBox(g, 0, cyTop, bha * 0.97, bhb * 0.97, 2.6, shade(body, 1.06), { top: roof });
    roofParts(g, cyTop + 2.6, bha, bhb, v);
  } else if (style === 1) {
    // condominio con corpo scala centrale
    const bha = ha * 0.72, bhb = hb * 0.72, h = 40;
    const cx = ha * 0.08;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.12, bhb * 1.12);
    drawBox(g, cx, 0, bha, bhb, h, body);
    windowGrid(g, cx, 0, bha, bhb, h, 3, 5, winOpts(v + 5));
    balconies(g, cx, 0, bha, bhb, h, [0.24, 0.44, 0.64]);
    downspout(g, cx, 0, bha, bhb, h);
    fireEscape(g, cx, 0, bha, bhb, h, 5);
    drawBox(g, cx - bha * 0.1, -bhb * 0.1, bha * 0.28, bhb * 0.28, 12, mixc(body, [170, 176, 182], 0.5), { top: roof });
    windowGrid(g, cx - bha * 0.1, -bhb * 0.1, bha * 0.28, bhb * 0.28, 12, 1, 2, winOpts(v + 7, 0.24, 0.16));
  } else if (style === 2) {
    // palazzo a padiglione con altana
    const bha = ha * 0.78, bhb = hb * 0.78, h = 36;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.12, bhb * 1.12);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body);
    windowGrid(g, 0, 0, bha, bhb, h, 4, 4, winOpts(v + 9));
    downspout(g, 0, 0, bha, bhb, h);
    pyramidRoof(g, 0, cyTop, bha * 0.94, bhb * 0.94, 10, roof);
    if (rich) roofGarden(g, 0, cyTop - 5, bha * 0.44, bhb * 0.44, v);
  } else if (style === 3) {
    // palazzo ad L: ala alta e ala bassa
    const h1 = 42, h2 = 28;
    shadowDiamond(g, h1 * 0.3, h1 * 0.07, ha * 0.86, hb * 0.86);
    drawBox(g, -ha * 0.14, -hb * 0.14, ha * 0.5, hb * 0.5, h2, shade(body, 0.95));
    windowGrid(g, -ha * 0.14, -hb * 0.14, ha * 0.5, hb * 0.5, h2, 3, 3, winOpts(v + 11, 0.12));
    drawBox(g, -ha * 0.14, -hb * 0.14, ha * 0.52, hb * 0.52, 2.6, shade(body, 1.05), { top: roof });
    const t2 = drawBox(g, ha * 0.22, hb * 0.2, ha * 0.4, hb * 0.4, h1, body, { top: roof });
    windowGrid(g, ha * 0.22, hb * 0.2, ha * 0.4, hb * 0.4, h1, 3, 5, winOpts(v + 13, 0.12, 0.12));
    downspout(g, ha * 0.22, hb * 0.2, ha * 0.4, hb * 0.4, h1);
    cylinder(g, ha * 0.22 + ha * 0.14, t2 - 2, 4.4, 7, [166, 194, 212], { cap: [206, 224, 236] });
  } else if (style === 4) {
    // case a schiera: tre unità con timpani
    shadowDiamond(g, 12, 4, ha * 0.86, hb * 0.86);
    for (let k = 0; k < 3; k++) {
      const cx = -ha * 0.44 + k * ha * 0.4;
      const cy = hb * 0.02 - k * hb * 0.1;
      const w2 = mixc(body, k % 2 === 0 ? [255, 250, 240] : [150, 140, 126], 0.2);
      const hh = 26 + (k === 1 ? 5 : 0);
      const cyTop = drawBox(g, cx, cy, ha * 0.3, hb * 0.36, hh, w2, { top: shade(w2, 0.98) });
      windowGrid(g, cx, cy, ha * 0.3, hb * 0.36, hh, 2, 3, winOpts(v + k * 4, 0.16, 0.14));
      gableRoof(g, cx, cyTop, ha * 0.31, hb * 0.37, 9, roof, false);
    }
    if (rich) tree(g, -ha * 0.62, hb * 0.3, 6, v);
  } else if (style === 5) {
    // palazzo a gradoni
    shadowDiamond(g, 12, 5, ha * 0.86, hb * 0.86);
    const t1 = drawBox(g, 0, 0, ha * 0.78, hb * 0.78, 30, body);
    windowGrid(g, 0, 0, ha * 0.78, hb * 0.78, 30, 4, 3, winOpts(v + 15));
    downspout(g, 0, 0, ha * 0.78, hb * 0.78, 30);
    const t2 = drawBox(g, 0, t1, ha * 0.6, hb * 0.6, 10, shade(body, 1.05));
    windowGrid(g, 0, t1, ha * 0.6, hb * 0.6, 10, 3, 2, winOpts(v + 17, 0.14, 0.16));
    drawBox(g, 0, t2, ha * 0.5, hb * 0.5, 2.4, shade(body, 1.06), { top: roof });
    waterTower(g, ha * 0.34, t2 - 0.5, 5.5, 13);
  } else if (style === 6) {
    // palazzo con portico e tetto verde
    const bha = ha * 0.76, bhb = hb * 0.76, h = 34;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.12, bhb * 1.12);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body);
    windowGrid(g, 0, 0, bha, bhb, h, 4, 4, winOpts(v + 19));
    balconies(g, 0, 0, bha, bhb, h, [0.3, 0.52]);
    downspout(g, 0, 0, bha, bhb, h);
    g.fillStyle = 'rgba(40, 48, 58, 0.55)';
    quad(g, [
      facePoint(1, 0, 0, bha, bhb, h, 0.2, 0.78), facePoint(1, 0, 0, bha, bhb, h, 0.8, 0.78),
      facePoint(1, 0, 0, bha, bhb, h, 0.8, 1), facePoint(1, 0, 0, bha, bhb, h, 0.2, 1),
    ]);
    g.fill();
    roofGarden(g, 0, cyTop - 0.5, bha * 0.9, bhb * 0.9, v);
  } else {
    // palazzo moderno con balconi in vetro
    const bha = ha * 0.74, bhb = hb * 0.74, h = 38;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.12, bhb * 1.12);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { top: roof });
    glassWall(g, 0, 0, bha, bhb, h, [150, 196, 226], [70, 114, 152], 8, 3, v + 21);
    balconies(g, 0, 0, bha, bhb, h, [0.26, 0.5, 0.74], 'rgba(170, 214, 236, 0.75)');
    drawBox(g, 0, cyTop, bha * 0.6, bhb * 0.6, 3, [186, 190, 194], { top: [150, 156, 162] });
    if (rich) solarRoof(g, 0, cyTop + 3.4, bha * 0.3, bhb * 0.3, v);
  }
  flowerBed(g, -ha * 0.34, hb * 0.34, ha * 0.15, hb * 0.09, v + 4);
  if (rich) {
    pool(g, ha * 0.56, hb * 0.36, ha * 0.12, hb * 0.085);
    tree(g, -ha * 0.62, hb * 0.24, 7 + (v % 2), v + 2);
  } else {
    tree(g, -ha * 0.62, hb * 0.24, 7 + (v % 2), v + 2);
  }
}

/** Torri residenziali (livello 4): 8 stili x 2 fasce di pregio. */
function resTower(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.r[style];
  const trims: RGB[] = [[120, 126, 134], [146, 132, 118], [104, 116, 128], [156, 126, 110], [128, 136, 124], [140, 110, 96], [112, 124, 138], [150, 128, 104]];
  const trim = trims[style];
  const gTops: RGB[] = [[142, 190, 222], [130, 206, 198], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[58, 100, 136], [48, 122, 124], [72, 116, 70], [112, 94, 62]];
  const gt = gTops[style % 4], gb = gBots[style % 4];
  const podium = (h: number, w: number) => {
    const top = drawBox(g, 0, 0, ha * w, hb * w, h, mixc(body, [196, 188, 174], 0.35));
    windowGrid(g, 0, 0, ha * w, hb * w, h, 5, 2, { dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.5, seed: v + 9, padT: 0.08, padV: 0.12 });
    return top;
  };
  if (style === 0) {
    // torre a lastra con podio e guglia
    plinth(g, ha, hb, rich ? [124, 180, 102] : [140, 186, 108], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.96, hb * 0.96);
    const podTop = podium(18, 0.84);
    const th = 46 + (rich ? 8 : 0);
    const tha = ha * 0.54, thb = hb * 0.54;
    const tBase = podTop + hb * 0.18;
    const top = drawBox(g, 0, tBase, tha, thb, th, body, { top: shade(body, 1.08) });
    glassWall(g, 0, tBase, tha, thb, th, [150, 196, 226], [70, 114, 152], 11, 3, v + 2);
    drawBox(g, 0, top, tha * 0.72, thb * 0.72, 9, mixc(body, trim, 0.4), { top: trim });
    g.strokeStyle = '#c9d2da'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, top - 9); g.lineTo(0, top - 26); g.stroke();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(0, top - 26, 1.6, 0, Math.PI * 2); g.fill();
  } else if (style === 1) {
    // torre gemella: due corpi collegati
    plinth(g, ha, hb, [140, 186, 108], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.98, hb * 0.98);
    const podTop = podium(16, 0.9);
    for (const [ox, hh] of [[-ha * 0.32, 42], [ha * 0.32, 54 + (rich ? 8 : 0)]] as [number, number][]) {
      const top = drawBox(g, ox, podTop + hb * 0.14, ha * 0.34, hb * 0.34, hh, body, { top: shade(body, 1.06) });
      glassWall(g, ox, podTop + hb * 0.14, ha * 0.34, hb * 0.34, hh, gt, gb, hh > 48 ? 12 : 10, 2, v + Math.round(ox));
      drawBox(g, ox, top, ha * 0.34, hb * 0.34, 2.6, trim, { top: trim });
    }
    // ponte di collegamento
    drawBox(g, 0, podTop + hb * 0.1 - 22, ha * 0.34, hb * 0.18, 5, mixc(body, [200, 210, 220], 0.4), { top: trim });
  } else if (style === 2) {
    // torre a gradoni con giardino pensile
    plinth(g, ha, hb, [136, 184, 106], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.98, hb * 0.98);
    const podTop = podium(16, 0.86);
    const t1 = drawBox(g, 0, podTop + hb * 0.14, ha * 0.62, hb * 0.62, 26, body);
    windowGrid(g, 0, podTop + hb * 0.14, ha * 0.62, hb * 0.62, 26, 5, 4, { dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.48, seed: v + 4, padT: 0.1, padV: 0.12 });
    fillDiamond(g, 0, t1, ha * 0.5, hb * 0.5, 'rgba(96, 152, 88, 0.95)');
    const t2 = drawBox(g, 0, t1, ha * 0.42, hb * 0.42, 22, body, { top: shade(body, 1.08) });
    glassWall(g, 0, t1, ha * 0.42, hb * 0.42, 22, gt, gb, 8, 2, v + 6);
    const t3 = drawBox(g, 0, t2, ha * 0.24, hb * 0.24, 10, mixc(body, trim, 0.4), { top: trim });
    void t3;
    if (rich) roofGarden(g, 0, t2 - 1, ha * 0.4, hb * 0.4, v);
  } else if (style === 3) {
    // torre cilindrica in vetro
    plinth(g, ha, hb, [138, 186, 108], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.92, hb * 0.92);
    const podTop = podium(16, 0.84);
    const rx = ha * 0.46;
    cylinder(g, 0, podTop + hb * 0.1, rx, 58 + (rich ? 10 : 0), body, { cap: shade(body, 1.12) });
    // fasce vetrate
    for (let k = 0; k < 6; k++) {
      const y = podTop + hb * 0.1 - 8 - k * 9;
      g.strokeStyle = 'rgba(120, 170, 210, 0.75)';
      g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(0, y, rx * 0.94, rx * 0.42, 0, Math.PI * 0.08, Math.PI * 0.92); g.stroke();
      if (hash2i(k + v, 3, 21) > 0.72) {
        g.fillStyle = 'rgba(255, 236, 170, 0.6)';
        g.beginPath(); g.ellipse(rx * 0.2, y, rx * 0.16, rx * 0.09, 0, 0, Math.PI * 2); g.fill();
      }
    }
    cylinder(g, 0, podTop + hb * 0.1 - 58 - (rich ? 10 : 0), rx * 0.5, 6, trim, { cap: trim });
    g.strokeStyle = '#c9d2da'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, podTop + hb * 0.1 - 64 - (rich ? 10 : 0)); g.lineTo(0, podTop + hb * 0.1 - 82 - (rich ? 10 : 0)); g.stroke();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(0, podTop + hb * 0.1 - 82 - (rich ? 10 : 0), 1.6, 0, Math.PI * 2); g.fill();
  } else if (style === 4) {
    // torre con spigoli smussati e guglia
    plinth(g, ha, hb, [138, 186, 108], 0.96);
    shadowDiamond(g, 13, 6, ha * 0.94, hb * 0.94);
    const podTop = podium(14, 0.82);
    const th = 44 + (rich ? 10 : 0);
    const tha = ha * 0.5, thb = hb * 0.5;
    const tBase = podTop + hb * 0.16;
    const top = drawBox(g, 0, tBase, tha, thb, th, body, { top: shade(body, 1.08) });
    glassWall(g, 0, tBase, tha, thb, th, gt, gb, 9, 3, v + 8);
    // spigoli chiari
    for (const side of [0, 1] as const) {
      g.strokeStyle = side === 0 ? 'rgba(255, 255, 255, 0.4)' : 'rgba(20, 30, 40, 0.35)';
      g.lineWidth = 1.3;
      linef(g, facePoint(side, 0, tBase, tha, thb, th, 0, 0), facePoint(side, 0, tBase, tha, thb, th, 0, 1));
    }
    g.fillStyle = 'rgba(196, 208, 220, 0.92)';
    g.beginPath();
    g.moveTo(-tha * 0.2, top); g.lineTo(0, top - 18); g.lineTo(tha * 0.2, top); g.closePath(); g.fill();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(0, top - 18, 1.5, 0, Math.PI * 2); g.fill();
  } else if (style === 5) {
    // torre sottile con antenna e corona sfalsata
    plinth(g, ha, hb, [140, 186, 108], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.94, hb * 0.94);
    const podTop = podium(18, 0.86);
    const th = 60 + (rich ? 8 : 0);
    const tha = ha * 0.42, thb = hb * 0.42;
    const tBase = podTop + hb * 0.12;
    const t1 = drawBox(g, 0, tBase, tha, thb, th * 0.62, body, { top: shade(body, 1.06) });
    glassWall(g, 0, tBase, tha, thb, th * 0.62, gt, gb, 10, 2, v + 10);
    const t2 = drawBox(g, 0, t1, tha * 0.78, thb * 0.78, th * 0.38, mixc(body, trim, 0.3), { top: trim });
    glassWall(g, 0, t1, tha * 0.78, thb * 0.78, th * 0.38, gt, gb, 6, 2, v + 12);
    g.strokeStyle = '#c9d2da'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(0, t2); g.lineTo(0, t2 - 22); g.stroke();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(0, t2 - 22, 1.7, 0, Math.PI * 2); g.fill();
  } else if (style === 6) {
    // torre a H: due ali e corpo centrale
    plinth(g, ha, hb, [136, 184, 106], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.98, hb * 0.98);
    const podTop = podium(16, 0.9);
    const hh = 40 + (rich ? 8 : 0);
    for (const ox of [-ha * 0.3, ha * 0.3]) {
      const top = drawBox(g, ox, podTop + hb * 0.14, ha * 0.3, hb * 0.56, hh, body, { top: shade(body, 1.06) });
      glassWall(g, ox, podTop + hb * 0.14, ha * 0.3, hb * 0.56, hh, gt, gb, 10, 2, v + Math.round(ox));
      drawBox(g, ox, top, ha * 0.3, hb * 0.56, 2.4, trim, { top: trim });
    }
    drawBox(g, 0, podTop + hb * 0.14, ha * 0.32, hb * 0.3, hh * 0.72, mixc(body, trim, 0.25), { top: trim });
    // giardino pensile tra le ali
    roofGarden(g, 0, podTop + hb * 0.05, ha * 0.3, hb * 0.26, v);
  } else {
    // torre art déco con cuspide a gradoni
    plinth(g, ha, hb, [140, 186, 108], 0.96);
    shadowDiamond(g, 13, 7, ha * 0.96, hb * 0.96);
    const podTop = podium(18, 0.86);
    const th = 44 + (rich ? 8 : 0);
    const tha = ha * 0.52, thb = hb * 0.52;
    const tBase = podTop + hb * 0.16;
    const t1 = drawBox(g, 0, tBase, tha, thb, th * 0.66, body, { top: shade(body, 1.06) });
    windowGrid(g, 0, tBase, tha, thb, th * 0.66, 4, 6, { dark: [86, 106, 124], lit: [255, 236, 170], litChance: 0.5, seed: v + 14, padT: 0.12, padV: 0.1 });
    const t2 = drawBox(g, 0, t1, tha * 0.72, thb * 0.72, th * 0.22, body, { top: trim });
    windowGrid(g, 0, t1, tha * 0.72, thb * 0.72, th * 0.22, 3, 2, { dark: [86, 106, 124], lit: [255, 236, 170], litChance: 0.5, seed: v + 16, padT: 0.16, padV: 0.2 });
    const t3 = drawBox(g, 0, t2, tha * 0.4, thb * 0.4, th * 0.12, body, { top: trim });
    g.fillStyle = 'rgba(206, 216, 226, 0.95)';
    g.beginPath(); g.moveTo(-tha * 0.16, t3); g.lineTo(0, t3 - 16); g.lineTo(tha * 0.16, t3); g.closePath(); g.fill();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(0, t3 - 16, 1.5, 0, Math.PI * 2); g.fill();
  }
  if (rich) {
    pool(g, ha * 0.58, hb * 0.34, ha * 0.12, hb * 0.085);
    tree(g, ha * 0.62, hb * 0.28, 6.5, v + 1);
  } else {
    tree(g, ha * 0.62, hb * 0.3, 6.5, v + 1);
  }
}

// ============================================================================
//  COMMERCIALE
// ============================================================================

/** Negozi (livello 1): 8 stili x 2 fasce di pregio. */
function shop(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.c[style];
  const accents: RGB[] = [[214, 74, 62], [58, 124, 190], [58, 152, 104], [214, 142, 52], [128, 84, 162], [206, 96, 138], [52, 158, 164], [182, 116, 58]];
  const acc = accents[(style + (rich ? 2 : 0)) % 8];
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [216, 208, 194], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.18) => ({
    dark: [72, 104, 132] as RGB, lit: [255, 238, 180] as RGB, litChance: 0.55, seed, padT: 0.12, padV,
  });
  const awning = (bha: number, bhb: number, h: number, col: RGB, side: 0 | 1) => {
    const a1 = facePoint(side, 0, 0, bha, bhb, h, 0.08, 0.6);
    const a2 = facePoint(side, 0, 0, bha, bhb, h, 0.92, 0.6);
    const d = side === 0 ? -2.5 : 2.5;
    g.fillStyle = css(col);
    quad(g, [[a1[0] + d, a1[1] + 1.4], [a2[0] + d, a2[1] + 1.4], [a2[0], a2[1]], [a1[0], a1[1]]]);
    g.fill();
  };
  if (style === 0) {
    // negozio d'angolo con tenda
    const bha = ha * 0.82, bhb = hb * 0.82, h = 18;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 3, 2, winOpts(3, 2, v + 4, 0.58));
    entrance(g, 0, 0, bha, bhb, h, acc);
    shopFront(g, 0, 0, bha, bhb, h, acc, v + 1);
    awning(bha, bhb, h, acc, 0);
    awning(bha, bhb, h, shade(acc, 0.8), 1);
    stripedAwning(g, 0, 0, bha, bhb, h, acc, [238, 234, 222]);
    drawBox(g, 0, cyTop, bha * 0.95, bhb * 0.95, 2, shade(body, 1.05), { top: shade(body, 1.16) });
    drawBox(g, bha * 0.3, cyTop - 2, 6, 3, 4.5, [170, 174, 178], { top: [140, 146, 152] });
    if (rich) signBoard(g, -bha * 0.2, cyTop - 9, 14, 5, acc);
  } else if (style === 1) {
    // fila di tre negozi con tetti separati
    shadowDiamond(g, 8, 2, ha * 0.92, hb * 0.92);
    for (let k = 0; k < 3; k++) {
      const cx = -ha * 0.44 + k * ha * 0.4;
      const cy = hb * 0.02 - k * hb * 0.1;
      const w2 = mixc(body, k % 2 === 0 ? [255, 252, 244] : [176, 168, 154], 0.22);
      const hh = 15 + (k === 1 ? 3 : 0);
      const cyTop = drawBox(g, cx, cy, ha * 0.36, hb * 0.42, hh, w2, { foundation: baseCol });
      windowGrid(g, cx, cy, ha * 0.36, hb * 0.42, hh, 2, 2, winOpts(2, 2, v + k * 3, 0.52));
      entrance(g, cx, cy, ha * 0.36, hb * 0.42, hh, accents[(k + v) % 8]);
      shopFront(g, cx, cy, ha * 0.36, hb * 0.42, hh, accents[(k + v) % 8], v + k);
      g.fillStyle = css(accents[(k + v) % 8]);
      const q1 = facePoint(0, cx, cy, ha * 0.36, hb * 0.42, hh, 0.1, 0.56);
      const q2 = facePoint(0, cx, cy, ha * 0.36, hb * 0.42, hh, 0.9, 0.56);
      quad(g, [[q1[0] - 2, q1[1] + 1], [q2[0] - 2, q2[1] + 1], [q2[0], q2[1]], [q1[0], q1[1]]]);
      g.fill();
      drawBox(g, cx, cyTop, ha * 0.38, hb * 0.44, 2, shade(w2, 1.04), { top: [140, 146, 152] });
    }
  } else if (style === 2) {
    // tavola calda con insegna rotonda
    const bha = ha * 0.7, bhb = hb * 0.62, h = 16;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, -ha * 0.06, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, -ha * 0.06, 0, bha, bhb, h, 3, 2, winOpts(3, 2, v + 6, 0.5));
    entrance(g, -ha * 0.06, 0, bha, bhb, h, acc);
    shopFront(g, -ha * 0.06, 0, bha, bhb, h, acc, v + 3);
    awning(bha, bhb, h, acc, 0);
    g.fillStyle = css(acc);
    g.beginPath(); g.arc(ha * 0.52, cyTop - 12, 6.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255, 250, 224, 0.9)';
    g.beginPath(); g.arc(ha * 0.52, cyTop - 12, 3.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a5058';
    g.fillRect(ha * 0.52 - 1, cyTop - 5, 2, 6);
    neonSign(g, -bha * 0.9 - 4, cyTop + 4, 5.5, 12, acc, true);
  } else if (style === 3) {
    // stazione di servizio con pensilina
    shadowDiamond(g, 5, 1, ha * 0.88, hb * 0.88);
    // colonnine
    for (const ox of [-ha * 0.2, ha * 0.24]) {
      drawBox(g, ox, hb * 0.1, 3.4, 2.4, 9, [222, 226, 230], { top: [190, 196, 202] });
      g.fillStyle = css(acc);
      g.fillRect(ox - 3.4, hb * 0.1 - 10, 6.8, 2.6);
    }
    // pensilina
    const cTop = drawBox(g, 0, -hb * 0.02, ha * 0.8, hb * 0.56, 14, [232, 234, 236], { top: shade(body, 1.02) });
    g.fillStyle = css(acc);
    g.fillRect(-ha * 0.8, cTop - 1, ha * 1.6, 3.2);
    g.fillStyle = 'rgba(255, 255, 255, 0.18)';
    quad(g, [[-ha * 0.7, cTop - 6], [0, cTop - 12], [ha * 0.7, cTop - 6], [0, cTop]]);
    g.fill();
    // negozio dietro
    const sTop = drawBox(g, -ha * 0.56, -hb * 0.44, ha * 0.3, hb * 0.24, 12, body, { top: shade(body, 1.05) });
    windowGrid(g, -ha * 0.56, -hb * 0.44, ha * 0.3, hb * 0.24, 12, 2, 1, winOpts(2, 1, v + 8, 0.4));
    void sTop;
  } else if (style === 4) {
    // caffè con terrazza e ombrelloni
    const bha = ha * 0.7, bhb = hb * 0.66, h = 20;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, -ha * 0.12, -hb * 0.06, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, -ha * 0.12, -hb * 0.06, bha, bhb, h, 3, 2, winOpts(3, 2, v + 10, 0.42));
    entrance(g, -ha * 0.12, -hb * 0.06, bha, bhb, h, acc);
    shopFront(g, -ha * 0.12, -hb * 0.06, bha, bhb, h, acc, v + 5);
    awning(bha, bhb, h, acc, 1);
    neonSign(g, -ha * 0.12 - bha - 4, cyTop + 4, 5.5, 11, acc, true);
    drawBox(g, -ha * 0.12, cyTop, bha * 0.95, bhb * 0.95, 2, shade(body, 1.05), { top: shade(body, 1.16) });
    // ombrelloni
    for (let k = 0; k < 3; k++) {
      const ux = ha * 0.3 + k * 9 - 9, uy = hb * 0.26 - k * 3;
      g.fillStyle = k === 1 ? css(acc) : '#f4ead2';
      g.beginPath(); g.moveTo(ux - 6, uy); g.lineTo(ux, uy - 5); g.lineTo(ux + 6, uy); g.lineTo(ux, uy + 2.4); g.closePath(); g.fill();
      g.strokeStyle = '#5a4a38'; g.lineWidth = 1;
      linef(g, [ux, uy + 1], [ux, uy + 6]);
    }
  } else if (style === 5) {
    // supermercato con insegna grande
    const bha = ha * 0.84, bhb = hb * 0.72, h = 22;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 5, 1, winOpts(5, 1, v + 12, 0.6));
    entrance(g, 0, 0, bha, bhb, h, acc);
    shopFront(g, 0, 0, bha, bhb, h, acc, v + 7);
    signBoard(g, 0, cyTop - 11, 26, 7, acc);
    drawBox(g, 0, cyTop, bha * 0.96, bhb * 0.96, 2, shade(body, 1.05), { top: [140, 146, 152] });
    roofParts(g, cyTop + 2, bha * 0.7, bhb * 0.5, v, false);
  } else if (style === 6) {
    // negozio di abbigliamento con vetrina e manichini
    const bha = ha * 0.76, bhb = hb * 0.72, h = 24;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    glassWall(g, 0, 0, bha, bhb, 13, [196, 226, 244], [96, 132, 162], 2, 3, v + 14);
    windowGrid(g, 0, 0, bha, bhb, h, 5, 1, { ...winOpts(5, 1, v + 14, 0.14), padV: 0.68 });
    entrance(g, 0, 0, bha, bhb, h, acc);
    shopFront(g, 0, 0, bha, bhb, h, acc, v + 9);
    awning(bha, bhb, h, acc, 0);
    signBoard(g, bha * 0.3, cyTop - 10, 20, 6, acc);
    stripedAwning(g, 0, 0, bha, bhb, h, acc, [240, 236, 226]);
    if (rich) {
      // manichini in vetrina
      for (const ox of [-bha * 0.2, bha * 0.1]) {
        g.fillStyle = '#f4f0e6';
        g.beginPath(); g.arc(ox, h - 6, 1.6, 0, Math.PI * 2); g.fill();
        g.fillRect(ox - 1, h - 4.4, 2, 4);
      }
    }
  } else {
    // mercatino con bancarelle colorate
    shadowDiamond(g, 4, 1, ha * 0.9, hb * 0.9);
    for (let k = 0; k < 4; k++) {
      const sx = -ha * 0.5 + (k % 2) * ha * 0.6 + (k >= 2 ? -ha * 0.12 : 0);
      const sy = -hb * 0.3 + Math.floor(k / 2) * hb * 0.5 - (k >= 2 ? hb * 0.06 : 0);
      const col = accents[(k + v) % 8];
      drawBox(g, sx, sy, ha * 0.3, hb * 0.28, 8, mixc(body, [244, 236, 220], 0.5), { top: col });
      g.fillStyle = css(shade(col, 0.84));
      g.fillRect(sx - ha * 0.3, sy - 10, ha * 0.6, 2.4);
    }
  }
  if (rich && style !== 4) tree(g, ha * 0.6, hb * 0.16, 6.5, v);
  else if (style % 2 === 1 && style !== 4) tree(g, ha * 0.58, hb * 0.06, 6.5, v);
}

/** Uffici medi (livello 2): 8 stili x 2 fasce di pregio. */
function officeMid(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.c[style];
  const roofList: RGB[] = [[108, 118, 128], [122, 112, 100], [96, 120, 130], [134, 122, 108], [100, 112, 122], [116, 108, 98], [98, 118, 122], [124, 116, 106]];
  const roof = roofList[(style + (rich ? 2 : 0)) % 8];
  const gTops: RGB[] = [[126, 174, 206], [118, 190, 184], [146, 186, 134], [176, 164, 126]];
  const gBots: RGB[] = [[62, 102, 136], [54, 120, 122], [78, 116, 72], [112, 96, 64]];
  const gt = gTops[style % 4], gb = gBots[style % 4];
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [208, 204, 194], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.16) => ({
    dark: [78, 106, 132] as RGB, lit: [255, 238, 178] as RGB, litChance: 0.5, seed, padT: 0.1, padV,
  });
  if (style === 0) {
    // palazzo con podio e torre in vetro
    const ph = 14;
    shadowDiamond(g, 13, 6, ha * 0.9, hb * 0.9);
    const podTop = drawBox(g, 0, 0, ha * 0.86, hb * 0.86, ph, mixc(body, [182, 188, 194], 0.4), { foundation: baseCol });
    windowGrid(g, 0, 0, ha * 0.86, hb * 0.86, ph, 4, 2, winOpts(4, 2, v + 1));
    entrance(g, 0, 0, ha * 0.86, hb * 0.86, ph, gt);
    const h = 40;
    const tha = ha * 0.68, thb = hb * 0.68;
    const base = podTop + hb * 0.2;
    const top = drawBox(g, 0, base, tha, thb, h, body, { top: roof });
    glassWall(g, 0, base, tha, thb, h, gt, gb, 9, 4, v + 3);
    drawBox(g, 0, top, tha * 0.94, thb * 0.94, 2.5, shade(body, 1.06), { top: roof });
    roofParts(g, top + 2.5, tha, thb, v);
  } else if (style === 1) {
    // banca con colonne e scalinata
    const bha = ha * 0.84, bhb = hb * 0.66, h = 26;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.08, bhb * 1.1);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, mixc(body, [226, 220, 206], 0.4), { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 5, 2, winOpts(5, 2, v + 5, 0.2));
    entrance(g, 0, 0, bha, bhb, h, [226, 220, 206]);
    // frontone con timpano
    g.fillStyle = css(shade(body, 1.08));
    quad(g, [[-bha, cyTop + hb], [0, cyTop - hb - 10], [bha, cyTop - hb + 0], [bha, cyTop], [-bha, cyTop]]);
    g.fill();
    // colonne
    for (let k = 0; k < 4; k++) {
      const cx = -bha * 0.72 + k * bha * 0.48;
      g.fillStyle = 'rgba(244, 240, 230, 0.95)';
      quad(g, [[cx - 2.2, cyTop - 2], [cx + 2.2, cyTop - 2], [cx + 2.2, h - 2], [cx - 2.2, h - 2]]);
      g.fill();
    }
    g.fillStyle = 'rgba(196, 190, 176, 0.95)';
    quad(g, [[-ha * 0.86, hb * 0.56], [ha * 0.02, hb * 0.96], [ha * 0.86, hb * 0.56], [0, hb * 0.16]]);
    g.fill();
  } else if (style === 2) {
    // albergo con insegna
    const bha = ha * 0.76, bhb = hb * 0.7, h = 42;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 5, winOpts(4, 5, v + 7, 0.12));
    balconies(g, 0, 0, bha, bhb, h, [0.3, 0.55]);
    entrance(g, 0, 0, bha, bhb, h, [214, 74, 62]);
    drawBox(g, 0, cyTop, bha * 0.96, bhb * 0.96, 2.4, shade(body, 1.05), { top: roof });
    signBoard(g, 0, cyTop - 12, 22, 8, [214, 74, 62]);
    roofParts(g, cyTop + 2.4, bha * 0.6, bhb * 0.6, v, false);
    if (rich) antenna(g, bha * 0.3, cyTop - 1, DETAILS.antennaHeight);
  } else if (style === 3) {
    // sede TV con cartellone sul tetto
    const bha = ha * 0.8, bhb = hb * 0.74, h = 36;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { top: roof, foundation: baseCol });
    glassWall(g, 0, 0, bha, bhb, h, gt, gb, 8, 4, v + 9);
    entrance(g, 0, 0, bha, bhb, h, [58, 124, 190]);
    signBoard(g, 0, cyTop - 2, 30, 14, [58, 124, 190]);
    if (rich) antenna(g, bha * 0.42, cyTop + 2, DETAILS.antennaHeight);
  } else if (style === 4) {
    // palazzina in vetro con tetto inclinato
    const bha = ha * 0.7, bhb = hb * 0.7, h = 34;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.12, bhb * 1.12);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    glassWall(g, 0, 0, bha, bhb, h, gt, gb, 8, 3, v + 11);
    entrance(g, 0, 0, bha, bhb, h, gt);
    g.fillStyle = css(shade(roof, 1.04));
    quad(g, [[-bha, cyTop + hb], [0, cyTop - hb], [bha, cyTop - hb - 9], [0, cyTop + hb - 9]]);
    g.fill();
    roofParts(g, cyTop + 2, bha * 0.5, hb * 0.5, v, false);
    if (rich) antenna(g, -bha * 0.34, cyTop + 3, DETAILS.antennaHeight);
  } else if (style === 5) {
    // piccolo centro commerciale con atrio vetrato
    const bha = ha * 0.86, bhb = hb * 0.72, h = 20;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 5, 1, winOpts(5, 1, v + 13, 0.55));
    entrance(g, 0, 0, bha, bhb, h, [58, 152, 104]);
    // atrio
    const aTop = drawBox(g, 0, hb * 0.36, ha * 0.3, hb * 0.32, h + 12, mixc(body, [200, 226, 240], 0.6));
    glassWall(g, 0, hb * 0.36, ha * 0.3, hb * 0.32, h + 12, [200, 230, 248], [90, 140, 172], 4, 3, v + 15);
    void aTop;
    signBoard(g, -bha * 0.2, cyTop - 11, 22, 7, [58, 152, 104]);
    if (rich) antenna(g, bha * 0.38, cyTop, DETAILS.antennaHeight);
  } else if (style === 6) {
    // grande magazzino con insegna
    const bha = ha * 0.86, bhb = hb * 0.76, h = 28;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 5, 2, winOpts(5, 2, v + 17, 0.14));
    entrance(g, 0, 0, bha, bhb, h, [214, 142, 52]);
    awningSmall(g, bha, bhb, h, [214, 74, 62]);
    signBoard(g, 0, cyTop - 12, 30, 8, [214, 142, 52]);
    roofParts(g, cyTop + 2, bha * 0.6, hb * 0.5, v, false);
    if (rich) antenna(g, bha * 0.34, cyTop - 1, DETAILS.antennaHeight);
  } else {
    // uffici con terrazza sul tetto
    const bha = ha * 0.74, bhb = hb * 0.68, h = 38;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 4, winOpts(4, 4, v + 19, 0.12));
    entrance(g, 0, 0, bha, bhb, h, roof);
    drawBox(g, 0, cyTop, bha * 0.94, bhb * 0.94, 2.4, shade(body, 1.05), { top: roof });
    roofGarden(g, 0, cyTop - 3, bha * 0.56, bhb * 0.56, v);
    if (rich) antenna(g, bha * 0.44, cyTop - 2, DETAILS.antennaHeight);
    if (rich) solarRoof(g, -bha * 0.36, cyTop + 3, bha * 0.22, hb * 0.2, v);
  }
  tree(g, ha * 0.58, hb * 0.12, 6, v + 1);
}

function awningSmall(g: G, bha: number, bhb: number, h: number, col: RGB) {
  const a1 = facePoint(0, 0, 0, bha, bhb, h, 0.06, 0.6);
  const a2 = facePoint(0, 0, 0, bha, bhb, h, 0.94, 0.6);
  g.fillStyle = css(col);
  quad(g, [[a1[0] - 2.2, a1[1] + 1.2], [a2[0] - 2.2, a2[1] + 1.2], [a2[0], a2[1]], [a1[0], a1[1]]]);
  g.fill();
}

/** Grattacieli di uffici (livelli 3 e 4): 8 stili x 2 fasce di pregio. */
function officeTower(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.c[style];
  const roofList: RGB[] = [[112, 124, 136], [126, 118, 106], [104, 124, 134], [140, 128, 112], [108, 120, 130], [122, 112, 100], [100, 122, 126], [130, 120, 108]];
  const roof = roofList[(style + (rich ? 2 : 0)) % 8];
  const gTops: RGB[] = [[142, 190, 222], [130, 206, 198], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[58, 100, 136], [48, 122, 124], [72, 116, 70], [112, 94, 62]];
  const gt = gTops[style % 4], gb = gBots[style % 4];
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [208, 204, 194], 0.95);
  const spire = (x: number, y: number, hgt: number) => {
    g.fillStyle = '#b9c6d2';
    g.beginPath(); g.moveTo(x - ha * 0.1, y); g.lineTo(x, y - hgt); g.lineTo(x + ha * 0.1, y); g.closePath(); g.fill();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(x, y - hgt, 1.6, 0, Math.PI * 2); g.fill();
  };
  if (style === 0) {
    // torre a scatola in vetro con podio e guglia
    shadowDiamond(g, 13, 9, ha * 0.95, hb * 0.95);
    const podTop = drawBox(g, 0, 0, ha * 0.9, hb * 0.9, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224], [70, 116, 150], 4, 5, v + 1);
    entrance(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224]);
    const h1 = 48 + (rich ? 10 : 0);
    const tha = ha * 0.68, thb = hb * 0.68;
    const b1 = podTop + hb * 0.18;
    const t1 = drawBox(g, 0, b1, tha, thb, h1, body, { top: [112, 124, 136] });
    glassWall(g, 0, b1, tha, thb, h1, gt, gb, 11, 4, v + 4);
    const t2 = drawBox(g, 0, t1, tha * 0.72, thb * 0.72, 16, mixc(body, [200, 212, 222], 0.5), { top: [188, 198, 208] });
    glassWall(g, 0, t1, tha * 0.72, thb * 0.72, 16, [164, 208, 236], [84, 128, 164], 4, 3, v + 6);
    spire(0, t2, 20);
  } else if (style === 1) {
    // torri gemelle su podio
    shadowDiamond(g, 13, 8, ha * 0.98, hb * 0.98);
    const podTop = drawBox(g, 0, 0, ha * 0.92, hb * 0.92, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.92, hb * 0.92, 16, [150, 196, 224], [70, 116, 150], 4, 6, v + 2);
    entrance(g, 0, 0, ha * 0.92, hb * 0.92, 16, [150, 196, 224]);
    for (const [ox, oy, hh] of [[-ha * 0.3, -hb * 0.12, 50], [ha * 0.3, hb * 0.12, 62 + (rich ? 10 : 0)]] as [number, number, number][]) {
      const base = podTop + oy + hb * 0.1;
      const top = drawBox(g, ox, base, ha * 0.34, hb * 0.34, hh, body, { top: roof });
      glassWall(g, ox, base, ha * 0.34, hb * 0.34, hh, gt, gb, 12, 2, v + Math.round(40 + ox));
      drawBox(g, ox, top, ha * 0.36, hb * 0.36, 2.6, roof, { top: roof });
      spire(ox, top - 2.6, 12);
    }
  } else if (style === 2) {
    // torre a gradoni con coronamento a corona
    shadowDiamond(g, 13, 8, ha * 0.95, hb * 0.95);
    const podTop = drawBox(g, 0, 0, ha * 0.9, hb * 0.9, 14, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.9, hb * 0.9, 14, [150, 196, 224], [70, 116, 150], 4, 5, v + 3);
    entrance(g, 0, 0, ha * 0.9, hb * 0.9, 14, [150, 196, 224]);
    const tha = ha * 0.66, thb = hb * 0.66;
    const b1 = podTop + hb * 0.16;
    const t1 = drawBox(g, 0, b1, tha, thb, 26, body, { top: shade(body, 1.06) });
    glassWall(g, 0, b1, tha, thb, 26, gt, gb, 6, 4, v + 5);
    const t2 = drawBox(g, 0, t1, tha * 0.74, thb * 0.74, 22, body, { top: shade(body, 1.06) });
    glassWall(g, 0, t1, tha * 0.74, thb * 0.74, 22, gt, gb, 6, 3, v + 7);
    const t3 = drawBox(g, 0, t2, tha * 0.46, thb * 0.46, 12, mixc(body, roof, 0.4), { top: roof });
    spire(0, t3, 16);
  } else if (style === 3) {
    // torre cilindrica in vetro con podio
    shadowDiamond(g, 13, 8, ha * 0.92, hb * 0.92);
    const podTop = drawBox(g, 0, 0, ha * 0.88, hb * 0.88, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.88, hb * 0.88, 16, [150, 196, 224], [70, 116, 150], 4, 5, v + 4);
    entrance(g, 0, 0, ha * 0.88, hb * 0.88, 16, [150, 196, 224]);
    const rx = ha * 0.52;
    const hh = 58 + (rich ? 12 : 0);
    const gy = podTop + hb * 0.1;
    cylinder(g, 0, gy, rx, hh, body, { cap: shade(body, 1.12) });
    const gr = g.createLinearGradient(-rx, 0, rx, 0);
    gr.addColorStop(0, css(shade(gb, 1.2)));
    gr.addColorStop(0.4, css(gt));
    gr.addColorStop(1, css(shade(gb, 0.8)));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-rx * 0.9, gy - hh + 4);
    g.lineTo(-rx * 0.9, gy - 2);
    g.ellipse(0, gy - 2, rx * 0.9, rx * 0.4, 0, Math.PI, 0, true);
    g.lineTo(rx * 0.9, gy - hh + 4);
    g.closePath();
    g.fill();
    for (let k = 0; k < 6; k++) {
      const y = gy - 8 - k * (hh / 7);
      g.strokeStyle = 'rgba(16, 30, 46, 0.4)';
      g.lineWidth = 1;
      g.beginPath(); g.ellipse(0, y, rx * 0.9, rx * 0.4, 0, Math.PI, 0, true); g.stroke();
    }
    cylinder(g, 0, gy - hh + 2, rx * 0.5, 6, roof, { cap: roof });
    spire(0, gy - hh - 4, 14);
  } else if (style === 4) {
    // torre con tetto inclinato a vela
    shadowDiamond(g, 13, 8, ha * 0.94, hb * 0.94);
    const podTop = drawBox(g, 0, 0, ha * 0.9, hb * 0.9, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224], [70, 116, 150], 4, 5, v + 5);
    entrance(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224]);
    const hh = 52 + (rich ? 10 : 0);
    const tha = ha * 0.66, thb = hb * 0.66;
    const b1 = podTop + hb * 0.16;
    const t1 = drawBox(g, 0, b1, tha, thb, hh, body, { top: roof });
    glassWall(g, 0, b1, tha, thb, hh, gt, gb, 11, 4, v + 8);
    // vela inclinata
    g.fillStyle = 'rgba(186, 212, 232, 0.78)';
    quad(g, [[-tha, t1 + thb], [tha, t1 + hb], [tha * 0.7, t1 - 22], [-tha, t1 + thb - 10]]);
    g.fill();
    g.strokeStyle = 'rgba(60, 90, 120, 0.5)';
    g.lineWidth = 0.9;
    for (let k = 1; k < 3; k++) {
      const tt = k / 3;
      linef(g, [-tha + tha * 2 * tt, t1 + thb - 10 * tt], [tha * (1 - 0.15 * tt), t1 + thb - 22 * tt]);
    }
  } else if (style === 5) {
    // torre sottile con antenna e balconi d'angolo
    shadowDiamond(g, 13, 9, ha * 0.94, hb * 0.94);
    const podTop = drawBox(g, 0, 0, ha * 0.88, hb * 0.88, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.88, hb * 0.88, 16, [150, 196, 224], [70, 116, 150], 4, 5, v + 6);
    entrance(g, 0, 0, ha * 0.88, hb * 0.88, 16, [150, 196, 224]);
    const hh = 68 + (rich ? 10 : 0);
    const tha = ha * 0.46, thb = hb * 0.46;
    const b1 = podTop + hb * 0.14;
    const t1 = drawBox(g, 0, b1, tha, thb, hh, body, { top: roof });
    glassWall(g, 0, b1, tha, thb, hh, gt, gb, 12, 3, v + 10);
    for (const vr of [0.3, 0.55, 0.78]) {
      g.fillStyle = 'rgba(226, 234, 240, 0.9)';
      quad(g, [[-tha * 1.3, b1 - hh * vr], [-tha, b1 - hh * vr - thb * 0.2], [-tha, b1 - hh * vr + thb * 0.2]]);
      g.fill();
    }
    spire(0, t1, 24);
  } else if (style === 6) {
    // torre con giardino pensile a metà altezza
    shadowDiamond(g, 13, 8, ha * 0.95, hb * 0.95);
    const podTop = drawBox(g, 0, 0, ha * 0.9, hb * 0.9, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224], [70, 116, 150], 4, 5, v + 7);
    entrance(g, 0, 0, ha * 0.9, hb * 0.9, 16, [150, 196, 224]);
    const tha = ha * 0.68, thb = hb * 0.68;
    const b1 = podTop + hb * 0.16;
    const t1 = drawBox(g, 0, b1, tha, thb, 30, body, { top: shade(body, 1.06) });
    glassWall(g, 0, b1, tha, thb, 30, gt, gb, 7, 4, v + 9);
    roofGarden(g, 0, t1 - 1, tha * 1.02, thb * 1.02, v);
    const t2 = drawBox(g, 0, t1, tha * 0.62, thb * 0.62, 26 + (rich ? 8 : 0), body, { top: [112, 124, 136] });
    glassWall(g, 0, t1, tha * 0.62, thb * 0.62, 26 + (rich ? 8 : 0), gt, gb, 8, 3, v + 11);
    drawBox(g, 0, t2, tha * 0.5, thb * 0.5, 2.6, roof, { top: roof });
    if (rich) antenna(g, tha * 0.32, t2 - 1, DETAILS.antennaHeight);
  } else {
    // torre con doppia punta e corpo esagonale
    shadowDiamond(g, 13, 8, ha * 0.96, hb * 0.96);
    const podTop = drawBox(g, 0, 0, ha * 0.92, hb * 0.92, 16, mixc(body, [176, 186, 194], 0.45), { foundation: baseCol });
    glassWall(g, 0, 0, ha * 0.92, hb * 0.92, 16, [150, 196, 224], [70, 116, 150], 4, 6, v + 8);
    entrance(g, 0, 0, ha * 0.92, hb * 0.92, 16, [150, 196, 224]);
    const tha = ha * 0.6, thb = hb * 0.6;
    const b1 = podTop + hb * 0.16;
    const hh = 48 + (rich ? 10 : 0);
    const t1 = drawBox(g, 0, b1, tha, thb, hh, body, { top: shade(body, 1.06) });
    glassWall(g, 0, b1, tha, thb, hh, gt, gb, 11, 4, v + 12);
    // spigoli smussati chiari
    for (const side of [0, 1] as const) {
      g.strokeStyle = side === 0 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(16, 28, 40, 0.34)';
      g.lineWidth = 1.4;
      linef(g, facePoint(side, 0, b1, tha, thb, hh, 0, 0), facePoint(side, 0, b1, tha, thb, hh, 0, 1));
    }
    drawBox(g, 0, t1, tha * 0.66, thb * 0.66, 4, mixc(body, roof, 0.4), { top: roof });
    spire(-tha * 0.3, t1 - 3, 16);
    spire(tha * 0.3, t1 - 3, 16);
  }
  tree(g, ha * 0.62, hb * 0.1, 5.5, v + 2);
}

// ============================================================================
//  INDUSTRIALE
// ============================================================================

/** Strisce di sicurezza gialle e scure sopra un portone o una banchina industriale. */
function hazardStripes(g: G, cx: number, cyBase: number, ha: number, hb: number, h: number, t0: number, t1: number, v0: number) {
  const n = DETAILS.hazardStripes;
  const d = (t1 - t0) / n;
  const dv = DETAILS.hazardStripeHeight / Math.max(1, h);
  for (let k = 0; k < n; k++) {
    g.fillStyle = k % 2 === 0 ? DETAILS.hazardYellow : DETAILS.hazardDark;
    quad(g, [
      facePoint(1, cx, cyBase, ha, hb, h, t0 + d * k, v0), facePoint(1, cx, cyBase, ha, hb, h, t0 + d * (k + 1), v0),
      facePoint(1, cx, cyBase, ha, hb, h, t0 + d * (k + 1), v0 + dv), facePoint(1, cx, cyBase, ha, hb, h, t0 + d * k, v0 + dv),
    ]);
    g.fill();
  }
}

/** Magazzini e capannoni (livello 1): 8 stili x 2 fasce di pregio. */

function warehouse(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.i[style];
  const roof = ZONE_ROOFS.i[(style + (rich ? 2 : 0)) % 8];
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.14) => ({
    dark: [92, 108, 122] as RGB, lit: [255, 234, 170] as RGB, litChance: 0.3, seed, padT: 0.1, padV,
  });
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [190, 182, 162], 0.95);
  const dock = (cx: number, cyBase: number, bha: number, bhb: number, h: number, count = 2) => {
    for (let k = 0; k < count; k++) {
      const t = 0.14 + k * (0.72 / Math.max(1, count));
      g.fillStyle = 'rgba(52, 58, 66, 0.9)';
      quad(g, [
        facePoint(1, cx, cyBase, bha, bhb, h, t, 0.42), facePoint(1, cx, cyBase, bha, bhb, h, t + 0.2, 0.42),
        facePoint(1, cx, cyBase, bha, bhb, h, t + 0.2, 1), facePoint(1, cx, cyBase, bha, bhb, h, t, 1),
      ]);
      g.fill();
      hazardStripes(g, cx, cyBase, bha, bhb, h, t, t + 0.2, 0.34);
    }
  };
  if (style === 0) {
    // capannone con tetto a dente di sega
    const bha = ha * 0.86, bhb = hb * 0.86, h = 14;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    sawtoothRoof(g, 0, cyTop, bha * 0.94, bhb * 0.94, 3, roof);
    dock(0, 0, bha, bhb, h);
    windowGrid(g, 0, 0, bha, bhb, h, 4, 1, winOpts(4, 1, v + 6));
    cylinder(g, -bha * 0.62, 0, 5, 12, [172, 176, 180], { cap: [198, 202, 206] });
    smallTruck(g, ha * 0.52, hb * 0.28, v);
    if (rich) signBoard(g, bha * 0.14, cyTop - 8.5, 18, 5.5, [214, 142, 52]);
  } else if (style === 1) {
    // magazzino con banchina di carico e camion
    const bha = ha * 0.78, bhb = hb * 0.86, h = 17;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, -ha * 0.08, 0, bha, bhb, h, body, { foundation: baseCol });
    // pensilina di carico
    g.fillStyle = css(shade(roof, 0.9));
    quad(g, [[ha * 0.28, cyTop + hb * 0.4], [ha * 0.9, cyTop + hb * 0.7], [ha * 0.9, cyTop + hb * 0.7 + 3], [ha * 0.28, cyTop + hb * 0.4 + 3]]);
    g.fill();
    for (let k = 0; k < 3; k++) {
      const dx = ha * 0.36 + k * ha * 0.22;
      const dy = hb * 0.34 + k * hb * 0.12;
      g.fillStyle = '#5a6068';
      g.fillRect(dx, dy, 2, h * 0.8);
    }
    dock(-ha * 0.08, 0, bha, bhb, h, 3);
    windowGrid(g, -ha * 0.08, 0, bha, bhb, h, 3, 1, winOpts(3, 1, v + 3));
    smallTruck(g, ha * 0.66, hb * 0.4, v + 1);
    if (rich) signBoard(g, -ha * 0.08, cyTop - 9, 18, 6, [58, 124, 190]);
  } else if (style === 2) {
    // deposito cisterne (tank farm)
    shadowDiamond(g, 6, 2, ha * 0.84, hb * 0.84);
    fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, css(shade([190, 182, 162], 0.96)));
    for (const [ox, oy, r, hh] of [[-ha * 0.36, -hb * 0.2, 9, 14], [ha * 0.3, -hb * 0.08, 8, 12], [-ha * 0.05, hb * 0.32, 7, 11]] as [number, number, number, number][]) {
      cylinder(g, ox, oy, r, hh, [186, 192, 196], { cap: [214, 220, 224] });
      g.strokeStyle = 'rgba(90, 100, 110, 0.5)';
      g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(ox, oy - hh * 0.5, r, r * 0.45, 0, 0, Math.PI * 2); g.stroke();
    }
    // tubazioni
    g.strokeStyle = 'rgba(120, 128, 136, 0.9)';
    g.lineWidth = 1.6;
    linef(g, [-ha * 0.36, 0], [-ha * 0.05, hb * 0.2]);
    linef(g, [-ha * 0.05, hb * 0.2], [ha * 0.3, hb * 0.05]);
    // container
    containers(g, ha * 0.5, hb * 0.34, ha * 0.3, hb * 0.26, v, 1, 2);
  } else if (style === 3) {
    // magazzino con silo
    const bha = ha * 0.62, bhb = hb * 0.8, h = 13;
    shadowDiamond(g, h * 0.4, h * 0.1, ha * 0.88, hb * 0.88);
    const cyTop = drawBox(g, -ha * 0.2, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, -ha * 0.2, 0, bha, bhb, h, 3, 1, winOpts(3, 1, v + 5));
    gableRoof(g, -ha * 0.2, cyTop, bha * 1.04, bhb * 1.04, 7, roof, false);
    const sx = ha * 0.42, sy = hb * 0.16;
    cylinder(g, sx, sy, 11, 26, [188, 194, 198], { cap: [120, 126, 132] });
    g.fillStyle = css(shade(body, 0.9));
    g.fillRect(sx - 2, sy - 14, 4, 14);
    cylinder(g, sx + 12, sy + 4, 7, 18, [176, 182, 186], { cap: [110, 116, 122] });
    if (rich) signBoard(g, -ha * 0.2, cyTop - 8, 16, 5.5, [58, 152, 104]);
  } else if (style === 4) {
    // deposito rottami con gru e container
    fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, 'rgba(160, 152, 134, 0.95)');
    containers(g, -ha * 0.3, -hb * 0.2, ha * 0.36, hb * 0.3, v, 2, 2);
    // gru a torre
    g.strokeStyle = '#d8a43a';
    g.lineWidth = 2.4;
    linef(g, [ha * 0.36, hb * 0.1], [ha * 0.36, hb * 0.1 - 26]);
    g.lineWidth = 1.8;
    linef(g, [ha * 0.36 - 16, hb * 0.1 - 24], [ha * 0.36 + 18, hb * 0.1 - 24]);
    linef(g, [ha * 0.36 + 12, hb * 0.1 - 24], [ha * 0.36 + 12, hb * 0.1 - 10]);
    // cumulo di rottami
    g.fillStyle = 'rgba(128, 116, 100, 0.95)';
    g.beginPath(); g.ellipse(ha * 0.1, hb * 0.42, 14, 6, 0, Math.PI, 0); g.fill();
  } else if (style === 5) {
    // deposito container con piazzale
    fillDiamond(g, 0, 0, ha * 0.92, hb * 0.92, 'rgba(196, 188, 168, 0.95)');
    containers(g, -ha * 0.08, -hb * 0.06, ha * 0.6, hb * 0.56, v + 2, 2, 3);
    waterTower(g, ha * 0.52, hb * 0.04, 5, 13);
    roofValve(g, ha * 0.52 + 5, hb * 0.04, 1.4);
    smallTruck(g, ha * 0.58, hb * 0.44, v + 2);
    g.strokeStyle = 'rgba(228, 228, 220, 0.5)';
    g.lineWidth = 0.7;
    for (let k = 0; k < 3; k++) linef(g, [ha * 0.34 + k * 5, hb * 0.34], [ha * 0.4 + k * 5, hb * 0.52]);
  } else if (style === 6) {
    // piccola officina con porta a soffietto
    const bha = ha * 0.7, bhb = hb * 0.7, h = 12;
    shadowDiamond(g, 5, 1.4, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, -ha * 0.06, 0, bha, bhb, h, body, { foundation: baseCol });
    gableRoof(g, -ha * 0.06, cyTop, bha * 1.05, bhb * 1.05, 6, roof, true);
    g.fillStyle = 'rgba(60, 66, 74, 0.9)';
    quad(g, [
      facePoint(1, -ha * 0.06, 0, bha, bhb, h, 0.3, 0.36), facePoint(1, -ha * 0.06, 0, bha, bhb, h, 0.7, 0.36),
      facePoint(1, -ha * 0.06, 0, bha, hb * 0.7, h, 0.7, 1), facePoint(1, -ha * 0.06, 0, bha, hb * 0.7, h, 0.3, 1),
    ]);
    g.fill();
    hazardStripes(g, -ha * 0.06, 0, bha, hb * 0.7, h, 0.3, 0.7, 0.28);
    smallTruck(g, ha * 0.5, hb * 0.34, v + 3);
    if (rich) signBoard(g, -ha * 0.06, cyTop - 8, 16, 5.5, [214, 74, 62]);
  } else {
    // cella frigorifera con unità sul tetto
    const bha = ha * 0.8, bhb = hb * 0.76, h = 18;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, mixc(body, [226, 230, 234], 0.35), { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 1, winOpts(4, 1, v + 8));
    // unità refrigeranti sul tetto
    for (const ox of [-bha * 0.4, 0, bha * 0.4]) drawBox(g, ox, cyTop + 2, 6, 4, 4, [176, 190, 200], { top: [140, 154, 164] });
    dock(0, 0, bha, bhb, h);
    if (rich) signBoard(g, 0, cyTop - 9, 18, 6, [182, 116, 58]);
  }
}

/** Camioncino per i cortili industriali. */
function smallTruck(g: G, x: number, y: number, v: number) {
  const cols: RGB[] = [[226, 228, 230], [204, 72, 60], [64, 116, 170], [232, 180, 70]];
  const col = cols[((v % cols.length) + cols.length) % cols.length];
  drawBox(g, x, y, 7, 4, 5.5, col, { top: shade(col, 0.92) });
  drawBox(g, x - 8, y + 4, 3.6, 2.2, 4.4, [210, 214, 218], { top: [168, 176, 184] });
}

/** Fabbriche (livello 2): 8 stili x 2 fasce di pregio. */
function factory(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const bodies: RGB[] = [[172, 98, 74], [150, 148, 142], [182, 162, 128], [118, 128, 138], [138, 108, 96], [166, 140, 106], [128, 136, 126], [156, 118, 98]];
  const body = bodies[style];
  const roofList: RGB[] = [[104, 104, 100], [92, 100, 108], [116, 100, 88], [96, 112, 104], [110, 104, 96], [88, 104, 112], [118, 108, 96], [100, 110, 102]];
  const roof = roofList[(style + (rich ? 2 : 0)) % 8];
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [184, 176, 156], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.1) => ({
    dark: [70, 92, 112] as RGB, lit: [255, 226, 150] as RGB, litChance: 0.38, seed, padT: 0.08, padV,
  });
  const stack = (x: number, yBase: number, rx: number, hh: number) => {
    cylinder(g, x, yBase, rx, hh, [136, 92, 80], { bands: true, cap: [60, 50, 48] });
    smoke(g, x, yBase - hh - 4, rx * 1.4);
    // luce di segnalazione in cima alla ciminiera
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(x, yBase - hh - 1.2, 1.5, 0, Math.PI * 2); g.fill();
  };
  if (style === 0) {
    // opificio in mattoni con due ciminiere
    const bha = ha * 0.86, bhb = hb * 0.86, h = 22;
    shadowDiamond(g, 13, 6, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { top: roof, foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 3, winOpts(4, 3, v + 8));
    gableRoof(g, 0, cyTop, bha * 1.02, bhb * 1.02, 8, roof, v % 2 === 0);
    stack(bha * 0.5, cyTop + 2, 5, 30);
    stack(bha * 0.18, cyTop + 4, 4, 22);
    cylinder(g, -bha * 0.52, 0, 8, 16, [190, 196, 200], { cap: [214, 220, 224] });
    roofValve(g, -bha * 0.52 + 8, 0, 1.6);
    if (rich) signBoard(g, -bha * 0.1, cyTop - 10, 20, 6, [214, 142, 52]);
  } else if (style === 1) {
    // stabilimento in metallo con denti di sega
    const bha = ha * 0.88, bhb = hb * 0.82, h = 18;
    shadowDiamond(g, 13, 5, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    sawtoothRoof(g, 0, cyTop, bha * 0.96, bhb * 0.92, 3, roof);
    windowGrid(g, 0, 0, bha, bhb, h, 5, 2, winOpts(5, 2, v + 5));
    stack(-bha * 0.5, cyTop + 4, 4.6, 26);
    if (rich) signBoard(g, bha * 0.1, cyTop - 8, 18, 5.5, [58, 124, 190]);
  } else if (style === 2) {
    // impianto chimico con serbatoi sferici
    const bha = ha * 0.6, bhb = hb * 0.8, h = 14;
    shadowDiamond(g, 6, 2, ha * 0.84, hb * 0.86);
    const cyTop = drawBox(g, -ha * 0.22, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, -ha * 0.22, 0, bha, bhb, h, 3, 1, winOpts(3, 1, v + 6));
    // sfere
    for (const [ox, oy, r] of [[ha * 0.3, -hb * 0.24, 9], [ha * 0.5, hb * 0.16, 7.5], [ha * 0.1, hb * 0.4, 6.5]] as [number, number, number][]) {
      const gr = g.createRadialGradient(ox - r * 0.3, oy - r * 0.5, r * 0.2, ox, oy, r);
      gr.addColorStop(0, '#f4f6f8');
      gr.addColorStop(0.5, '#c8ced4');
      gr.addColorStop(1, '#7a848e');
      g.fillStyle = gr;
      g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(60, 70, 80, 0.4)';
      g.fillRect(ox - 1.4, oy + r - 1, 2.8, 6);
    }
    // tubi
    g.strokeStyle = 'rgba(140, 148, 156, 0.95)';
    g.lineWidth = 1.8;
    linef(g, [-ha * 0.1, hb * 0.1], [ha * 0.3, -hb * 0.2]);
    linef(g, [ha * 0.3, -hb * 0.2], [ha * 0.5, hb * 0.16]);
    // luce di segnalazione sulla sfera più alta
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.3, -hb * 0.24 - 10.5, 1.5, 0, Math.PI * 2); g.fill();
    void cyTop;
  } else if (style === 3) {
    // fonderia con bagliore del forno
    const bha = ha * 0.84, bhb = hb * 0.86, h = 24;
    shadowDiamond(g, 13, 6, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, shade(body, 0.92), { top: roof, foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 2, winOpts(4, 2, v + 9));
    // porta del forno con bagliore
    g.fillStyle = '#1e1a16';
    g.beginPath(); g.ellipse(ha * 0.12, h * 0.7, 9, 7, 0, 0, Math.PI * 2); g.fill();
    const glow = g.createRadialGradient(ha * 0.12, h * 0.7, 1, ha * 0.12, h * 0.7, 8);
    glow.addColorStop(0, 'rgba(255, 208, 110, 0.95)');
    glow.addColorStop(1, 'rgba(220, 90, 40, 0)');
    g.fillStyle = glow;
    g.beginPath(); g.ellipse(ha * 0.12, h * 0.7, 8, 6, 0, 0, Math.PI * 2); g.fill();
    stack(-bha * 0.46, cyTop + 4, 6, 34);
    cylinder(g, bha * 0.6, 0, 7, 14, [170, 176, 180], { cap: [200, 206, 210] });
  } else if (style === 4) {
    // stabilimento di montaggio con grande capannone
    const bha = ha * 0.9, bhb = hb * 0.86, h = 20;
    shadowDiamond(g, 13, 6, bha * 1.06, bhb * 1.06);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    g.fillStyle = 'rgba(60, 66, 74, 0.9)';
    quad(g, [
      facePoint(1, 0, 0, bha, bhb, h, 0.3, 0.3), facePoint(1, 0, 0, bha, bhb, h, 0.7, 0.3),
      facePoint(1, 0, 0, bha, bhb, h, 0.7, 1), facePoint(1, 0, 0, bha, bhb, h, 0.3, 1),
    ]);
    g.fill();
    hazardStripes(g, 0, 0, bha, bhb, h, 0.3, 0.7, 0.26);
    windowGrid(g, 0, 0, bha, bhb, h, 6, 1, winOpts(6, 1, v + 11, 0.12));
    drawBox(g, 0, cyTop, bha * 0.94, bhb * 0.94, 2.2, shade(body, 1.06), { top: roof });
    stack(bha * 0.66, cyTop + 2, 4.4, 26);
    smallTruck(g, ha * 0.5, hb * 0.42, v);
    if (rich) signBoard(g, -bha * 0.1, cyTop - 9, 20, 6, [214, 74, 62]);
  } else if (style === 5) {
    // segheria con cataste di tronchi
    const bha = ha * 0.64, bhb = hb * 0.8, h = 15;
    shadowDiamond(g, 8, 2, ha * 0.88, hb * 0.88);
    const cyTop = drawBox(g, -ha * 0.24, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, -ha * 0.24, 0, bha, bhb, h, 3, 1, winOpts(3, 1, v + 12));
    gableRoof(g, -ha * 0.24, cyTop, bha * 1.05, bhb * 1.05, 7, roof, false);
    // tronchi impilati
    g.strokeStyle = '#9a6c42';
    g.lineWidth = 3;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) {
      const lx = ha * 0.24 + k * 8 + r * 4;
      const ly = hb * 0.2 + r * 4.4 - k * 2;
      linef(g, [lx, ly], [lx + 12, ly + 6]);
    }
    stack(-bha * 0.4, cyTop + 2, 4, 24);
  } else if (style === 6) {
    // stabilimento alimentare con silos e camion
    const bha = ha * 0.7, bhb = hb * 0.84, h = 19;
    shadowDiamond(g, 13, 5, ha * 0.88, hb * 0.88);
    const cyTop = drawBox(g, -ha * 0.14, 0, bha, bhb, h, body, { top: roof, foundation: baseCol });
    windowGrid(g, -ha * 0.14, 0, bha, bhb, h, 4, 2, winOpts(4, 2, v + 13));
    for (const [ox, oy] of [[ha * 0.4, -hb * 0.2], [ha * 0.56, hb * 0.12]] as [number, number][]) cylinder(g, ox, oy, 7, 22, [206, 210, 214], { cap: [172, 178, 184] });
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.4, -hb * 0.2 - 23.4, 1.5, 0, Math.PI * 2); g.fill();
    smallTruck(g, ha * 0.5, hb * 0.44, v + 2);
    if (rich) signBoard(g, -ha * 0.14, cyTop - 9, 18, 6, [58, 152, 104]);
    void cyTop;
  } else {
    // tessitura con tetto a due falde e abbaini
    const bha = ha * 0.74, bhb = hb * 0.84, h = 20;
    shadowDiamond(g, 13, 5, ha * 0.88, hb * 0.88);
    const cyTop = drawBox(g, 0, 0, bha, bhb, h, body, { foundation: baseCol });
    windowGrid(g, 0, 0, bha, bhb, h, 4, 3, winOpts(4, 3, v + 14));
    gableRoof(g, 0, cyTop, bha * 1.04, bhb * 1.04, 9, roof, true);
    for (const ox of [-bha * 0.36, bha * 0.36]) drawBox(g, ox, cyTop - 4, 5, 3.4, 5, shade(body, 1.04), { top: roof });
    stack(bha * 0.2, cyTop + 2, 4, 26);
    if (rich) signBoard(g, -bha * 0.1, cyTop - 9, 18, 5.5, [182, 116, 58]);
  }
}

/** Impianti grandi (livelli 3 e 4): 8 stili x 2 fasce di pregio. */
function plant(g: G, ha: number, hb: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const bodies: RGB[] = [[154, 150, 142], [170, 142, 112], [128, 134, 142], [160, 152, 130], [142, 160, 150], [176, 158, 122], [134, 144, 136], [166, 134, 100]];
  const body = bodies[style];
  const baseCol = mixc(body, DETAILS.foundationColor, DETAILS.foundationMix);
  plinth(g, ha, hb, [178, 172, 156], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.12) => ({
    dark: [76, 96, 114] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.4, seed, padT: 0.1, padV,
  });
  const stack = (x: number, yBase: number, rx: number, hh: number) => {
    cylinder(g, x, yBase, rx, hh, [140, 96, 84], { bands: true, cap: [56, 50, 48] });
    smoke(g, x, yBase - hh - 6, rx * 1.5);
    // luce di segnalazione in cima alla ciminiera
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(x, yBase - hh - 1.4, 1.6, 0, Math.PI * 2); g.fill();
  };
  const sawRoof = (x: number, yTop: number, n: number, step: number) => {
    for (let k = 0; k < n; k++) {
      const ox = x + (k - (n - 1) / 2) * step;
      g.fillStyle = css([110 - k * 4, 116 - k * 3, 120]);
      quad(g, [[ox, yTop + hb * 0.08], [ox + step * 0.7, yTop - 7], [ox + step * 0.7, yTop + 1], [ox, yTop + hb * 0.1 + 5]]);
      g.fill();
    }
  };
  if (style === 0) {
    // raffineria con torri e tubazioni
    shadowDiamond(g, 8, 2.4, ha * 0.86, hb * 0.86);
    const t1 = drawBox(g, -ha * 0.2, 0, ha * 0.62, hb * 0.62, 20, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.2, 0, ha * 0.62, hb * 0.62, 20, 3, 2, winOpts(3, 2, v + 2));
    if (rich) drawBox(g, -ha * 0.52, -hb * 0.34, ha * 0.3, hb * 0.3, 12, mixc(body, [124, 130, 138], 0.5), { top: [100, 106, 112] });
    drawBox(g, ha * 0.46, hb * 0.2, ha * 0.26, hb * 0.26, 11, mixc(body, [124, 130, 138], 0.5), { top: [100, 106, 112] });
    for (const [ox, oy, r, hh] of [[ha * 0.3, -hb * 0.3, 7, 34], [ha * 0.56, -hb * 0.06, 6, 26], [ha * 0.08, -hb * 0.46, 5, 22]] as [number, number, number, number][]) {
      cylinder(g, ox, oy, r, hh, [186, 192, 196], { cap: [214, 220, 224], bands: true });
    }
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.3, -hb * 0.3 - 35.4, 1.6, 0, Math.PI * 2); g.fill();
    // tubazioni e torcia
    g.strokeStyle = 'rgba(150, 156, 164, 0.95)';
    g.lineWidth = 2;
    linef(g, [-ha * 0.1, hb * 0.1], [ha * 0.3, -hb * 0.26]);
    linef(g, [ha * 0.3, -hb * 0.26], [ha * 0.56, 0]);
    g.strokeStyle = '#8a9098';
    g.lineWidth = 2.2;
    linef(g, [-ha * 0.6, -hb * 0.2], [-ha * 0.6, -hb * 0.2 - 34]);
    g.fillStyle = 'rgba(255, 180, 80, 0.9)';
    g.beginPath(); g.arc(-ha * 0.6, -hb * 0.2 - 37, 3.2, 0, Math.PI * 2); g.fill();
    void t1;
  } else if (style === 1) {
    // grande opificio con tre ciminiere
    shadowDiamond(g, 8, 2.4, ha * 0.88, hb * 0.88);
    const t1 = drawBox(g, 0, 0, ha * 0.84, hb * 0.8, 22, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, 0, 0, ha * 0.84, hb * 0.8, 22, 5, 2, winOpts(5, 2, v + 4));
    sawRoof(0, t1, 3, ha * 0.28);
    stack(-ha * 0.56, t1 + 3, 4.8, 36);
    stack(-ha * 0.2, t1 + 4, 4, 28);
    stack(ha * 0.6, 0, 5, 26);
  } else if (style === 2) {
    // impianto chimico con sfere e torri di distillazione
    shadowDiamond(g, 6, 2, ha * 0.86, hb * 0.86);
    const t1 = drawBox(g, -ha * 0.3, -hb * 0.1, ha * 0.4, hb * 0.5, 18, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.3, -hb * 0.1, ha * 0.4, hb * 0.5, 18, 2, 2, winOpts(2, 2, v + 6));
    for (const [ox, oy, r] of [[ha * 0.2, -hb * 0.2, 10], [ha * 0.46, hb * 0.14, 8], [ha * 0.04, hb * 0.42, 7]] as [number, number, number][]) {
      const gr = g.createRadialGradient(ox - r * 0.3, oy - r * 0.5, r * 0.2, ox, oy, r);
      gr.addColorStop(0, '#f4f6f8');
      gr.addColorStop(0.5, '#c8ced4');
      gr.addColorStop(1, '#7a848e');
      g.fillStyle = gr;
      g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(60, 70, 80, 0.4)';
      g.fillRect(ox - 1.4, oy + r - 1, 2.8, 6);
    }
    cylinder(g, ha * 0.56, -hb * 0.4, 6, 30, [186, 192, 196], { cap: [214, 220, 224], bands: true });
    roofValve(g, ha * 0.56 + 6, -hb * 0.4, 1.5);
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.56, -hb * 0.4 - 31.5, 1.6, 0, Math.PI * 2); g.fill();
    cylinder(g, -ha * 0.62, hb * 0.1, 4.5, 34, [160, 104, 90], { bands: true, cap: [56, 50, 48] });
    smoke(g, -ha * 0.62, hb * 0.1 - 40, 7);
    void t1;
  } else if (style === 3) {
    // acciaieria con altoforno
    shadowDiamond(g, 8, 2.4, ha * 0.86, hb * 0.86);
    const t1 = drawBox(g, -ha * 0.2, 0, ha * 0.56, hb * 0.62, 18, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.2, 0, ha * 0.56, hb * 0.62, 18, 3, 2, winOpts(3, 2, v + 8));
    // altoforno a torre con incamiciatura
    cylinder(g, ha * 0.36, hb * 0.2, 11, 40, [150, 104, 90], { bands: true, cap: [70, 60, 56] });
    g.strokeStyle = 'rgba(90, 96, 104, 0.9)';
    g.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) linef(g, [ha * 0.12, hb * 0.02 - k * 9], [ha * 0.6, hb * 0.36 - k * 9]);
    g.fillStyle = 'rgba(255, 160, 70, 0.85)';
    g.beginPath(); g.arc(ha * 0.36, hb * 0.2 - 42, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.36, hb * 0.2 - 46.4, 1.6, 0, Math.PI * 2); g.fill();
    smoke(g, ha * 0.36, hb * 0.2 - 48, 8);
    void t1;
  } else if (style === 4) {
    // deposito petrolifero con serbatoi cilindrici
    fillDiamond(g, 0, 0, ha * 0.9, hb * 0.9, 'rgba(186, 178, 158, 0.95)');
    for (const [ox, oy, r, hh] of [[-ha * 0.36, -hb * 0.2, 12, 18], [ha * 0.32, -hb * 0.1, 10, 15], [-ha * 0.02, hb * 0.34, 9, 14]] as [number, number, number, number][]) {
      cylinder(g, ox, oy, r, hh, [196, 202, 206], { cap: [224, 228, 232] });
      g.strokeStyle = 'rgba(90, 100, 110, 0.5)';
      g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(ox, oy - hh * 0.5, r, r * 0.45, 0, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = 'rgba(120, 128, 136, 0.9)';
    g.lineWidth = 1.8;
    linef(g, [-ha * 0.36, 0], [-ha * 0.02, hb * 0.22]);
    linef(g, [-ha * 0.02, hb * 0.22], [ha * 0.32, hb * 0.04]);
    // edificio uffici
    const t1 = drawBox(g, ha * 0.5, -hb * 0.4, ha * 0.22, hb * 0.22, 12, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, ha * 0.5, -hb * 0.4, ha * 0.22, hb * 0.22, 12, 2, 2, winOpts(2, 2, v + 10, 0.16));
    g.fillStyle = DETAILS.antennaTip;
    g.beginPath(); g.arc(ha * 0.5, t1 - 1.4, 1.5, 0, Math.PI * 2); g.fill();
    void t1;
  } else if (style === 5) {
    // cementificio con silos e nastro
    shadowDiamond(g, 8, 2.4, ha * 0.88, hb * 0.88);
    const t1 = drawBox(g, -ha * 0.2, 0, ha * 0.6, hb * 0.62, 15, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.2, 0, ha * 0.6, hb * 0.62, 15, 3, 1, winOpts(3, 1, v + 12));
    for (const [ox, oy, r, hh] of [[ha * 0.34, -hb * 0.26, 7, 34], [ha * 0.56, -hb * 0.02, 6, 28], [ha * 0.14, -hb * 0.42, 5.5, 24]] as [number, number, number, number][]) {
      cylinder(g, ox, oy, r, hh, [200, 204, 208], { cap: [170, 176, 182] });
    }
    g.strokeStyle = 'rgba(130, 136, 142, 0.95)';
    g.lineWidth = 2.4;
    linef(g, [0, -12], [ha * 0.34, -hb * 0.26 - 22]);
    stack(-ha * 0.5, t1 + 4, 4.6, 36);
  } else if (style === 6) {
    // centrale con torri di raffreddamento
    shadowDiamond(g, 8, 2.4, ha * 0.86, hb * 0.86);
    const t1 = drawBox(g, -ha * 0.2, hb * 0.1, ha * 0.6, hb * 0.6, 20, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.2, hb * 0.1, ha * 0.6, hb * 0.6, 20, 3, 2, winOpts(3, 2, v + 14));
    for (const [ox, oy] of [[ha * 0.34, -hb * 0.26], [ha * 0.62, -hb * 0.06]] as [number, number][]) {
      // tronco di cono
      const r0 = 11, r1 = 7.5, hh = 26;
      const gr = g.createLinearGradient(ox - r0, 0, ox + r0, 0);
      gr.addColorStop(0, '#b0b8c0');
      gr.addColorStop(0.4, '#e6ebf0');
      gr.addColorStop(1, '#8a949e');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(ox - r1, oy - hh);
      g.lineTo(ox - r0, oy);
      g.ellipse(ox, oy, r0, r0 * 0.45, 0, Math.PI, 0, true);
      g.lineTo(ox + r1, oy - hh);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(40, 50, 60, 0.5)';
      g.beginPath(); g.ellipse(ox, oy - hh, r1, r1 * 0.45, 0, 0, Math.PI * 2); g.fill();
      smoke(g, ox, oy - hh - 4, 8);
    }
    stack(-ha * 0.56, t1 + 2, 4.4, 34);
  } else {
    // grande stabilimento con capannone e due ciminiere
    shadowDiamond(g, 8, 2.4, ha * 0.9, hb * 0.9);
    const t1 = drawBox(g, -ha * 0.08, 0, ha * 0.8, hb * 0.8, 22, body, { top: [108, 112, 112], foundation: baseCol });
    windowGrid(g, -ha * 0.08, 0, ha * 0.8, hb * 0.8, 22, 5, 2, winOpts(5, 2, v + 16));
    sawRoof(-ha * 0.08, t1, 4, ha * 0.26);
    const t2 = drawBox(g, ha * 0.64, hb * 0.22, ha * 0.28, hb * 0.28, 12, mixc(body, [124, 130, 138], 0.5), { top: [100, 106, 112] });
    windowGrid(g, ha * 0.64, hb * 0.22, ha * 0.28, hb * 0.28, 12, 2, 1, winOpts(2, 1, v + 18, 0.18));
    stack(-ha * 0.7, hb * 0.0, 4.5, 38);
    stack(-ha * 0.44, -hb * 0.3, 3.6, 28);
    void t2;
  }
}

const zonePainters: Record<ZoneType, Record<number, (g: G, ha: number, hb: number, v: number) => void>> = {
  r: { 1: (g, ha, hb, v) => house(g, ha, hb, 1, v), 2: (g, ha, hb, v) => house(g, ha, hb, 2, v), 3: apartment, 4: resTower },
  c: { 1: shop, 2: officeMid, 3: officeTower, 4: officeTower },
  i: { 1: warehouse, 2: factory, 3: plant, 4: plant },
};

const ZONE_RISE: Record<ZoneType, number[]> = {
  r: [0, 26, 38, 60, 116],
  c: [0, 36, 68, 108, 140],
  i: [0, 36, 64, 86, 92],
};

/** Varianti per zona e livello: 8 stili x 2 fasce di pregio x 10 temi = 160 edifici diversi. */
export const ZONE_STYLES = 8;
export const ZONE_RICH_BANDS = 2;
export const ZONE_THEMES = 10;
export const ZONE_VARIANTS = ZONE_STYLES * ZONE_RICH_BANDS * ZONE_THEMES;

/** Ingrandimento del disegno degli edifici di zona: riempiono meglio il lotto (come nel gioco). */
const ZONE_FILL = 1.12;

/** Indice di variante da stile (0..7), fascia di pregio e tema (0..9): 0..159. */
export function zoneVariant(style: number, rich: boolean, theme: number): number {
  const s = ((Math.round(style) % ZONE_STYLES) + ZONE_STYLES) % ZONE_STYLES;
  const t = ((Math.round(theme) % ZONE_THEMES) + ZONE_THEMES) % ZONE_THEMES;
  return s + (rich ? ZONE_STYLES : 0) + t * ZONE_STYLES * ZONE_RICH_BANDS;
}

/** Stile di base (0..7) di una variante. */
export function variantStyle(v: number): number {
  return ((Math.round(v) % ZONE_STYLES) + ZONE_STYLES) % ZONE_STYLES;
}

/** Fascia di pregio (modesta o ricca) di una variante. */
export function variantRich(v: number): boolean {
  const k = ((Math.round(v) % (ZONE_STYLES * ZONE_RICH_BANDS)) + ZONE_STYLES * ZONE_RICH_BANDS) % (ZONE_STYLES * ZONE_RICH_BANDS);
  return k >= ZONE_STYLES;
}

/** Tema di colore (0..9) di una variante. */
export function variantTheme(v: number): number {
  const base = ZONE_STYLES * ZONE_RICH_BANDS;
  return Math.floor(Math.round(v) / base) % ZONE_THEMES;
}

export function getZoneSprite(zone: ZoneType, level: number, variant: number, night = false, lod = 0): Sprite {
  const lvl = Math.max(1, Math.min(4, level));
  const vr = ((variant % ZONE_VARIANTS) + ZONE_VARIANTS) % ZONE_VARIANTS;
  const crisp = lod === 1;
  const key = `zone:${zone}:${lvl}:${vr}${night ? ':n' : ''}${lodSuffix(crisp)}`;
  const store = crisp ? crispCache : cache;
  let sp = store.get(key);
  if (!sp) {
    const ov = night ? null : getOverride(zoneOverrideKey(zone, lvl, vr));
    if (ov) {
      sp = makeOverrideSprite(ov, HB);
    } else {
      const painter = zonePainters[zone][lvl] ?? zonePainters[zone][1];
      // la variante comprende stile, fascia di pregio e tema di colore (0..159)
      sp = makeSprite(HA, HB, ZONE_RISE[zone][lvl] ?? 60, (g, ha, hb) => {
        withNight(night, () => withTheme(variantTheme(vr), () => withBake(zone, vr, () => painter(g, ha * ZONE_FILL, hb * ZONE_FILL, vr))));
      }, 0, 0, 0, 0, 1, true, lodScale(crisp));
    }
    store.set(key, sp);
  }
  return sp;
}

// ============================================================================
//  EDIFICI SPECIALI
// ============================================================================

function drawCoal(g: G, ha: number, hb: number) {
  const body = hex('#6b5b4b');
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#8e8a80');
  shadowDiamond(g, 13, 8, ha * 0.9, hb * 0.9);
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
  shadowDiamond(g, 13, 6, ha * 0.88, hb * 0.88);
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
  shadowDiamond(g, 13, 8, ha * 0.88, hb * 0.88);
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
  shadowDiamond(g, 12, 5, ha * 0.85, hb * 0.85);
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
  g.strokeStyle = EFFECTS.flagPole; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke();
  g.fillStyle = css(flag);
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + 10, y - h + 3);
  g.lineTo(x, y - h + 7);
  g.closePath();
  g.fill();
  // piega della stoffa in ombra
  g.strokeStyle = EFFECTS.flagShade; g.lineWidth = 0.9;
  g.beginPath(); g.moveTo(x + 0.6, y - h + 3.4); g.lineTo(x + 7.4, y - h + 2.6); g.stroke();
}

function drawPolice(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#a8a49a');
  shadowDiamond(g, 12, 5, ha * 0.85, hb * 0.85);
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
  flagpole(g, ha * 0.62, hb * 0.1, 26, EFFECTS.flagCloth);
  // stella bianca stilizzata
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.arc(0, t - 1, 2.4, 0, Math.PI * 2); g.fill();
}

function drawFire(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#aaa59a');
  shadowDiamond(g, 12, 5, ha * 0.85, hb * 0.85);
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
  shadowDiamond(g, 13, 7, ha * 0.86, hb * 0.86);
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
  shadowDiamond(g, 12, 5, ha * 0.84, hb * 0.84);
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
  shadowDiamond(g, 13, 8, ha * 0.85, hb * 0.85);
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
  shadowDiamond(g, 13, 6, ha * 0.85, hb * 0.85);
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
  shadowDiamond(g, 13, 6, ha * 0.6, hb * 0.6);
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
  shadowDiamond(g, 12, 5, ha * 0.72, hb * 0.72);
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

/** Fermata dell'autobus: pensilina, palo e cartello. */
function drawBusStop(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#b9b3a6');
  fillDiamond(g, 0, 0, ha * 0.8, hb * 0.8, '#d8d2c4');
  shadowDiamond(g, 10, 4, ha * 0.6, hb * 0.6);
  // pensilina blu
  g.fillStyle = '#3a6ea8';
  quad(g, [[-ha * 0.5, hb * 0.12 - 14], [-ha * 0.16, -hb * 0.22 - 14], [ha * 0.5, hb * 0.12 - 14], [ha * 0.16, hb * 0.46 - 14]]);
  g.fill();
  g.strokeStyle = '#22456e';
  g.lineWidth = 1.4;
  g.stroke();
  // pali della pensilina
  g.strokeStyle = '#8a8f96';
  g.lineWidth = 2;
  for (const [x, y] of [[-ha * 0.4, hb * 0.12], [ha * 0.4, hb * 0.12]] as P[]) {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 14); g.stroke();
  }
  // panca
  g.fillStyle = '#a1887f';
  g.fillRect(-ha * 0.2, -hb * 0.1, ha * 0.36, 2.6);
  // palo del cartello
  g.strokeStyle = '#6c7078';
  g.lineWidth = 1.8;
  g.beginPath(); g.moveTo(ha * 0.62, hb * 0.22); g.lineTo(ha * 0.62, hb * 0.22 - 22); g.stroke();
  g.fillStyle = '#e0a23a';
  g.beginPath(); g.arc(ha * 0.62, hb * 0.22 - 24, 5.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3b2a12';
  g.fillRect(ha * 0.62 - 2.6, hb * 0.22 - 26, 5.2, 4);
}

/** Subway-to-Rail: raccordo tra il binario sotterraneo e la rotaia in superficie. */
function drawSubwayLink(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#a8a4b4');
  // binario in superficie
  g.fillStyle = '#6d5a44';
  quad(g, [[-ha * 0.8, hb * 0.06], [-ha * 0.28, -hb * 0.44], [-ha * 0.14, -hb * 0.36], [-ha * 0.66, hb * 0.14]]);
  g.fill();
  g.strokeStyle = '#c9c4ba';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-ha * 0.76, hb * 0.1); g.lineTo(-ha * 0.24, -hb * 0.42);
  g.stroke();
  // scala verso la metropolitana
  shadowDiamond(g, 12, 4, ha * 0.56, hb * 0.56);
  g.fillStyle = '#4a4458';
  g.beginPath(); g.ellipse(ha * 0.14, hb * 0.14, ha * 0.34, hb * 0.2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a6aa8';
  g.fillRect(ha * 0.14 - 3, hb * 0.14 - 20, 6, 20);
  // cartello viola
  g.fillStyle = '#7a6aa8';
  g.beginPath(); g.arc(ha * 0.5, hb * 0.02 - 16, 6.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 9px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('S', ha * 0.5, hb * 0.02 - 16);
}

/** On-ramp: rampa d'accesso alla superstrada con spalle, guardrail e pilastri. */
function drawOnRamp(g: G, ha: number, hb: number) {
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#4d5159');
  // corsia inclinata verso la superstrada
  g.fillStyle = '#3e4249';
  quad(g, [[-ha * 0.72, hb * 0.16], [-ha * 0.2, -hb * 0.42], [ha * 0.72, -hb * 0.1], [ha * 0.2, hb * 0.48]]);
  g.fill();
  // linea gialla centrale
  g.strokeStyle = 'rgba(232, 200, 74, 0.95)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-ha * 0.44, hb * 0.14); g.lineTo(ha * 0.44, -hb * 0.14);
  g.stroke();
  // spalle in cemento e guardrail
  g.strokeStyle = '#cfd4da';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-ha * 0.72, hb * 0.16 - 3); g.lineTo(ha * 0.2, hb * 0.48 - 3);
  g.moveTo(-ha * 0.2, -hb * 0.42 - 3); g.lineTo(ha * 0.72, -hb * 0.1 - 3);
  g.stroke();
  // pilastri
  g.fillStyle = '#9aa0a8';
  for (const [x, y] of [[-ha * 0.3, hb * 0.3], [ha * 0.36, -hb * 0.02]] as P[]) g.fillRect(x - 1.6, y - 8, 3.2, 8);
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
  shadowDiamond(g, 13, 6, ha * 0.6, hb * 0.6);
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
  shadowDiamond(g, 12, 5, ha * 0.82, hb * 0.82);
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
  shadowDiamond(g, 13, 7, ha * 0.86, hb * 0.86);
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
  shadowDiamond(g, 13, 6, ha * 0.9, hb * 0.9);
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
  shadowDiamond(g, 13, 8, ha * 0.86, hb * 0.86);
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
  shadowDiamond(g, 13, 6, ha * 0.86, hb * 0.86);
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
  shadowDiamond(g, 13, 5, ha * 0.85, hb * 0.85);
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
  shadowDiamond(g, 12, 5, ha * 0.85, hb * 0.85);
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
  shadowDiamond(g, 13, 8, ha * 0.7, hb * 0.7);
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
  shadowDiamond(g, 13, 8, ha * 0.86, hb * 0.86);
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
  shadowDiamond(g, 13, 6, ha * 0.84, hb * 0.84);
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
  shadowDiamond(g, 13, 8, ha * 0.6, hb * 0.6);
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
  shadowDiamond(g, 13, 8, ha * 0.72, hb * 0.72);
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

function drawTreatment(g: G, ha: number, hb: number) {
  // impianto di trattamento acque: vasche circolari e edificio di servizio
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#93a8a4');
  fillDiamond(g, 0, 0, ha * 0.87, hb * 0.87, '#a6bab4');
  shadowDiamond(g, 13, 6, ha * 0.84, hb * 0.84);
  const basins: [number, number, number][] = [[-ha * 0.36, hb * 0.1, 0.22], [ha * 0.22, -hb * 0.06, 0.2]];
  for (const [x, y, r] of basins) {
    g.fillStyle = '#6c7d7a';
    g.beginPath(); g.ellipse(x, y, ha * r, hb * r, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5fc4e8';
    g.beginPath(); g.ellipse(x, y - 3, ha * r * 0.82, hb * r * 0.82, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(230, 248, 255, 0.65)'; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(x, y - 3, ha * r * 0.5, hb * r * 0.5, 0, 0, Math.PI * 2); g.stroke();
  }
  const body: RGB = [206, 220, 214];
  const t = drawBox(g, -ha * 0.1, -hb * 0.46, ha * 0.4, hb * 0.34, 16, body, { top: [96, 150, 140] });
  windowGrid(g, -ha * 0.1, -hb * 0.46, ha * 0.4, hb * 0.34, 16, 3, 1, { dark: [72, 108, 120], lit: [255, 232, 160], litChance: 0.35, seed: 211, padT: 0.1, padV: 0.2 });
  g.fillStyle = '#2f8a7c';
  g.fillRect(-ha * 0.1 - 6, t - 2, 12, 3);
  tree(g, ha * 0.6, hb * 0.24, 7, 1);
}

function drawDesalination(g: G, ha: number, hb: number) {
  // dissalatore sulla costa: capannone, vasche a gradoni e condotta verso il mare
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#b9c2c2');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#cfd8d6');
  shadowDiamond(g, 13, 8, ha * 0.82, hb * 0.82);
  const body: RGB = [196, 214, 222];
  const t = drawBox(g, -ha * 0.2, -hb * 0.14, ha * 0.42, hb * 0.38, 20, body, { top: [120, 160, 180] });
  windowGrid(g, -ha * 0.2, -hb * 0.14, ha * 0.42, hb * 0.38, 20, 4, 1, { dark: [66, 104, 124], lit: [255, 232, 160], litChance: 0.3, seed: 231, padT: 0.08, padV: 0.24 });
  for (let k = 0; k < 3; k++) {
    const vx = ha * 0.1 + k * 9, vy = hb * 0.16 + k * 6;
    g.fillStyle = '#8a9a9e';
    g.beginPath(); g.ellipse(vx, vy, 14, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = k % 2 ? '#7fd8f4' : '#9ee6f8';
    g.beginPath(); g.ellipse(vx, vy - 2, 11, 6, 0, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#2f78b4'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(-ha * 0.55, hb * 0.44); g.lineTo(ha * 0.28, hb * 0.62); g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, 0.3)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-ha * 0.55, hb * 0.44 - 2); g.lineTo(ha * 0.28, hb * 0.62 - 2); g.stroke();
  cylinder(g, -ha * 0.44, -hb * 0.2, 6, 22, [188, 200, 206], { bands: true, cap: [110, 128, 138] });
  void t;
}

function drawMicrowave(g: G, ha: number, hb: number) {
  // centrale a microonde: piatto ricevente inclinato e fabbricato di conversione
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#c8ced2');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#dde3e6');
  shadowDiamond(g, 13, 8, ha * 0.84, hb * 0.84);
  const body: RGB = [214, 224, 232];
  const t = drawBox(g, ha * 0.16, hb * 0.12, ha * 0.36, hb * 0.34, 18, body, { top: [140, 158, 176] });
  windowGrid(g, ha * 0.16, hb * 0.12, ha * 0.36, hb * 0.34, 18, 4, 2, { dark: [76, 100, 130], lit: [255, 236, 170], litChance: 0.45, seed: 241, padT: 0.08, padV: 0.14 });
  const px = -ha * 0.22, py = -hb * 0.08;
  cylinder(g, px, py, 7, 30, [176, 186, 196], { cap: [128, 140, 152] });
  g.save();
  g.translate(px, py - 34);
  g.rotate(-0.55);
  g.fillStyle = '#e8eef2';
  g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8a98a8'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#5a6a80';
  g.beginPath(); g.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#b6c2ce'; g.lineWidth = 1.4;
  for (const dx of [-15, -5, 5, 15]) { g.beginPath(); g.moveTo(dx, -7); g.lineTo(dx * 0.4, 0); g.stroke(); }
  g.restore();
  g.fillStyle = 'rgba(150, 220, 255, 0.16)';
  g.beginPath(); g.moveTo(px - 6, py - 36); g.lineTo(px - 16, py - 96); g.lineTo(px + 16, py - 96); g.lineTo(px + 6, py - 36); g.closePath(); g.fill();
  void t;
}

function drawWte(g: G, ha: number, hb: number) {
  // termovalorizzatore: forno, caldaia, camino con vapore e nastro dei rifiuti
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#9c9e9a');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#adafa8');
  shadowDiamond(g, 13, 8, ha * 0.84, hb * 0.84);
  const body: RGB = [166, 176, 182];
  const t = drawBox(g, -ha * 0.18, -hb * 0.14, ha * 0.5, hb * 0.44, 22, mixc(body, [196, 204, 208], 0.4), { top: [110, 122, 130] });
  windowGrid(g, -ha * 0.18, -hb * 0.14, ha * 0.5, hb * 0.44, 22, 4, 2, { dark: [70, 92, 104], lit: [255, 214, 130], litChance: 0.38, seed: 251, padT: 0.08, padV: 0.14 });
  g.fillStyle = 'rgba(255, 150, 60, 0.92)';
  g.beginPath(); g.ellipse(-ha * 0.18, -hb * 0.14 - 9, 8, 4, 0, 0, Math.PI * 2); g.fill();
  cylinder(g, ha * 0.42, hb * 0.16, 10, 28, [150, 166, 176], { bands: true, cap: [108, 122, 132] });
  cylinder(g, ha * 0.56, -hb * 0.18, 6, 46, [136, 144, 150], { bands: true, cap: [76, 82, 88] });
  smoke(g, ha * 0.56, -hb * 0.18 - 46, 8);
  g.strokeStyle = '#59636c'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-ha * 0.68, hb * 0.36); g.lineTo(-ha * 0.4, hb * 0.24); g.stroke();
  drawBox(g, -ha * 0.66, hb * 0.42, 8, 5, 6, [96, 104, 110], { top: [72, 78, 84] });
  void t;
}

function drawJail(g: G, ha: number, hb: number) {
  // carcere: recinto di cemento, torre di guardia e finestre con sbarre
  fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, '#9a9ca0');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#b0b2b4');
  shadowDiamond(g, 13, 7, ha * 0.82, hb * 0.82);
  const body: RGB = [146, 150, 156];
  const accent: RGB = [63, 68, 80];
  const t = civicBox(g, ha, hb, body, accent, 24, { roof: [96, 100, 108] });
  // sbarre alle finestre
  g.strokeStyle = 'rgba(40, 44, 54, 0.85)';
  g.lineWidth = 1.2;
  for (let k = -3; k <= 3; k++) {
    const bx = k * 4;
    g.beginPath(); g.moveTo(bx - ha * 0.22, t + 17); g.lineTo(bx - ha * 0.22, t + 22); g.stroke();
  }
  // torre di guardia
  const tx = ha * 0.44, ty = -hb * 0.34;
  cylinder(g, tx, ty, 6, 30, [120, 124, 132], { cap: [78, 82, 92] });
  g.fillStyle = '#3a3f4a';
  g.fillRect(tx - 8, ty - 40, 16, 8);
  g.fillStyle = 'rgba(255, 232, 160, 0.85)';
  g.fillRect(tx - 5, ty - 38, 3, 4);
  g.fillRect(tx + 2, ty - 38, 3, 4);
  // recinzione e cancello
  g.strokeStyle = 'rgba(64, 68, 78, 0.8)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-ha * 0.82, hb * 0.22); g.lineTo(-ha * 0.3, hb * 0.5);
  g.moveTo(-ha * 0.82, hb * 0.22); g.lineTo(-ha * 0.82, hb * 0.02);
  g.stroke();
  drawBox(g, -ha * 0.56, hb * 0.36, 5, 3, 5, [70, 74, 84], { top: [52, 56, 64] });
  flagpole(g, -ha * 0.62, -hb * 0.3, 28, [70, 90, 150]);
}

function drawCollege(g: G, ha: number, hb: number) {
  // college: palazzo con colonne, timpano e campanile
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#bfc2be');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#d0d2cc');
  shadowDiamond(g, 13, 8, ha * 0.84, hb * 0.84);
  const stone: RGB = [214, 210, 200];
  const accent: RGB = [54, 85, 143];
  const t = civicBox(g, ha, hb, stone, accent, 30, { roof: [120, 124, 136] });
  // colonne sul davanti
  for (const side of [0, 1] as const) {
    for (const tt of [0.22, 0.4, 0.58, 0.76]) {
      const a = facePoint(side, 0, 0, ha * 0.7, hb * 0.7, 30, tt, 0.7);
      const b = facePoint(side, 0, 0, ha * 0.7, hb * 0.7, 30, tt, 1);
      g.strokeStyle = css(mixc(stone, [150, 146, 138], 0.5));
      g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
  }
  // timpano blu e timpano
  g.fillStyle = css(accent);
  g.beginPath();
  g.moveTo(-ha * 0.42, t - 2); g.lineTo(0, t - 14); g.lineTo(ha * 0.42, t - 2); g.closePath(); g.fill();
  // campanile con orologio
  const tx = ha * 0.36, ty = -hb * 0.34;
  cylinder(g, tx, ty, 7, 42, [190, 186, 174], { cap: [110, 116, 130] });
  g.fillStyle = '#f4f1e6';
  g.beginPath(); g.arc(tx, ty - 46, 5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a4256'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(tx, ty - 46); g.lineTo(tx, ty - 50); g.moveTo(tx, ty - 46); g.lineTo(tx + 3, ty - 45); g.stroke();
  flagpole(g, -ha * 0.58, hb * 0.2, 26, [54, 85, 143]);
}

function drawSmallPark(g: G, ha: number, hb: number) {
  // parchetto: prato, vialetto e due alberi
  fillDiamond(g, 0, 0, ha * 0.94, hb * 0.94, '#79c06f');
  fillDiamond(g, 0, 0, ha * 0.8, hb * 0.8, '#8ed184');
  g.strokeStyle = 'rgba(232, 224, 200, 0.85)';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(-ha * 0.55, hb * 0.4); g.lineTo(ha * 0.4, -hb * 0.2); g.stroke();
  tree(g, -ha * 0.1, hb * 0.12, 11, 1);
  tree(g, ha * 0.16, -hb * 0.03, 9, 2);
  // panchina
  drawBox(g, -ha * 0.36, -hb * 0.14, 4, 2, 3, [176, 140, 96], { top: [140, 110, 74] });
}

function drawLargePark(g: G, ha: number, hb: number) {
  // parco grande: prato, laghetto, vialetti e alberi
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#74b96c');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#88c97e');
  shadowDiamond(g, 13, 8, ha * 0.82, hb * 0.82);
  // vialetti incrociati
  g.strokeStyle = 'rgba(234, 226, 200, 0.85)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-ha * 0.8, hb * 0.3); g.lineTo(ha * 0.7, -hb * 0.34);
  g.moveTo(-ha * 0.4, -hb * 0.5); g.lineTo(ha * 0.3, hb * 0.56);
  g.stroke();
  // laghetto
  g.fillStyle = '#4fb0d8';
  g.beginPath(); g.ellipse(ha * 0.28, hb * 0.16, 22, 11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(220, 246, 255, 0.55)';
  g.beginPath(); g.ellipse(ha * 0.22, hb * 0.12, 8, 3.4, 0, 0, Math.PI * 2); g.fill();
  tree(g, -ha * 0.36, hb * 0.1, 13, 1);
  tree(g, -ha * 0.1, -hb * 0.24, 11, 2);
  tree(g, ha * 0.12, -hb * 0.3, 10, 1);
  tree(g, -ha * 0.46, -hb * 0.24, 9, 2);
  // gazebo
  cylinder(g, -ha * 0.16, hb * 0.38, 5, 3, [196, 184, 160], { cap: [150, 90, 78] });
}

function drawFountain(g: G, ha: number, hb: number) {
  // fontana: piazza lastricata, vasca circolare e getto
  fillDiamond(g, 0, 0, ha * 0.92, hb * 0.92, '#cbc2ae');
  fillDiamond(g, 0, 0, ha * 0.8, hb * 0.8, '#d8cfba');
  g.strokeStyle = 'rgba(160, 150, 130, 0.6)';
  g.lineWidth = 1.2;
  for (const k of [-0.4, 0, 0.4]) {
    g.beginPath(); g.moveTo(-ha * 0.7, hb * k); g.lineTo(ha * 0.7, -hb * k); g.stroke();
  }
  g.fillStyle = '#9aa0a4';
  g.beginPath(); g.ellipse(0, -4, 26, 13, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5fb4e0';
  g.beginPath(); g.ellipse(0, -6, 22, 10.5, 0, 0, Math.PI * 2); g.fill();
  // zampillo
  g.strokeStyle = 'rgba(230, 248, 255, 0.95)';
  g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(-2, -34, 0, -40); g.stroke();
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(-6, -10); g.quadraticCurveTo(-10, -28, -4, -36); g.moveTo(6, -10); g.quadraticCurveTo(10, -28, 4, -36); g.stroke();
  g.fillStyle = 'rgba(220, 246, 255, 0.6)';
  g.beginPath(); g.ellipse(0, -6, 12, 5, 0, 0, Math.PI * 2); g.fill();
  cylinder(g, 0, -8, 4, 10, [206, 202, 192], { cap: [238, 234, 224] });
}

function drawParkPond(g: G, ha: number, hb: number) {
  // stagno del parco: erba, acqua e canne
  fillDiamond(g, 0, 0, ha * 0.93, hb * 0.93, '#7cc274');
  g.fillStyle = '#3f9ec8';
  g.beginPath(); g.ellipse(0, 2, ha * 0.5, hb * 0.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(214, 244, 255, 0.5)';
  g.beginPath(); g.ellipse(-6, -3, ha * 0.2, hb * 0.16, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(64, 120, 60, 0.9)';
  g.lineWidth = 1.4;
  for (const dx of [-18, -12, 16, 21]) {
    g.beginPath(); g.moveTo(dx, 6); g.lineTo(dx - 1, -8); g.stroke();
  }
  tree(g, -ha * 0.52, -hb * 0.2, 8, 1);
  tree(g, ha * 0.44, -hb * 0.3, 7, 2);
}

function drawPlayground(g: G, ha: number, hb: number) {
  // parco giochi: sabbia, scivolo rosso e altalena
  fillDiamond(g, 0, 0, ha * 0.94, hb * 0.94, '#e0c58a');
  fillDiamond(g, 0, 0, ha * 0.82, hb * 0.82, '#ecd49c');
  shadowDiamond(g, 12, 5, ha * 0.7, hb * 0.7);
  // scivolo
  g.strokeStyle = '#c65a3a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-ha * 0.42, -hb * 0.1); g.lineTo(-ha * 0.1, hb * 0.16); g.stroke();
  g.strokeStyle = '#8a8f98'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-ha * 0.44, -hb * 0.1); g.lineTo(-ha * 0.44, hb * 0.1); g.stroke();
  g.fillStyle = '#e8c84a';
  g.fillRect(-ha * 0.46, -hb * 0.16, 8, 4);
  // altalena
  g.strokeStyle = '#5a6470'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(ha * 0.2, hb * 0.2); g.lineTo(ha * 0.3, -hb * 0.2);
  g.moveTo(ha * 0.6, hb * 0.05); g.lineTo(ha * 0.3, -hb * 0.2);
  g.stroke();
  g.strokeStyle = '#c9a43a'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(ha * 0.32, -hb * 0.18); g.lineTo(ha * 0.32, -hb * 0.02); g.moveTo(ha * 0.46, -hb * 0.18); g.lineTo(ha * 0.46, -hb * 0.04); g.stroke();
  g.fillStyle = '#d94f43';
  g.fillRect(ha * 0.3, -hb * 0.02, 6, 2.4);
  g.fillRect(ha * 0.44, -hb * 0.04, 6, 2.4);
  // pallone
  g.fillStyle = '#4f86c6';
  g.beginPath(); g.arc(-ha * 0.06, hb * 0.34, 4, 0, Math.PI * 2); g.fill();
}

function drawMarina(g: G, ha: number, hb: number) {
  // marina: pontile di legno, barche con alberi e casotto del porto
  fillDiamond(g, 0, 0, ha * 0.94, hb * 0.94, '#4f9ec4');
  fillDiamond(g, 0, 0, ha * 0.86, hb * 0.86, '#62b2d4');
  // pontile
  g.fillStyle = '#b89a6a';
  quad(g, [[-ha * 0.2, hb * 0.5], [ha * 0.7, hb * 0.06], [ha * 0.78, hb * 0.2], [-ha * 0.12, hb * 0.66]]);
  g.fill();
  g.strokeStyle = 'rgba(96, 74, 44, 0.6)'; g.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    const t = (k + 0.5) / 5;
    g.beginPath();
    g.moveTo(-ha * 0.2 + ha * 0.9 * t, hb * 0.5 - hb * 0.44 * t);
    g.lineTo(-ha * 0.12 + ha * 0.9 * t, hb * 0.66 - hb * 0.46 * t);
    g.stroke();
  }
  // barche
  for (const [bx, by, col] of [[-ha * 0.34, hb * 0.02, [236, 238, 240]], [-ha * 0.02, -hb * 0.28, [214, 92, 72]]] as [number, number, RGB][]) {
    g.fillStyle = css(col);
    g.beginPath(); g.ellipse(bx, by, 11, 5, -0.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e8e2d4'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(bx, by - 3); g.lineTo(bx, by - 24); g.stroke();
    g.fillStyle = 'rgba(246, 246, 240, 0.85)';
    g.beginPath(); g.moveTo(bx + 1, by - 22); g.lineTo(bx + 9, by - 6); g.lineTo(bx + 1, by - 6); g.closePath(); g.fill();
  }
  // casotto del porto
  const t = drawBox(g, ha * 0.34, hb * 0.12, ha * 0.2, hb * 0.18, 12, [214, 206, 190], { top: [104, 128, 148] });
  gableRoof(g, ha * 0.34, t, ha * 0.21, hb * 0.19, 6, [104, 128, 148], true);
  // pali del pontile
  g.fillStyle = '#6e5a3c';
  for (const [px, py] of [[-ha * 0.15, hb * 0.55], [ha * 0.3, hb * 0.32], [ha * 0.68, hb * 0.14]] as P[]) g.fillRect(px, py, 3, 8);
}

function drawZoo(g: G, ha: number, hb: number) {
  // zoo: grande recinto verde con laghetto, alberi e ingresso ad arco
  fillDiamond(g, 0, 0, ha * 0.97, hb * 0.97, '#7fbf8c');
  fillDiamond(g, 0, 0, ha * 0.88, hb * 0.88, '#93cf9c');
  shadowDiamond(g, 13, 9, ha * 0.84, hb * 0.84);
  // laghetto
  g.fillStyle = '#4fa8cc';
  g.beginPath(); g.ellipse(-ha * 0.2, hb * 0.12, 20, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(214, 244, 255, 0.5)';
  g.beginPath(); g.ellipse(-ha * 0.24, hb * 0.08, 8, 3, 0, 0, Math.PI * 2); g.fill();
  // recinto
  g.strokeStyle = 'rgba(226, 220, 196, 0.85)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(ha * 0.06, -hb * 0.04, ha * 0.44, hb * 0.44, 0, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const px = ha * 0.06 + Math.cos(a) * ha * 0.44, py = -hb * 0.04 + Math.sin(a) * hb * 0.44;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 7); g.stroke();
  }
  // alberi e rocce
  tree(g, -ha * 0.42, -hb * 0.26, 13, 1);
  tree(g, ha * 0.36, -hb * 0.32, 12, 2);
  tree(g, -ha * 0.44, hb * 0.3, 11, 2);
  tree(g, ha * 0.42, hb * 0.36, 10, 1);
  drawBox(g, ha * 0.1, hb * 0.24, 8, 5, 5, [150, 140, 120], { top: [120, 112, 96] });
  // ingresso ad arco
  const gy = hb * 0.62;
  g.fillStyle = '#c9a86a';
  g.fillRect(-ha * 0.14, gy - 20, 5, 20);
  g.fillRect(ha * 0.14, gy - 20, 5, 20);
  g.beginPath(); g.ellipse(0, gy - 20, 15, 7, 0, Math.PI, 0); g.lineTo(ha * 0.14, gy - 20); g.lineTo(-ha * 0.14, gy - 20); g.closePath(); g.fill();
  g.fillStyle = '#8a5a3c';
  g.fillRect(-ha * 0.05, gy - 26, 10, 5);
}

function drawSportsPark(g: G, ha: number, hb: number) {
  // parco sportivo: campo verde con righe, pista e piccola tribuna
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, '#b0b89c');
  fillDiamond(g, 0, 0, ha * 0.82, hb * 0.82, '#c08a5a');
  fillDiamond(g, 0, 0, ha * 0.66, hb * 0.66, '#6fb46a');
  fillDiamond(g, 0, 0, ha * 0.6, hb * 0.6, '#7fc478');
  // righe del campo
  g.strokeStyle = 'rgba(246, 246, 238, 0.85)';
  g.lineWidth = 1.3;
  g.beginPath(); g.ellipse(0, 0, ha * 0.12, hb * 0.12, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(0, -hb * 0.38); g.lineTo(0, hb * 0.38); g.stroke();
  g.beginPath(); g.moveTo(-ha * 0.44, 0); g.lineTo(ha * 0.44, 0); g.stroke();
  // canestro
  g.strokeStyle = '#a86a3c'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-ha * 0.44, 0); g.lineTo(-ha * 0.44, -18); g.stroke();
  g.fillStyle = '#f2f2ec';
  g.fillRect(-ha * 0.44 - 4, -22, 8, 4);
  // tribuna
  const t = drawBox(g, ha * 0.44, -hb * 0.42, ha * 0.24, hb * 0.16, 12, [204, 200, 190], { top: [160, 156, 150] });
  void t;
  g.fillStyle = 'rgba(198, 74, 62, 0.85)';
  quad(g, [[ha * 0.3, -hb * 0.4], [ha * 0.54, -hb * 0.48], [ha * 0.54, -hb * 0.42], [ha * 0.3, -hb * 0.34]]);
  g.fill();
  flagpole(g, -ha * 0.56, hb * 0.32, 26, [62, 146, 92]);
  tree(g, -ha * 0.6, -hb * 0.24, 9, 1);
}

// ------------------------------------------------------------------ builders
type Painter = (g: G, ha: number, hb: number) => void;

// ============================================================================
//  STILI D'EPOCA (piano catalogo edifici): dieci architetture per famiglia
//  (1850 -> 2035): podio, ali, torre, finestre o vetrate, tetto d'epoca e
//  dettagli propri (camini, pale, pannelli, cupole, guglie, banchine).
// ============================================================================

type EraKit = 'stack' | 'turbine' | 'solar' | 'dish' | 'pylon' | 'tank' | 'basin' | 'mound' | 'burn' | 'park'
  | 'landmark' | 'wheel' | 'civic' | 'transport' | 'port' | 'busstop' | 'plaza';

const ERA_KIT: Record<string, EraKit> = {
  coal: 'stack', oil: 'stack', gas: 'stack', nuclear: 'stack', fusion: 'stack', fusion_plant: 'stack',
  incinerator: 'burn', wte: 'burn', recycling: 'burn', microwave: 'dish', wind: 'turbine', solar: 'solar',
  tower: 'pylon', water: 'tank', pump: 'basin', desalination: 'basin', treatment: 'basin', landfill: 'mound',
  rail: 'transport', subway: 'transport', subway_rail: 'transport', onramp: 'transport', busstop: 'busstop',
  seaport: 'port', airport: 'port', ferris: 'wheel', tv_tower: 'landmark', pyramid: 'landmark', arco: 'landmark',
  cathedral: 'landmark', museum: 'landmark', theater: 'landmark', library: 'landmark', stadium: 'landmark',
  park: 'park', small_park: 'park', large_park: 'park', plaza: 'park', fountain: 'park', park_pond: 'park',
  playground: 'park', zoo: 'park', marina: 'park', sports_park: 'park',
  police: 'civic', fire: 'civic', hospital: 'civic', school: 'civic', university: 'civic', jail: 'civic', college: 'civic',
  piazza_small: 'plaza',
  piazza_obelisk: 'plaza',
  piazza_fountain: 'plaza',
  piazza_market: 'plaza',
  plaza_belvedere: 'plaza',
  plaza_amphitheater: 'plaza',
  plaza_garden: 'plaza',
  plaza_orchard: 'plaza',
  plaza_skate: 'plaza',
  city_hall: 'civic',
  courthouse: 'civic',
  post_office: 'civic',
  community_center: 'civic',
  cinema: 'civic',
  auditorium: 'civic',
  clinic: 'civic',
  research_center: 'civic',
  academy: 'civic',
  lighthouse: 'landmark',
  castle: 'landmark',
  clock_tower: 'landmark',
  carousel: 'wheel',
  monument: 'landmark',
  parking_garage: 'transport',
  rail_freight: 'transport',
  bus_terminal: 'transport',
  heliport: 'port',
  monorail_station: 'transport',
  geothermal: 'stack',
  hydro: 'basin',
  biogas: 'burn',
  solar_tower: 'solar',
};

const ERA_PAD: Record<string, string> = {
  brick: '#a89c8a', stone: '#b4ae9c', concrete: '#a4a6a2', metal: '#9aa0a8', stucco: '#a8ac9e',
};

/** Camino d'epoca: canna in muratura o metallo, anelli, bordo scuro e fiamma in cima. */
function eraStack(g: G, x: number, y: number, r: number, h: number, wall: RGB, bands: boolean) {
  cylinder(g, x, y, r, h, mixc(wall, [150, 148, 146], 0.55), { bands, cap: [66, 64, 62] });
  g.fillStyle = 'rgba(40, 38, 36, 0.45)';
  g.beginPath(); g.ellipse(x, y - h, r * 0.9, r * 0.4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255, 138, 64, 0.82)';
  g.beginPath(); g.ellipse(x, y - h - 0.6, r * 0.5, r * 0.22, 0, 0, Math.PI * 2); g.fill();
}

/** Copertura dello stile come tetto del motore dei volumi (il colmo alterna x e y). */
function eraRoofKind(e: EraStyle, seed: number): VolRoofKind {
  if (e.roof === 'gable') return seed % 2 === 0 ? 'gableX' : 'gableY';
  if (e.roof === 'hip') return 'hip';
  if (e.roof === 'dome') return 'dome';
  if (e.roof === 'green') return 'green';
  return 'flat';
}

/** Colore del tetto: falde e padiglioni in ombra del muro, cupola in rame (accento). */
function eraRoofColor(wall: RGB, accent: RGB, kind: VolRoofKind): RGB {
  if (kind === 'dome') return shade(accent, 1.05);
  if (kind === 'green') return shade(wall, 0.98);
  return shade(wall, kind === 'hip' ? 0.72 : 0.7);
}

/**
 * Corpo d'edificio d'epoca come volume: piede in tile (s), quota z in px,
 * tetto e facciata dello stile. Luce dal sole, materiale a pezzi, finestre con
 * vano, vetri, luci per piano e notturne vengono dal motore dei volumi.
 */
function eraBody(
  n: number, s: number, z: number, h: number, wall: RGB, accent: RGB, e: EraStyle, seed: number,
  opts: {
    x?: number; y?: number; roof?: VolRoofKind | 'auto'; glass?: boolean; night?: boolean; solar?: boolean;
    gear?: boolean; roofH?: number; roofColor?: RGB; cols?: number; floors?: number; plain?: boolean;
    material?: MaterialKey; parapet?: boolean;
  } = {},
): VolBox {
  const kind: VolRoofKind = opts.roof && opts.roof !== 'auto' ? opts.roof : eraRoofKind(e, seed);
  // età dei muri per epoca: stili vecchi più sporchi e rovinati, ecologici e futuri più puliti
  const age = e.id <= 3 ? 1.3 : e.id <= 5 ? 1.05 : e.id <= 7 ? 0.85 : 0.55;
  const cols = opts.cols ?? Math.max(2, Math.min(5, Math.round((s * HA) / 8)));
  const floors = opts.floors ?? Math.max(1, Math.min(10, Math.round(h / 10)));
  return {
    kind: 'box', x: opts.x ?? 0, y: opts.y ?? 0, w: s, d: s, z, h, color: wall, material: opts.material ?? e.material, seed, age,
    facade: opts.plain
      ? null
      : {
        floors, cols, dark: [80, 100, 120], lit: e.night === 2 ? [210, 232, 255] : [255, 232, 160],
        glass: opts.glass ?? e.glass, seed,
      },
    roof: kind, roofColor: opts.roofColor ?? eraRoofColor(wall, accent, kind), roofH: opts.roofH,
    solar: opts.solar ?? (e.eco && s >= 0.7),
    gear: opts.gear ?? (kind === 'flat' ? s >= 0.7 : kind === 'hip' || kind === 'gableX' || kind === 'gableY' || kind === 'dome' || kind === 'spire' ? s >= 0.9 : false),
    parapet: opts.parapet ?? true, night: opts.night ?? e.night > 0,
  };
}

/** Corpo d'epoca: podio, corpo con finestre o vetrate, ingresso, tetto dello stile, torre e antenna; ritorna la cima (y). */
function eraBlock(g: G, ha: number, hb: number, h: number, wall: RGB, accent: RGB, e: EraStyle, seed: number, rise = 0): number {
  const night = nightBake;
  const n = ha / HA;
  // podio in pietra sugli stili alti
  const podH = e.floors >= 6 ? 6 : 0;
  const bodyH = Math.max(10, h - podH);
  const vols: Vol[] = [];
  if (podH > 0) {
    vols.push({
      kind: 'box', x: 0, y: 0, w: n * 0.62 * 1.12, d: n * 0.62 * 1.12, z: 0, h: podH,
      color: mixc(wall, [150, 148, 140], 0.4), material: 'stone', roof: 'flat', roofColor: shade(wall, 0.9),
      parapet: false, gear: false, seed: seed + 3,
    });
  }
  const body = eraBody(n, n * 0.62, podH, bodyH, wall, accent, e, seed);
  vols.push(body);
  const rRise = volRoofRise(body);
  const zTop = podH + bodyH + rRise;
  // torre e antenna in cima agli stili alti, solo con lo spazio che resta nello sprite
  let topZ = zTop;
  const room = rise > 0 ? rise + 16 - zTop : 40;
  if (e.floors >= 8 && room >= 12) {
    const th = Math.max(6, Math.min(26, 8 + e.floors, room - 6));
    vols.push(eraBody(n, n * 0.19, zTop - 2, th, mixc(wall, accent, 0.4), accent, e, seed + 5, {
      x: -n * 0.06, y: -n * 0.06, roof: 'flat', glass: false, solar: false, gear: false, cols: 1,
      night: e.night > 0, parapet: true,
    }));
    topZ = zTop - 2 + th;
  }
  paintVolumes(g, vols, { night, shadow: false });
  // ingresso con pensilina e porta sulla faccia in ombra
  entrance(g, 0, -podH, ha * 0.62, hb * 0.62, bodyH, accent);
  door(g, 0, -podH, ha * 0.62, hb * 0.62, bodyH, accent);
  if (night) {
    // notte: insegna accesa con alone sopra la porta e luce sul marciapiede
    // sotto le finestre del piano terra (due passate morbide, niente filtri)
    const lit: RGB = e.night === 2 ? [210, 232, 255] : [255, 232, 160];
    const bha = ha * 0.62, bhb = hb * 0.62;
    const s0 = facePoint(1, 0, -podH, bha, bhb, bodyH, 0.4, 0.6), s1 = facePoint(1, 0, -podH, bha, bhb, bodyH, 0.6, 0.6);
    g.fillStyle = css(lit, 0.22);
    g.fillRect(s0[0] - 2, s0[1] - 5, (s1[0] - s0[0]) + 4, 9);
    g.fillStyle = css(lit, 0.88);
    g.fillRect(s0[0], s0[1] - 2, s1[0] - s0[0], 3);
    g.fillStyle = css(lit, 0.16);
    for (let k = 0; k < 3; k++) {
      const t = 0.22 + k * 0.28;
      const gp = facePoint(1, 0, 0, bha, bhb, 0, t, 0.92);
      g.beginPath();
      g.ellipse(gp[0], gp[1] + 2, Math.max(4, bha * 0.22), Math.max(2, bhb * 0.16), 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (topZ > zTop) {
    const ah = Math.max(0, Math.min(Math.max(8, 6 + e.floors), (rise > 0 ? rise + 22 : 60) - topZ));
    if (ah >= 6) { antenna(g, 0, -topZ, ah); topZ += ah; }
  }
  return -topZ;
}

/** Edificio d'epoca generico (servizi civici). */
function eraCivic(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, rise: number, base: string) {
  const h = Math.max(14, Math.min(rise - 8, 12 + e.floors * 6));
  eraBlock(g, ha, hb, h, wall, accent, e, e.id + 11, rise);
  // bandiera sugli stili storici
  if (e.id <= 4) flagpole(g, ha * 0.5, hb * 0.1, 22, accent);
  // ospedale: croce rossa in luce sul tetto piano
  if (base === 'hospital' && e.roof === 'flat') {
    drawBox(g, 0, -(h + 1), HA * 0.17, HB * 0.17, 2.6, [206, 52, 46]);
    drawBox(g, 0, -(h + 1), HA * 0.05, HB * 0.17, 2.6, [206, 52, 46]);
  }
  // carcere: torrette d'angolo in muratura davanti al corpo
  if (base === 'jail' && e.id >= 2) {
    const nn = ha / HA;
    for (const s of [-1, 1]) {
      drawBox(g, s * ha * 0.62, hb * 0.62, HA * 0.1 * nn, HB * 0.1 * nn, Math.max(10, h * 0.36), mixc(wall, accent, 0.4), { top: shade(accent, 1.1) });
    }
  }
  // università e college: timpano classico in cima al corpo
  if ((base === 'university' || base === 'college') && e.id >= 2) {
    drawBox(g, 0, -h - 1, ha * 0.3, hb * 0.3, 4, mixc(wall, [232, 228, 218], 0.5), { top: shade(accent, 1.05) });
  }
  // scuola: cortile con albero e bandiera (portico del museo per università e college)
  if (base === 'school' && e.id >= 3) {
    tree(g, ha * 0.42, hb * 0.34, 5.4, e.id);
  }
}

/** Parco o piazza d'epoca: prato, vialetto, padiglione, alberi e aiuole. */
function eraPark(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, rise: number) {
  const n = ha / HA;
  fillDiamond(g, 0, 0, ha * 0.92, hb * 0.92, e.eco ? 'rgb(104,158,92)' : 'rgb(110,164,98)');
  g.fillStyle = e.material === 'stone' || e.material === 'brick' ? 'rgba(214,202,178,0.95)' : 'rgba(176,180,184,0.95)';
  quad(g, [[-ha * 0.1, hb * 0.9], [ha * 0.16, hb * 0.9], [ha * 0.3, -hb * 0.3], [ha * 0.06, -hb * 0.3]]);
  g.fill();
  const h = Math.max(8, Math.min(22, rise * 0.42));
  // padiglione come volume: tetto dello stile, finestre e luce notturna spenta (è un parco)
  const pav = eraBody(n, n * 0.34, 0, h, wall, accent, e, e.id, {
    x: -n * 0.28, y: -n * 0.1, glass: false, solar: false, gear: false, night: false,
  });
  paintVolumes(g, [pav], { night: nightBake, shadow: false });
  tree(g, ha * 0.5, hb * 0.2, 6.5, e.id);
  tree(g, -ha * 0.6, hb * 0.36, 5.6, e.id + 1);
  tree(g, ha * 0.24, -hb * 0.36, 5.2, e.id + 2);
  flowerBed(g, ha * 0.36, hb * 0.44, ha * 0.14, hb * 0.08, e.id);
}

/** Impianto d'epoca: capannone come volume, camini (uno, due o tre secondo lo stile) e pannelli. */
function eraPlant(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string, rise: number) {
  const n = ha / HA;
  const h = Math.max(12, Math.min(rise - 20, 12 + e.floors * 3));
  // il capannone non porta la cupola: sul tetto a padiglione (come prima)
  const shed = eraBody(n, n * 0.52, 0, h, wall, accent, e, e.id + 7, {
    x: -n * 0.16, y: -n * 0.1, glass: e.glass, roof: e.roof === 'dome' ? 'hip' : 'auto', roofH: 8 + (e.id % 3) * 2,
  });
  paintVolumes(g, [shed], { night: nightBake, shadow: false });
  const stacks = base === 'fusion' || base === 'fusion_plant' ? 1 : e.id <= 2 ? 1 : e.id <= 6 ? 2 : 3;
  for (let k = 0; k < stacks; k++) {
    const sx = ha * (0.34 + k * 0.16) - (k > 0 ? ha * 0.04 : 0);
    const sy = hb * (0.1 + k * 0.1);
    const sh = Math.max(16, Math.min(rise - 8, 18 + e.floors * 3 + k * 4));
    eraStack(g, sx, sy, Math.max(3, ha * 0.07), sh, wall, e.material === 'brick');
  }
  // torri di raffreddamento per le centrali: una sugli stili storici, due dai moderni in poi
  if (base === 'burn' || base === 'fusion' || base === 'fusion_plant') {
    const ct = e.id <= 5 ? 1 : 2;
    for (let k = 0; k < ct; k++) {
      const tx = -ha * (0.36 + k * 0.24), ty = -hb * 0.1 + k * hb * 0.18;
      const th = Math.max(14, Math.min(rise - 28, 16 + e.floors * 2));
      const twr = Math.max(3.4, ha * 0.1);
      cylinder(g, tx, ty, twr, th, mixc(wall, [172, 176, 180], 0.6), { bands: true, cap: [92, 96, 100] });
      // vapore in cima: alone chiaro che sale
      g.fillStyle = 'rgba(236, 240, 244, 0.22)';
      g.beginPath();
      g.ellipse(tx, ty - th - 3, twr * 1.5, twr * 0.9, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // pannelli solari in copertina se il tetto non li ha già (pendii, cupola)
  if (e.eco && e.roof !== 'flat' && e.roof !== 'green') {
    solarRoof(g, -ha * 0.16, -h - 2, ha * 0.2, hb * 0.1, e.id);
  }
}

/** Mulini, pannelli, antenne e torri d'epoca. */
function eraEnergy(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string, rise: number) {
  if (base === 'wind') {
    for (let k = 0; k < 3; k++) {
      const tx = ha * (-0.4 + k * 0.4), ty = hb * (0.3 - (k % 2) * 0.4);
      const th = Math.max(16, Math.min(rise - 10, 20 + e.floors * 3));
      cylinder(g, tx, ty, 2.2, th, e.eco ? [236, 240, 236] : [226, 228, 230], { cap: [200, 204, 208] });
      g.strokeStyle = 'rgba(240, 244, 248, 0.95)'; g.lineWidth = Math.max(1, 1.6);
      for (const a of [0.4, 2.5, 4.6]) {
        linef(g, [tx, ty - th], [tx + Math.cos(a + e.id) * 9, ty - th + Math.sin(a + e.id) * 9]);
      }
      g.fillStyle = css(accent);
      g.beginPath(); g.arc(tx, ty - th, 2, 0, Math.PI * 2); g.fill();
    }
    drawBox(g, 0, -hb * 0.1, ha * 0.22, hb * 0.22, 10, wall, { top: shade(wall, 1.05), material: e.material });
    return;
  }
  if (base === 'solar') {
    for (let k = 0; k < 3; k++) solarRoof(g, ha * (-0.36 + k * 0.36), hb * (0.36 - (k % 2) * 0.5), ha * 0.3, hb * 0.2, e.id + k);
    const h = Math.max(10, Math.min(18, rise * 0.3));
    drawBox(g, 0, 0, ha * 0.26, hb * 0.26, h, wall, { top: shade(wall, 1.05), material: e.material });
    return;
  }
  if (base === 'tower') {
    const th = Math.max(30, Math.min(rise - 6, 36 + e.floors * 4));
    g.strokeStyle = css(mixc(wall, [120, 126, 132], 0.6)); g.lineWidth = Math.max(1.4, 1.8);
    for (const s of [-1, 1]) linef(g, [s * ha * 0.1, 0], [s * ha * 0.04, -th]);
    for (let k = 1; k < 5; k++) {
      const v = k / 5;
      linef(g, [-ha * 0.1 + ha * 0.06 * v, -th * v], [ha * 0.1 - ha * 0.06 * v, -th * v]);
      linef(g, [-ha * 0.1 + ha * 0.06 * v, -th * v], [ha * 0.1 - ha * 0.06 * v, -th * v - 4]);
    }
    for (const v of [0.4, 0.7]) {
      g.strokeStyle = css(accent);
      linef(g, [-ha * 0.3, -th * v], [ha * 0.3, -th * v - 6]);
    }
    return;
  }
  if (base === 'microwave') {
    const h = Math.max(14, Math.min(rise - 24, 14 + e.floors * 2));
    const t = drawBox(g, 0, 0, ha * 0.5, hb * 0.5, h, wall, { top: shade(wall, 1.05), material: e.material });
    g.strokeStyle = css(mixc(wall, [140, 146, 152], 0.5)); g.lineWidth = 2;
    linef(g, [0, t], [0, t - 14]);
    g.fillStyle = css(mixc(accent, [220, 228, 236], 0.4));
    g.beginPath(); g.ellipse(0, t - 16, ha * 0.36, hb * 0.2, -0.35, 0, Math.PI * 2); g.fill();
    g.strokeStyle = css(accent); g.lineWidth = 1;
    g.beginPath(); g.ellipse(0, t - 16, ha * 0.36, hb * 0.2, -0.35, 0, Math.PI * 2); g.stroke();
    return;
  }
  // torre dell'acqua, pompe, dissalatori, trattamento: cisterne e vasche
  if (base === 'water') {
    const th = Math.max(14, Math.min(rise - 16, 16 + e.floors * 3));
    for (const s of [-0.5, 0.5]) linef(g, [s * ha * 0.4, hb * 0.1], [s * ha * 0.34, -th]);
    cylinder(g, 0, -th + 8, ha * 0.42, 16 + e.id, mixc(wall, [170, 178, 186], 0.5), { cap: shade(accent, 1.1), bands: e.id <= 4 });
    return;
  }
  if (base === 'landfill') {
    for (let k = 0; k < 3; k++) {
      g.fillStyle = css(mixc([70, 62, 54], [120, 104, 84], k / 3));
      g.beginPath(); g.ellipse(ha * (-0.4 + k * 0.4), hb * (0.1 - (k % 2) * 0.3), ha * 0.3, hb * 0.24, 0, 0, Math.PI * 2); g.fill();
    }
    drawBox(g, ha * 0.3, hb * 0.2, ha * 0.2, hb * 0.2, 8 + e.id, wall, { top: shade(wall, 1.05), material: e.material });
    return;
  }
  // vasche (pompe, dissalatori, trattamento): due vasche azzurre e un corpo piccolo
  const h = Math.max(10, Math.min(rise - 16, 10 + e.floors * 2));
  const t = drawBox(g, -ha * 0.2, -hb * 0.1, ha * 0.36, hb * 0.36, h, wall, { top: shade(wall, 1.05), material: e.material });
  for (let k = 0; k < 2; k++) {
    const px = ha * (0.3 + k * 0.02), py = hb * (0.34 - k * 0.42);
    g.fillStyle = 'rgba(96, 174, 214, 0.9)';
    g.beginPath(); g.ellipse(px, py, ha * 0.2, hb * 0.16, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(198, 200, 196, 0.95)'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(px, py, ha * 0.2, hb * 0.16, 0, 0, Math.PI * 2); g.stroke();
  }
  if (e.eco) roofGarden(g, -ha * 0.2, t, ha * 0.3, hb * 0.3, e.id);
  else roofParts(g, t, ha * 0.32, hb * 0.32, e.id, false);
}

/** Rifiuti e termovalorizzatori d'epoca: forno, nastro e camino. */
function eraBurn(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, rise: number) {
  eraPlant(g, ha, hb, wall, accent, e, 'burn', rise);
}

/** Monumenti e attrazioni d'epoca: ruota, guglia, cupola, arco, stadio, cattedrale, mastio. */
function eraLandmark(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string, rise: number) {
  const night = nightBake;
  const n = ha / HA;
  if (base === 'ferris') {
    const r = Math.min(ha * 0.62, (rise - 10) / 2.2);
    const cy = -r * 1.4 - 6;
    g.strokeStyle = css(mixc(wall, [140, 146, 152], 0.5)); g.lineWidth = Math.max(1.4, 1.8);
    for (const s of [-1, 1]) linef(g, [s * ha * 0.3, 0], [0, cy]);
    g.beginPath(); g.arc(0, cy, r, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + e.id * 0.2;
      const px = Math.cos(a) * r, py = cy + Math.sin(a) * r;
      linef(g, [0, cy], [px, py]);
      g.fillStyle = css(k % 2 === 0 ? accent : mixc(accent, [230, 230, 230], 0.6));
      g.beginPath(); g.ellipse(px, py, Math.max(2, r * 0.12), Math.max(1.4, r * 0.09), 0, 0, Math.PI * 2); g.fill();
    }
    return;
  }
  if (base === 'tv_tower') {
    const h = Math.max(24, Math.min(rise - 40, 30 + e.floors * 4));
    const body = eraBody(n, n * 0.46, 0, h, wall, accent, e, e.id + 3, {
      roof: 'flat', glass: false, gear: true, night: true,
    });
    paintVolumes(g, [body], { night, shadow: false });
    const zTop = h + volRoofRise(body);
    const ah = Math.max(10, Math.min(Math.max(18, 26 + e.id * 2), Math.max(0, rise + 24 - zTop)));
    antenna(g, 0, -zTop, ah);
    return;
  }
  if (base === 'pyramid') {
    const s = n * (0.58 + (e.id % 3) * 0.08);
    const baseH = 6 + e.id;
    const roofH = Math.max(16, Math.min(rise + 14 - baseH, 20 + e.id * 4));
    const stone = mixc(wall, [170, 160, 140], 0.4);
    paintVolumes(g, [eraBody(n, s, 0, baseH, stone, accent, e, e.id, {
      roof: 'hip', roofH, roofColor: mixc(wall, accent, 0.3), glass: false, solar: false, gear: false, night: false,
    })], { night, shadow: false });
    return;
  }
  if (base === 'arco') {
    const h = Math.max(24, Math.min(rise - 14, 28 + e.id * 3));
    const lift = Math.round(h * 0.24);
    const vols: Vol[] = [];
    for (const s of [-1, 1]) {
      vols.push({
        kind: 'box', x: s * n * 0.24, y: n * 0.08, w: n * 0.15, d: n * 0.15, z: 0, h: h - lift, color: wall,
        material: e.material, seed: e.id + 2 + s, roof: null, gear: false,
      });
    }
    vols.push(eraBody(n, n * 0.64, h - lift, lift, mixc(wall, accent, 0.4), accent, e, e.id + 4, {
      roof: 'flat', roofColor: shade(accent, 1.1), plain: true, gear: true, night: false, solar: false,
    }));
    paintVolumes(g, vols, { night, shadow: false });
    return;
  }
  if (base === 'cathedral') {
    const h = Math.max(20, Math.min(rise - 44, 24 + e.id * 3));
    const body = eraBody(n, n * 0.44, 0, h, wall, accent, e, e.id + 5, {
      roof: 'gableX', roofH: 12 + e.id, glass: false, solar: false, gear: false, night: true,
    });
    const th = Math.max(24, Math.min(rise - 44, 30 + e.id * 4));
    const tower = eraBody(n, n * 0.2, 0, th, mixc(wall, [200, 196, 186], 0.35), accent, e, e.id + 9, {
      x: -n * 0.3, y: -n * 0.08, roof: 'spire', roofH: 10 + e.id, glass: false, solar: false, gear: true, cols: 1,
      night: true,
    });
    paintVolumes(g, [body, tower], { night, shadow: false });
    // rosone sulla facciata in vista (+x): vetro scuro con bordo in luce
    const rb0 = ha * 0.44, rbh = ha * 0.22;
    const rc = facePoint(1, 0, 0, rb0, rbh, Math.max(20, Math.min(rise - 44, 24 + e.id * 3)), 0.5, 0.6);
    g.fillStyle = css(mixc(wall, [24, 38, 56], 0.5));
    g.beginPath(); g.arc(rc[0], rc[1], 2.8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = css([250, 244, 226], 0.7);
    g.lineWidth = 0.8;
    g.beginPath(); g.arc(rc[0], rc[1], 2.8, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(rc[0] - 2.8, rc[1]); g.lineTo(rc[0] + 2.8, rc[1]);
    g.moveTo(rc[0], rc[1] - 2.8); g.lineTo(rc[0], rc[1] + 2.8); g.stroke();
    return;
  }
  if (base === 'stadium') {
    const r = Math.min(ha * 0.72, hb * 1.2);
    g.fillStyle = css(mixc(wall, [200, 204, 208], 0.5));
    g.beginPath(); g.ellipse(0, 0, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(96, 158, 88, 0.95)';
    g.beginPath(); g.ellipse(0, 0, r * 0.74, r * 0.36, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = css(accent); g.lineWidth = Math.max(2, r * 0.08);
    g.beginPath(); g.ellipse(0, 0, r * 0.92, r * 0.46, 0, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 4; k++) {
      const a = 0.6 + k * 1.5;
      cylinder(g, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.46, 1.6, 12 + e.id * 2, [220, 224, 228], { cap: [190, 194, 198] });
    }
    return;
  }
  // museo, teatro, biblioteca: corpo con timpano e portico di colonne sul davanti (+y)
  const h = Math.max(16, Math.min(rise - 14, 18 + e.id * 3));
  const stone = mixc(wall, [232, 228, 218], 0.55);
  const body = eraBody(n, n * 0.52, 0, h, wall, accent, e, e.id + 23, {
    roof: 'gableY', roofH: 9 + (e.id % 3) * 2, glass: false, solar: false, gear: false, night: true,
  });
  const colH = Math.max(10, h * 0.7);
  const vols: Vol[] = [body];
  for (const t of [-0.2, -0.07, 0.07, 0.2]) {
    vols.push({
      kind: 'cylinder', x: n * t, y: n * 0.33, r: Math.max(0.02, n * 0.028), z: 0, h: colH,
      color: stone, seed: e.id + Math.round(t * 100),
    });
  }
  // architrave e timpano del portico
  vols.push({
    kind: 'box', x: 0, y: n * 0.35, w: n * 0.52, d: n * 0.17, z: colH, h: 3.2, color: stone,
    material: e.material, roof: 'gableY', roofColor: shade(wall, 0.72), roofH: 7 + (e.id % 3) * 2,
    seed: e.id + 31, parapet: false, gear: false,
  });
  paintVolumes(g, vols, { night, shadow: false });
}

/** Trasporti d'epoca: banchina, pensilina come volume, binari e insegna. */
function eraTransport(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string) {
  const n = ha / HA;
  // piano di banchina
  g.fillStyle = e.material === 'brick' || e.material === 'stone' ? 'rgba(196, 184, 162, 0.95)' : 'rgba(160, 166, 172, 0.95)';
  quad(g, [[-ha * 0.8, hb * 0.36], [ha * 0.1, hb * 0.78], [ha * 0.8, hb * 0.1], [-ha * 0.1, -hb * 0.34]]);
  g.fill();
  g.strokeStyle = 'rgba(60, 64, 70, 0.85)'; g.lineWidth = 1.4;
  for (const o of [-0.12, 0.12]) {
    linef(g, [-ha * 0.7 + o * ha, hb * 0.34 + o * hb], [ha * 0.1 + o * ha, hb * 0.7 + o * hb]);
  }
  const h = Math.max(10, 14 + e.id * 2);
  const station = eraBody(n, n * 0.36, 0, h, wall, accent, e, e.id + 13, {
    x: -n * 0.26, y: -n * 0.24, glass: false, roofH: 7,
  });
  paintVolumes(g, [station], { night: nightBake, shadow: false });
  signBoard(g, 0, -(h + volRoofRise(station) + 1), ha * 0.34, 5, accent);
  if (base === 'rail') {
    // pensilina a volta sulla banchina: mezzo cilindro in vetro con bordo in ombra
    const cw = ha * 0.36, chh = Math.max(6, hb * 0.4);
    g.fillStyle = 'rgba(206, 228, 244, 0.75)';
    g.beginPath(); g.ellipse(0, -h, cw, chh, 0, Math.PI, 0); g.fill();
    g.strokeStyle = css(accent, 0.8); g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(0, -h, cw, chh, 0, Math.PI, 0); g.stroke();
  } else if (base === 'subway') {
    // ingresso del metrò: vano scuro con scala che scende
    g.fillStyle = 'rgba(24, 28, 34, 0.8)';
    g.fillRect(-ha * 0.14, -4, Math.max(5, ha * 0.28), 6);
    g.strokeStyle = 'rgba(214, 218, 222, 0.8)'; g.lineWidth = 1;
    for (let k = 0; k < 3; k++) linef(g, [-ha * 0.12 + k * ha * 0.04, -3 + k * 1.6], [ha * 0.12 - k * ha * 0.04, -3 + k * 1.6]);
  }
  void base;
}

/** Porto o aeroporto d'epoca: banchina o pista, hangar come volume, gru e magazzino. */
function eraPort(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string, rise: number) {
  const n = ha / HA;
  fillDiamond(g, 0, 0, ha * 0.96, hb * 0.96, base === 'seaport' ? 'rgba(120, 132, 142, 0.95)' : 'rgba(88, 92, 98, 0.95)');
  if (base === 'airport') {
    g.strokeStyle = 'rgba(236, 240, 244, 0.9)'; g.lineWidth = Math.max(1.6, ha * 0.05);
    g.setLineDash([6, 5]);
    linef(g, [-ha * 0.86, 0], [ha * 0.86, 0]);
    g.setLineDash([]);
  }
  const h = Math.max(12, Math.min(rise - 10, 14 + e.floors * 2));
  const hangar = eraBody(n, n * 0.34, 0, h, wall, accent, e, e.id + 17, {
    x: -n * 0.34, y: -n * 0.2, glass: e.glass, roofH: 8,
  });
  // hangar o magazzino piccolo sull'altro lato
  const shed = eraBody(n, n * 0.2, 0, Math.max(8, 8 + e.id), mixc(wall, [190, 190, 186], 0.4), accent, e, e.id + 19, {
    x: n * 0.3, y: n * 0.32, roof: 'flat', glass: false, solar: false, gear: false, night: false, plain: true,
  });
  paintVolumes(g, [hangar, shed], { night: nightBake, shadow: false });
  if (base === 'airport') {
    // torre di controllo accanto all'hangar, con antenna
    const tw = Math.max(4, ha * 0.12);
    const th = Math.max(18, Math.min(rise - 16, 22 + e.id * 2));
    const tt = drawBox(g, ha * 0.5, -hb * 0.3, tw, tw * 0.5, th, mixc(wall, [214, 218, 222], 0.5), { top: shade(accent, 1.1) });
    antenna(g, ha * 0.5, tt, Math.max(6, 5 + e.id));
  } else if (base === 'seaport') {
    // container impilati sulla banchina
    containers(g, -ha * 0.52, hb * 0.3, ha * 0.1, hb * 0.12, e.id, 2, 3);
  }
  // gru d'epoca sulla banchina
  g.strokeStyle = css(accent); g.lineWidth = Math.max(1.6, 2);
  const gx = ha * 0.36, gy = hb * 0.2, gh = Math.max(16, Math.min(rise - 14, 18 + e.id * 2));
  linef(g, [gx, gy], [gx, gy - gh]);
  linef(g, [gx, gy - gh], [gx + ha * 0.3, gy - gh + hb * 0.1]);
  linef(g, [gx, gy - gh], [gx - ha * 0.2, gy - gh - hb * 0.06]);
}

/** Fermata d'epoca: pensilina come volume, vetro, palo e cartello. */
function eraStop(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle) {
  const n = ha / HA;
  const h = 10 + e.id;
  const shelter = eraBody(n, n * 0.3, 0, h, wall, accent, e, e.id + 21, {
    roof: 'flat', roofColor: shade(accent, 1.1), glass: false, solar: false, gear: false, night: false, plain: true,
  });
  paintVolumes(g, [shelter], { night: nightBake, shadow: false });
  g.fillStyle = 'rgba(200, 226, 242, 0.8)';
  g.fillRect(-ha * 0.26, -h + 2, Math.max(4, ha * 0.5), Math.max(6, h - 4));
  g.strokeStyle = css(accent); g.lineWidth = 1.4;
  linef(g, [ha * 0.46, hb * 0.1], [ha * 0.46, hb * 0.1 - 18]);
  signBoard(g, ha * 0.46, hb * 0.1 - 20, 10, 5, accent);
}


/**
 * Piazze e spazi aperti d'epoca (piano nuove strutture, step 2): platea con
 * cordolo e il segno della famiglia — obelisco, statua, vasche, banchi,
 * belvedere, gradoni, giardino, orto o pista. Dieci stili con `eraPad`.
 */
function eraPlaza(g: G, ha: number, hb: number, wall: RGB, accent: RGB, e: EraStyle, base: string, rise: number) {
  eraPad(g, ha, hb, base, e, 2);
  const stone: RGB = [214, 206, 188], water: RGB = [96, 174, 214], bronze: RGB = [122, 104, 76];
  if (base === 'piazza_small') {
    flowerBed(g, 0, hb * 0.3, ha * 0.2, hb * 0.14, e.id);
    hedge(g, [[-ha * 0.5, -hb * 0.2], [0, -hb * 0.5]], [58, 116, 64], 3);
    return;
  }
  // segno della piazza: rombo in pietra e accento
  g.fillStyle = css(mixc(stone, accent, 0.5));
  quad(g, [[-ha * 0.26, hb * 0.12], [0, hb * 0.36], [ha * 0.26, hb * 0.12], [0, -hb * 0.12]]);
  g.fill();
  if (base === 'piazza_obelisk' || base === 'monument') {
    const top = drawBox(g, 0, -4, ha * 0.16, hb * 0.16, 10, stone, { top: shade(stone, 1.05) });
    if (base === 'piazza_obelisk') pyramidRoof(g, 0, top, ha * 0.12, hb * 0.12, Math.max(12, Math.min(rise - 10, 18 + e.id * 2)), shade(accent, 1.05));
    else cylinder(g, 0, top, ha * 0.07, Math.max(8, 9 + e.id), bronze, { cap: shade(bronze, 1.2) });
    return;
  }
  if (base === 'piazza_fountain') {
    pool(g, 0, hb * 0.14, ha * 0.32, hb * 0.2);
    cylinder(g, 0, -4, Math.max(1.4, ha * 0.05), Math.max(8, 8 + e.id), water, { cap: [232, 242, 250] });
    return;
  }
  if (base === 'piazza_market') {
    for (let k = 0; k < 3; k++) stripedAwning(g, (k - 1) * ha * 0.36, hb * 0.22, ha * 0.12, hb * 0.1, 9, accent, [238, 232, 216]);
    return;
  }
  if (base === 'plaza_belvedere') {
    g.strokeStyle = css(shade(stone, 1.2), 0.9); g.lineWidth = 1;
    for (let k = -2; k <= 2; k++) linef(g, [k * ha * 0.12, -hb * 0.1], [k * ha * 0.12, -hb * 0.22]);
    linef(g, [-ha * 0.26, -hb * 0.22], [ha * 0.26, -hb * 0.22]);
    return;
  }
  if (base === 'plaza_amphitheater') {
    for (let k = 0; k < 3; k++) {
      g.fillStyle = css(shade(stone, 0.94 - k * 0.08));
      g.beginPath();
      g.ellipse(0, hb * 0.12, ha * (0.3 - k * 0.07), hb * (0.2 - k * 0.045), 0, Math.PI, 0);
      g.fill();
    }
    return;
  }
  if (base === 'plaza_garden') {
    hedge(g, [[-ha * 0.4, hb * 0.2], [ha * 0.4, hb * 0.2]], [58, 116, 64], 3);
    flowerBed(g, 0, hb * 0.28, ha * 0.18, hb * 0.12, e.id + 3);
    return;
  }
  if (base === 'plaza_orchard') {
    for (let k = 0; k < 6; k++) tree(g, (k % 3 - 1) * ha * 0.22, hb * (0.26 + Math.floor(k / 3) * 0.14), 4.6, e.id + k);
    return;
  }
  // pista dello skate: vasca in cemento con sponda in luce
  g.fillStyle = css(shade(stone, 0.78));
  g.beginPath(); g.ellipse(0, hb * 0.16, ha * 0.26, hb * 0.16, 0, 0, Math.PI); g.fill();
  g.strokeStyle = css(stone, 0.9); g.lineWidth = 1;
  g.beginPath(); g.ellipse(0, hb * 0.16, ha * 0.26, hb * 0.16, 0, 0, Math.PI); g.stroke();
}

/** Famiglie con parcheggio nel piano del piede (servizi civici, scuole, trasporti). */
const ERA_PARKING: Record<string, boolean> = {
  police: true, fire: true, hospital: true, school: true, university: true, college: true, jail: true, library: true,
  museum: true, theater: true, stadium: true, airport: true, seaport: true, rail: true,
};

/**
 * Piano del piede d'epoca (step 6): platea in lastricato o asfalto per epoca con
 * giunti, cordolo in luce a sinistra e in ombra a destra, ombra di contatto,
 * vialetto dalla porta al bordo, parcheggio con stalli e auto ferme per i
 * servizi, siepe e aiuola per gli altri. La disposizione cambia con lo stile.
 */
function eraPad(g: G, ha: number, hb: number, base: string, e: EraStyle, style: StyleIndex) {
  const r = ha * 0.95, rb = hb * 0.95;
  // lastricato di pietra per gli stili storici, asfalto per quelli moderni
  const paving: RGB = e.material === 'stone' || e.material === 'brick' ? [192, 182, 164] : [148, 152, 156];
  fillDiamond(g, 0, 0, r, rb, css(paving));
  // giunti della platea: lastre parallele ai lati
  g.strokeStyle = css(shade(paving, 0.82), 0.5);
  g.lineWidth = 0.6;
  for (const t of [-0.5, 0, 0.5]) {
    const k = 1 - Math.abs(t);
    linef(g, [-r * k * 0.92, rb * t * 0.92], [r * k * 0.92, rb * t * 0.92]);
    linef(g, [r * t * 0.92, -rb * k * 0.92], [r * t * 0.92, rb * k * 0.92]);
  }
  // ombra di contatto sotto il piede
  shadowDiamond(g, 12, 6, ha * 0.84, hb * 0.84);
  // cordolo: luce a sinistra (L–F) e ombra a destra (R–F)
  g.lineWidth = 1.6;
  g.strokeStyle = css(shade(paving, 1.2), 0.95);
  linef(g, [-r, 0], [0, rb]);
  g.strokeStyle = css(shade(paving, 0.7), 0.95);
  linef(g, [r, 0], [0, rb]);
  // vialetto d'ingresso: dalla porta sulla faccia in vista (+x) al bordo della platea
  const p0 = facePoint(1, 0, 0, ha * 0.62, hb * 0.62, 0, 0.38, 1);
  const p1 = facePoint(1, 0, 0, ha * 0.62, hb * 0.62, 0, 0.57, 1);
  const len = r * 0.34 + (style % 4) * r * 0.02;
  const dx = len * 0.894, dy = len * 0.447;
  g.fillStyle = css(shade(paving, 1.12));
  quad(g, [p0, p1, [p1[0] + dx, p1[1] + dy], [p0[0] + dx, p0[1] + dy]]);
  g.fill();
  g.strokeStyle = css(shade(paving, 0.76), 0.6);
  g.lineWidth = 0.7;
  linef(g, p0, [p0[0] + dx, p0[1] + dy]);
  linef(g, p1, [p1[0] + dx, p1[1] + dy]);
  if (ERA_PARKING[base]) {
    // parcheggio a sinistra davanti: stalli in luce e auto ferme dipinte
    const px = -r * 0.44, py = rb * 0.56;
    g.fillStyle = css(shade(paving, 0.88));
    quad(g, [
      [px - r * 0.2, py - rb * 0.12], [px + r * 0.2, py - rb * 0.12],
      [px + r * 0.2, py + rb * 0.14], [px - r * 0.2, py + rb * 0.14],
    ]);
    g.fill();
    g.strokeStyle = css([236, 232, 220], 0.7);
    g.lineWidth = 0.9;
    for (let k = 0; k <= 3; k++) {
      const sx = px - r * 0.2 + k * r * 0.133;
      linef(g, [sx, py - rb * 0.12], [sx, py + rb * 0.14]);
    }
    parkedCar(g, px - r * 0.05, py + rb * 0.01, 0.5, style + 2, 0.62);
  } else if (base !== 'busstop' && base !== 'onramp' && base !== 'subway' && base !== 'subway_rail') {
    // siepe lungo un lato di dietro (a sinistra o a destra secondo lo stile) e aiuola
    const hedgePts: P[] = style % 2 === 0
      ? [[-r * 0.7, -rb * 0.26], [-r * 0.22, -rb * 0.7]]
      : [[r * 0.7, -rb * 0.26], [r * 0.22, -rb * 0.7]];
    hedge(g, hedgePts, [58, 116, 64], 3.2);
    if (style % 3 !== 0) flowerBed(g, -r * 0.52, rb * 0.5, r * 0.16, rb * 0.14, style + 3);
  }
}

/**
 * Pittore d'epoca: sceglie il kit della famiglia (parco, impianto, energia,
 * ruota, monumento, trasporti, porto, fermata, servizi) e disegna lo stile.
 */
function eraPaint(g: G, ha: number, hb: number, base: string, style: StyleIndex, rise: number) {
  const e = eraOf(style);
  const bt = BUILDINGS[base as keyof typeof BUILDINGS];
  const wall = hex(bt?.color ?? '#b0a898');
  const accent = hex(bt?.accent ?? '#5a6a7a');
  // piano del piede d'epoca: platea, cordolo, vialetto, parcheggio o siepe
  eraPad(g, ha, hb, base, e, style);
  void ERA_PAD;
  const kit = ERA_KIT[base] ?? 'civic';
  if (kit === 'plaza') eraPlaza(g, ha, hb, wall, accent, e, base, rise);
  else if (kit === 'park') eraPark(g, ha, hb, wall, accent, e, rise);
  else if (kit === 'stack' || kit === 'burn') eraBurn(g, ha, hb, wall, accent, e, rise);
  else if (kit === 'turbine' || kit === 'solar' || kit === 'dish' || kit === 'pylon' || kit === 'tank' || kit === 'basin' || kit === 'mound') {
    if (base === 'landfill') eraEnergy(g, ha, hb, wall, accent, e, base, rise);
    else eraEnergy(g, ha, hb, wall, accent, e, base, rise);
  } else if (kit === 'landmark' || kit === 'wheel') eraLandmark(g, ha, hb, wall, accent, e, base, rise);
  else if (kit === 'transport') eraTransport(g, ha, hb, wall, accent, e, base);
  else if (kit === 'port') eraPort(g, ha, hb, wall, accent, e, base, rise);
  else if (kit === 'busstop') eraStop(g, ha, hb, wall, accent, e);
  else eraCivic(g, ha, hb, wall, accent, e, rise, base);
}

function buildingSpec(key: string, _n: number): { rise: number; paint: Painter } {
  void _n;
  // stili d'epoca: il pittore generico della famiglia con lo stile (piano catalogo edifici)
  const sk = splitStyleKey(key);
  if (sk && sk.style > 0) {
    const st = sk.style as StyleIndex;
    const base = baseBuildingSpec(sk.base);
    const e = eraOf(st);
    const rise = Math.max(20, Math.min(170, Math.round(base.rise * e.heightMul)));
    return { rise, paint: (g, ha, hb) => eraPaint(g, ha, hb, sk.base, st, rise) };
  }
  return baseBuildingSpec(key);
}

function baseBuildingSpec(key: string): { rise: number; paint: Painter } {
  switch (key) {
    case 'coal': return { rise: 80, paint: drawCoal };
    case 'gas': return { rise: 66, paint: drawGas };
    case 'fusion': return { rise: 86, paint: (g, a, b) => drawFusion(g, a, b, false) };
    case 'fusion_plant': return { rise: 94, paint: (g, a, b) => drawFusion(g, a, b, true) };
    case 'tower': return { rise: 60, paint: drawTower };
    case 'water': return { rise: 54, paint: drawWaterTower };
    case 'pump': return { rise: 34, paint: drawPump };
    case 'treatment': return { rise: 44, paint: drawTreatment };
    case 'desalination': return { rise: 62, paint: drawDesalination };
    case 'microwave': return { rise: 92, paint: drawMicrowave };
    case 'wte': return { rise: 86, paint: drawWte };
    case 'jail': return { rise: 46, paint: drawJail };
    case 'college': return { rise: 62, paint: drawCollege };
    case 'small_park': return { rise: 18, paint: drawSmallPark };
    case 'large_park': return { rise: 26, paint: drawLargePark };
    case 'fountain': return { rise: 24, paint: drawFountain };
    case 'park_pond': return { rise: 16, paint: drawParkPond };
    case 'playground': return { rise: 22, paint: drawPlayground };
    case 'marina': return { rise: 28, paint: drawMarina };
    case 'zoo': return { rise: 48, paint: drawZoo };
    case 'sports_park': return { rise: 30, paint: drawSportsPark };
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
    case 'busstop': return { rise: 30, paint: drawBusStop };
    case 'subway_rail': return { rise: 34, paint: drawSubwayLink };
    case 'onramp': return { rise: 18, paint: drawOnRamp };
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
    case 'piazza_small': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['piazza_small'].accent), eraOf(4), 'piazza_small', 38) };
    case 'piazza_obelisk': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['piazza_obelisk'].accent), eraOf(4), 'piazza_obelisk', 38) };
    case 'piazza_fountain': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['piazza_fountain'].accent), eraOf(4), 'piazza_fountain', 38) };
    case 'piazza_market': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['piazza_market'].accent), eraOf(4), 'piazza_market', 38) };
    case 'plaza_belvedere': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['plaza_belvedere'].accent), eraOf(4), 'plaza_belvedere', 38) };
    case 'plaza_amphitheater': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['plaza_amphitheater'].accent), eraOf(4), 'plaza_amphitheater', 38) };
    case 'plaza_garden': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['plaza_garden'].accent), eraOf(4), 'plaza_garden', 38) };
    case 'plaza_orchard': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['plaza_orchard'].accent), eraOf(4), 'plaza_orchard', 38) };
    case 'plaza_skate': return { rise: 38, paint: (g, a, b) => eraPlaza(g, a, b, [214, 206, 188], hex(BUILDINGS['plaza_skate'].accent), eraOf(4), 'plaza_skate', 38) };
    case 'city_hall': return { rise: 66, paint: drawMuseum };
    case 'courthouse': return { rise: 66, paint: drawMuseum };
    case 'post_office': return { rise: 46, paint: drawLibrary };
    case 'community_center': return { rise: 46, paint: drawSchool };
    case 'cinema': return { rise: 62, paint: drawTheater };
    case 'auditorium': return { rise: 62, paint: drawTheater };
    case 'clinic': return { rise: 52, paint: drawHospital };
    case 'research_center': return { rise: 74, paint: drawUniversity };
    case 'academy': return { rise: 46, paint: drawSchool };
    case 'lighthouse': return { rise: 72, paint: drawArco };
    case 'castle': return { rise: 66, paint: drawMuseum };
    case 'clock_tower': return { rise: 128, paint: drawTvTower };
    case 'carousel': return { rise: 92, paint: drawFerris };
    case 'monument': return { rise: 72, paint: drawArco };
    case 'parking_garage': return { rise: 42, paint: drawRail };
    case 'rail_freight': return { rise: 42, paint: drawRail };
    case 'bus_terminal': return { rise: 30, paint: drawBusStop };
    case 'heliport': return { rise: 58, paint: drawAirport };
    case 'monorail_station': return { rise: 34, paint: drawSubwayLink };
    case 'geothermal': return { rise: 80, paint: drawCoal };
    case 'hydro': return { rise: 34, paint: drawPump };
    case 'biogas': return { rise: 50, paint: drawRecycling };
    case 'solar_tower': return { rise: 34, paint: drawSolar };
    default: return { rise: 40, paint: drawCoal };
  }
}

/** Altezza dello sprite di un edificio (per le fasi di costruzione in città). */
export function buildingRise(key: string, size = 1): number {
  return buildingSpec(key, size).rise;
}

/** Edificio disegnato con Building Architect Plus (cap. 34): colori, altezza e stile scelti dal sindaco. */
export function getCustomBuildingSprite(color: string, accent: string, heightPx: number, size: number, variant: number, lod = 0): Sprite {
  const n = Math.max(1, Math.min(3, Math.round(size)));
  const h = Math.max(28, Math.min(130, Math.round(heightPx)));
  const crisp = lod === 1;
  const ck = `custom:${color}:${accent}:${h}:${n}:${variant % 16}${lodSuffix(crisp)}`;
  const store = crisp ? crispBuildingCache : buildingCache;
  let sp = store.get(ck);
  if (!sp) {
    const wall = hex(color);
    const acc = hex(accent);
    const v = ((variant % 16) + 16) % 16;
    sp = makeSprite(n * HA, n * HB, h + 24, (g, ha, hb) => {
      plinth(g, ha, hb, [196, 190, 176], 0.92);
      const bha = ha * 0.62, bhb = hb * 0.62;
      const bodyH = Math.max(18, h * 0.82);
      g.fillStyle = 'rgba(8, 18, 32, 0.28)';
      diamond(g, Math.min(bha * 0.5, bodyH * 0.22), bodyH * 0.08, bha * 1.1, bhb * 1.1);
      g.fill();
      const top = drawBox(g, 0, 0, bha, bhb, bodyH, wall, { top: shade(wall, 1.06) });
      const floors = Math.max(2, Math.round(bodyH / 10));
      const cols = Math.max(2, Math.round(bha / 9));
      if (v % 2 === 0) {
        windowGrid(g, 0, 0, bha, bhb, bodyH, cols, floors, {
          dark: [76, 104, 132], lit: [255, 232, 160], litChance: 0.48, seed: v + 3, padT: 0.12, padV: 0.14,
        });
      } else {
        glassWall(g, 0, 0, bha, bhb, bodyH, mixc(acc, [200, 230, 246], 0.35), mixc(acc, [30, 60, 90], 0.35), floors, cols, v + 5);
      }
      const crownH = Math.max(3, h * 0.08);
      drawBox(g, 0, top, bha * 1.05, bhb * 1.05, crownH, acc, { top: shade(acc, 1.12) });
      const crown = top - crownH;
      if (v % 3 === 0) {
        g.strokeStyle = css(acc); g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, crown); g.lineTo(0, crown - 22); g.stroke();
        g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(0, crown - 22, 2.2, 0, Math.PI * 2); g.fill();
      } else if (v % 3 === 1) {
        g.fillStyle = css(shade(acc, 1.28));
        diamond(g, 0, crown, bha * 0.55, bhb * 0.55);
        g.fill();
      } else {
        roofParts(g, crown, bha * 0.5, bhb * 0.5, v, true);
      }
      door(g, 0, 0, bha, bhb, bodyH, acc, 0.44);
    }, 28, 22, 22, 36, 1, false, lodScale(crisp));
    store.set(ck, sp);
  }
  return sp;
}

// ---------------------------------------------------------------------------
//  Progetti a blocchi (WP-08, Building Architect Plus)
// ---------------------------------------------------------------------------

const designCache = pixelCache<Sprite>(SPRITE_CACHE_BUDGET.design);
const crispDesignCache = pixelCache<Sprite>(SPRITE_LOD_BUDGET.design);

/** Posizione isometrica (ancora del blocco) di una cella del progetto. */
function designPos(p: number, r: number, c: number, l: number, bh: number): { x: number; y: number } {
  const off = p === 1 ? -1 : p === 2 ? 1 : 0;
  return {
    x: (c - r) * HA + off * HA * 0.26,
    y: (c + r) * HB - off * HB * 0.26 - l * bh,
  };
}

/**
 * Sprite di un progetto a blocchi: ogni blocco è una scatola isometrica con il
 * materiale scelto (4 texture di rotazione), i decal stanno sulle pareti, gli
 * arredi a terra; senza blocchi si disegna la torre semplice del progetto.
 */
export function getDesignSprite(
  design: BuildingDesign, color: string, accent: string, heightPx: number, size: number, variant: number, lod = 0,
): Sprite {
  const n = Math.max(1, Math.min(4, Math.round(design.size || size)));
  const h = Math.max(28, Math.min(130, Math.round(heightPx)));
  const crisp = lod === 1;
  const ck = `design:${n}:${h}:${variant % 16}:${designKey(design)}${lodSuffix(crisp)}`;
  const store = crisp ? crispDesignCache : designCache;
  let sp = store.get(ck);
  if (!sp) {
    if (store.size() > 80) store.clear();
    const fallbackWall = hex(color);
    const fallbackAcc = hex(accent);
    sp = makeSprite(n * HA, n * HB, h + 24, (g, ha, hb) => {
      plinth(g, ha, hb, [196, 190, 176], Math.min(0.97, 0.78 + n * 0.05));
      const levels = Math.max(1, designLevelsUsed(design));
      const bh = Math.max(7, (h * 0.82) / levels);
      const u = HA * 0.72;
      const t = HB * 0.72;
      if (design.blocks.length === 0) {
        // progetto senza blocchi: torre semplice del colore del progetto
        const bha = ha * 0.6, bhb = hb * 0.6;
        const bodyH = Math.max(18, h * 0.82);
        g.fillStyle = 'rgba(8, 18, 32, 0.28)';
        diamond(g, Math.min(bha * 0.5, bodyH * 0.22), bodyH * 0.08, bha * 1.1, bhb * 1.1);
        g.fill();
        const top = drawBox(g, 0, 0, bha, bhb, bodyH, fallbackWall, { top: shade(fallbackWall, 1.06) });
        const floors = Math.max(2, Math.round(bodyH / 10));
        const cols = Math.max(2, Math.round(bha / 9));
        windowGrid(g, 0, 0, bha, bhb, bodyH, cols, floors, {
          dark: [76, 104, 132], lit: [255, 232, 160], litChance: 0.48, seed: (variant % 16) + 3, padT: 0.12, padV: 0.14,
        });
        const crownH = Math.max(3, h * 0.08);
        drawBox(g, 0, top, bha * 1.05, bhb * 1.05, crownH, fallbackAcc, { top: shade(fallbackAcc, 1.12) });
        door(g, 0, 0, bha, bhb, bodyH, fallbackAcc, 0.44);
      } else {
        // blocchi: dal livello più basso e dalla cella più lontana alla più vicina
        const sorted = [...design.blocks].sort((a, b) =>
          a.l - b.l || (b.r + b.c) - (a.r + a.c) || a.p - b.p || (a.c - a.r) - (b.c - b.r));
        for (const b of sorted) {
          const mat = DESIGN_MATERIALS[Math.max(0, Math.min(DESIGN_MATERIALS.length - 1, b.m))] ?? DESIGN_MATERIALS[0];
          const body = hex(mat.color);
          const acc = hex(mat.accent);
          const pos = designPos(b.p, b.r, b.c, b.l, bh);
          const top = drawBox(g, pos.x, pos.y, u, t, bh, body, { top: mixc(body, acc, 0.3) });
          // texture della rotazione: 1 a fasce, 2 a strisce verticali, 3 a cornice
          if (b.rot === 1 && bh >= 6) {
            g.fillStyle = css(acc, 0.55);
            for (const side of [0, 1] as const) {
              quad(g, [
                facePoint(side, pos.x, pos.y, u, t, bh, 0.06, 0.42), facePoint(side, pos.x, pos.y, u, t, bh, 0.94, 0.42),
                facePoint(side, pos.x, pos.y, u, t, bh, 0.94, 0.6), facePoint(side, pos.x, pos.y, u, t, bh, 0.06, 0.6),
              ]);
              g.fill();
            }
          } else if (b.rot === 2 && bh >= 6) {
            g.strokeStyle = css(acc, 0.6);
            g.lineWidth = 1;
            for (const s of [0.25, 0.5, 0.75] as const) {
              linef(g, facePoint(0, pos.x, pos.y, u, t, bh, s, 0.08), facePoint(0, pos.x, pos.y, u, t, bh, s, 0.92));
              linef(g, facePoint(1, pos.x, pos.y, u, t, bh, s, 0.08), facePoint(1, pos.x, pos.y, u, t, bh, s, 0.92));
            }
          } else if (b.rot === 3) {
            g.strokeStyle = css(acc, 0.75);
            g.lineWidth = 1.2;
            diamond(g, pos.x, top, u * 0.72, t * 0.72);
            g.stroke();
          }
        }
      }
      // decal (Detail): finestre, porte, tende, insegne, sfiati e cornici
      for (const d of design.decals) {
        const pos = designPos(d.p, d.r, d.c, d.l, bh);
        const kind = DESIGN_DECALS[Math.max(0, Math.min(DESIGN_DECALS.length - 1, d.d))];
        if (kind === 'windows') {
          windowGrid(g, pos.x, pos.y, u, t, bh, d.rot % 2 === 0 ? 2 : 3, 1, {
            dark: [62, 86, 112], lit: [255, 232, 160], litChance: 0.55, seed: 7 + d.r * 11 + d.c * 5 + d.l * 3, padT: 0.2, padV: 0.24,
          });
        } else if (kind === 'door') {
          g.fillStyle = 'rgba(30, 38, 48, 0.85)';
          quad(g, [
            facePoint(1, pos.x, pos.y, u, t, bh, 0.34, 0.35), facePoint(1, pos.x, pos.y, u, t, bh, 0.66, 0.35),
            facePoint(1, pos.x, pos.y, u, t, bh, 0.66, 1), facePoint(1, pos.x, pos.y, u, t, bh, 0.34, 1),
          ]);
          g.fill();
        } else if (kind === 'awning') {
          g.fillStyle = css(fallbackAcc, 0.9);
          quad(g, [
            facePoint(0, pos.x, pos.y, u, t, bh, 0.1, 0.2), facePoint(0, pos.x, pos.y, u, t, bh, 0.9, 0.2),
            facePoint(0, pos.x, pos.y, u, t, bh, 0.9, 0.34), facePoint(0, pos.x, pos.y, u, t, bh, 0.1, 0.34),
          ]);
          g.fill();
        } else if (kind === 'sign') {
          g.fillStyle = '#f6e6b0';
          quad(g, [
            facePoint(0, pos.x, pos.y, u, t, bh, 0.24, 0.5), facePoint(0, pos.x, pos.y, u, t, bh, 0.76, 0.5),
            facePoint(0, pos.x, pos.y, u, t, bh, 0.76, 0.74), facePoint(0, pos.x, pos.y, u, t, bh, 0.24, 0.74),
          ]);
          g.fill();
          g.strokeStyle = css(fallbackAcc);
          g.lineWidth = 1;
          g.stroke();
        } else if (kind === 'vent') {
          g.fillStyle = 'rgba(40, 48, 58, 0.85)';
          g.beginPath();
          g.arc(pos.x, pos.y - bh - t * 0.2, Math.max(1.6, u * 0.14), 0, Math.PI * 2);
          g.fill();
        } else {
          // frame: cornice del blocco
          g.strokeStyle = css(fallbackAcc, 0.85);
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(pos.x - u, pos.y - bh);
          g.lineTo(pos.x, pos.y - bh + t);
          g.lineTo(pos.x + u, pos.y - bh);
          g.stroke();
        }
      }
      // props (arredi a terra)
      for (const pr of design.props) {
        const kind = DESIGN_PROPS[Math.max(0, Math.min(DESIGN_PROPS.length - 1, pr.k))] ?? 'tree';
        const cx = (pr.c - pr.r) * HA + (pr.rot % 2 ? HA * 0.34 : -HA * 0.34);
        const cy = (pr.c + pr.r) * HB + (pr.rot % 2 ? HB * 0.28 : -HB * 0.28);
        if (kind === 'tree') {
          g.strokeStyle = '#6a4a2a';
          g.lineWidth = 1.6;
          linef(g, [cx, cy], [cx, cy - 8]);
          g.fillStyle = '#4f8a44';
          g.beginPath();
          g.arc(cx, cy - 11, 5, 0, Math.PI * 2);
          g.fill();
        } else if (kind === 'lamp') {
          g.strokeStyle = '#9aa2ac';
          g.lineWidth = 1.3;
          linef(g, [cx, cy], [cx, cy - 12]);
          g.fillStyle = '#ffe6a0';
          g.beginPath();
          g.arc(cx, cy - 13, 2, 0, Math.PI * 2);
          g.fill();
        } else if (kind === 'bench') {
          drawBox(g, cx, cy, 4, 2, 2.5, [150, 110, 70], { top: [176, 134, 90] });
        } else if (kind === 'car') {
          drawBox(g, cx, cy, 5, 2.6, 3.4, [196, 76, 62], { top: [226, 116, 98] });
        } else {
          flagpole(g, cx, cy, 14, EFFECTS.flagCloth);
        }
      }
    }, 28, 22, 22, 36, 1, false, lodScale(crisp));
    store.set(ck, sp);
  }
  return sp;
}

/** Edifici con verde e arredo ai margini del piede (piano grafica edifici). */
const DRESSED: Record<string, true> = {
  police: true, fire: true, hospital: true, school: true, university: true, library: true, museum: true, theater: true,
  cathedral: true, stadium: true, plaza: true, tv_tower: true, ferris: true, pyramid: true, arco: true, jail: true,
  college: true, small_park: true, large_park: true, fountain: true, park_pond: true, playground: true, zoo: true,
  sports_park: true, park: true, coal: true, oil: true, gas: true, nuclear: true, fusion: true, fusion_plant: true,
  wte: true, incinerator: true, recycling: true, microwave: true, tower: true,
};

/**
 * Verde attorno agli edifici: uno o due alberi sugli angoli del piede (fuori dal
 * marciapiede), scelti dal seme della chiave e della misura; mai sull'acqua.
 */
function dressSite(g: G, ha: number, hb: number, key: string, n: number) {
  // anche gli stili d'epoca (chiave `famiglia_stile`) hanno il verde attorno al piede
  if (!DRESSED[baseKeyOf(key)]) return;
  const seed = Math.round(hash2i(key.length * 7 + key.charCodeAt(0), key.charCodeAt(key.length - 1) + n, 641) * 997);
  const spots: [number, number][] = [
    [-ha * 0.94, hb * 0.42], [ha * 0.94, -hb * 0.42], [-ha * 0.56, hb * 0.9], [ha * 0.56, -hb * 0.9],
  ];
  const count = 1 + (seed % 2);
  for (let k = 0; k < count; k++) {
    const sp = spots[(seed + k * 2) % spots.length];
    tree(g, sp[0], sp[1], 4.4 + ((seed >> 3) % 3) * 0.6, seed + k * 5);
  }
}

export function getBuildingSprite(key: string, size: number, night = false, lod = 0): Sprite {
  const n = Math.max(1, Math.min(4, size));
  const crisp = lod === 1;
  const ck = `b:${key}:${n}${night ? ':n' : ''}${lodSuffix(crisp)}`;
  const store = crisp ? crispBuildingCache : buildingCache;
  let sp = store.get(ck);
  if (!sp) {
    const ov = night ? null : getOverride(buildingOverrideKey(key, n));
    if (ov) {
      sp = makeOverrideSprite(ov, n * HB);
    } else {
      const spec = buildingSpec(key, n);
      sp = makeSprite(n * HA, n * HB, spec.rise, (g, ha, hb) => withNight(night, () => {
        spec.paint(g, ha, hb);
        dressSite(g, ha, hb, key, n);
      }), 26, 20, 20, 34, 1, false, lodScale(crisp));
    }
    store.set(ck, sp);
  }
  return sp;
}

const farmCache = pixelCache<Sprite>(SPRITE_CACHE_BUDGET.farm);
const crispFarmCache = pixelCache<Sprite>(SPRITE_LOD_BUDGET.farm);

export function getFarmSprite(level: number, variant: number, lod = 0): Sprite {
  const lvl = level <= 1 ? 1 : 2;
  const vr = ((variant % 4) + 4) % 4;
  const crisp = lod === 1;
  const key = `farm:${lvl}:${vr}${lodSuffix(crisp)}`;
  const store = crisp ? crispFarmCache : farmCache;
  let sp = store.get(key);
  if (!sp) {
    const ov = getOverride(farmOverrideKey(lvl, vr));
    if (ov) {
      sp = makeOverrideSprite(ov, HB);
    } else {
      sp = makeSprite(HA, HB, lvl === 1 ? 42 : 58, (g, ha, hb) => paintFarm(g, ha, hb, lvl, vr), 26, 18, 18, 30, 1, false, lodScale(crisp));
    }
    store.set(key, sp);
  }
  return sp;
}

const lotCache = pixelCache<Sprite>(SPRITE_CACHE_BUDGET.lot);
const crispLotCache = pixelCache<Sprite>(SPRITE_LOD_BUDGET.lot);

/** Unità di un lotto: mezza larghezza di un tile interno (u) e mezza altezza (t). */
function lotUnits(size: number, ha: number, hb: number): { u: number; t: number; at: (dr: number, dc: number) => P } {
  const u = ha / size;
  const t = hb / size;
  return { u, t, at: (dr, dc) => [(dc - dr) * u, (dc + dr) * t] };
}

/** Lotto residenziale 2×2: casa con giardino, complesso ad L o due torri su podio. */
function lotR2(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(2, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const wall = ZONE_WALLS.r[(style + (rich ? 3 : 0)) % 8];
  const roof = ZONE_ROOFS.r[(style + 3 + (rich ? 2 : 0)) % 8];
  plinth(g, ha, hb, rich ? [128, 184, 104] : [146, 192, 106], 0.97);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.16) => ({
    dark: [88, 112, 132] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.44, seed, padT: 0.12, padV, box: true,
    curtains: true,
  });
  if (lvl <= 2) {
    // villa con giardino, rimessa e piscina
    const [dx, dy] = at(0.5, 0.3);
    fillDiamond(g, dx, dy, u * 0.7, t * 0.45, 'rgba(214, 204, 180, 0.95)');
    const [hx, hy] = at(-0.4, -0.4);
    const bha = u * 0.72, bhb = t * 0.72;
    const bh = 16 + (lvl === 2 ? 5 : 0) + (rich ? 2 : 0);
    shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, hx, hy, bha, bhb, bh, wall, { top: shade(wall, 0.98) });
    windowGrid(g, hx, hy, bha, bhb, bh, 4, lvl === 2 ? 2 : 1, winOpts(4, lvl === 2 ? 2 : 1, v + lvl * 7));
    door(g, hx, hy, bha, bhb, bh, roof, 0.42);
    downspout(g, hx, hy, bha, bhb, bh);
    gableRoof(g, hx, cyTop, bha * 1.05, bhb * 1.05, 12, roof, style % 2 === 0);
    drawBox(g, hx - bha * 0.4, cyTop - 2, 3.4, 2, 7, [150, 92, 72], { top: [90, 80, 74] });
    // rimessa
    const [gx, gy] = at(0.15, 0.68);
    drawBox(g, gx, gy, u * 0.42, t * 0.42, 11, mixc(wall, [196, 186, 170], 0.4), { top: roof });
    g.fillStyle = 'rgba(70, 78, 88, 0.85)';
    quad(g, [
      facePoint(1, gx, gy, u * 0.42, t * 0.42, 11, 0.22, 0.32), facePoint(1, gx, gy, u * 0.42, t * 0.42, 11, 0.78, 0.32),
      facePoint(1, gx, gy, u * 0.42, t * 0.42, 11, 0.78, 1), facePoint(1, gx, gy, u * 0.42, t * 0.42, 11, 0.22, 1),
    ]);
    g.fill();
    // piscina e giardino
    const [px, py] = at(0.72, 0.48);
    pool(g, px, py, u * 0.3, t * 0.2);
    // aiuola e automobile ferma sul vialetto
    flowerBed(g, px - u * 0.55, py + t * 0.32, u * 0.2, t * 0.14, v + 4);
    if (rich || lvl === 2) parkedCar(g, at(0.5, 0.3)[0], at(0.5, 0.3)[1], Math.PI / 4, v + style, 0.72);
    for (let k = 0; k < 3; k++) {
      const [tx, ty] = at(-0.6 + k * 0.56, 0.92 - k * 0.2);
      tree(g, tx, ty, 8 + ((style + k) % 3), v + k);
    }
    hedge(g, [at(-0.95, -0.2), at(-0.6, -0.85)], [58, 116, 64], 3.4);
    if (style % 2 === 1) {
      // seconda ala bassa
      const [wx, wy] = at(-0.5, 0.45);
      const wTop = drawBox(g, wx, wy, u * 0.36, t * 0.4, 10, shade(wall, 0.96), { top: roof });
      windowGrid(g, wx, wy, u * 0.36, t * 0.4, 10, 2, 1, winOpts(2, 1, v + 5, 0.24));
      void wTop;
    }
  } else if (lvl === 3) {
    // complesso ad L con cortile alberato
    const [ax, ay] = at(-0.35, -0.35);
    const h1 = 42 + (style % 3) * 4;
    shadowDiamond(g, h1 * 0.3, h1 * 0.07, u * 0.9, t * 0.9);
    drawBox(g, ax, ay, u * 0.5, t * 0.5, h1, wall);
    windowGrid(g, ax, ay, u * 0.5, t * 0.5, h1, 4, 5, winOpts(4, 5, v + 5, 0.12));
    drawBox(g, ax, ay, u * 0.52, t * 0.52, 2.6, shade(wall, 1.06), { top: roof });
    const [bx, by] = at(0.42, -0.42);
    const h2 = 30 + (style % 2) * 4;
    drawBox(g, bx, by, u * 0.44, t * 0.44, h2, shade(wall, 0.96), { top: roof });
    windowGrid(g, bx, by, u * 0.44, t * 0.44, h2, 3, 4, winOpts(3, 4, v + 7, 0.12));
    // cortile
    const [cx, cy] = at(0.38, 0.4);
    fillDiamond(g, cx, cy, u * 0.52, t * 0.52, 'rgba(96, 156, 88, 0.95)');
    tree(g, cx, cy, 10, v);
    pool(g, cx + u * 0.2, cy + t * 0.16, u * 0.2, t * 0.12);
    flowerBed(g, cx - u * 0.52, cy + t * 0.42, u * 0.24, t * 0.15, v + 6);
    roofGarden(g, ax - u * 0.06, ay - 38 - h1 * 0.5, u * 0.3, t * 0.34, v + 2);
  } else {
    // due torri su podio con piscina
    const [px, py] = at(0.1, 0.1);
    const podTop = drawBox(g, px, py, u * 1.32, t * 1.32, 14, mixc(wall, [196, 188, 174], 0.35));
    windowGrid(g, px, py, u * 1.32, t * 1.32, 14, 7, 2, { dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.5, seed: v + 9, padT: 0.08, padV: 0.16 });
    const gTops: RGB[] = [[150, 196, 226], [130, 200, 194], [160, 200, 146], [196, 182, 142]];
    const gBots: RGB[] = [[70, 114, 152], [50, 118, 122], [72, 116, 70], [112, 94, 62]];
    for (const [dr, dc, hh] of [[-0.5, -0.5, 62], [0.35, 0.35, 50]] as [number, number, number][]) {
      const [tx, ty] = at(dr, dc);
      const hgt = hh + (rich ? 10 : 0);
      const base = podTop + ty;
      const top = drawBox(g, tx, base, u * 0.5, t * 0.5, hgt, wall, { top: shade(wall, 1.06) });
      glassWall(g, tx, base, u * 0.5, t * 0.5, hgt, gTops[style % 4], gBots[style % 4], 12, 4, v + Math.round(20 + dr * 10));
      drawBox(g, tx, top, u * 0.52, t * 0.52, 3, shade(wall, 1.1), { top: roof });
      g.strokeStyle = '#c9d2da'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(tx, top - 3); g.lineTo(tx, top - 19); g.stroke();
      g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(tx, top - 19, 1.7, 0, Math.PI * 2); g.fill();
    }
    const [qx, qy] = at(0.85, -0.55);
    pool(g, qx, qy, u * 0.32, t * 0.2);
    tree(g, at(-0.85, 0.55)[0], at(-0.85, 0.55)[1], 9, v);
  }
}

/** Lotto residenziale 3×3: tre villette, complesso a U o tre torri su podio. */
function lotR3(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(3, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const wall = ZONE_WALLS.r[(style + (rich ? 3 : 0)) % 8];
  const roof = ZONE_ROOFS.r[(style + 3 + (rich ? 2 : 0)) % 8];
  plinth(g, ha, hb, rich ? [128, 184, 104] : [146, 192, 106], 0.97);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.16) => ({
    dark: [88, 112, 132] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.44, seed, padT: 0.12, padV, box: true,
    curtains: true,
  });
  if (lvl <= 2) {
    // tre villette attorno a una stradina
    const [rx, ry] = at(0, 0);
    fillDiamond(g, rx, ry, u * 0.42, t * 1.5, 'rgba(214, 204, 180, 0.95)');
    if ((v + 1) % 2 === 0) parkedCar(g, rx, ry + t * 0.95, Math.PI / 2, v + 2, 0.66);
    for (let k = 0; k < 3; k++) {
      const [hx, hy] = at(-0.72 + k * 0.72, -0.62 + (k === 1 ? -0.2 : 0.2));
      const bha = u * 0.5, bhb = t * 0.5;
      const bh = 14 + (lvl === 2 ? 4 : 0) + (k === 1 ? 2 : 0) + (rich ? 2 : 0);
      shadowDiamond(g, bh * 0.3, bh * 0.08, bha * 1.08, bhb * 1.08);
      const cyTop = drawBox(g, hx, hy, bha, bhb, bh, mixc(wall, [255, 250, 240], k % 2 ? 0.15 : 0), { top: shade(wall, 0.98) });
      windowGrid(g, hx, hy, bha, bhb, bh, 3, lvl === 2 ? 2 : 1, winOpts(3, lvl === 2 ? 2 : 1, v + k * 5));
      door(g, hx, hy, bha, bhb, bh, roof, 0.44);
      if (k === 0) downspout(g, hx, hy, bha, bhb, bh);
      gableRoof(g, hx, cyTop, bha * 1.04, bhb * 1.04, 10, roof, k % 2 === 0);
    }
    const [px, py] = at(0.9, 0.6);
    pool(g, px, py, u * 0.28, t * 0.2);
    for (let k = 0; k < 4; k++) {
      const [tx, ty] = at(-0.9 + k * 0.6, 1.0 - k * 0.15);
      tree(g, tx, ty, 8 + (k % 3), v + k);
    }
  } else if (lvl === 3) {
    // complesso a U con giardino centrale e parcheggio
    const h1 = 40 + (style % 3) * 4;
    shadowDiamond(g, h1 * 0.3, h1 * 0.07, u * 1.6, t * 1.6);
    // ali laterali
    for (const [dr, dc] of [[-0.7, -0.7], [-0.7, 0.7], [0.7, -0.7]] as [number, number][]) {
      const [ax, ay] = at(dr, dc);
      drawBox(g, ax, ay, u * 0.56, t * 0.56, h1, wall);
      windowGrid(g, ax, ay, u * 0.56, t * 0.56, h1, 4, 5, winOpts(4, 5, v + Math.round(10 + dr * 10 + dc * 3), 0.12));
      drawBox(g, ax, ay, u * 0.58, t * 0.58, 2.6, shade(wall, 1.06), { top: roof });
    }
    // giardino centrale
    const [cx, cy] = at(0.45, 0.05);
    fillDiamond(g, cx, cy, u * 0.9, t * 0.9, 'rgba(96, 156, 88, 0.95)');
    pool(g, cx, cy, u * 0.34, t * 0.24);
    tree(g, cx - u * 0.4, cy + t * 0.2, 10, v);
    tree(g, cx + u * 0.4, cy - t * 0.1, 9, v + 1);
    flowerBed(g, cx, cy + t * 0.56, u * 0.26, t * 0.16, v + 5);
    // parcheggio
    const [lx, ly] = at(1.15, 0.1);
    parkingLot(g, lx, ly, u * 0.7, t * 0.42, 4, v + 3);
  } else {
    // tre torri su podio con piscina e giardini
    const [px, py] = at(0, 0);
    const podTop = drawBox(g, px, py, u * 1.9, t * 1.9, 16, mixc(wall, [196, 188, 174], 0.35));
    windowGrid(g, px, py, u * 1.9, t * 1.9, 16, 9, 2, { dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.5, seed: v + 9, padT: 0.08, padV: 0.16 });
    const gTops: RGB[] = [[150, 196, 226], [130, 200, 194], [160, 200, 146], [196, 182, 142]];
    const gBots: RGB[] = [[70, 114, 152], [50, 118, 122], [72, 116, 70], [112, 94, 62]];
    for (const [dr, dc, hh] of [[-0.95, -0.95, 62], [0.95, -0.95, 70], [0.2, 0.95, 54]] as [number, number, number][]) {
      const [tx, ty] = at(dr, dc);
      const hgt = hh + (rich ? 10 : 0);
      const base = podTop + ty;
      const top = drawBox(g, tx, base, u * 0.56, t * 0.56, hgt, wall, { top: shade(wall, 1.06) });
      glassWall(g, tx, base, u * 0.56, t * 0.56, hgt, gTops[style % 4], gBots[style % 4], 12, 4, v + Math.round(30 + dr * 10 + dc * 3));
      drawBox(g, tx, top, u * 0.58, t * 0.58, 3, shade(wall, 1.1), { top: roof });
      g.strokeStyle = '#c9d2da'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(tx, top - 3); g.lineTo(tx, top - 20); g.stroke();
      g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(tx, top - 20, 1.8, 0, Math.PI * 2); g.fill();
    }
    const [qx, qy] = at(-0.9, 0.9);
    pool(g, qx, qy, u * 0.56, t * 0.36);
    tree(g, qx + u * 0.8, qy + t * 0.3, 10, v);
    tree(g, qx - u * 0.3, qy + t * 0.6, 9, v + 1);
  }
}

/** Lotto commerciale 2×2: centro commerciale o uffici con piazza. */
function lotC2(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(2, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.c[style];
  const roofList: RGB[] = [[112, 124, 136], [126, 118, 106], [104, 124, 134], [140, 128, 112], [108, 120, 130], [122, 112, 100], [100, 122, 126], [130, 120, 108]];
  const roof = roofList[(style + (rich ? 2 : 0)) % 8];
  const accents: RGB[] = [[214, 74, 62], [58, 124, 190], [58, 152, 104], [214, 142, 52], [128, 84, 162], [206, 96, 138], [52, 158, 164], [182, 116, 58]];
  const acc = accents[(style + (rich ? 2 : 0)) % 8];
  const gTops: RGB[] = [[142, 190, 222], [130, 206, 198], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[58, 100, 136], [48, 122, 124], [72, 116, 70], [112, 94, 62]];
  plinth(g, ha, hb, [216, 208, 194], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.16) => ({
    dark: [74, 104, 130] as RGB, lit: [255, 238, 180] as RGB, litChance: 0.5, seed, padT: 0.1, padV,
  });
  if (lvl === 1) {
    // centro commerciale con parcheggio e insegna
    const [mx, my] = at(-0.45, -0.45);
    const bha = u * 0.9, bhb = t * 0.9, h = 20;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const mTop = drawBox(g, mx, my, bha, bhb, h, body, { top: roof });
    windowGrid(g, mx, my, bha, bhb, h, 5, 2, winOpts(5, 2, v + 3, 0.14));
    signBoard(g, mx, mTop - 12, 34, 9, acc);
    roofParts(g, mTop + 2, bha * 0.6, bhb * 0.5, v, false);
    const [px, py] = at(0.55, 0.55);
    parkingLot(g, px, py, u * 0.86, t * 0.86, 6, v + 5);
    tree(g, at(-1.0, 0.5)[0], at(-1.0, 0.5)[1], 9, v);
    flowerBed(g, at(-0.5, 0.85)[0], at(-0.5, 0.85)[1], u * 0.3, t * 0.2, v + 3);
  } else if (lvl === 2) {
    // uffici medi con piazza e fontana
    const [ox, oy] = at(-0.5, -0.55);
    const bha = u * 0.72, bhb = t * 0.72, h = 40;
    shadowDiamond(g, h * 0.18, h * 0.08, bha * 1.1, bhb * 1.1);
    const cyTop = drawBox(g, ox, oy, bha, bhb, h, body, { top: roof });
    glassWall(g, ox, oy, bha, bhb, h, gTops[style % 4], gBots[style % 4], 9, 4, v + 6);
    drawBox(g, ox, cyTop, bha * 0.94, bhb * 0.94, 2.4, shade(body, 1.05), { top: roof });
    roofParts(g, cyTop + 2.4, bha, bhb, v, true);
    const [px, py] = at(0.55, 0.55);
    fillDiamond(g, px, py, u * 0.8, t * 0.8, 'rgba(214, 206, 190, 0.95)');
    pool(g, px, py, u * 0.34, t * 0.24);
    tree(g, at(-1.0, 0.7)[0], at(-1.0, 0.7)[1], 9, v);
    flowerBed(g, at(-0.4, 0.8)[0], at(-0.4, 0.8)[1], u * 0.28, t * 0.18, v + 4);
    tree(g, at(0.7, -1.0)[0], at(0.7, -1.0)[1], 8, v + 1);
  } else if (lvl === 3) {
    // blocco uffici ad L + piazza
    const [ax, ay] = at(-0.45, -0.45);
    const h1 = 58 + (style % 3) * 6;
    shadowDiamond(g, h1 * 0.3, h1 * 0.07, u * 0.92, t * 0.92);
    const t1 = drawBox(g, ax, ay, u * 0.56, t * 0.56, h1, body, { top: roof });
    glassWall(g, ax, ay, u * 0.56, t * 0.56, h1, gTops[style % 4], gBots[style % 4], 13, 4, v + 8);
    drawBox(g, ax, t1, u * 0.56, t * 0.56, 2.6, shade(body, 1.06), { top: roof });
    const [bx, by] = at(0.42, -0.42);
    const h2 = 34;
    const t2 = drawBox(g, bx, by, u * 0.44, t * 0.44, h2, shade(body, 0.96), { top: roof });
    glassWall(g, bx, by, u * 0.44, t * 0.44, h2, gTops[style % 4], gBots[style % 4], 8, 3, v + 10);
    void t2;
    const [px, py] = at(0.45, 0.45);
    fillDiamond(g, px, py, u * 0.66, t * 0.66, 'rgba(214, 206, 190, 0.95)');
    pool(g, px, py, u * 0.26, t * 0.18);
    tree(g, at(-1.0, 0.6)[0], at(-1.0, 0.6)[1], 9, v);
  } else {
    // due torri di uffici su podio con piazza
    const [px, py] = at(0, 0);
    const podTop = drawBox(g, px, py, u * 1.34, t * 1.34, 16, mixc(body, [176, 186, 194], 0.45));
    glassWall(g, px, py, u * 1.34, t * 1.34, 16, [150, 196, 224], [70, 116, 150], 4, 8, v + 1);
    for (const [dr, dc, hh] of [[-0.5, -0.5, 74], [0.4, 0.4, 62]] as [number, number, number][]) {
      const [tx, ty] = at(dr, dc);
      const hgt = hh + (rich ? 10 : 0);
      const base = podTop + ty;
      const top = drawBox(g, tx, base, u * 0.52, t * 0.52, hgt, body, { top: roof });
      glassWall(g, tx, base, u * 0.52, t * 0.52, hgt, gTops[style % 4], gBots[style % 4], 15, 4, v + Math.round(40 + dr * 10 + dc * 4));
      drawBox(g, tx, top, u * 0.54, t * 0.54, 3, shade(body, 1.08), { top: roof });
      g.fillStyle = '#b9c6d2';
      g.beginPath(); g.moveTo(tx - u * 0.1, top - 3); g.lineTo(tx, top - 20); g.lineTo(tx + u * 0.1, top - 3); g.closePath(); g.fill();
      g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(tx, top - 20, 1.7, 0, Math.PI * 2); g.fill();
      void podTop;
    }
    const [qx, qy] = at(0.9, -0.5);
    pool(g, qx, qy, u * 0.34, t * 0.22);
    tree(g, at(-0.9, 0.6)[0], at(-0.9, 0.6)[1], 9, v);
    flowerBed(g, at(-0.4, 0.9)[0], at(-0.4, 0.9)[1], u * 0.28, t * 0.18, v + 5);
  }
}

/** Lotto commerciale 3×3: galleria commerciale, campus di uffici o torre con piazza. */
function lotC3(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(3, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const body = ZONE_WALLS.c[style];
  const roofList: RGB[] = [[112, 124, 136], [126, 118, 106], [104, 124, 134], [140, 128, 112], [108, 120, 130], [122, 112, 100], [100, 122, 126], [130, 120, 108]];
  const roof = roofList[(style + (rich ? 2 : 0)) % 8];
  const accents: RGB[] = [[214, 74, 62], [58, 124, 190], [58, 152, 104], [214, 142, 52], [128, 84, 162], [206, 96, 138], [52, 158, 164], [182, 116, 58]];
  const acc = accents[(style + (rich ? 2 : 0)) % 8];
  const gTops: RGB[] = [[142, 190, 222], [130, 206, 198], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[58, 100, 136], [48, 122, 124], [72, 116, 70], [112, 94, 62]];
  plinth(g, ha, hb, [216, 208, 194], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.14) => ({
    dark: [74, 104, 130] as RGB, lit: [255, 238, 180] as RGB, litChance: 0.5, seed, padT: 0.08, padV,
  });
  if (lvl <= 2) {
    // galleria commerciale con parcheggio e ingressi vetrati
    const [mx, my] = at(-0.5, -0.5);
    const bha = u * 1.02, bhb = t * 0.9, h = 22;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.06, bhb * 1.06);
    const mTop = drawBox(g, mx, my, bha, bhb, h, body, { top: roof });
    windowGrid(g, mx, my, bha, bhb, h, 7, 2, winOpts(7, 2, v + 3, 0.12));
    // atrio vetrato
    const aTop = drawBox(g, mx, my + t * 0.2, u * 0.48, t * 0.48, h + 14, mixc(body, [200, 226, 240], 0.6), { top: roof });
    glassWall(g, mx, my + t * 0.2, u * 0.48, t * 0.48, h + 14, [200, 230, 248], [90, 140, 172], 5, 4, v + 5);
    void aTop;
    signBoard(g, mx - u * 0.5, mTop - 12, 44, 10, acc);
    roofParts(g, mTop + 2, bha * 0.7, bhb * 0.6, v, false);
    const [px, py] = at(0.6, 0.6);
    parkingLot(g, px, py, u * 1.0, t * 0.86, 9, v + 7);
    tree(g, at(-1.2, 0.7)[0], at(-1.2, 0.7)[1], 9, v);
    tree(g, at(0.7, -1.2)[0], at(0.7, -1.2)[1], 8, v + 1);
  } else if (lvl === 3) {
    // campus di uffici: due palazzi e piazza alberata
    const h1 = 56 + (style % 3) * 6;
    for (const [dr, dc, w] of [[-0.75, -0.75, 0.6], [0.75, -0.75, 0.52]] as [number, number, number][]) {
      const [ox, oy] = at(dr, dc);
      shadowDiamond(g, h1 * 0.3, h1 * 0.07, u * 0.72, t * 0.72);
      const top = drawBox(g, ox, oy, u * w, t * w, h1, body, { top: roof });
      glassWall(g, ox, oy, u * w, t * w, h1, gTops[style % 4], gBots[style % 4], 13, 4, v + Math.round(50 + dr * 10 + dc * 3));
      drawBox(g, ox, top, u * w, t * w, 2.6, shade(body, 1.06), { top: roof });
      roofParts(g, top + 2.6, u * w, t * w, v, true);
    }
    const [px, py] = at(0.55, 0.55);
    fillDiamond(g, px, py, u * 1.0, t * 1.0, 'rgba(214, 206, 190, 0.95)');
    pool(g, px, py, u * 0.4, t * 0.28);
    for (let k = 0; k < 3; k++) tree(g, px - u * 0.7 + k * u * 0.7, py + t * 0.1 - k * t * 0.5, 10, v + k);
  } else {
    // torre di uffici con piazza e giardini
    const [ox, oy] = at(-0.55, -0.55);
    const h = 84 + (rich ? 12 : 0);
    const bha = u * 0.62, bhb = t * 0.62;
    shadowDiamond(g, h * 0.18, h * 0.07, bha * 1.15, bhb * 1.15);
    const top = drawBox(g, ox, oy, bha, bhb, h, body, { top: roof });
    glassWall(g, ox, oy, bha, bhb, h, gTops[style % 4], gBots[style % 4], 17, 5, v + 9);
    const t2 = drawBox(g, ox, top, bha * 0.72, bhb * 0.72, 16, mixc(body, [200, 212, 222], 0.5), { top: roof });
    g.fillStyle = '#b9c6d2';
    g.beginPath(); g.moveTo(ox - u * 0.12, t2); g.lineTo(ox, t2 - 24); g.lineTo(ox + u * 0.12, t2); g.closePath(); g.fill();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(ox, t2 - 24, 1.8, 0, Math.PI * 2); g.fill();
    const [px, py] = at(0.75, 0.75);
    fillDiamond(g, px, py, u * 0.95, t * 0.95, 'rgba(214, 206, 190, 0.95)');
    pool(g, px, py, u * 0.4, t * 0.28);
    tree(g, at(-1.25, 0.8)[0], at(-1.25, 0.8)[1], 11, v);
    tree(g, at(1.25, -1.25)[0], at(1.25, -1.25)[1], 10, v + 1);
    roofGarden(g, ox, top + 7, bha * 0.7, bhb * 0.7, v + 2);
  }
}

/** Lotto industriale 2×2: capannone con piazzale, fabbrica o raffineria. */
function lotI2(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(2, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const bodies: RGB[] = [[176, 160, 128], [160, 148, 124], [152, 132, 108], [168, 158, 140], [148, 140, 132], [184, 170, 140], [140, 130, 118], [172, 150, 118]];
  const body = bodies[style];
  const roofList: RGB[] = [[104, 104, 100], [92, 100, 108], [116, 100, 88], [96, 112, 104]];
  const roof = roofList[(style + (rich ? 1 : 0)) % 4];
  plinth(g, ha, hb, [190, 182, 162], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.14) => ({
    dark: [76, 96, 114] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.36, seed, padT: 0.1, padV,
  });
  const dock = (cx: number, cyBase: number, bha: number, bhb: number, h: number, count = 3) => {
    for (let k = 0; k < count; k++) {
      const tt = 0.12 + k * (0.76 / Math.max(1, count));
      g.fillStyle = 'rgba(52, 58, 66, 0.9)';
      quad(g, [
        facePoint(1, cx, cyBase, bha, bhb, h, tt, 0.42), facePoint(1, cx, cyBase, bha, bhb, h, tt + 0.16, 0.42),
        facePoint(1, cx, cyBase, bha, bhb, h, tt + 0.16, 1), facePoint(1, cx, cyBase, bha, bhb, h, tt, 1),
      ]);
      g.fill();
    }
  };
  if (lvl === 1) {
    // capannone grande con banchina e camion
    const [hx, hy] = at(-0.4, -0.4);
    const bha = u * 0.86, bhb = t * 0.86, h = 20;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, hx, hy, bha, bhb, h, body, { top: roof });
    const bays = 2 + (style % 3);
    const step = (bha * 1.62) / (bays + 0.5);
    for (let k = 0; k < bays; k++) {
      const ox = hx - bha * 0.8 + k * step;
      g.fillStyle = css(shade(roof, 1.14 - k * 0.07));
      if (style % 2 === 0) quad(g, [[ox, cyTop], [ox + step, cyTop - 6], [ox + step, cyTop + 1], [ox, cyTop + 7]]);
      else quad(g, [[ox, cyTop - 6], [ox + step, cyTop], [ox + step, cyTop + 7], [ox, cyTop + 1]]);
      g.fill();
    }
    dock(hx, hy, bha, bhb, h, 2 + (style % 2));
    windowGrid(g, hx, hy, bha, bhb, h, 5, 1, winOpts(5, 1, v + 4));
    const [px, py] = at(0.6, 0.6);
    fillDiamond(g, px, py, u * 0.86, t * 0.86, 'rgba(196, 188, 168, 0.95)');
    containers(g, px, py - t * 0.2, u * 0.6, t * 0.5, v + 2, 2, 2);
    smallTruck(g, at(-1.05, 0.9)[0], at(-1.05, 0.9)[1], v);
  } else if (lvl === 2) {
    // fabbrica con tetto a denti di sega e due ciminiere
    const [hx, hy] = at(-0.45, -0.45);
    const bha = u * 0.9, bhb = t * 0.8, h = 22;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, hx, hy, bha, bhb, h, body, { top: roof });
    for (let k = 0; k < 4; k++) {
      const ox = hx - bha * 0.7 + k * bha * 0.44;
      g.fillStyle = css(shade(roof, 1.14 - k * 0.06));
      quad(g, [[ox, cyTop + hb * 0.04], [ox + bha * 0.3, cyTop - 6], [ox + bha * 0.3, cyTop + 1], [ox, cyTop + hb * 0.06 + 5]]);
      g.fill();
    }
    windowGrid(g, hx, hy, bha, bhb, h, 6, 2, winOpts(6, 2, v + 6));
    const cxs = style % 3 === 0 ? [hx + bha * 0.62, hx + bha * 0.2] : style % 3 === 1 ? [hx + bha * 0.7, hx - bha * 0.3] : [hx + bha * 0.3, hx - bha * 0.4, hx + bha * 0.7];
    for (const ox of cxs) {
      const sy = hy + (ox - hx) * 0.5;
      cylinder(g, ox, sy - 22, 5, 30 + (style % 4) * 2, [140, 96, 84], { bands: true, cap: [56, 50, 48] });
      smoke(g, ox, sy - 58, 8);
    }
    const [px, py] = at(0.62, 0.62);
    parkingLot(g, px, py, u * 0.8, t * 0.6, 4, v + 4);
    smallTruck(g, px, py, v + 1);
  } else {
    // raffineria 2×2 con torri, serbatoi e torcia
    fillDiamond(g, 0, 0, ha * 0.94, hb * 0.94, 'rgba(190, 182, 164, 0.95)');
    const [hx, hy] = at(-0.55, -0.55);
    const h = 20;
    const cyTop = drawBox(g, hx, hy, u * 0.78, t * 0.78, h, body, { top: [108, 112, 112] });
    windowGrid(g, hx, hy, u * 0.78, t * 0.78, h, 4, 2, winOpts(4, 2, v + 8));
    const tanks: [number, number, number, number][] = [
      [0.35, -0.6 + (style % 3) * 0.12, 8, 38],
      [0.65, -0.2 - (style % 2) * 0.14, 7, 30],
      [0.2 + (style % 2) * 0.12, 0.3, 6, 24],
    ];
    if (style % 4 === 3) tanks.push([0.7, 0.4, 7, 28]);
    for (const [dr, dc, r, hh] of tanks) {
      const [tx, ty] = at(dr, dc);
      cylinder(g, tx, ty, r, hh, [186, 192, 196], { cap: [214, 220, 224], bands: true });
      roofValve(g, tx + r, ty, Math.max(1.3, r * 0.22));
    }
    const [sx, sy] = at(0.8, 0.8);
    cylinder(g, sx, sy, 13, 20, [196, 202, 206], { cap: [224, 228, 232] });
    cylinder(g, sx + u * 0.7, sy + t * 0.2, 10, 16, [186, 192, 196], { cap: [214, 220, 224] });
    g.strokeStyle = 'rgba(150, 156, 164, 0.95)';
    g.lineWidth = 2.4;
    linef(g, [hx + u * 0.5, cyTop + hb * 0.2], [at(0.35, -0.6)[0], at(0.35, -0.6)[1] - 20]);
    g.strokeStyle = '#8a9098';
    g.lineWidth = 2.6;
    linef(g, [hx - u * 0.5, hy - t * 0.4], [hx - u * 0.5, hy - t * 0.4 - 40]);
    g.fillStyle = 'rgba(255, 180, 80, 0.9)';
    g.beginPath(); g.arc(hx - u * 0.5, hy - t * 0.4 - 44, 3.6, 0, Math.PI * 2); g.fill();
    void cyTop;
  }
}

/** Lotto industriale 3×3: piattaforma logistica, grande stabilimento o complesso chimico. */
function lotI3(g: G, ha: number, hb: number, lvl: number, v: number) {
  const { u, t, at } = lotUnits(3, ha, hb);
  const style = v % 8;
  const rich = variantRich(v);
  const bodies: RGB[] = [[176, 160, 128], [160, 148, 124], [152, 132, 108], [168, 158, 140], [148, 140, 132], [184, 170, 140], [140, 130, 118], [172, 150, 118]];
  const body = bodies[style];
  const roofList: RGB[] = [[104, 104, 100], [92, 100, 108], [116, 100, 88], [96, 112, 104]];
  const roof = roofList[(style + (rich ? 1 : 0)) % 4];
  plinth(g, ha, hb, [190, 182, 162], 0.95);
  const winOpts = (cols: number, rows: number, seed: number, padV = 0.14) => ({
    dark: [76, 96, 114] as RGB, lit: [255, 232, 160] as RGB, litChance: 0.36, seed, padT: 0.1, padV,
  });
  if (lvl === 1) {
    // piattaforma logistica con container, magazzino e camion
    const [hx, hy] = at(-0.75, -0.75);
    const bha = u * 0.86, bhb = t * 0.86, h = 18;
    shadowDiamond(g, h * 0.4, h * 0.1, bha * 1.08, bhb * 1.08);
    const cyTop = drawBox(g, hx, hy, bha, bhb, h, body, { top: roof });
    const bays = 3 + (style % 3);
    const step = (bha * 1.72) / (bays + 0.4);
    for (let k = 0; k < bays; k++) {
      const ox = hx - bha * 0.86 + k * step;
      g.fillStyle = css(shade(roof, 1.12 - k * 0.05));
      if (style % 2 === 0) quad(g, [[ox, cyTop], [ox + step, cyTop - 6], [ox + step, cyTop + 1], [ox, cyTop + 6.6]]);
      else quad(g, [[ox, cyTop - 6], [ox + step, cyTop], [ox + step, cyTop + 6.6], [ox, cyTop + 1]]);
      g.fill();
    }
    windowGrid(g, hx, hy, bha, bhb, h, 5, 1, winOpts(5, 1, v + 3));
    const [px, py] = at(0.55 + (style % 3) * 0.16, 0.55 + (style % 2) * 0.2);
    fillDiamond(g, px, py, u * 1.1, t * 1.1, 'rgba(196, 188, 168, 0.95)');
    containers(g, px, py - t * 0.4, u * 0.86, t * 0.72, v + 2, 1 + (style % 3), 2 + (style % 2));
    smallTruck(g, at(-1.3, 1.0)[0], at(-1.3, 1.0)[1], v);
    smallTruck(g, at(1.25, -1.2)[0], at(1.25, -1.2)[1], v + 2);
  } else if (lvl === 2) {
    // grande stabilimento: due capannoni e ciminiere
    const h1 = 24;
    const [ax, ay] = at(-0.75, -0.75);
    shadowDiamond(g, h1 * 0.4, h1 * 0.1, u * 1.02, t * 0.9);
    const t1 = drawBox(g, ax, ay, u * 0.94, t * 0.8, h1, body, { top: roof });
    windowGrid(g, ax, ay, u * 0.94, t * 0.8, h1, 6, 2, winOpts(6, 2, v + 5));
    for (let k = 0; k < 4; k++) {
      const ox = ax - u * 0.74 + k * u * 0.46;
      g.fillStyle = css(shade(roof, 1.14 - k * 0.05));
      quad(g, [[ox, t1 + t * 0.04], [ox + u * 0.3, t1 - 6], [ox + u * 0.3, t1 + 1], [ox, t1 + t * 0.04 + 5]]);
      g.fill();
    }
    const [bx, by] = at(0.6, -0.6);
    const t2 = drawBox(g, bx, by, u * 0.68, t * 0.68, 15, mixc(body, [124, 130, 138], 0.45), { top: [100, 106, 112] });
    windowGrid(g, bx, by, u * 0.68, t * 0.68, 15, 4, 1, winOpts(4, 1, v + 7));
    void t2;
    const stacks: [number, number, number][] = [
      [-0.55 + (style % 2) * 0.2, 0.7, 34],
      [0.9, 0.2 - (style % 3) * 0.16, 30],
      [0.2, 0.95 - (style % 2) * 0.2, 26],
    ];
    if (style % 3 === 2) stacks.push([-0.2, -0.1, 28]);
    for (const [dr, dc, hh] of stacks) {
      const [sx, sy] = at(dr, dc);
      cylinder(g, sx, sy, 5, hh, [140, 96, 84], { bands: true, cap: [56, 50, 48] });
      smoke(g, sx, sy - hh - 6, 8);
    }
    const [tx, ty] = at(1.15, 1.1);
    parkingLot(g, tx, ty, u * 0.7, t * 0.55, 5, v + 4);
    smallTruck(g, tx, ty, v + 1);
  } else {
    // complesso chimico/raffineria con serbatoi, torri e torcia
    fillDiamond(g, 0, 0, ha * 0.95, hb * 0.95, 'rgba(190, 182, 164, 0.95)');
    const [hx, hy] = at(-0.85, -0.85);
    const t1 = drawBox(g, hx, hy, u * 0.86, t * 0.86, 22, body, { top: [108, 112, 112] });
    windowGrid(g, hx, hy, u * 0.86, t * 0.86, 22, 5, 2, winOpts(5, 2, v + 9));
    const towers: [number, number, number, number][] = [
      [0.15, -0.9 + (style % 3) * 0.16, 10, 42],
      [0.55, -0.55, 8, 34],
      [0.95, -0.2 - (style % 2) * 0.2, 7, 28],
      [0.35 + (style % 2) * 0.16, 0.35, 9, 30],
    ];
    if (style % 3 === 1) towers.push([-0.15, 0.15, 7, 26]);
    for (const [dr, dc, r, hh] of towers) {
      const [tx, ty] = at(dr, dc);
      cylinder(g, tx, ty, r, hh, [186, 192, 196], { cap: [214, 220, 224], bands: true });
      roofValve(g, tx + r, ty, Math.max(1.3, r * 0.22));
    }
    for (const [dr, dc, r] of [[0.95, 0.95, 16], [0.35, 1.1, 12], [1.1, 0.35, 12]] as [number, number, number][]) {
      const [sx, sy] = at(dr, dc);
      cylinder(g, sx, sy, r, 18 + r * 0.3, [198, 204, 208], { cap: [226, 230, 234] });
    }
    g.strokeStyle = 'rgba(150, 156, 164, 0.95)';
    g.lineWidth = 2.6;
    linef(g, [hx + u * 0.6, t1 + t * 0.2], [at(0.35, 0.35)[0], at(0.35, 0.35)[1] - 16]);
    g.strokeStyle = '#8a9098';
    g.lineWidth = 2.8;
    linef(g, [hx - u * 0.6, hy - t * 0.5], [hx - u * 0.6, hy - t * 0.5 - 46]);
    g.fillStyle = 'rgba(255, 180, 80, 0.9)';
    g.beginPath(); g.arc(hx - u * 0.6, hy - t * 0.5 - 50, 4, 0, Math.PI * 2); g.fill();
    containers(g, at(-0.95, 0.95)[0], at(-0.95, 0.95)[1], u * 0.5, t * 0.4, v + 3, 1, 3);
    smallTruck(g, at(-0.2, 0.2)[0] + u * 0.3, at(-0.2, 0.2)[1] + t * 0.3, v + 1);
  }
}

// --- lotti grandi e rettangolari: moduli riutilizzabili e progetti generici

/** Base del lotto w×h (larghezza in colonne, altezza in righe) come parallelogramma isometrico. */
function lotPaving(g: G, w: number, h: number, color: RGB, inset = 0.97) {
  const at = (dr: number, dc: number): P => [(dc - dr) * HA, (dc + dr) * HB];
  const hw = (w * inset) / 2;
  const hh = (h * inset) / 2;
  const pts: P[] = [at(-hh, -hw), at(-hh, hw), at(hh, hw), at(hh, -hw)];
  g.fillStyle = css(color);
  quad(g, pts);
  g.fill();
  g.strokeStyle = 'rgba(38, 44, 52, 0.3)';
  g.lineWidth = 1.3;
  quad(g, pts);
  g.stroke();
}

/** Villetta del lotto: box con finestre, porta e tetto a due falde o piano. */
function lotHouse(g: G, x: number, y: number, size: number, h: number, wall: RGB, roof: RGB, seed: number, gable: boolean) {
  const bha = HA * size;
  const bhb = HB * size;
  g.fillStyle = 'rgba(8, 18, 32, 0.26)';
  diamond(g, x + h * 0.2, y + h * 0.07, bha * 1.1, bhb * 1.1);
  g.fill();
  const top = drawBox(g, x, y, bha, bhb, h, wall, { top: shade(wall, 0.98) });
  windowGrid(g, x, y, bha, bhb, h, size >= 0.85 ? 3 : 2, h > 20 ? 2 : 1, {
    dark: [88, 112, 132], lit: [255, 232, 160], litChance: 0.44, seed, padT: 0.14, padV: 0.16, box: true,
    curtains: true,
  });
  door(g, x, y, bha, bhb, h, roof, 0.44);
  downspout(g, x, y, bha, bhb, h);
  // aiuola fiorita ai piedi della casa
  if (seed % 3 === 0) flowerBed(g, x - bha * 0.62, y + bhb * 0.52, bha * 0.26, bhb * 0.16, seed + 1);
  if (gable) {
    gableRoof(g, x, top, bha * 1.05, bhb * 1.05, Math.max(6, size * 6), roof, seed % 2 === 0);
  } else {
    g.fillStyle = css(shade(roof, 1.02));
    diamond(g, x, top, bha * 1.02, bhb * 1.02);
    g.fill();
  }
}

/** Palazzina o ufficio del lotto: box con vetrate o finestre, cornice e antenna. */
function lotBlock(g: G, x: number, y: number, size: number, h: number, body: RGB, roof: RGB, opts: {
  glass?: [RGB, RGB]; floors: number; cols: number; seed: number; mast?: boolean;
}) {
  const bha = HA * size;
  const bhb = HB * size;
  g.fillStyle = 'rgba(8, 18, 32, 0.28)';
  diamond(g, x + h * 0.24, y + h * 0.09, bha * 1.08, bhb * 1.08);
  g.fill();
  const top = drawBox(g, x, y, bha, bhb, h, body, { top: roof });
  if (opts.glass) {
    glassWall(g, x, y, bha, bhb, h, opts.glass[0], opts.glass[1], opts.floors, opts.cols, opts.seed);
  } else {
    windowGrid(g, x, y, bha, bhb, h, opts.cols, opts.floors, {
      dark: [82, 108, 132], lit: [255, 232, 160], litChance: 0.46, seed: opts.seed, padT: 0.12, padV: 0.13,
      curtains: true,
    });
  }
  drawBox(g, x, top, bha * 1.03, bhb * 1.03, 2.4, shade(body, 1.07), { top: roof });
  if (opts.mast) {
    g.strokeStyle = '#c9d2da'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, top - 2.4); g.lineTo(x, top - 22); g.stroke();
    g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(x, top - 22, 1.7, 0, Math.PI * 2); g.fill();
  }
}

/** Negozio del lotto: vetrina, fascia colorata, insegna e piccolo tetto. */
function lotShop(g: G, x: number, y: number, size: number, h: number, body: RGB, roof: RGB, accent: RGB, seed: number) {
  const bha = HA * size;
  const bhb = HB * size;
  g.fillStyle = 'rgba(8, 18, 32, 0.26)';
  diamond(g, x + h * 0.22, y + h * 0.09, bha * 1.08, bhb * 1.08);
  g.fill();
  const top = drawBox(g, x, y, bha, bhb, h, body, { top: roof });
  glassWall(g, x, y, bha, bhb, h * 0.7, [206, 232, 244], [64, 112, 144], 1, Math.max(3, Math.round(size * 4)), seed);
  for (const side of [0, 1] as const) {
    g.fillStyle = css(side === 0 ? accent : shade(accent, 0.78));
    quad(g, [
      facePoint(side, x, y, bha, bhb, h, 0.05, 0.02), facePoint(side, x, y, bha, bhb, h, 0.95, 0.02),
      facePoint(side, x, y, bha, bhb, h, 0.95, 0.2), facePoint(side, x, y, bha, bhb, h, 0.05, 0.2),
    ]);
    g.fill();
  }
  drawBox(g, x, top, bha * 1.02, bhb * 1.02, 2.2, shade(body, 1.06), { top: roof });
  const sw = Math.min(30, bha * 1.1);
  g.fillStyle = '#f7efd8';
  g.fillRect(x - sw / 2, top - 9, sw, 5);
  g.fillStyle = css(shade(accent, 0.5));
  g.fillRect(x - sw * 0.36, top - 7.6, sw * 0.72, 2.2);
}

/** Capannone del lotto: portone di carico, finestre alte e tetto a falde. */
function lotWarehouse(g: G, x: number, y: number, size: number, h: number, body: RGB, roof: RGB, seed: number) {
  const bha = HA * size;
  const bhb = HB * size;
  g.fillStyle = 'rgba(8, 18, 32, 0.26)';
  diamond(g, x + h * 0.22, y + h * 0.08, bha * 1.08, bhb * 1.08);
  g.fill();
  const top = drawBox(g, x, y, bha, bhb, h, body, { top: shade(roof, 1.04) });
  windowGrid(g, x, y, bha, bhb, h, 3, 1, { dark: [72, 92, 106], lit: [255, 224, 150], litChance: 0.35, seed, padT: 0.1, padV: 0.22 });
  g.fillStyle = 'rgba(56, 62, 70, 0.88)';
  quad(g, [
    facePoint(1, x, y, bha, bhb, h, 0.28, 0.5), facePoint(1, x, y, bha, bhb, h, 0.72, 0.5),
    facePoint(1, x, y, bha, bhb, h, 0.72, 1), facePoint(1, x, y, bha, bhb, h, 0.28, 1),
  ]);
  g.fill();
  g.strokeStyle = 'rgba(226, 220, 204, 0.5)';
  g.lineWidth = 0.8;
  for (let k = 1; k < 3; k++) {
    const v = 0.5 + k * 0.16;
    linef(g, facePoint(1, x, y, bha, bhb, h, 0.3, v), facePoint(1, x, y, bha, bhb, h, 0.7, v));
  }
  gableRoof(g, x, top, bha * 1.04, bhb * 1.04, Math.max(6, size * 4), roof, seed % 2 === 0);
}

/**
 * Lotto di zona grande o rettangolare (w×h tile): villette, complessi residenziali
 * o torri su podio, file di negozi o uffici, capannoni o fabbriche. I lotti
 * quadrati 2×2 e 3×3 mantengono i progetti dedicati di lotR2/lotR3/ecc.
 */
function lotGeneric(g: G, w: number, h: number, zone: ZoneType, lvl: number, v: number) {
  const style = v % 8;
  const rich = variantRich(v);
  const wall = ZONE_WALLS[zone][(style + (rich ? 3 : 0)) % 8];
  const roof = ZONE_ROOFS[zone][(style + 3 + (rich ? 2 : 0)) % 8];
  const at = (dr: number, dc: number): P => [(dc - dr) * HA, (dc + dr) * HB];
  const accents: RGB[] = [[214, 74, 62], [58, 124, 190], [58, 152, 104], [214, 142, 52], [128, 84, 162], [206, 96, 138], [52, 158, 164], [182, 116, 58]];
  const gTops: RGB[] = [[150, 196, 226], [130, 200, 194], [160, 200, 146], [196, 182, 142]];
  const gBots: RGB[] = [[70, 114, 152], [50, 118, 122], [72, 116, 70], [112, 94, 62]];
  const baseCol: RGB = zone === 'r'
    ? (rich ? [128, 184, 104] : [146, 192, 106])
    : zone === 'c' ? [216, 208, 194] : [172, 158, 134];
  lotPaving(g, w, h, baseCol, 0.97);
  const longW = w >= h;
  const across = longW ? h : w;
  const along = longW ? w : h;
  /** Posizioni delle torri sul podio: 1 al centro, 2 in diagonale, 3 a triangolo. */
  const towerOffsets = (nT: number, spread: number): [number, number][] =>
    nT === 1 ? [[0, 0]]
      : nT === 2 ? [[-spread, -spread], [spread, spread]]
        : [[-spread, -spread], [spread, -spread], [0, spread]];
  /** Giardini ai due capi del lato lungo, per riempire i lotti rettangolari. */
  const edgeGarden = (r: number) => {
    const ex = Math.max(0.2, (along - across) / 2);
    for (const sgn of [-1, 1]) {
      const dc = longW ? sgn * (across / 2 + ex * 0.45) : 0;
      const dr = longW ? 0 : sgn * (across / 2 + ex * 0.45);
      const [x, y] = at(dr, dc);
      fillDiamond(g, x, y, HA * r, HB * r, 'rgba(96, 156, 88, 0.9)');
      tree(g, x, y, 8, v + (sgn > 0 ? 1 : 0));
      if (sgn > 0) pool(g, x + HA * r * 0.5, y + HB * r * 0.35, HA * r * 0.36, HB * r * 0.22);
    }
  };
  if (zone === 'r') {
    if (lvl <= 2) {
      // villette con giardino, piscina e siepi
      const n = Math.max(1, Math.min(8, Math.round((w * h) / 1.5)));
      const gx = Math.max(1, Math.min(Math.round(w), Math.round(Math.sqrt((n * w) / h))));
      const gy = Math.max(1, Math.min(Math.round(h), Math.ceil(n / gx)));
      const cell = Math.min(w / gx, h / gy);
      const size = Math.min(1, Math.max(0.52, cell * 0.62));
      for (let iy = 0; iy < gy; iy++) {
        for (let ix = 0; ix < gx; ix++) {
          if (iy * gx + ix >= n) break;
          const dr = ((iy + 0.5) / gy - 0.5) * h;
          const dc = ((ix + 0.5) / gx - 0.5) * w;
          const [x, y] = at(dr, dc);
          const bh = 13 + lvl * 4 + (rich ? 2 : 0) + ((iy + ix + style) % 3) * 2;
          const wv = mixc(wall, [255, 250, 240], ((iy * 2 + ix) % 3) * 0.08);
          lotHouse(g, x, y, size, bh, wv, mixc(roof, ZONE_ROOFS.r[(style + ix + iy) % 8], 0.5), v + iy * 7 + ix * 3, (ix + iy + style) % 2 === 0);
          if (cell >= 1.25) {
            tree(g, x + HA * size * 0.72, y - HB * size * 0.3, 7 + ((ix + iy) % 3), v + ix + iy);
            if ((ix + iy + style) % 3 === 0) pool(g, x - HA * size * 0.78, y + HB * size * 0.28, HA * 0.24, HB * 0.14);
            if ((ix + iy + style) % 2 === 0) flowerBed(g, x - HA * size * 0.5, y + HB * size * 0.56, HA * size * 0.3, HB * size * 0.2, v + ix * 3 + iy);
            // cortile: capanno degli attrezzi, stendino o orto a seconda del sorteggio
            const yard = (ix * 3 + iy * 5 + style) % 3;
            if (yard === 0) yardShed(g, x - HA * size * 0.66, y + HB * size * 0.44, v + ix * 3 + iy);
            else if (yard === 1) clothesline(g, x + HA * size * 0.76, y + HB * size * 0.4, v + ix + iy * 2);
            else veggiePatch(g, x - HA * size * 0.72, y + HB * size * 0.38, v + ix * 5 + iy);
          }
        }
      }
      if (w * h >= 6 && Math.abs(w - h) >= 1) edgeGarden(0.42);
    } else if (lvl === 3) {
      // condomini a schiera o palazzi con cortile alberato
      const n = Math.max(1, Math.min(4, Math.round((w * h) / 3.4)));
      for (let k = 0; k < n; k++) {
        const tp = (k + 0.5) / n - 0.5;
        const dc = longW ? tp * w * 0.7 : (k % 2 ? 0.2 : -0.2) * w;
        const dr = longW ? (k % 2 ? 0.18 : -0.18) * h : tp * h * 0.7;
        const [x, y] = at(dr, dc);
        const size = Math.min(1.35, Math.max(0.72, Math.min(w, h) * 0.38));
        const bh = 34 + (style % 3) * 4 + (rich ? 6 : 0) + (k % 2) * 3;
        const wv = mixc(wall, [255, 250, 240], k % 2 ? 0.12 : 0);
        lotBlock(g, x, y, size, bh, wv, roof, { floors: Math.max(3, Math.round(bh / 9)), cols: size > 1 ? 4 : 3, seed: v + k * 9 });
        balconies(g, x, y, HA * size, HB * size, bh, [0.28, 0.6], 'rgba(248, 244, 236, 0.92)');
      }
      const [cx, cy] = at(longW ? 0 : 0.08, longW ? 0.08 : 0);
      const cs = Math.max(0.32, Math.min(1, Math.min(w, h) * 0.26));
      fillDiamond(g, cx, cy, HA * cs, HB * cs, 'rgba(96, 156, 88, 0.92)');
      tree(g, cx, cy, 9, v);
      flowerBed(g, cx - HA * cs * 0.5, cy + HB * cs * 0.45, HA * 0.24, HB * 0.15, v + 4);
      if (w * h >= 12) pool(g, cx + HA * cs * 0.7, cy + HB * cs * 0.4, HA * 0.26, HB * 0.16);
    } else {
      // torri su podio con piscina e giardini
      const pod = Math.max(1.2, Math.min(w, h) * 0.72);
      const podTop = drawBox(g, 0, 0, HA * pod, HB * pod, 14, mixc(wall, [196, 188, 174], 0.35));
      windowGrid(g, 0, 0, HA * pod, HB * pod, 14, Math.max(4, Math.round(pod * 3)), 2, { dark: [80, 100, 120], lit: [255, 236, 170], litChance: 0.5, seed: v + 9, padT: 0.08, padV: 0.16 });
      const nT = w * h >= 12 ? 3 : w * h >= 6 ? 2 : 1;
      const ts = Math.max(0.55, pod * (nT === 1 ? 0.5 : 0.34));
      const spread = pod * 0.29;
      const tops = towerOffsets(nT, spread);
      for (let k = 0; k < nT; k++) {
        const [tx, ty] = at(tops[k][0], tops[k][1]);
        const bh = (56 + k * 5 + (rich ? 10 : 0)) * Math.max(0.7, Math.min(1.15, ts / 0.8));
        const base = podTop + ty;
        g.fillStyle = 'rgba(8, 18, 32, 0.24)';
        diamond(g, tx + bh * 0.2, base + bh * 0.07, HA * ts * 1.05, HB * ts * 1.05);
        g.fill();
        drawBox(g, tx, base, HA * ts, HB * ts, bh, wall, { top: roof });
        glassWall(g, tx, base, HA * ts, HB * ts, bh, gTops[style % 4], gBots[style % 4], Math.max(4, Math.round(bh / 10)), Math.max(3, Math.round(ts * 5)), v + 20 + k * 5);
        drawBox(g, tx, base - bh, HA * ts * 1.04, HB * ts * 1.04, 3, shade(wall, 1.1), { top: roof });
        g.strokeStyle = '#c9d2da'; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(tx, base - bh - 3); g.lineTo(tx, base - bh - 19); g.stroke();
        g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(tx, base - bh - 19, 1.7, 0, Math.PI * 2); g.fill();
      }
      if (Math.abs(w - h) >= 0.9) edgeGarden(0.42);
      else if (w * h >= 12) {
        const [qx, qy] = at(h * 0.34, -w * 0.32);
        fillDiamond(g, qx, qy, HA * 0.42, HB * 0.42, 'rgba(96, 156, 88, 0.9)');
        pool(g, qx, qy, HA * 0.24, HB * 0.14);
        tree(g, qx + HA * 0.5, qy - HB * 0.2, 8, v);
      }
    }
  } else if (zone === 'c') {
    if (lvl <= 2) {
      // fila di negozi con parcheggio e insegne
      const n = Math.max(1, Math.min(6, Math.round((w * h) / 1.6)));
      for (let k = 0; k < n; k++) {
        const tp = (k + 0.5) / n - 0.5;
        const dc = longW ? tp * w * 0.8 : (k % 2 ? 0.2 : -0.2) * w;
        const dr = longW ? (n > 2 ? (k % 2 ? 0.16 : -0.16) * h : 0) : tp * h * 0.8;
        const [x, y] = at(dr, dc);
        const size = Math.min(1.05, Math.max(0.56, Math.min(longW ? h * 0.72 : w * 0.72, 1.05)));
        const bh = 16 + lvl * 4 + (rich ? 4 : 0) + (k % 3) * 2;
        lotShop(g, x, y, size, bh, mixc(wall, [255, 252, 246], (k % 3) * 0.08), roof, accents[(style + k) % 8], v + k * 5);
      }
      if (w * h >= 4) {
        const [px, py] = at(longW ? h * 0.3 : -h * 0.3, longW ? -w * 0.32 : w * 0.28);
        parkingLot(g, px, py, HA * Math.min(0.9, w * 0.3), HB * Math.min(0.9, w * 0.3), 5, v + 3);
      }
      if (Math.abs(w - h) >= 1) edgeGarden(0.38);
    } else if (lvl === 3) {
      // uffici medi con piazza e fontana
      const n = Math.max(1, Math.min(3, Math.round((w * h) / 4.2)));
      for (let k = 0; k < n; k++) {
        const tp = (k + 0.5) / n - 0.5;
        const dc = longW ? tp * w * 0.56 : (k % 2 ? 0.2 : -0.2) * w;
        const dr = longW ? (k % 2 ? 0.2 : -0.2) * h : tp * h * 0.56;
        const [x, y] = at(dr, dc);
        const size = Math.min(1.45, Math.max(0.82, Math.min(w, h) * 0.4));
        const bh = 36 + (style % 3) * 6 + (rich ? 8 : 0) + k * 4;
        lotBlock(g, x, y, size, bh, k % 2 ? shade(wall, 0.96) : wall, roof, {
          glass: k % 2 === 0 ? [gTops[style % 4], gBots[style % 4]] : undefined,
          floors: Math.max(4, Math.round(bh / 9)), cols: Math.max(3, Math.round(size * 4)), seed: v + k * 8,
        });
      }
      const [px, py] = at(longW ? h * 0.32 : -h * 0.32, longW ? -w * 0.32 : w * 0.32);
      fillDiamond(g, px, py, HA * 0.36, HB * 0.36, 'rgba(214, 206, 190, 0.95)');
      pool(g, px, py, HA * 0.24, HB * 0.14);
      tree(g, px - HA * 0.45, py + HB * 0.28, 8, v);
      flowerBed(g, px + HA * 0.42, py + HB * 0.24, HA * 0.26, HB * 0.16, v + 2);
    } else {
      // torri di uffici su podio con piazza
      const pod = Math.max(1.2, Math.min(w, h) * 0.7);
      const podTop = drawBox(g, 0, 0, HA * pod, HB * pod, 16, mixc(wall, [176, 186, 194], 0.45));
      glassWall(g, 0, 0, HA * pod, HB * pod, 16, [150, 196, 224], [70, 116, 150], 4, Math.max(4, Math.round(pod * 4)), v + 1);
      const nT = w * h >= 12 ? 3 : w * h >= 6 ? 2 : 1;
      const ts = Math.max(0.55, pod * (nT === 1 ? 0.5 : 0.34));
      const spread = pod * 0.29;
      const tops = towerOffsets(nT, spread);
      for (let k = 0; k < nT; k++) {
        const [tx, ty] = at(tops[k][0], tops[k][1]);
        const bh = (66 + k * 6 + (rich ? 12 : 0)) * Math.max(0.7, Math.min(1.15, ts / 0.8));
        const base = podTop + ty;
        g.fillStyle = 'rgba(8, 18, 32, 0.24)';
        diamond(g, tx + bh * 0.2, base + bh * 0.07, HA * ts * 1.05, HB * ts * 1.05);
        g.fill();
        drawBox(g, tx, base, HA * ts, HB * ts, bh, wall, { top: roof });
        glassWall(g, tx, base, HA * ts, HB * ts, bh, gTops[style % 4], gBots[style % 4], Math.max(5, Math.round(bh / 10)), Math.max(3, Math.round(ts * 5)), v + 30 + k * 7);
        drawBox(g, tx, base - bh, HA * ts * 1.04, HB * ts * 1.04, 3, shade(wall, 1.08), { top: roof });
        g.strokeStyle = '#c9d2da'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(tx, base - bh - 3); g.lineTo(tx, base - bh - 18); g.stroke();
        g.fillStyle = '#e34b3f'; g.beginPath(); g.arc(tx, base - bh - 18, 1.6, 0, Math.PI * 2); g.fill();
      }
      const [qx, qy] = at(longW ? h * 0.34 : -h * 0.34, longW ? -w * 0.32 : w * 0.32);
      fillDiamond(g, qx, qy, HA * 0.34, HB * 0.34, 'rgba(214, 206, 190, 0.95)');
      pool(g, qx, qy, HA * 0.22, HB * 0.13);
      flowerBed(g, qx + HA * 0.42, qy + HB * 0.22, HA * 0.24, HB * 0.14, v + 3);
      if (Math.abs(w - h) >= 1) edgeGarden(0.38);
    }
  } else {
    // industriale: capannoni, serbatoi, container e ciminiere
    if (lvl <= 2) {
      const n = Math.max(1, Math.min(4, Math.round((w * h) / 2.6)));
      for (let k = 0; k < n; k++) {
        const tp = (k + 0.5) / n - 0.5;
        const dc = longW ? tp * w * 0.76 : (k % 2 ? 0.2 : -0.2) * w;
        const dr = longW ? (k % 2 ? 0.2 : -0.2) * h : tp * h * 0.76;
        const [x, y] = at(dr, dc);
        const size = Math.min(1.2, Math.max(0.64, Math.min(w, h) * 0.42));
        const bh = 12 + lvl * 3 + (rich ? 3 : 0) + (k % 2) * 3;
        lotWarehouse(g, x, y, size, bh, mixc(wall, [200, 190, 170], (k % 2) * 0.14), ZONE_ROOFS.i[(style + k) % 8], v + k * 5);
        if (size >= 0.9 && k === 0) containers(g, x + HA * 1.15, y + HB * 0.25, HA * 0.26, HB * 0.26, v + k, 1, 2);
      }
      if (w * h >= 4) {
        const [tx, ty] = at(longW ? -h * 0.3 : h * 0.3, longW ? w * 0.32 : -w * 0.3);
        cylinder(g, tx, ty, HA * 0.26, 13, [176, 172, 164], { cap: [206, 202, 194], bands: true });
        roofValve(g, tx + HA * 0.26, ty, 1.5);
      }
      const [trx, try_] = at(longW ? h * 0.3 : -h * 0.3, longW ? -w * 0.28 : w * 0.28);
      smallTruck(g, trx, try_, v);
    } else {
      const n = Math.max(1, Math.min(3, Math.round((w * h) / 4.2)));
      for (let k = 0; k < n; k++) {
        const tp = (k + 0.5) / n - 0.5;
        const dc = longW ? tp * w * 0.54 : (k % 2 ? 0.22 : -0.22) * w;
        const dr = longW ? (k % 2 ? 0.22 : -0.22) * h : tp * h * 0.54;
        const [x, y] = at(dr, dc);
        const size = Math.min(1.45, Math.max(0.8, Math.min(w, h) * 0.42));
        const bh = 24 + (style % 2) * 4 + (rich ? 4 : 0) + (k % 2) * 4;
        const top = drawBox(g, x, y, HA * size, HB * size, bh, wall, { top: shade(roof, 1.05) });
        windowGrid(g, x, y, HA * size, HB * size, bh, Math.max(3, Math.round(size * 4)), Math.max(2, Math.round(bh / 8)), { dark: [72, 92, 106], lit: [255, 224, 150], litChance: 0.4, seed: v + k * 7, padT: 0.12, padV: 0.14 });
        gableRoof(g, x, top, HA * size * 1.04, HB * size * 1.04, Math.max(6, size * 5), ZONE_ROOFS.i[(style + k) % 8], k % 2 === 0);
        if (k === 0) {
          const chx = x + HA * size * 0.72;
          cylinder(g, chx, y, HA * 0.2, 32 + (style % 3) * 6, [148, 126, 108], { cap: [92, 80, 70], bands: true });
          smoke(g, chx, y - 34 - (style % 3) * 6, 5.5);
        }
      }
      if (w * h >= 4) {
        const [cx2, cy2] = at(longW ? -h * 0.32 : h * 0.32, longW ? w * 0.3 : -w * 0.3);
        containers(g, cx2, cy2, HA * 0.4, HB * 0.4, v + 3, 2, 3);
      }
    }
  }
}

const R2 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotR2(g, ha, hb, lvl, v);
const R3 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotR3(g, ha, hb, lvl, v);
const C2 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotC2(g, ha, hb, lvl, v);
const C3 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotC3(g, ha, hb, lvl, v);
const I2 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotI2(g, ha, hb, lvl, v);
const I3 = (g: G, ha: number, hb: number, lvl: number, v: number) => lotI3(g, ha, hb, lvl, v);
const LOT_PROJECTS: Record<ZoneType, Record<number, (g: G, ha: number, hb: number, lvl: number, v: number) => void>> = {
  r: { 2: R2, 3: R3 },
  c: { 2: C2, 3: C3 },
  i: { 2: I2, 3: I3 },
};

/** Altezza dello sprite del lotto in base a zona, livello e superficie w×h. */
function lotRise(zone: ZoneType, lvl: number, w: number, h = w): number {
  const base = zone === 'r' ? [0, 20, 34, 54, 96] : zone === 'c' ? [0, 30, 60, 92, 134] : [0, 32, 60, 84, 88];
  const r = base[Math.max(0, Math.min(4, lvl))] ?? 60;
  return r + (Math.max(w, h) - 1) * 26 + (Math.min(w, h) - 1) * 8;
}

/**
 * Lotto di zona w×h (larghezza in colonne, altezza in righe): i quadrati 2×2 e
 * 3×3 usano i progetti dedicati, gli altri (grandi 4×4, 4×3, 3×4, 4×2, 2×4, 3×2,
 * 2×3, 2×1, 1×2, ...) il progetto generico su misura.
 */
export function getLotSprite(zone: ZoneType, level: number, tiles: number, variant: number, rows = tiles, night = false, lod = 0): Sprite {
  const lvl = Math.max(1, Math.min(4, level));
  const w = Math.max(1, Math.min(4, Math.round(tiles)));
  const h = Math.max(1, Math.min(4, Math.round(rows)));
  const vr = ((variant % ZONE_VARIANTS) + ZONE_VARIANTS) % ZONE_VARIANTS;
  const crisp = lod === 1;
  if (w === 1 && h === 1) return getZoneSprite(zone, lvl, vr, night, lod);
  const square = w === h && (w === 2 || w === 3);
  const key = `lot:${zone}:${lvl}:${w}x${h}:${vr}${night ? ':n' : ''}${lodSuffix(crisp)}`;
  const store = crisp ? crispLotCache : lotCache;
  let sp = store.get(key);
  if (!sp) {
    const ov = night ? null : getOverride(lotOverrideKey(zone, lvl, w, h, vr));
    const ha = ((w + h) / 2) * HA;
    const hb = ((w + h) / 2) * HB;
    if (ov) {
      sp = makeOverrideSprite(ov, hb);
    } else if (square) {
      const painter = LOT_PROJECTS[zone][w] ?? LOT_PROJECTS[zone][2];
      sp = makeSprite(ha, hb, lotRise(zone, lvl, w, h), (g, a, b) => {
        withNight(night, () => withTheme(variantTheme(vr), () => painter(g, a, b, lvl, vr)));
      }, 0, 0, 0, 0, 1, true, lodScale(crisp));
    } else {
      sp = makeSprite(ha, hb, lotRise(zone, lvl, w, h), (g) => {
        withNight(night, () => withTheme(variantTheme(vr), () => withBake(zone, vr, () => lotGeneric(g, w, h, zone, lvl, vr))));
      }, 0, 0, 0, 0, 1, true, lodScale(crisp));
    }
    store.set(key, sp);
  }
  return sp;
}

/** Svuota le cache degli sprite: serve per applicare o togliere gli override locali. */
export function clearOverrideSprites(): void {
  cache.clear();
  buildingCache.clear();
  farmCache.clear();
  lotCache.clear();
  designCache.clear();
  crispCache.clear();
  crispBuildingCache.clear();
  crispFarmCache.clear();
  crispLotCache.clear();
  crispDesignCache.clear();
}

/** Statistiche delle cache degli sprite (misure e test): sprite e pixel in memoria, livello base e nitido. */
export function spriteCacheInfo() {
  const one = (c: BoundedCache) => ({ size: c.size(), pixels: c.pixels() });
  return {
    zone: one(cache), building: one(buildingCache), lot: one(lotCache), farm: one(farmCache), design: one(designCache),
    crisp: {
      zone: one(crispCache), building: one(crispBuildingCache), lot: one(crispLotCache), farm: one(crispFarmCache),
      design: one(crispDesignCache),
    },
  };
}

