// ---------------------------------------------------------------------------
// Sprite dell'acqua animata (docs/piano-grafica-avanzata.md, punto 5).
// Ogni tile d'acqua (lago, mare o fiume) ha 6 frame pre-renderizzati con
// caustiche su due strati, onde lunghe che scorrono, battigia con due righe di
// schiuma che sale e scende, riflessi del cielo, scintillii del sole e
// increspature; il frame si sceglie da tempo e sorteggio del tile (nessuno
// stato casuale). I tile interni hanno 4 varianti; i tile di riva hanno 16
// maschere (una per lato di terra, come isWaterR di anim.ts) e il fiume usa le
// stesse maschere con toni diversi. Sotto RENDER_BUDGET.spriteMaxZoom (1,55×)
// drawAnimations fa un solo blit per tile; sopra resta il vettoriale nitido.
// Il canvas copre esattamente il rombo del tile (128×64 px a scala 2): 228
// frame possibili = 1,87M pixel sul tetto RENDER_BUDGET.waterPx (2M).
// ---------------------------------------------------------------------------
import { ISO, RENDER_BUDGET, WATER_FX, type Rgb } from '../game/renderSpec';
import type { Sprite } from './sprites';
import { pixelCache, type CacheInfo } from './spriteStore';

const HA = ISO.halfW;
const HB = ISO.halfH;
const TAU = Math.PI * 2;
const FRAME_SCALE = 2;

type G = CanvasRenderingContext2D;
type P = [number, number];

export type WaterSpriteKind = 'water' | 'river';

export const WATER_FRAMES = WATER_FX.frames;
export const WATER_INNER_VARIANTS = WATER_FX.variants;
export const WATER_SHORE_MASKS = WATER_FX.shoreMasks;
/** Frame distinti che la cache può tenere: (4 varianti + 15 maschere) × 6 × 2 tipi. */
export const WATER_SPRITE_FRAMES = (WATER_INNER_VARIANTS + WATER_SHORE_MASKS - 1) * WATER_FRAMES * 2;

