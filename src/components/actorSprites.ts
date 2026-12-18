// ---------------------------------------------------------------------------
// Sprite degli attori (docs/piano-grafica-avanzata.md, punto 3).
// Auto, furgoni, camion, mezzi pubblici, pedoni, treni, barche, aerei e
// dirigibile si disegnano una volta in un canvas con l'angolo (o la direzione
// e il frame di cammino) già cotto e poi si blittano con drawImage: niente
// rotate, ellipse o roundRect per attore a ogni frame. L'ancora è al suolo
// (centro del mezzo o piede del pedone), come nelle funzioni vettoriali di
// anim.ts; palette e sorteggi restano quelli di ACTORS e di anim.ts.
// Sotto RENDER_BUDGET.spriteMaxZoom (1,55×) i frame sono a scala 2× come gli
// altri sprite; sopra (zoom 2,2× vicino) si usa il LOD a risoluzione piena
// (scala 3×). Cache LRU condivisa con tetto RENDER_BUDGET.actorPx (3M pixel).
// ---------------------------------------------------------------------------
import { ACTORS, RENDER_BUDGET } from '../game/renderSpec';
import type { Sprite } from './sprites';
import { pixelCache, type CacheInfo } from './spriteStore';

type G = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

export const CAR_ANGLES = 16;
export const PED_DIRECTIONS = 8;
export const PED_FRAMES = 4;
export const PED_COATS = 6;
export const PED_SKINS = 2;
export const PED_LOOKS = PED_COATS * PED_SKINS;
export const TRAIN_TYPES = 3;
export const BOAT_TYPES = 4;
export const BOAT_SIZES = 2;
/** Scala di cottura degli sprite degli attori: LOD normale e LOD a risoluzione piena. */
export const ACTOR_LOD_SCALES = [2, 3] as const;

const PED_COAT_COLORS: readonly string[] = ACTORS.coats.slice(0, PED_COATS);
const PED_SKIN_COLORS: readonly string[] = [ACTORS.skins[0], ACTORS.skins[2]];
const PED_HAIR_COLORS: readonly string[] = [ACTORS.hairs[0], ACTORS.hairs[2]];

// Passo del cammino a 4 frame: gamba avanti, passaggio, gamba opposta, passaggio.
const PED_SWING = [1, 0, -1, 0] as const;
const PED_ARM = [-0.6, 0.3, 0.6, -0.3] as const;
const PED_BOB = [0.25, 0.9, 0.25, 0.9] as const;

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Tono derivato da un colore della palette: più chiaro (f > 1) o più scuro (f < 1). */
function tone(color: string, f: number, alpha = 1): string {
  let r = 128;
  let g2 = 128;
  let b = 128;
  const hex = /^#([0-9a-fA-F]{6})$/.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    r = (n >> 16) & 255;
    g2 = (n >> 8) & 255;
    b = n & 255;
  } else {
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
    if (m) {
      r = Number(m[1]);
      g2 = Number(m[2]);
      b = Number(m[3]);
    }
  }
  const c = (v: number) => clamp255(v * f);
  return alpha >= 1 ? `rgb(${c(r)},${c(g2)},${c(b)})` : `rgba(${c(r)},${c(g2)},${c(b)},${alpha})`;
}

const wrap = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;

// ------------------------------------------------------------------ cache

const actorCache = pixelCache<Sprite>(RENDER_BUDGET.actorPx);

/** LOD degli sprite degli attori: 0 normale (≤ 1,55×), 1 risoluzione piena (> 1,55×). */
export function actorSpriteLod(zoom: number): 0 | 1 {
  return zoom <= RENDER_BUDGET.spriteMaxZoom ? 0 : 1;
}

/** Scala di cottura del LOD: 2× sotto 1,55×, 3× (risoluzione piena) sopra. */
export function actorSpriteScale(lod: 0 | 1): number {
  return ACTOR_LOD_SCALES[lod & 1];
}

/** Statistiche della cache degli attori (tetto di pixel e LRU). */
export function actorSpriteInfo(): CacheInfo {
  return actorCache.info();
}

/** Svuota la cache degli attori (misure e test). */
export function clearActorSprites(): void {
  actorCache.clear();
}

// ------------------------------------------------------ angoli e direzioni

/** Indice 0..15 dell'angolo quantizzato a 22,5° (round al più vicino). */
export function actorAngleIndex(angle: number): number {
  const n = CAR_ANGLES;
  return ((Math.round(angle / (TAU / n)) % n) + n) % n;
}

/** Angolo in radianti del frame 0..15 (centro della fascia). */
export function actorAngleOfIndex(idx: number): number {
  return (wrap(idx, CAR_ANGLES) * TAU) / CAR_ANGLES;
}

/** Indice 0..7 della direzione di marcia (dx, dy in coordinate schermo). */
export function pedDirectionIndex(dx: number, dy: number): number {
  const n = PED_DIRECTIONS;
  const a = Math.atan2(dy, dx);
  return ((Math.round(a / (TAU / n)) % n) + n) % n;
}

/** Aspetto 0..11 del pedone dal sorteggio del tratto (6 colori × 2 pelli). */
export function pedLook(seed: number): number {
  const s = Math.max(0, Math.min(0.999999, Number.isFinite(seed) ? seed : 0));
  const coat = Math.floor(s * ACTORS.coats.length) % PED_COATS;
  const skin = Math.floor(s * 17 * ACTORS.skins.length) % PED_SKINS;
  return coat + skin * PED_COATS;
}

/** Frame 0..3 del passo del pedone (ciclo di cammino deterministico). */
export function pedWalkFrame(time: number, seed: number): number {
  const phase = (time * 7 + seed * 31) / TAU;
  return wrap(Math.floor((phase - Math.floor(phase)) * PED_FRAMES), PED_FRAMES);
}

