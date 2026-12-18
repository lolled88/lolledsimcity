// ---------------------------------------------------------------------------
// Sprite del terreno e degli alberi (docs/piano-grafica-avanzata.md, punto 1).
// Ogni tile piatto (prato, bosco, roccia, neve, sabbia, acqua, fiume,
// asfalto, massicciata) e ogni albero (querce, pini, abeti, sequoie, palme,
// arbusti, alberi giganti) si disegna una volta in un canvas stretto e poi si
// blitta con drawImage; sotto RENDER_BUDGET.spriteMaxZoom (1,55×) il costo per
// tile scende a una chiamata sola e il dettaglio in più non costa a ogni frame.
// Cache LRU condivisa con tetto di pixel (RENDER_BUDGET.groundPx).
// ---------------------------------------------------------------------------
import { ISO, LANDSCAPE, PALETTE, RENDER_BUDGET, hexToRgb, mixRgb, type Rgb } from '../game/renderSpec';
import { makeTightSprite, type Sprite } from './sprites';
import { pixelCache, type CacheInfo } from './spriteStore';

const HA = ISO.halfW;
const HB = ISO.halfH;

type RGB = Rgb;
type P = [number, number];
type G = CanvasRenderingContext2D;

export type GroundKind =
  | 'grass' | 'forest' | 'rock' | 'snow' | 'sand' | 'water' | 'river' | 'asphalt' | 'ballast';