const CORNERS: P[] = [[0, -HB], [HA, 0], [0, HB], [-HA, 0]];

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function rgba(c: Rgb, a: number): string {
  return `rgba(${clamp255(c[0])}, ${clamp255(c[1])}, ${clamp255(c[2])}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

const wrap = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

// ------------------------------------------------------------------ cache

const waterCache = pixelCache<Sprite>(RENDER_BUDGET.waterPx);

/** Vero se a questo zoom l'acqua animata usa gli sprite (sotto 1,55×). */
export function waterSpritesFor(zoom: number): boolean {
  return zoom <= RENDER_BUDGET.spriteMaxZoom;
}

/** Frame 0..5 del ciclo dell'acqua (tempo e sorteggio del tile, deterministico). */
export function waterFrameAt(time: number, hash: number): number {
  const t = Number.isFinite(time) ? time : 0;
  const h = Number.isFinite(hash) ? hash : 0;
  const ph = t * WATER_FX.cycle + h;
  return wrap(Math.floor((ph - Math.floor(ph)) * WATER_FRAMES), WATER_FRAMES);
}

/** Variante 0..3 del motivo interno (solo per i tile senza lati di terra). */
export function waterVariant(hash: number): number {
  const h = Number.isFinite(hash) ? Math.max(0, Math.min(0.999999, hash)) : 0;
  return wrap(Math.floor(h * WATER_INNER_VARIANTS), WATER_INNER_VARIANTS);
}

/** Chiave stabile dello sprite dell'acqua (tipo, maschera di riva, variante, frame). */
export function waterSpriteKey(kind: WaterSpriteKind, mask: number, variant: number, frame: number): string {
  const m = mask & 15;
  const v = m === 0 ? wrap(variant, WATER_INNER_VARIANTS) : 0;
  return `${kind}:${m}:${v}:${wrap(frame, WATER_FRAMES)}`;
}

/** Statistiche della cache dell'acqua animata (tetto di pixel e LRU). */
export function waterSpriteInfo(): CacheInfo {
  return waterCache.info();
}

/** Svuota la cache dell'acqua animata (misure e test). */
export function clearWaterSprites(): void {
  waterCache.clear();
}

// ------------------------------------------------------------------ disegno

/** Canvas del frame: copre esattamente il rombo del tile, ancora al centro (0,0). */
function makeWaterSprite(draw: (g: G) => void): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = HA * 2 * FRAME_SCALE;
  canvas.height = HB * 2 * FRAME_SCALE;
  const g = canvas.getContext('2d');
  if (g) {
    g.scale(FRAME_SCALE, FRAME_SCALE);
    g.translate(HA, HB);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
  }
  return { canvas, ox: HA, oy: HB, scale: FRAME_SCALE };
}

function paintWaterFrame(g: G, kind: WaterSpriteKind, mask: number, variant: number, frame: number) {
  const phase = (frame / WATER_FRAMES) * TAU;
  const river = kind === 'river';
  const waveCol = river ? WATER_FX.riverWave : WATER_FX.wave;
  const foamCol = river ? WATER_FX.riverFoamLight : WATER_FX.foamLight;
  // ritaglio al rombo del tile: nessun disegno esce dai bordi
  g.beginPath();
  g.moveTo(CORNERS[0][0], CORNERS[0][1]);
  g.lineTo(CORNERS[1][0], CORNERS[1][1]);
  g.lineTo(CORNERS[2][0], CORNERS[2][1]);
  g.lineTo(CORNERS[3][0], CORNERS[3][1]);
  g.closePath();
  g.save();
  g.clip();

  // caustiche strato A: curve lente che si allargano e si stringono con la fase
  const ca = 0.55 + 0.45 * Math.sin(phase + variant * 1.7 + mask * 0.6);
  g.lineWidth = 1.1;
  for (let k = 0; k < 3; k++) {
    const sx = Math.sin(phase + k * 2.1 + variant * 1.3) * HA * 0.2 + (k - 1) * HA * 0.26;
    const sy = Math.cos(phase + k * 1.7 + variant) * HB * 0.16 + (k - 1) * HB * 0.24;
    const len = HA * (0.24 + 0.08 * ((k + variant) % 2));
    g.strokeStyle = rgba(WATER_FX.causticA, WATER_FX.causticAlpha * (0.5 + 0.5 * ca) * (0.7 + 0.15 * k));
    g.beginPath();
    g.moveTo(sx - len, sy);
    g.quadraticCurveTo(sx, sy - HB * 0.16, sx + len, sy);
    g.stroke();
  }
  // caustiche strato B: curve più corte e più rapide (fase doppia, in opposizione)
  const cb = 0.5 + 0.5 * Math.sin(phase * 2 + 1.2 + variant * 2.3);
  g.lineWidth = 0.9;
  for (let k = 0; k < 2; k++) {
    const sx = Math.cos(phase * 2 + k * 1.9 + variant * 0.9) * HA * 0.24 + (k - 0.5) * HA * 0.3;
    const sy = Math.sin(phase * 2 + k * 2.3 + mask) * HB * 0.18 + (0.5 - k) * HB * 0.26;
    const len = HA * 0.2;
    g.strokeStyle = rgba(WATER_FX.causticB, WATER_FX.causticAlpha * (0.35 + 0.65 * cb) * 0.8);
    g.beginPath();
    g.moveTo(sx - len, sy);
    g.quadraticCurveTo(sx, sy + HB * 0.12, sx + len, sy);
    g.stroke();
  }
  // onde lunghe che scorrono: cresta chiara che si sposta con la fase
  const wavePhase = phase + (river ? 1.1 : 0) + variant * 1.7;
  const crest = 0.5 + 0.5 * Math.sin(wavePhase);
  for (let k = 0; k < 2; k++) {
    if (mask === 0 && (variant + k) % 3 === 2) continue;
    const drift = Math.sin(wavePhase + k * 2.4) * HA * WATER_FX.waveShift;
    const wy = (k === 0 ? -0.16 : 0.2) * HB + drift * 0.18;
    const len = HA * WATER_FX.waveLen * (k === 0 ? 1 : 0.78);
    const xo = drift * (k === 0 ? 1 : -0.7);
    g.strokeStyle = rgba(waveCol, WATER_FX.waveAlpha * (0.35 + 0.65 * crest) * (k === 0 ? 1 : 0.8));
    g.lineWidth = k === 0 ? 1.5 : 1.2;
    g.beginPath();
    g.moveTo(xo - len, wy);
    g.quadraticCurveTo(xo, wy - HB * 0.24, xo + len, wy);
    g.stroke();
  }
  // riflessi del cielo: strisce chiare ferme
  for (let k = 0; k < 2; k++) {
    if ((variant + mask + k) % 3 === 0) continue;
    const rx = (k === 0 ? -0.24 : 0.26) * HA + Math.sin(phase * 0.5 + k) * HA * 0.06;
    const ry = (k === 0 ? 0.14 : -0.18) * HB;
    g.fillStyle = rgba(WATER_FX.reflect, 0.22);
    g.beginPath();
    g.ellipse(rx, ry, HA * 0.2, HB * 0.09, 0, 0, TAU);
    g.fill();
  }
  // scintillio del sole: bagliore che pulsa con la fase
  const tw = 0.5 + 0.5 * Math.sin(phase * 2 + 0.7 + variant * 1.9 + mask * 0.5);
  if (tw > 0.35) {
    const gx = Math.cos(variant * 2.1 + mask * 0.8) * HA * 0.32;
    const gy = Math.sin(variant * 1.4 + mask * 0.6) * HB * 0.3;
    const a = WATER_FX.glintAlpha * ((tw - 0.35) / 0.65);
    g.fillStyle = rgba(WATER_FX.glint, 0.28 + 0.55 * a);
    g.beginPath();
    g.ellipse(gx, gy, 2.2, 0.9, 0, 0, TAU);
    g.fill();
    if (variant % 2 === 0) {
      g.fillStyle = rgba(WATER_FX.glint, 0.6 * a);
      g.beginPath();
      g.ellipse(gx - 5, gy + HB * 0.16, 1.5, 0.6, 0, 0, TAU);
      g.fill();
    }
  }
  // increspature: brevi archi a fasi alterne
  for (let k = 0; k < 2; k++) {
    if ((frame + k + variant) % 3 === 0) continue;
    const rx = ((k + variant) % 2 === 0 ? -1 : 1) * HA * 0.28;
    const ry = ((k + mask) % 2 === 0 ? 0.28 : -0.28) * HB;
    g.strokeStyle = rgba(WATER_FX.ripple, WATER_FX.rippleAlpha);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(rx - 4, ry);
    g.quadraticCurveTo(rx, ry - 2.4, rx + 4, ry);
    g.stroke();
  }
  // battigia: due righe di schiuma lungo ogni lato di terra (sale e scende con la fase)
  if (mask !== 0) {
    for (let k = 0; k < 4; k++) {
      if (!((mask >> k) & 1)) continue;
      const a = CORNERS[k];
      const b = CORNERS[(k + 1) % 4];
      const cx = (a[0] + b[0]) / 2;
      const cy = (a[1] + b[1]) / 2;
      const amp = 0.72 + 0.2 * (0.5 + 0.5 * Math.sin(phase + k * 1.3 + variant));
      // prima riga: schiuma chiara che sale e scende lungo la riva
      g.strokeStyle = rgba(foamCol, WATER_FX.foamAlpha * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(phase + k * 1.1))));
      g.lineWidth = 2.1;
      g.beginPath();
      g.moveTo(cx + (a[0] - cx) * amp, cy + (a[1] - cy) * amp);
      g.lineTo(cx + (b[0] - cx) * amp, cy + (b[1] - cy) * amp);
      g.stroke();
      // seconda riga: schiuma in ombra più dentro l'acqua
      const amp2 = amp - WATER_FX.foamRise;
      g.strokeStyle = rgba(WATER_FX.foamShade, WATER_FX.foamShadeAlpha);
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(cx + (a[0] - cx) * amp2, cy + (a[1] - cy) * amp2);
      g.lineTo(cx + (b[0] - cx) * amp2, cy + (b[1] - cy) * amp2);
      g.stroke();
    }
  }
  g.restore();
}

/** Frame dell'acqua animata: rombo del tile a (0,0), blittato con blit(). */
export function getWaterSprite(kind: WaterSpriteKind, mask: number, variant: number, frame: number): Sprite {
  const m = mask & 15;
  const v = m === 0 ? wrap(variant, WATER_INNER_VARIANTS) : 0;
  const fr = wrap(frame, WATER_FRAMES);
  const k: WaterSpriteKind = kind === 'river' ? 'river' : 'water';
  const key = waterSpriteKey(k, m, v, fr);
  let spd = waterCache.get(key);
  if (!spd) {
    spd = makeWaterSprite((g) => paintWaterFrame(g, k, m, v, fr));
    waterCache.set(key, spd);
  }
  return spd;
}