export function carSpriteKey(kind: number, colorIdx: number, angleIdx: number, lod: number): string {
  return `car:${wrap(kind, 4)}:${wrap(colorIdx, ACTORS.paints.length)}:${wrap(angleIdx, CAR_ANGLES)}:${lod & 1}`;
}

export function pedSpriteKey(look: number, dir: number, frame: number, lod: number): string {
  return `ped:${wrap(look, PED_LOOKS)}:${wrap(dir, PED_DIRECTIONS)}:${wrap(frame, PED_FRAMES)}:${lod & 1}`;
}

export function trainSpriteKey(type: number, angleIdx: number, lod: number): string {
  return `train:${wrap(type, TRAIN_TYPES)}:${wrap(angleIdx, CAR_ANGLES)}:${lod & 1}`;
}

export function boatSpriteKey(type: number, angleIdx: number, size: number, lod: number): string {
  return `boat:${wrap(type, BOAT_TYPES)}:${wrap(angleIdx, CAR_ANGLES)}:${wrap(size, BOAT_SIZES)}:${lod & 1}`;
}

export function planeSpriteKey(angleIdx: number, lod: number): string {
  return `plane:${wrap(angleIdx, CAR_ANGLES)}:${lod & 1}`;
}

export function blimpSpriteKey(angleIdx: number, lod: number): string {
  return `blimp:${wrap(angleIdx, CAR_ANGLES)}:${lod & 1}`;
}

// ------------------------------------------------------- ingombro e canvas

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Ingombro ruotato di una scatola locale (per il canvas dello sprite). */
function rotatedBox(b: Box, angle: number): Box {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const ac = Math.abs(c);
  const as = Math.abs(s);
  const hx = (b.maxX - b.minX) / 2;
  const hy = (b.maxY - b.minY) / 2;
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const rcx = cx * c - cy * s;
  const rcy = cx * s + cy * c;
  const rx = hx * ac + hy * as;
  const ry = hx * as + hy * ac;
  return { minX: rcx - rx, minY: rcy - ry, maxX: rcx + rx, maxY: rcy + ry };
}