export type TreeSpecies = 'oak' | 'pine' | 'fir' | 'sequoia' | 'palm';
export type TreeKind = TreeSpecies | 'giant' | 'bush';

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function css(a: RGB, alpha = 1): string {
  const r = clamp255(a[0]);
  const g = clamp255(a[1]);
  const b = clamp255(a[2]);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

function shade(a: RGB, f: number): RGB {
  return [a[0] * f, a[1] * f, a[2] * f];
}

/** Colore del tono: hex `#rrggbb` oppure `rgb(r, g, b)` della palette stagionale. */
function toneRgb(tone: string, fallback: RGB): RGB {
  const hex = hexToRgb(tone);
  if (hex) return hex;
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(tone);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : fallback;
}

/** Generatore deterministico legato alla variante (0..31) e a un seme di tipo. */
function variantRng(variant: number, salt: number): () => number {
  let s = (Math.imul((variant & 31) + 1, 2654435761) ^ Math.imul((salt | 0) + 7, 40503)) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function diamondPath(g: G, x: number, y: number, ha: number, hb: number) {
  g.beginPath();
  g.moveTo(x, y - hb);
  g.lineTo(x + ha, y);
  g.lineTo(x, y + hb);
  g.lineTo(x - ha, y);
  g.closePath();
}

function fillDiamond(g: G, x: number, y: number, ha: number, hb: number, col: string) {
  g.fillStyle = col;
  diamondPath(g, x, y, ha, hb);
  g.fill();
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

// ------------------------------------------------------------------ cache

const groundCache = pixelCache<Sprite>(RENDER_BUDGET.groundPx);

/** Chiave stabile dello sprite del terreno (tipo, tono, quota, variante, rive). */
export function groundSpriteKey(
  kind: GroundKind, tone: string, hk: number, variant: number, shore = 0, nearLand = false,
): string {
  return `${kind}:${tone}:${Math.max(0, Math.min(11, hk))}:${variant & 31}:${shore & 15}:${nearLand ? 1 : 0}`;
}

/** Vero se a questo zoom il terreno e gli alberi usano gli sprite (sotto 1,55×). */
export function groundSpritesFor(zoom: number): boolean {
  return zoom <= RENDER_BUDGET.spriteMaxZoom;
}

/** Statistiche della cache di terreno e alberi (tetto di pixel e LRU). */
export function groundSpriteInfo(): CacheInfo {
  return groundCache.info();
}

/** Svuota la cache di terreno e alberi (misure e cambio di scena nei test). */
export function clearGroundSprites(): void {
  groundCache.clear();
}

// ----------------------------------------------------- disegno del terreno

function paintGround(
  g: G, kind: GroundKind, tone: string, hk: number, variant: number, shore: number, nearLand: boolean,
) {
  void hk;
  const hx = HA + 1;
  const hy = HB + 0.7;
  const corners: P[] = [[0, -hy], [hx, 0], [0, hy], [-hx, 0]];

  if (kind === 'water' || kind === 'river') {
    const idx = Math.max(0, Math.min(9, Number(tone.slice(1)) || 0));
    const t = idx / 10 + 0.05;
    const deep: RGB = kind === 'river' ? PALETTE.riverDeep : PALETTE.waterDeep;
    const mid: RGB = kind === 'river' ? PALETTE.riverMid : PALETTE.waterMid;
    const shal: RGB = kind === 'river' ? PALETTE.riverShallow : PALETTE.waterShallow;
    let col = mixRgb(deep, mid, t);
    const landNear = kind === 'water' && nearLand;
    if (landNear) col = mixRgb(col, shal, 0.55);
    fillDiamond(g, 0, 0, hx, hy, css(col));
    // gradiente fermo: luce in alto, fondo più profondo in basso
    const grad = g.createLinearGradient(0, -hy, 0, hy);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, 'rgba(6, 16, 34, 0.16)');
    g.fillStyle = grad;
    diamondPath(g, 0, 0, hx, hy);
    g.fill();
    const rng = variantRng(variant, 311 + idx);
    // caustiche ferme (disegnate una volta, non animate)
    for (let i = 0; i < 3; i++) {
      const [dx, dy] = tilePoint(rng, 0.7);
      const len = 4 + rng() * 6;
      g.strokeStyle = `rgba(214, 238, 255, ${(0.10 + rng() * 0.08).toFixed(3)})`;
      g.lineWidth = 1.2 + rng() * 0.5;
      g.beginPath();
      g.moveTo(dx - len, dy);
      g.quadraticCurveTo(dx, dy - 2.2, dx + len, dy);
      g.stroke();
    }
    // onde statiche sparse
    if (rng() > 0.4) {
      const [dx, dy] = tilePoint(rng, 0.55);
      g.strokeStyle = 'rgba(214, 238, 255, 0.18)';
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(dx - 9, dy);
      g.quadraticCurveTo(dx, dy - 3.5, dx + 9, dy);
      g.stroke();
    }
    // riflessi chiari sull'acqua
    for (let i = 0; i < 2; i++) {
      const [dx, dy] = tilePoint(rng, 0.6);
      if (rng() > 0.35) {
        g.fillStyle = 'rgba(226, 246, 255, 0.45)';
        g.beginPath();
        g.ellipse(dx, dy, 1.8 + rng() * 1.2, 0.8, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // rive: battigia chiara e canne con punta scura lungo gli archi di terra
    for (let k = 0; k < 4; k++) {
      if (!((shore >> k) & 1)) continue;
      const a = corners[k];
      const b = corners[(k + 1) % 4];
      g.strokeStyle = 'rgba(226, 244, 255, 0.6)';
      g.lineWidth = 2.1;
      g.beginPath();
      g.moveTo(a[0] * 0.9, a[1] * 0.9);
      g.lineTo(b[0] * 0.9, b[1] * 0.9);
      g.stroke();
      if (rng() > 0.4) {
        for (const f of [0.32, 0.68]) {
          const px = (a[0] + (b[0] - a[0]) * f) * 0.88;
          const py = (a[1] + (b[1] - a[1]) * f) * 0.88;
          g.strokeStyle = css(LANDSCAPE.reed);
          g.lineWidth = 1.1;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px - 0.7, py - 3);
          g.moveTo(px + 0.5, py);
          g.lineTo(px + 0.3, py - 2.6);
          g.stroke();
          g.fillStyle = LANDSCAPE.reedTip;
          g.beginPath();
          g.ellipse(px - 0.7, py - 3.2, 0.8, 1.4, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    return;
  }

  const base = toneRgb(tone, PALETTE.grass);
  fillDiamond(g, 0, 0, hx, hy, css(base));
  // volume del tile: luce in alto a sinistra, ombra in basso a destra
  fillDiamond(g, -hx * 0.03, -hy * 0.06, hx * 0.92, hy * 0.86, css(shade(base, 1.08), 0.22));
  fillDiamond(g, hx * 0.05, hy * 0.08, hx * 0.8, hy * 0.72, css(shade(base, 0.9), 0.18));
  const rng = variantRng(variant, kind === 'grass' ? 23 : kind === 'forest' ? 31 : kind === 'rock' ? 37 : kind === 'snow' ? 41 : kind === 'sand' ? 43 : 47);

  if (kind === 'grass') {
    // ciuffi d'erba in tre toni
    const blades = 9 + Math.floor(rng() * 6);
    for (let i = 0; i < blades; i++) {
      const [dx, dy] = tilePoint(rng, 0.72);
      const dark = rng() > 0.5;
      g.strokeStyle = dark ? css(shade(base, 0.8), 0.55) : css(shade(base, 1.15), 0.6);
      g.lineWidth = 1;
      const h = 2.2 + rng() * 1.6;
      g.beginPath();
      g.moveTo(dx, dy);
      g.lineTo(dx + 1.2, dy - h);
      g.moveTo(dx + 1.2, dy);
      g.lineTo(dx + 2.2, dy - h * 0.8);
      if (rng() > 0.45) { g.moveTo(dx - 0.8, dy); g.lineTo(dx - 1.5, dy - h * 0.75); }
      g.stroke();
    }
    // trifogli
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.4) continue;
      const [dx, dy] = tilePoint(rng, 0.68);
      g.fillStyle = css(shade(base, 0.86), 0.55);
      for (const a of [0.2, 2.3, 4.4]) {
        g.beginPath();
        g.arc(dx + Math.cos(a) * 2.1, dy + Math.sin(a) * 1.1, 1.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    // fiorellini bianchi e gialli
    for (let i = 0; i < 3; i++) {
      if (rng() < 0.5) continue;
      const [dx, dy] = tilePoint(rng, 0.65);
      g.strokeStyle = css(shade(base, 0.74), 0.6);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(dx, dy);
      g.lineTo(dx, dy - 3.4);
      g.stroke();
      g.fillStyle = rng() > 0.5 ? 'rgba(244, 240, 210, 0.75)' : 'rgba(240, 214, 120, 0.7)';
      g.beginPath();
      g.arc(dx, dy - 3.8, 1.1, 0, Math.PI * 2);
      g.fill();
      if (rng() > 0.5) {
        g.fillStyle = rng() > 0.5 ? 'rgba(246, 200, 214, 0.7)' : 'rgba(240, 232, 176, 0.7)';
        g.beginPath();
        g.arc(dx + 3.2, dy - 2.4, 0.85, 0, Math.PI * 2);
        g.fill();
      }
    }
    // sassolini e terra nuda
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.6) continue;
      const [dx, dy] = tilePoint(rng, 0.7);
      g.fillStyle = 'rgba(140, 132, 118, 0.5)';
      g.beginPath();
      g.ellipse(dx, dy, 1.5, 0.8, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (rng() > 0.72) {
      const [dx, dy] = tilePoint(rng, 0.5);
      g.fillStyle = css(mixRgb(base, PALETTE.dirt, 0.6), 0.38);
      g.beginPath();
      g.ellipse(dx, dy, 5 + rng() * 3, 2.4, 0, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }

  if (kind === 'forest') {
    // lettiera di aghi e foglie, funghi, radici e felci
    for (let i = 0; i < 8; i++) {
      const [dx, dy] = tilePoint(rng, 0.7);
      g.strokeStyle = rng() > 0.5 ? css(shade(base, 0.78), 0.5) : css(shade(base, 1.14), 0.5);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(dx, dy);
      g.lineTo(dx + 2 + rng() * 1.5, dy - 1.6 - rng());
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const [dx, dy] = tilePoint(rng, 0.55);
      g.fillStyle = css(shade(base, 0.82), 0.4);
      g.beginPath();
      g.ellipse(dx, dy, 4 + rng() * 2, 1.8, 0, 0, Math.PI * 2);
      g.fill();
    }
    // radici affioranti
    if (rng() > 0.4) {
      const [dx, dy] = tilePoint(rng, 0.5);
      g.strokeStyle = 'rgba(84, 60, 40, 0.55)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(dx - 5, dy);
      g.quadraticCurveTo(dx, dy - 2.5, dx + 4, dy + 1);
      g.stroke();
    }
    // funghi
    if (rng() > 0.45) {
      const [dx, dy] = tilePoint(rng, 0.5);
      g.fillStyle = 'rgba(214, 196, 168, 0.75)';
      g.fillRect(dx - 0.6, dy - 2.4, 1.2, 2.4);
      g.fillStyle = rng() > 0.5 ? 'rgba(168, 72, 58, 0.8)' : 'rgba(190, 152, 90, 0.8)';
      g.beginPath();
      g.ellipse(dx, dy - 2.7, 2.2, 1.3, 0, Math.PI, 0);
      g.fill();
    }
    return;
  }

  if (kind === 'rock') {
    // strati, crepe, muschio e sassi (luce in alto, bordo in ombra sotto)
    g.strokeStyle = 'rgba(78, 74, 68, 0.35)';
    g.lineWidth = 1.3;
    for (let i = 0; i < 2; i++) {
      const [dx, dy] = tilePoint(rng, 0.5);
      g.beginPath();
      g.moveTo(dx - 14, dy - 3);
      g.lineTo(dx + 3, dy + 8);
      g.stroke();
    }
    if (variant % 2 === 0) {
      g.fillStyle = 'rgba(255, 250, 238, 0.14)';
      diamondPath(g, 0, -4, 14, 5.5);
      g.fill();
    }
    // muschio
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.5) continue;
      const [dx, dy] = tilePoint(rng, 0.55);
      g.fillStyle = 'rgba(86, 124, 72, 0.45)';
      g.beginPath();
      g.ellipse(dx, dy, 3 + rng() * 2, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    // sassi sparsi: almeno due per tile (luce e bordo in ombra)
    const pebbles = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < pebbles; i++) {
      const [dx, dy] = tilePoint(rng, 0.45);
      const pw = 1.6 + rng() * 1.2;
      const ph = 0.9 + rng() * 0.4;
      g.fillStyle = LANDSCAPE.pebbleLight;
      g.beginPath();
      g.ellipse(dx, dy, pw, ph, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = LANDSCAPE.pebbleShade;
      g.lineWidth = 0.9;
      g.beginPath();
      g.ellipse(dx, dy, pw, ph, 0, 0.15, Math.PI - 0.15);
      g.stroke();
    }
    return;
  }

  if (kind === 'snow') {
    // dune: crosta chiara sul lato illuminato e ombra blu sul lato opposto
    for (let i = 0; i < 2; i++) {
      const [dx, dy] = tilePoint(rng, 0.35);
      g.strokeStyle = LANDSCAPE.driftLight;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(dx - 8, dy);
      g.quadraticCurveTo(dx - 1, dy - 3.6, dx + 8, dy - 1.4);
      g.stroke();
      g.strokeStyle = LANDSCAPE.driftShade;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(dx - 5, dy + 3.5);
      g.quadraticCurveTo(dx + 1, dy + 6, dx + 9, dy + 3);
      g.stroke();
    }
    // croste e ombre blu
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.4) continue;
      const [dx, dy] = tilePoint(rng, 0.55);
      g.fillStyle = 'rgba(150, 186, 226, 0.25)';
      g.beginPath();
      g.ellipse(dx, dy, 4 + rng() * 2, 1.8, 0, 0, Math.PI * 2);
      g.fill();
    }
    // scintillio della neve
    for (let i = 0; i < 3; i++) {
      if (rng() < 0.45) continue;
      const [dx, dy] = tilePoint(rng, 0.65);
      g.fillStyle = 'rgba(250, 254, 255, 0.85)';
      g.beginPath();
      g.arc(dx, dy, 0.95, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }

  if (kind === 'sand') {
    // granelli, conchiglie e increspature
    for (let i = 0; i < 3; i++) {
      if (rng() < 0.35) continue;
      const [dx, dy] = tilePoint(rng, 0.7);
      g.fillStyle = 'rgba(160, 138, 96, 0.4)';
      g.beginPath();
      g.arc(dx, dy, 1.1 + rng() * 0.5, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.35) continue;
      const [dx, dy] = tilePoint(rng, 0.5);
      g.strokeStyle = 'rgba(198, 176, 132, 0.32)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(dx - 8, dy);
      g.quadraticCurveTo(dx, dy - 3.2, dx + 8, dy);
      g.stroke();
    }
    // conchiglie
    if (rng() > 0.55) {
      const [dx, dy] = tilePoint(rng, 0.6);
      g.strokeStyle = 'rgba(246, 240, 224, 0.7)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(dx, dy, 2, 0.2, Math.PI * 1.5);
      g.stroke();
    }
    // sabbia bagnata lungo la riva (acqua accanto alla sabbia)
    for (let k = 0; k < 4; k++) {
      if (!((shore >> k) & 1)) continue;
      const a = corners[k];
      const b = corners[(k + 1) % 4];
      g.strokeStyle = LANDSCAPE.wetSand;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(a[0] * 0.9, a[1] * 0.9);
      g.lineTo(b[0] * 0.9, b[1] * 0.9);
      g.stroke();
    }
    return;
  }

  // asfalto o massicciata: solo grana ferma
  for (let i = 0; i < 6; i++) {
    const [dx, dy] = tilePoint(rng, 0.7);
    g.fillStyle = rng() > 0.5 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.10)';
    g.beginPath();
    g.ellipse(dx, dy, 1.4, 0.8, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (kind === 'ballast') {
    for (let i = 0; i < 5; i++) {
      const [dx, dy] = tilePoint(rng, 0.6);
      g.fillStyle = 'rgba(90, 76, 60, 0.5)';
      g.beginPath();
      g.ellipse(dx, dy, 1.3, 0.8, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** Sprite del tile (terreno, acqua ferma, decorazioni): blittato al centro del tile. */
export function getGroundSprite(
  kind: GroundKind, tone: string, hk: number, variant: number, shore = 0, nearLand = false,
): Sprite {
  const key = groundSpriteKey(kind, tone, hk, variant, shore, nearLand);
  let sp = groundCache.get(key);
  if (!sp) {
    const sh = shore & 15;
    sp = makeTightSprite(HA, HB, (g) => paintGround(g, kind, tone, hk, variant & 31, sh, nearLand));
    groundCache.set(key, sp);
  }
  return sp;
}

// ------------------------------------------------------- disegno degli alberi

/** Ombra a terra comune a tutti gli alberi. */
export function drawTreeShadow(ctx: G, x: number, y: number, r: number) {
  ctx.fillStyle = LANDSCAPE.treeShadow;
  ctx.beginPath();
  ctx.ellipse(x + r * 0.7, y + r * 0.15, r * 0.9, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Quercia: chioma a lobi con luce in alto a sinistra (prato e pianura). */
export function drawLeafTree(ctx: G, x: number, y: number, r: number, h: number) {
  drawTreeShadow(ctx, x, y, r);
  ctx.fillStyle = LANDSCAPE.trunk;
  ctx.fillRect(x - r * 0.13, y - r * 0.7, r * 0.26, r * 0.75);
  // corteccia: righe scure sul tronco
  ctx.strokeStyle = 'rgba(42, 28, 18, 0.4)';
  ctx.lineWidth = Math.max(0.6, r * 0.05);
  for (const k of [-0.06, 0.04]) {
    ctx.beginPath();
    ctx.moveTo(x + r * k, y - r * 0.62);
    ctx.lineTo(x + r * k, y - r * 0.08);
    ctx.stroke();
  }
  // rami visibili tra tronco e chioma
  ctx.strokeStyle = 'rgba(74, 54, 36, 0.7)';
  ctx.lineWidth = Math.max(0.7, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.62);
  ctx.lineTo(x - r * 0.34, y - r * 0.86);
  ctx.moveTo(x, y - r * 0.58);
  ctx.lineTo(x + r * 0.3, y - r * 0.82);
  ctx.stroke();
  const g1: RGB = h > 0.5 ? LANDSCAPE.oakDark : LANDSCAPE.oakMid;
  const g2: RGB = h > 0.5 ? LANDSCAPE.oakLight : LANDSCAPE.oakRim;
  // chioma a strati: lobi scuri in basso, luce in alto a sinistra
  ctx.fillStyle = css(shade(g1, 0.86));
  ctx.beginPath();
  ctx.arc(x, y - r * 1.05, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(g1);
  ctx.beginPath();
  ctx.arc(x, y - r * 1.15, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(g2);
  ctx.beginPath();
  ctx.arc(x - r * 0.36, y - r * 0.95, r * 0.58, 0, Math.PI * 2);
  ctx.arc(x + r * 0.4, y - r * 0.9, r * 0.5, 0, Math.PI * 2);
  ctx.arc(x + r * 0.05, y - r * 1.62, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(shade(g1, 0.78), 0.5);
  ctx.beginPath();
  ctx.arc(x + r * 0.14, y - r * 0.78, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LANDSCAPE.oakGlint;
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 1.4, r * 0.28, 0, Math.PI * 2);
  ctx.arc(x - r * 0.52, y - r * 1.02, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

/** Arbusto: due lobi bassi sul prato. */
export function drawBush(ctx: G, x: number, y: number, r: number) {
  ctx.fillStyle = LANDSCAPE.treeShadow;
  ctx.beginPath();
  ctx.ellipse(x + r * 0.5, y + r * 0.12, r * 0.86, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(LANDSCAPE.bushDark);
  ctx.beginPath();
  ctx.arc(x, y - r * 0.3, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(LANDSCAPE.bushLight);
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.52, r * 0.44, 0, Math.PI * 2);
  ctx.arc(x + r * 0.32, y - r * 0.34, r * 0.36, 0, Math.PI * 2);
  ctx.arc(x - r * 0.02, y - r * 0.72, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 44, 26, 0.35)';
  ctx.beginPath();
  ctx.arc(x + r * 0.28, y - r * 0.02, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

/** Albero gigante: la sequoia cresciuta ricliccando l'albero piantato. */
export function drawGiantTree(ctx: G, x: number, y: number, r: number, hash: number, zoom: number) {
  void zoom;
  // ombra lunga
  ctx.fillStyle = 'rgba(10, 24, 36, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.8, y + r * 0.18, r * 1.05, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // radici e tronco
  ctx.fillStyle = '#5e3a28';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.34, y);
  ctx.lineTo(x + r * 0.34, y);
  ctx.lineTo(x + r * 0.24, y - r * 2.9);
  ctx.lineTo(x - r * 0.24, y - r * 2.9);
  ctx.closePath();
  ctx.fill();
  // radici affioranti
  ctx.strokeStyle = '#5e3a28';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.32, y - r * 0.06);
  ctx.lineTo(x - r * 0.62, y + r * 0.16);
  ctx.moveTo(x + r * 0.32, y - r * 0.06);
  ctx.lineTo(x + r * 0.66, y + r * 0.14);
  ctx.stroke();
  // lato in ombra del tronco
  ctx.fillStyle = 'rgba(34, 18, 12, 0.42)';
  ctx.fillRect(x + r * 0.06, y - r * 2.9, r * 0.18, r * 2.9);
  // corteccia
  ctx.strokeStyle = 'rgba(32, 18, 12, 0.45)';
  ctx.lineWidth = Math.max(0.7, r * 0.05);
  for (const k of [-0.12, -0.02]) {
    ctx.beginPath();
    ctx.moveTo(x + r * k, y - r * 2.7);
    ctx.lineTo(x + r * k * 0.8, y - r * 0.4);
    ctx.stroke();
  }
  // chioma a tre piani (due specie secondo il seme)
  const g = hash < 0.72
    ? ['#2f6440', '#3f8050', '#58a062']
    : ['#35604a', '#44805a', '#5f9e6c'];
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = g[k];
    const w = r * (0.95 - k * 0.2);
    const cy = y - r * (2.5 + k * 0.6);
    ctx.beginPath();
    ctx.ellipse(x, cy, w, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // luce sul lato nord-ovest
  ctx.fillStyle = 'rgba(190, 226, 178, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.26, y - r * 3.55, r * 0.3, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 44, 26, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.42, y - r * 2.7, r * 0.3, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Alberi di specie diverse: quercia, pino, abete innevato, sequoia, palma. */
export function drawSpeciesTree(
  ctx: G, x: number, y: number, r: number, hash: number, zoom: number, species: TreeSpecies,
) {
  if (species === 'oak') {
    drawLeafTree(ctx, x, y, r, hash);
    return;
  }
  drawTreeShadow(ctx, x, y, r);
  if (species === 'pine') {
    // pino: tronco corto e chioma a cono a tre piani
    ctx.fillStyle = LANDSCAPE.trunk;
    ctx.fillRect(x - r * 0.12, y - r * 0.9, r * 0.24, r * 0.95);
    const greens: RGB[] = [LANDSCAPE.pineDark, LANDSCAPE.pineMid, LANDSCAPE.pineLight];
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = css(greens[k]);
      const w = r * (0.86 - k * 0.2);
      const top = y - r * (1.2 + k * 0.55);
      const bot = y - r * (0.7 + k * 0.55);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + w, bot);
      ctx.quadraticCurveTo(x, bot + r * 0.18, x - w, bot);
      ctx.closePath();
      ctx.fill();
      // aghi: luce sul lato sinistro del piano
      ctx.strokeStyle = css(shade(greens[k], 1.16), 0.5);
      ctx.lineWidth = Math.max(0.6, r * 0.06);
      for (const f of [0.3, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(x - w * (0.35 + f * 0.2), top + (bot - top) * (0.5 + f * 0.2));
        ctx.lineTo(x - w * (0.05 + f * 0.1), top + (bot - top) * (0.75 + f * 0.1));
        ctx.stroke();
      }
    }
    return;
  }
  if (species === 'fir') {
    // abete innevato: cono stretto a tre piani con cappello di neve
    ctx.fillStyle = LANDSCAPE.trunk;
    ctx.fillRect(x - r * 0.11, y - r * 0.7, r * 0.22, r * 0.75);
    const firs: RGB[] = [LANDSCAPE.firDark, LANDSCAPE.firMid, LANDSCAPE.firMid];
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = css(firs[k]);
      const w = r * (0.72 - k * 0.18);
      const top = y - r * (1.05 + k * 0.5);
      const bot = y - r * (0.6 + k * 0.5);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + w, bot);
      ctx.quadraticCurveTo(x, bot + r * 0.16, x - w, bot);
      ctx.closePath();
      ctx.fill();
      // cappello di neve sul lato illuminato e ombra sul lato destro
      ctx.fillStyle = LANDSCAPE.snowCap;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x - w * 0.62, (top + bot) / 2 + r * 0.06);
      ctx.quadraticCurveTo(x - w * 0.2, top + r * 0.28, x, top + r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = LANDSCAPE.snowCapShade;
      ctx.beginPath();
      ctx.ellipse(x + w * 0.34, bot - r * 0.06, w * 0.4, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (species === 'sequoia') {
    // sequoia: tronco altissimo e chioma stretta
    ctx.fillStyle = LANDSCAPE.sequoiaTrunk;
    ctx.fillRect(x - r * 0.2, y - r * 2.4, r * 0.4, r * 2.45);
    ctx.fillStyle = LANDSCAPE.trunkShade;
    ctx.fillRect(x + r * 0.04, y - r * 2.4, r * 0.16, r * 2.45);
    ctx.strokeStyle = 'rgba(60, 40, 26, 0.45)';
    ctx.lineWidth = Math.max(0.6, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.06, y - r * 2.25);
    ctx.lineTo(x - r * 0.06, y - r * 0.25);
    ctx.stroke();
    ctx.fillStyle = css(LANDSCAPE.sequoiaDark);
    ctx.beginPath();
    ctx.ellipse(x, y - r * 2.35, r * 0.7, r * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(LANDSCAPE.sequoiaLight);
    ctx.beginPath();
    ctx.ellipse(x - r * 0.22, y - r * 2.6, r * 0.36, r * 0.7, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.26, y - r * 2.25, r * 0.22, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // palma: tronco curvo e foglie a ventaglio
  ctx.strokeStyle = LANDSCAPE.palmTrunk;
  ctx.lineWidth = Math.max(1.2, r * 0.22);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + r * 0.35, y - r * 0.9, x + r * 0.2, y - r * 1.8);
  ctx.stroke();
  ctx.fillStyle = css(LANDSCAPE.palmLeaf);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI * 2) / 6 + 0.3;
    const ex = x + r * 0.2 + Math.cos(a) * r * 1.05;
    const ey = y - r * 1.8 + Math.sin(a) * r * 0.55;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.2, y - r * 1.8);
    ctx.quadraticCurveTo((x + r * 0.2 + ex) / 2 + Math.sin(a) * r * 0.3, (y - r * 1.8 + ey) / 2 - r * 0.25, ex, ey);
    ctx.quadraticCurveTo((x + r * 0.2 + ex) / 2 - Math.sin(a) * r * 0.15, (y - r * 1.8 + ey) / 2 + r * 0.1, x + r * 0.2, y - r * 1.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = css(LANDSCAPE.palmLeafLight);
  ctx.beginPath();
  ctx.arc(x + r * 0.2, y - r * 1.8, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  void zoom;
}

// -------------------------------------------------- cache degli alberi

/** Variante 0..7 di un albero dal sorteggio del tile (hash 0..1). */
export function treeSpriteVariant(hash: number): number {
  return Math.max(0, Math.min(7, Math.floor(hash * 8)));
}

function paintTree(g: G, kind: TreeKind, variant: number, size: number) {
  const r = Math.max(1.5, size);
  const h = (variant + 0.5) / 8;
  if (kind === 'oak') drawLeafTree(g, 0, 0, r, h);
  else if (kind === 'bush') drawBush(g, 0, 0, r);
  else if (kind === 'giant') drawGiantTree(g, 0, 0, r, h, 1);
  else drawSpeciesTree(g, 0, 0, r, h, 1, kind);
}

/** Sprite dell'albero: base a (0,0), blittato con blit() alla base dell'albero. */
export function getTreeSprite(kind: TreeKind, variant: number, size: number): Sprite {
  const sz = Math.max(1.5, Math.round(size * 10) / 10);
  const vr = Math.max(0, Math.min(7, variant & 7));
  const key = `tree:${kind}:${vr}:${sz.toFixed(1)}`;
  let sp = groundCache.get(key);
  if (!sp) {
    sp = makeTightSprite(HA, HB, (g) => paintTree(g, kind, vr, sz));
    groundCache.set(key, sp);
  }
  return sp;
}