/** Canvas dello sprite con ancora a (0,0) e ingombro noto (niente prima passata). */
function makeActorSprite(box: Box, scale: number, draw: (g: G) => void): Sprite {
  const pad = 3;
  const left = pad - box.minX;
  const top = pad - box.minY;
  const w = Math.max(4, box.maxX - box.minX + pad * 2);
  const h = Math.max(4, box.maxY - box.minY + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext('2d');
  if (g) {
    g.scale(scale, scale);
    g.translate(left, top);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
  }
  return { canvas, ox: left, oy: top, scale };
}

// -------------------------------------------------------------------- auto

const CAR_LEN = [6.2, 8.4, 11, 12] as const;
const CAR_WID = [3.1, 3.5, 4.2, 4.2] as const;

function carLocalBox(kind: number): Box {
  const len = CAR_LEN[kind];
  const wid = CAR_WID[kind];
  return {
    minX: -1 - len * 0.62,
    maxX: len * 1.16,
    minY: Math.min(-wid * 0.82, 1.4 - wid * 0.62),
    maxY: Math.max(wid * 0.82, 1.4 + wid * 0.62),
  };
}

function paintCar(g: G, kind: number, colorIdx: number, angle: number) {
  const zoom = 1;
  const k = 1;
  const len = CAR_LEN[kind];
  const wid = CAR_WID[kind];
  const paint = ACTORS.paints[colorIdx % ACTORS.paints.length];
  g.save();
  g.rotate(angle);
  // ombra a terra
  g.fillStyle = ACTORS.shadow;
  g.beginPath();
  g.ellipse(-1 * zoom, 1.4 * zoom, len * 0.62, wid * 0.62, 0, 0, TAU);
  g.fill();

  if (kind === 2) {
    // camion: cassone chiaro dietro, cabina colorata davanti
    g.fillStyle = ACTORS.cargo;
    g.beginPath();
    g.roundRect(-len * 0.48, -wid * 0.52, len * 0.62, wid * 1.04, 0.7 * zoom);
    g.fill();
    // assi del cassone
    g.strokeStyle = ACTORS.cargoRib;
    g.lineWidth = Math.max(0.5, 0.6 * k);
    for (let i = 0; i < 3; i++) {
      const px = -len * 0.42 + i * len * 0.17;
      g.beginPath();
      g.moveTo(px, -wid * 0.5);
      g.lineTo(px, wid * 0.5);
      g.stroke();
    }
    // bordo chiaro del cassone e ombra in basso
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    g.fillRect(-len * 0.47, -wid * 0.5, len * 0.6, 0.7 * k);
    g.fillStyle = 'rgba(40, 46, 54, 0.25)';
    g.fillRect(-len * 0.47, wid * 0.32, len * 0.6, wid * 0.2);
    // cabina
    g.fillStyle = paint;
    g.beginPath();
    g.roundRect(len * 0.16, -wid * 0.5, len * 0.32, wid, 1 * zoom);
    g.fill();
    g.fillStyle = tone(paint, 1.24, 0.55);
    g.beginPath();
    g.roundRect(len * 0.18, -wid * 0.36, len * 0.26, wid * 0.72, 0.6 * zoom);
    g.fill();
    g.fillStyle = ACTORS.glassTruck;
    g.beginPath();
    g.roundRect(len * 0.27, -wid * 0.36, len * 0.15, wid * 0.72, 0.5 * zoom);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.3)';
    g.fillRect(len * 0.29, -wid * 0.3, len * 0.04, wid * 0.6);
  } else if (kind === 3) {
    // mezzo pubblico: carrozzeria lunga, tetto chiaro, lucernari, porte e cartello
    g.fillStyle = paint;
    g.beginPath();
    g.roundRect(-len / 2, -wid / 2, len, wid, 1.5 * zoom);
    g.fill();
    // tetto chiaro con unità di climatizzazione e lucernari
    g.fillStyle = tone(paint, 1.3, 0.6);
    g.beginPath();
    g.roundRect(-len * 0.44, -wid * 0.34, len * 0.86, wid * 0.68, 1.1 * zoom);
    g.fill();
    g.fillStyle = ACTORS.glass;
    for (const ox of [-len * 0.28, -len * 0.08, len * 0.12]) {
      g.beginPath();
      g.roundRect(ox, -wid * 0.22, len * 0.13, wid * 0.44, 0.5 * zoom);
      g.fill();
    }
    g.fillStyle = 'rgba(46, 54, 64, 0.75)';
    g.beginPath();
    g.roundRect(-len * 0.42, wid * 0.06, len * 0.2, wid * 0.2, 0.4 * zoom);
    g.fill();
    // portellone e vano motore dietro
    g.fillStyle = 'rgba(20, 30, 40, 0.45)';
    g.fillRect(-len * 0.49, -wid * 0.3, len * 0.04, wid * 0.6);
    // parabrezza grande davanti e cartello di linea
    g.fillStyle = ACTORS.glass;
    g.beginPath();
    g.roundRect(len * 0.3, -wid * 0.4, len * 0.14, wid * 0.8, 0.7 * zoom);
    g.fill();
    g.fillStyle = `rgba(${ACTORS.trafficAmber[0]}, ${ACTORS.trafficAmber[1]}, ${ACTORS.trafficAmber[2]}, 0.9)`;
    g.beginPath();
    g.roundRect(len * 0.25, -wid * 0.14, len * 0.07, wid * 0.28, 0.3 * zoom);
    g.fill();
  } else {
    // auto o furgone: carrozzeria a due toni, parabrezza e lunotto
    g.fillStyle = paint;
    g.beginPath();
    g.roundRect(-len / 2, -wid / 2, len, wid, 1.4 * zoom);
    g.fill();
    // tono scuro sui fianchi e tono chiaro sul tetto
    g.fillStyle = tone(paint, 0.78, 0.5);
    g.beginPath();
    g.roundRect(-len * 0.48, wid * 0.16, len * 0.96, wid * 0.32, 1.1 * zoom);
    g.fill();
    g.fillStyle = tone(paint, 1.3, 0.55);
    g.beginPath();
    g.roundRect(-len * 0.42, -wid * 0.32, len * 0.84, wid * 0.64, 1.1 * zoom);
    g.fill();
    // parabrezza e lunotto
    g.fillStyle = kind === 1 ? ACTORS.glassVan : ACTORS.glass;
    g.beginPath();
    g.roundRect(-len * 0.16, -wid * 0.38, kind === 1 ? len * 0.5 : len * 0.34, wid * 0.76, 0.8 * zoom);
    g.fill();
    g.fillStyle = 'rgba(20, 30, 40, 0.55)';
    g.beginPath();
    g.roundRect(len * 0.22, -wid * 0.34, len * 0.2, wid * 0.68, 0.6 * zoom);
    g.fill();
    // riflesso chiaro sul vetro
    g.fillStyle = 'rgba(255, 255, 255, 0.32)';
    g.beginPath();
    g.roundRect(-len * 0.11, -wid * 0.3, len * 0.07, wid * 0.6, 0.4 * zoom);
    g.fill();
    if (kind === 1) {
      // furgone: porta scorrevole e portapacchi con traverse
      g.strokeStyle = 'rgba(80, 86, 94, 0.5)';
      g.lineWidth = Math.max(0.5, 0.6 * zoom);
      g.beginPath();
      g.moveTo(-len * 0.08, -wid * 0.42);
      g.lineTo(-len * 0.08, wid * 0.42);
      g.stroke();
      g.strokeStyle = ACTORS.rack;
      g.lineWidth = Math.max(0.6, 0.8 * zoom);
      g.beginPath();
      g.moveTo(-len * 0.44, -wid * 0.56);
      g.lineTo(-len * 0.04, -wid * 0.56);
      g.moveTo(-len * 0.44, wid * 0.56);
      g.lineTo(-len * 0.04, wid * 0.56);
      for (const rx of [-len * 0.34, -len * 0.14]) {
        g.moveTo(rx, -wid * 0.56);
        g.lineTo(rx, wid * 0.56);
      }
      g.stroke();
    } else {
      // auto: tettuccio chiaro e lunotto posteriore piccolo
      g.fillStyle = tone(paint, 1.2, 0.45);
      g.beginPath();
      g.roundRect(-len * 0.26, -wid * 0.24, len * 0.34, wid * 0.48, 0.6 * zoom);
      g.fill();
      g.fillStyle = 'rgba(20, 30, 40, 0.45)';
      g.beginPath();
      g.roundRect(-len * 0.42, -wid * 0.28, len * 0.12, wid * 0.56, 0.4 * zoom);
      g.fill();
    }
  }

  // ruote visibili con mozzo chiaro
  g.fillStyle = ACTORS.tyre;
  for (const wx of [-len * 0.3, len * 0.28]) {
    g.beginPath();
    g.roundRect(wx, -wid * 0.62, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    g.roundRect(wx, wid * 0.38, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    g.fill();
  }
  g.fillStyle = 'rgba(168, 176, 186, 0.6)';
  for (const wx of [-len * 0.3, len * 0.28]) {
    g.fillRect(wx + len * 0.04, -wid * 0.54, len * 0.07, wid * 0.08);
    g.fillRect(wx + len * 0.04, wid * 0.46, len * 0.07, wid * 0.08);
  }
  // fari e luci posteriori
  g.fillStyle = ACTORS.headlight;
  g.beginPath();
  g.roundRect(len * 0.42, -wid * 0.38, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  g.roundRect(len * 0.42, wid * 0.12, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  g.fill();
  g.fillStyle = ACTORS.taillight;
  g.beginPath();
  g.roundRect(-len * 0.48, -wid * 0.36, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  g.roundRect(-len * 0.48, wid * 0.1, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  g.fill();
  // alone dei fari
  const head = g.createRadialGradient(len * 0.55, 0, 0.3, len * 0.55, 0, len * 0.95);
  head.addColorStop(0, ACTORS.lightCone);
  head.addColorStop(1, 'rgba(255, 246, 200, 0)');
  g.fillStyle = head;
  g.beginPath();
  g.ellipse(len * 0.64, 0, len * 0.52, wid * 0.82, 0, 0, TAU);
  g.fill();
  g.restore();
}

// ------------------------------------------------------------------ pedoni

const PED_BOX: Box = { minX: -3.2, minY: -8.6, maxX: 3.5, maxY: 2.0 };

function paintPed(g: G, look: number, dir: number, frame: number) {
  const k = 1;
  const angle = (dir * TAU) / PED_DIRECTIONS;
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  const step = PED_SWING[frame];
  const arm = PED_ARM[frame];
  const bob = PED_BOB[frame] * 0.9 * k;
  const coat = PED_COAT_COLORS[look % PED_COATS];
  const skin = PED_SKIN_COLORS[Math.floor(look / PED_COATS) % PED_SKINS];
  const hair = PED_HAIR_COLORS[(look + (look >= PED_COATS ? 1 : 0)) % PED_HAIR_COLORS.length];
  const legs = look % 2 === 0 ? ACTORS.legsDark : ACTORS.legsLight;
  const side = fx >= 0 ? 1 : -1;
  const swing = step * 1.2 * (0.45 + 0.55 * Math.abs(fx)) * k;
  const stride = step * 0.5 * fy * k;
  const faceX = 0.45 * fx * k;
  const faceY = 0.15 * fy * k;
  // ombra a terra
  g.fillStyle = ACTORS.pedShadow;
  g.beginPath();
  g.ellipse(1.2 * k, 0.9 * k, 2.1 * k, 0.85 * k, 0, 0, TAU);
  g.fill();
  // gambe con passo lungo la direzione di marcia
  g.strokeStyle = legs;
  g.lineWidth = Math.max(0.8, 1.1 * k);
  g.beginPath();
  g.moveTo(-0.5 * k, -2.4 * k - bob);
  g.lineTo(-0.5 * k - swing, -0.15 * k + stride);
  g.moveTo(0.5 * k, -2.4 * k - bob);
  g.lineTo(0.5 * k + swing, -0.15 * k - stride);
  g.stroke();
  // busto / cappotto a due toni
  g.fillStyle = coat;
  g.beginPath();
  g.roundRect(-1.15 * k, -5.5 * k - bob, 2.3 * k, 3.5 * k, 0.8 * k);
  g.fill();
  g.fillStyle = tone(coat, 1.22, 0.55);
  g.beginPath();
  g.roundRect(-1.0 * k, -5.3 * k - bob, 0.75 * k, 2.9 * k, 0.5 * k);
  g.fill();
  g.fillStyle = tone(coat, 0.76, 0.55);
  g.beginPath();
  g.roundRect(0.1 * k, -5.3 * k - bob, 0.85 * k, 2.9 * k, 0.5 * k);
  g.fill();
  // braccia
  g.strokeStyle = coat;
  g.lineWidth = Math.max(0.7, 0.9 * k);
  g.beginPath();
  g.moveTo(-1.1 * k, -4.6 * k - bob);
  g.lineTo(-1.6 * k - arm * 0.9 * k, -3 * k - bob + stride * 0.4);
  g.moveTo(1.1 * k, -4.6 * k - bob);
  g.lineTo(1.6 * k + arm * 0.9 * k, -3 * k - bob - stride * 0.4);
  g.stroke();
  // testa e capelli: il viso si vede quando il pedone va verso il basso,
  // i capelli quando va verso l'alto
  g.fillStyle = skin;
  g.beginPath();
  g.arc(faceX, -6.6 * k - bob + faceY, 1.25 * k, 0, TAU);
  g.fill();
  g.fillStyle = hair;
  g.beginPath();
  g.arc(faceX - 0.35 * fx * k, -7.0 * k - bob - 0.25 * fy * k, 1.05 * k, 0, TAU);
  g.fill();
  if (fy > 0.2) {
    // occhi quando il viso guarda verso il basso
    g.fillStyle = 'rgba(24, 22, 20, 0.75)';
    g.fillRect(faceX - 0.55 * k, -6.75 * k - bob + faceY, 0.3 * k, 0.35 * k);
    g.fillRect(faceX + 0.25 * k, -6.75 * k - bob + faceY, 0.3 * k, 0.35 * k);
  }
  // cappello a visiera nella direzione di marcia
  if (look === 2 || look === 9) {
    const hx = faceX;
    g.fillStyle = ACTORS.cap;
    g.beginPath();
    g.roundRect(hx - 1.4 * k, -8.2 * k - bob + faceY, 2.8 * k, 0.9 * k, 0.5 * k);
    g.fill();
    if (side > 0) g.fillRect(hx + 0.9 * k, -7.7 * k - bob + faceY, 1.1 * k, 0.5 * k);
    else g.fillRect(hx - 2.0 * k, -7.7 * k - bob + faceY, 1.1 * k, 0.5 * k);
  }
  // borsa o zaino sul lato opposto alla direzione di marcia
  if (look === 1 || look === 5 || look === 10) {
    g.fillStyle = ACTORS.bag;
    g.fillRect(faceX - side * 1.9 * k, -3.7 * k - bob + faceY, 1.2 * k, 1.6 * k);
  }
}

// ------------------------------------------------------------------ treni

const TRAIN_LEN = 9;
const TRAIN_WID = 4;

function trainLocalBox(): Box {
  return { minX: -6.8, minY: -2.6, maxX: 5.0, maxY: 4.3 };
}

function paintTrain(g: G, type: number, angle: number) {
  const zoom = 1;
  const len = TRAIN_LEN;
  const wid = TRAIN_WID;
  g.save();
  g.rotate(angle);
  // ombra a terra
  g.fillStyle = 'rgba(8, 16, 28, 0.32)';
  g.beginPath();
  g.ellipse(-1 * zoom, 1.6 * zoom, len * 0.62, wid * 0.6, 0, 0, TAU);
  g.fill();
  const body = type === 0 ? '#9c3f36' : type === 1 ? '#5d6b62' : '#6b5a48';
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-len / 2, -wid / 2, len, wid, Math.max(1, 1.2 * zoom));
  g.fill();
  // tetto chiaro (due toni) e gronda scura
  g.fillStyle = tone(body, 1.24, 0.55);
  g.beginPath();
  g.roundRect(-len * 0.45, -wid * 0.32, len * 0.9, wid * 0.64, 0.9 * zoom);
  g.fill();
  g.fillStyle = 'rgba(20, 24, 30, 0.22)';
  g.fillRect(-len * 0.46, wid * 0.34, len * 0.92, 0.8 * zoom);
  if (type === 0) {
    // locomotiva: muso giallo, fari chiari e presa d'aria
    g.fillStyle = '#e8c860';
    g.beginPath();
    g.roundRect(len * 0.26, -wid * 0.42, len * 0.2, wid * 0.84, 0.8 * zoom);
    g.fill();
    g.fillStyle = 'rgba(255, 244, 190, 0.95)';
    for (const wy of [-wid * 0.26, wid * 0.26]) {
      g.beginPath();
      g.roundRect(len * 0.4, wy - 0.5 * zoom, 1.3 * zoom, 1 * zoom, 0.4 * zoom);
      g.fill();
    }
    g.fillStyle = 'rgba(40, 30, 24, 0.35)';
    g.fillRect(-len * 0.34, -wid * 0.18, len * 0.3, wid * 0.36);
  } else if (type === 2) {
    // carro merci: porte, assi e telaio scuro
    g.strokeStyle = 'rgba(40, 32, 24, 0.38)';
    g.lineWidth = Math.max(0.5, 0.6 * zoom);
    for (const px of [-len * 0.22, 0, len * 0.22]) {
      g.beginPath();
      g.moveTo(px, -wid * 0.42);
      g.lineTo(px, wid * 0.42);
      g.stroke();
    }
    g.fillStyle = 'rgba(32, 26, 20, 0.3)';
    g.beginPath();
    g.roundRect(-len * 0.3, -wid * 0.22, len * 0.6, wid * 0.44, 0.6 * zoom);
    g.fill();
  } else {
    // vagone passeggeri: finestrini azzurri e porta centrale
    g.fillStyle = 'rgba(210, 232, 248, 0.8)';
    for (const ox of [-len * 0.24, 0, len * 0.24]) {
      g.beginPath();
      g.roundRect(ox - len * 0.07, -wid * 0.3, len * 0.14, wid * 0.6, Math.max(0.4, 0.5 * zoom));
      g.fill();
    }
    g.fillStyle = 'rgba(24, 30, 38, 0.45)';
    g.fillRect(-len * 0.03, -wid * 0.42, len * 0.06, wid * 0.84);
  }
  // fanali posteriori rossi
  g.fillStyle = ACTORS.taillight;
  for (const wy of [-wid * 0.28, wid * 0.28]) {
    g.beginPath();
    g.roundRect(-len * 0.5, wy - 0.45 * zoom, 0.9 * zoom, 0.9 * zoom, 0.3 * zoom);
    g.fill();
  }
  // ruote (bogie) scure
  g.fillStyle = ACTORS.tyre;
  for (const wx of [-len * 0.3, len * 0.24]) {
    g.beginPath();
    g.roundRect(wx, -wid * 0.62, len * 0.15, wid * 0.18, 0.4 * zoom);
    g.roundRect(wx, wid * 0.44, len * 0.15, wid * 0.18, 0.4 * zoom);
    g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------------ barche

function boatLocalBox(kind: number, size: number): Box {
  const sz = size === 1 ? 1 : 0.78;
  if (kind < 2) {
    const len = 30 * sz;
    const wid = 9 * sz;
    return {
      minX: -1.12 * len,
      maxX: 0.56 * len,
      minY: -(wid * 0.5 + 3.6 * sz),
      maxY: wid * 0.55 + 2.4 * sz,
    };
  }
  const len = 15 * sz;
  const wid = 4.6 * sz;
  return {
    minX: -1.02 * len,
    maxX: 0.56 * len,
    minY: -len * 0.6,
    maxY: 1.6 * sz + wid * 0.55,
  };
}

function paintBoat(g: G, kind: number, angle: number, size: number) {
  const zoom = size === 1 ? 1 : 0.78;
  g.save();
  g.rotate(angle);
  if (kind < 2) {
    // nave mercantile: scafo, container, ponte di comando e fumaiolo
    const len = Math.max(10, 30 * zoom);
    const wid = Math.max(3.5, 9 * zoom);
    g.strokeStyle = 'rgba(236, 246, 255, 0.42)';
    g.lineWidth = Math.max(1, 1.5 * zoom);
    g.beginPath();
    g.moveTo(-len * 0.5, -wid * 0.32);
    g.lineTo(-len * 1.06, -wid * 0.74);
    g.moveTo(-len * 0.5, wid * 0.32);
    g.lineTo(-len * 1.06, wid * 0.74);
    g.stroke();
    g.fillStyle = 'rgba(6, 20, 34, 0.3)';
    g.beginPath();
    g.ellipse(0, 2 * zoom, len * 0.55, wid * 0.55, 0, 0, TAU);
    g.fill();
    const hull = kind === 1 ? '#8a3a2e' : '#2f4a66';
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(len * 0.5, 0);
    g.lineTo(len * 0.32, -wid * 0.5);
    g.lineTo(-len * 0.46, -wid * 0.5);
    g.lineTo(-len * 0.5, 0);
    g.lineTo(-len * 0.46, wid * 0.5);
    g.lineTo(len * 0.32, wid * 0.5);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(20, 20, 24, 0.5)';
    g.lineWidth = Math.max(0.7, 0.8 * zoom);
    g.stroke();
    // bordo chiaro dello scafo e ombra sul lato destro
    g.fillStyle = tone(hull, 1.35, 0.4);
    g.fillRect(-len * 0.44, -wid * 0.44, len * 0.84, 0.9 * zoom);
    g.fillStyle = 'rgba(10, 14, 22, 0.28)';
    g.fillRect(-len * 0.44, wid * 0.3, len * 0.84, wid * 0.18);
    // ponte chiaro e plancia
    g.fillStyle = 'rgba(236, 238, 240, 0.85)';
    g.fillRect(-len * 0.44, -wid * 0.42, len * 0.84, Math.max(1, 1.2 * zoom));
    const cols = ['#c8503c', '#e2a83c', '#3f7ab0', '#4f9a64', '#d8d8d0'];
    for (let c = 0; c < 4; c++) {
      g.fillStyle = cols[(c + kind) % cols.length];
      g.fillRect(-len * 0.3 + c * len * 0.13, -wid * 0.32, len * 0.11, wid * 0.5);
      g.fillStyle = 'rgba(255, 255, 255, 0.25)';
      g.fillRect(-len * 0.3 + c * len * 0.13, -wid * 0.32, len * 0.11, 0.5 * zoom);
    }
    // ponte di comando
    g.fillStyle = '#eef0f2';
    g.beginPath();
    g.roundRect(-len * 0.46, -wid * 0.42, len * 0.16, wid * 0.84, Math.max(0.6, 1 * zoom));
    g.fill();
    g.fillStyle = 'rgba(90, 140, 176, 0.85)';
    g.fillRect(-len * 0.43, -wid * 0.28, len * 0.1, wid * 0.3);
    // fumaiolo rosso con fascia scura
    g.fillStyle = '#d8483a';
    g.fillRect(-len * 0.4, -wid * 0.5 - 3 * zoom, Math.max(1.2, 2.4 * zoom), 3.4 * zoom);
    g.fillStyle = 'rgba(30, 30, 34, 0.6)';
    g.fillRect(-len * 0.4, -wid * 0.5 - 3 * zoom, Math.max(1.2, 2.4 * zoom), 0.8 * zoom);
    // luci di testa e di poppa
    g.fillStyle = ACTORS.headlight;
    g.beginPath();
    g.arc(len * 0.42, 0, 1 * zoom, 0, TAU);
    g.fill();
    g.fillStyle = ACTORS.taillight;
    g.beginPath();
    g.arc(-len * 0.46, 0, 0.9 * zoom, 0, TAU);
    g.fill();
  } else {
    // barca a vela: scafo, albero e vele con cuciture
    const len = Math.max(6, 15 * zoom);
    const wid = Math.max(2.2, 4.6 * zoom);
    const light = kind === 2;
    g.strokeStyle = 'rgba(236, 246, 255, 0.42)';
    g.lineWidth = Math.max(0.8, 1.2 * zoom);
    g.beginPath();
    g.moveTo(-len * 0.45, -wid * 0.3);
    g.lineTo(-len * 0.95, -wid * 0.6);
    g.moveTo(-len * 0.45, wid * 0.3);
    g.lineTo(-len * 0.95, wid * 0.6);
    g.stroke();
    g.fillStyle = 'rgba(6, 20, 34, 0.3)';
    g.beginPath();
    g.ellipse(0, 1.4 * zoom, len * 0.5, wid * 0.5, 0, 0, TAU);
    g.fill();
    const hull = light ? '#f2f4f6' : '#3f6f96';
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(len * 0.5, 0);
    g.lineTo(len * 0.25, -wid * 0.5);
    g.lineTo(-len * 0.42, -wid * 0.42);
    g.lineTo(-len * 0.45, 0);
    g.lineTo(-len * 0.42, wid * 0.42);
    g.lineTo(len * 0.25, wid * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = light ? '#c0483c' : '#e8e4dc';
    g.fillRect(-len * 0.42, -wid * 0.4, len * 0.8, Math.max(1, 1.1 * zoom));
    g.fillStyle = 'rgba(10, 14, 22, 0.22)';
    g.fillRect(-len * 0.4, wid * 0.24, len * 0.72, wid * 0.16);
    // scotta e albero con luce in cima
    g.strokeStyle = '#7a5a3a';
    g.lineWidth = Math.max(0.8, 1 * zoom);
    g.beginPath();
    g.moveTo(len * 0.05, -wid * 0.2);
    g.lineTo(len * 0.05, -len * 0.55);
    g.moveTo(len * 0.05, -len * 0.5);
    g.lineTo(-len * 0.24, -wid * 0.28);
    g.stroke();
    g.fillStyle = 'rgba(255, 240, 170, 0.95)';
    g.beginPath();
    g.arc(len * 0.05, -len * 0.56, Math.max(0.6, 0.8 * zoom), 0, TAU);
    g.fill();
    // vela grande con strisce di cucitura e fiocco
    g.fillStyle = 'rgba(248, 246, 236, 0.95)';
    g.beginPath();
    g.moveTo(len * 0.07, -len * 0.52);
    g.lineTo(len * 0.42, -wid * 0.35);
    g.lineTo(len * 0.07, -wid * 0.25);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(150, 140, 120, 0.4)';
    g.lineWidth = Math.max(0.4, 0.5 * zoom);
    for (const f of [0.35, 0.65]) {
      g.beginPath();
      g.moveTo(len * 0.07 + (len * 0.42 - len * 0.07) * f, -len * 0.52 + (len * 0.52 - wid * 0.35) * f);
      g.lineTo(len * 0.07 + (len * 0.42 - len * 0.07) * f, -wid * 0.25 - (wid * 0.1) * f);
      g.stroke();
    }
    g.fillStyle = 'rgba(232, 228, 214, 0.9)';
    g.beginPath();
    g.moveTo(len * 0.03, -len * 0.46);
    g.lineTo(-len * 0.22, -wid * 0.3);
    g.lineTo(len * 0.03, -wid * 0.2);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------ aereo e dirigibile

const PLANE_SCALE = 1.3;
const PLANE_LOCAL: Box = { minX: -12.5, minY: -9.5, maxX: 15.5, maxY: 12.5 };

function paintPlane(g: G, angle: number) {
  const zoom = 1;
  g.save();
  g.rotate(angle);
  g.scale(PLANE_SCALE, PLANE_SCALE);
  // ombra a terra
  g.fillStyle = 'rgba(8, 18, 30, 0.18)';
  g.beginPath();
  g.ellipse(4 * zoom, 9 * zoom, 11 * zoom, 3 * zoom, 0, 0, TAU);
  g.fill();
  // fusoliera bianca con pancia in ombra e linea azzurra
  g.fillStyle = '#f2f4f6';
  g.beginPath();
  g.ellipse(0, 0, 12 * zoom, 2.3 * zoom, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(120, 136, 150, 0.35)';
  g.beginPath();
  g.ellipse(0, 1.1 * zoom, 11 * zoom, 1 * zoom, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(56, 110, 164, 0.65)';
  g.fillRect(-9 * zoom, 1 * zoom, 18 * zoom, 0.8 * zoom);
  // ali e stabilizzatori
  g.fillStyle = '#d7dde3';
  g.beginPath();
  g.moveTo(-1 * zoom, 0);
  g.lineTo(-9 * zoom, 9 * zoom);
  g.lineTo(-4 * zoom, 0);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-1 * zoom, 0);
  g.lineTo(-9 * zoom, -9 * zoom);
  g.lineTo(-4 * zoom, 0);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(4 * zoom, 0);
  g.lineTo(9 * zoom, 4 * zoom);
  g.lineTo(7 * zoom, 0);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(4 * zoom, 0);
  g.lineTo(9 * zoom, -4 * zoom);
  g.lineTo(7 * zoom, 0);
  g.closePath();
  g.fill();
  // bordo chiaro delle ali
  g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  g.lineWidth = 0.6 * zoom;
  g.beginPath();
  g.moveTo(-1 * zoom, 0);
  g.lineTo(-9 * zoom, 9 * zoom);
  g.moveTo(-1 * zoom, 0);
  g.lineTo(-9 * zoom, -9 * zoom);
  g.stroke();
  // finestrini e cabina
  g.fillStyle = 'rgba(40, 62, 82, 0.55)';
  for (const wx of [-5, -2.5, 0]) {
    g.beginPath();
    g.arc(wx * zoom, -0.3 * zoom, 0.55 * zoom, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#c43c32';
  g.beginPath();
  g.arc(0, -1.4 * zoom, 1.3 * zoom, 0, TAU);
  g.fill();
  // luce di coda
  g.fillStyle = ACTORS.taillight;
  g.beginPath();
  g.arc(-11.5 * zoom, 0, 0.7 * zoom, 0, TAU);
  g.fill();
  // luce di testa
  g.fillStyle = ACTORS.headlight;
  g.beginPath();
  g.arc(11.5 * zoom, 0, 0.7 * zoom, 0, TAU);
  g.fill();
  g.restore();
}

const BLIMP_LOCAL: Box = { minX: -43, minY: -16, maxX: 38, maxY: 14 };

function paintBlimp(g: G, angle: number) {
  const zoom = 1;
  g.save();
  g.rotate(angle);
  // corpo con gradiente chiaro/scuro
  const gr = g.createLinearGradient(0, -11 * zoom, 0, 11 * zoom);
  gr.addColorStop(0, '#f4f6f8');
  gr.addColorStop(0.5, '#d3dbe2');
  gr.addColorStop(1, '#8e9dab');
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(0, 0, 31 * zoom, 10 * zoom, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(80, 100, 120, 0.45)';
  g.lineWidth = Math.max(0.8, 1 * zoom);
  g.stroke();
  // fascia blu e riflesso chiaro in alto
  g.save();
  g.beginPath();
  g.ellipse(0, 0, 31 * zoom, 10 * zoom, 0, 0, TAU);
  g.clip();
  g.fillStyle = 'rgba(56, 110, 164, 0.75)';
  g.fillRect(-31 * zoom, -1.4 * zoom, 62 * zoom, 3.2 * zoom);
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.beginPath();
  g.ellipse(-6 * zoom, -5.4 * zoom, 18 * zoom, 2 * zoom, 0, 0, TAU);
  g.fill();
  g.restore();
  // pinne con bordo chiaro
  g.fillStyle = '#8fa2b2';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(-26 * zoom, side * 4 * zoom);
    g.lineTo(-42 * zoom, side * 15 * zoom);
    g.lineTo(-38 * zoom, side * 3 * zoom);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(27 * zoom, side * 3 * zoom);
    g.lineTo(37 * zoom, side * 8 * zoom);
    g.lineTo(33 * zoom, side * 1 * zoom);
    g.closePath();
    g.fill();
  }
  // gondola con finestrini e luce calda
  g.fillStyle = '#3f4b57';
  g.beginPath();
  g.roundRect(-8 * zoom, 7.5 * zoom, 17 * zoom, 5.2 * zoom, 2 * zoom);
  g.fill();
  g.fillStyle = 'rgba(255, 232, 150, 0.9)';
  g.beginPath();
  g.ellipse(0, 9.8 * zoom, 6 * zoom, 1 * zoom, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(24, 30, 38, 0.6)';
  for (const wx of [-4, -0.5, 3]) g.fillRect(wx * zoom, 8.4 * zoom, 1.8 * zoom, 1.4 * zoom);
  // emblema
  g.fillStyle = 'rgba(56, 110, 164, 0.9)';
  g.beginPath();
  g.arc(11 * zoom, -0.6 * zoom, 3.8 * zoom, 0, TAU);
  g.fill();
  g.fillStyle = '#f4f8fb';
  g.beginPath();
  g.arc(11 * zoom, -0.6 * zoom, 1.6 * zoom, 0, TAU);
  g.fill();
  // luce di coda e luce di testa
  g.fillStyle = 'rgba(255, 90, 70, 0.85)';
  g.beginPath();
  g.arc(-29 * zoom, 0, 1.5 * zoom, 0, TAU);
  g.fill();
  g.fillStyle = ACTORS.headlight;
  g.beginPath();
  g.arc(29 * zoom, 0, 1.3 * zoom, 0, TAU);
  g.fill();
  g.restore();
}

// ------------------------------------------------------------------ sprite

export function getCarSprite(kind: number, colorIdx: number, angleIdx: number, lod: 0 | 1): Sprite {
  const k = wrap(kind, 4);
  const color = wrap(colorIdx, ACTORS.paints.length);
  const ai = wrap(angleIdx, CAR_ANGLES);
  const key = carSpriteKey(k, color, ai, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    const angle = actorAngleOfIndex(ai);
    spd = makeActorSprite(rotatedBox(carLocalBox(k), angle), actorSpriteScale(lod), (g) => paintCar(g, k, color, angle));
    actorCache.set(key, spd);
  }
  return spd;
}

export function getPedSprite(look: number, dir: number, frame: number, lod: 0 | 1): Sprite {
  const lk = wrap(look, PED_LOOKS);
  const di = wrap(dir, PED_DIRECTIONS);
  const fr = wrap(frame, PED_FRAMES);
  const key = pedSpriteKey(lk, di, fr, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    // il pedone è già disegnato nella sua direzione (nessuna rotazione): ingombro fisso
    spd = makeActorSprite(PED_BOX, actorSpriteScale(lod), (g) => paintPed(g, lk, di, fr));
    actorCache.set(key, spd);
  }
  return spd;
}

export function getTrainSprite(type: number, angleIdx: number, lod: 0 | 1): Sprite {
  const ty = wrap(type, TRAIN_TYPES);
  const ai = wrap(angleIdx, CAR_ANGLES);
  const key = trainSpriteKey(ty, ai, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    const angle = actorAngleOfIndex(ai);
    spd = makeActorSprite(rotatedBox(trainLocalBox(), angle), actorSpriteScale(lod), (g) => paintTrain(g, ty, angle));
    actorCache.set(key, spd);
  }
  return spd;
}

export function getBoatSprite(type: number, angleIdx: number, size: number, lod: 0 | 1): Sprite {
  const ty = wrap(type, BOAT_TYPES);
  const ai = wrap(angleIdx, CAR_ANGLES);
  const sz = wrap(size, BOAT_SIZES);
  const key = boatSpriteKey(ty, ai, sz, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    const angle = actorAngleOfIndex(ai);
    spd = makeActorSprite(rotatedBox(boatLocalBox(ty, sz), angle), actorSpriteScale(lod), (g) => paintBoat(g, ty, angle, sz));
    actorCache.set(key, spd);
  }
  return spd;
}

export function getPlaneSprite(angleIdx: number, lod: 0 | 1): Sprite {
  const ai = wrap(angleIdx, CAR_ANGLES);
  const key = planeSpriteKey(ai, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    const angle = actorAngleOfIndex(ai);
    const scaled: Box = {
      minX: PLANE_LOCAL.minX * PLANE_SCALE,
      maxX: PLANE_LOCAL.maxX * PLANE_SCALE,
      minY: PLANE_LOCAL.minY * PLANE_SCALE,
      maxY: PLANE_LOCAL.maxY * PLANE_SCALE,
    };
    spd = makeActorSprite(rotatedBox(scaled, angle), actorSpriteScale(lod), (g) => paintPlane(g, angle));
    actorCache.set(key, spd);
  }
  return spd;
}

export function getBlimpSprite(angleIdx: number, lod: 0 | 1): Sprite {
  const ai = wrap(angleIdx, CAR_ANGLES);
  const key = blimpSpriteKey(ai, lod);
  let spd = actorCache.get(key);
  if (!spd) {
    const angle = actorAngleOfIndex(ai);
    spd = makeActorSprite(rotatedBox(BLIMP_LOCAL, angle), actorSpriteScale(lod), (g) => paintBlimp(g, angle));
    actorCache.set(key, spd);
  }
  return spd;
}
