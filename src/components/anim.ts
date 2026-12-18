import { ROAD_CODES, isDriveCode, zoneOfCode, type City } from '@/game/city';
import { MAP_W, MAP_H } from '@/game/constants';
import { T } from '@/game/terrain';
import { hash2i } from '@/game/rng';
import { buildingRise, HA, HB } from './sprites';
import { roadElevationPx, tileElevationPx, type Camera } from './iso';
import { carShare, localActivity, pedShare } from '@/game/traffic';
import { blockOrigin, rotateTile, unrotateTile, viewRows, viewCols } from '@/game/view';
import { getPrefs } from '@/game/prefs';
import { BALANCE } from '@/game/balance';
import { ACTORS, EFFECTS, LOD, MOTION, PARTICLES, type Rgb } from '@/game/renderSpec';

// ---------------------------------------------------------------------------
// Animazioni sopra il render statico: fumo delle ciminiere, auto sulle strade,
// onde e battigia, luci lampeggianti delle torri, fontane, aereo e dirigibile.
// ---------------------------------------------------------------------------

export interface AnimInput {
  city: City;
  cam: Camera;
  width: number;
  height: number;
  /** rotazione della vista in passi di 90° (0..3) */
  rot?: number;
}

type P = [number, number];

const SMOKE_SOURCES: Record<string, [number, number][]> = {
  // [x in frazione di mezza larghezza piede, quota in px logici sopra l'ancora]
  coal: [[-0.52, -46], [-0.24, -50]],
  gas: [[-0.56, -38]],
  incinerator: [[0.54, -42]],
  pump: [],
};

const BEACON_COLORS: Record<string, string> = {
  tv_tower: '255, 70, 60',
  airport: '255, 70, 60',
  tower: '255, 70, 60',
  fusion: '90, 210, 255',
  resTower: '255, 70, 60',
  officeTower: '255, 70, 60',
};

const CAR_COLORS = ACTORS.paints;

function fract(v: number) {
  return v - Math.floor(v);
}

/** Curva morbida (smoothstep) per dissolvenze e variazioni senza scatti. */
function ease(v: number) {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

/** Dissolvenza ai capi di una rotta: 0 agli estremi, 1 al centro (curva morbida). */
function endFade(along: number, margin: number) {
  return ease(Math.min(along, 1 - along) / margin);
}

/** Colore RGB della specifica come stringa `rgba(...)` con il canale alpha dato. */
function rgba(c: Rgb, a: number): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a.toFixed(3)})`;
}

// cache dell'attività locale tra un frame e l'altro (si azzera a ogni giorno simulato)
const activityCache = new WeakMap<City, { sig: string; map: Map<number, number> }>();

// Tabella dei tile visibili: indice del tile del mondo (r * MAP_W + c) per ogni
// posizione ruotata (R, C). Si prepara una volta per rotazione, così i passaggi
// delle animazioni non allocano array a ogni tile.
const worldIndexTables: (Int32Array | undefined)[] = [undefined, undefined, undefined, undefined];
function worldIndexTable(rot: number, rotR: number, rotC: number): Int32Array {
  let tab = worldIndexTables[rot];
  if (!tab) {
    tab = new Int32Array(rotR * rotC);
    for (let R = 0; R < rotR; R++) {
      for (let C = 0; C < rotC; C++) {
        const [wr, wc] = unrotateTile(rot, R, C);
        tab[R * rotC + C] = wr * MAP_W + wc;
      }
    }
    worldIndexTables[rot] = tab;
  }
  return tab;
}

// Budget adattivo (punto 3 del piano di performance): ogni chiamata misura il
// proprio tempo in una media mobile; se i frame restano sopra il budget si
// sale di livello e si saltano le animazioni non essenziali, se tornano veloci
// si scende.
export const ANIM_BUDGET = {
  /** media mobile del costo di un frame oltre la quale il frame è lento (ms) */
  slowMs: 6,
  /** media mobile sotto la quale si torna al disegno completo (ms) */
  fastMs: 3.5,
  /** frame consecutivi lenti o veloci prima di cambiare livello */
  hold: 6,
  /** 0 tutto; 1 senza effetti (fumo, nuvole, cantieri, uccelli, dirigibile); 2 anche luci, semafori, fontane, onde e aerei */
  maxLevel: 2,
} as const;

const animState = { level: 0, slow: 0, fast: 0, cost: 0 };

// gradiente unitario delle ombre delle nuvole (creato una volta e riusato)
let cloudGrad: CanvasGradient | null = null;

/** Livello adattivo e media del costo di un frame di animazioni (misure e test). */
export function animBudgetInfo() {
  return { level: animState.level, costMs: animState.cost };
}

/** Riporta il budget adattivo allo stato iniziale (test e cambio città). */
export function resetAnimBudget() {
  animState.level = 0;
  animState.slow = 0;
  animState.fast = 0;
  animState.cost = 0;
}

export function drawAnimations(ctx: CanvasRenderingContext2D, input: AnimInput, time: number) {
  const animStart = typeof performance !== 'undefined' ? performance.now() : 0;
  const { city, cam, width: w, height: h } = input;
  const rot = (((input.rot ?? 0) % 4) + 4) % 4;
  const zoom = cam.zoom;
  // preferenze (pp. 35-36): soglie di zoom per auto e pedoni, animazioni non essenziali
  const prefs = getPrefs();
  const level = animState.level;
  // animazioni non essenziali: preferenza del giocatore; con i frame lenti
  // (livello 1) si spengono da sole, al livello 2 si salta anche il resto
  const fx = prefs.animations && level < 1;
  const deco = level < 2;
  const showCars = zoom >= prefs.trafficZoom;
  const showPeds = zoom >= prefs.pedZoom;
  // bus in giro: piu fermate = piu mezzi pubblici (niente bus durante lo sciopero)
  const busStops = city.countBuildings('busstop');
  const busShare = city.knobs[3] < BALANCE.transit.strikeBudget ? 0 : Math.min(0.35, busStops * 0.02 + (busStops > 0 ? 0.08 : 0));
  const ha = HA * zoom;
  const hb = HB * zoom;
  const tiles = city.terrain.tiles;
  const types = city.types;

  const rotR = viewRows(rot);
  const rotC = viewCols(rot);
  const idxAt = worldIndexTable(rot, rotR, rotC);
  const s0 = cam.cx + cam.cy;
  const d0 = cam.cx - cam.cy;
  const uMax = (w / 2 + 70 * zoom) / ha;
  const vMax = (h / 2 + 90 * zoom) / hb;
  const sMin = Math.floor(s0 - vMax);
  const sMax = Math.ceil(s0 + vMax);
  const dMin = Math.floor(d0 - uMax);
  const dMax = Math.ceil(d0 + uMax);

  // proiezione di un tile in coordinate ruotate (R,C), con la quota del tile del mondo (wr,wc)
  const projRC = (R: number, C: number, wr?: number, wc?: number): P => [
    w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha,
    h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - (wr !== undefined && wc !== undefined ? tileElevationPx(city, wr, wc, zoom) : 0),
  ];
  // ancora di un edificio n×n: angolo ruotato del blocco (lo sprite resta orientato come il tile)
  const anchor = (r: number, c: number, n: number): P => {
    const [R0, C0] = blockOrigin(rot, r, c, n);
    const [ar, ac] = unrotateTile(rot, R0, C0);
    return projRC(R0, C0, ar, ac);
  };
  // proiezione di un tile del mondo (per disastri e particelle sulla mappa)
  const worldScreen = (r: number, c: number): P => {
    const [R, C] = rotateTile(rot, r, c);
    return projRC(R, C, r, c);
  };
  const worldR = (R: number, C: number): number => {
    if (R < 0 || C < 0 || R >= rotR || C >= rotC) return -1;
    return idxAt[R * rotC + C];
  };
  const inView = (r: number, c: number) => r >= -2 && c >= -2 && r < MAP_H + 2 && c < MAP_W + 2;
  const isWaterR = (R: number, C: number) => {
    const j = worldR(R, C);
    if (j < 0) return true;
    const tt = tiles[j];
    return tt === T.WATER || tt === T.RIVER;
  };

  // ============================================================== ombre delle nuvole
  if (fx) {
    // gradiente unitario delle ombre: si crea una volta e si riusa con una
    // trasformazione, invece di creare 5 gradienti (e 15 fermate) a ogni frame
    if (!cloudGrad) {
      cloudGrad = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
      cloudGrad.addColorStop(0, 'rgba(8, 16, 30, 0.12)');
      cloudGrad.addColorStop(0.6, 'rgba(8, 16, 30, 0.06)');
      cloudGrad.addColorStop(1, 'rgba(8, 16, 30, 0)');
    }
    for (let k = 0; k < 5; k++) {
      const seed = hash2i(k * 7 + 1, k * 13 + 3, 501);
      const cxsh = ((time * (0.008 + seed * 0.006) + seed) % 1.4 - 0.2) * w;
      const cysh = (0.12 + 0.76 * hash2i(k * 11 + 5, k * 3, 503)) * h + Math.sin(time * 0.07 + k) * h * 0.04;
      const rx = (0.18 + 0.14 * hash2i(k + 3, k + 9, 505)) * w;
      const ry = rx * 0.42;
      ctx.save();
      ctx.translate(cxsh, cysh);
      ctx.scale(rx, ry);
      ctx.fillStyle = cloudGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1, 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ============================================================== acqua
  if (deco) for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      const t = tiles[i];
      if (t !== T.WATER && t !== T.RIVER) continue;
      const [sx, sy] = projRC(R, C, r, c);
      // onde morbide e lunghe solo su alcuni tile
      const phase = hash2i(c, r, 301) * 6.283;
      const wave = Math.sin(time * 0.75 + phase + (R + C) * 0.11);
      if (hash2i(c, r, 305) > 0.7 && wave > 0.1) {
        ctx.strokeStyle = `rgba(214, 240, 255, ${(0.04 + 0.08 * (wave - 0.1)).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, 1.4 * zoom);
        const ox = Math.sin(time * 0.5 + phase) * ha * 0.16 + (hash2i(c, r, 303) - 0.5) * ha * 0.5;
        const oy = (hash2i(c, r, 307) - 0.5) * hb * 0.5;
        const len = (0.42 + 0.28 * hash2i(c, r, 309)) * ha;
        ctx.beginPath();
        ctx.moveTo(sx + ox - len, sy + oy);
        ctx.quadraticCurveTo(sx + ox, sy + oy - hb * 0.28, sx + ox + len, sy + oy);
        ctx.stroke();
      }
      // battigia pulsante
      const foamA = 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(time * 1.6 + phase));
      ctx.strokeStyle = `rgba(236, 248, 255, ${foamA.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, 2.1 * zoom);
      if (!isWaterR(R - 1, C)) { ctx.beginPath(); ctx.moveTo(sx, sy - hb); ctx.lineTo(sx + ha, sy); ctx.stroke(); }
      if (!isWaterR(R, C - 1)) { ctx.beginPath(); ctx.moveTo(sx - ha, sy); ctx.lineTo(sx, sy - hb); ctx.stroke(); }
      if (!isWaterR(R + 1, C)) { ctx.beginPath(); ctx.moveTo(sx - ha, sy); ctx.lineTo(sx, sy + hb); ctx.stroke(); }
      if (!isWaterR(R, C + 1)) { ctx.beginPath(); ctx.moveTo(sx, sy + hb); ctx.lineTo(sx + ha, sy); ctx.stroke(); }
      // scintillio del sole sull'acqua
      if (hash2i(c, r, 311) > 0.72) {
        const tw = Math.sin(time * 2.6 + phase * 2.1);
        if (tw > 0.3) {
          const ox2 = Math.sin(time * 0.4 + phase) * ha * 0.3 + (hash2i(c, r, 313) - 0.5) * ha * 0.6;
          const oy2 = (hash2i(c, r, 317) - 0.5) * hb * 0.6;
          ctx.fillStyle = `rgba(236, 250, 255, ${(0.28 + 0.5 * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(sx + ox2, sy + oy2, Math.max(1, 2.2 * zoom), Math.max(0.6, 0.9 * zoom), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // ============================================================== auto
  // auto e pedoni solo dove ci sono case o edifici: l'attività del quartiere
  // (residenti + posti di lavoro entro 3 tile) decide quante persone e auto
  const actSig = `${city.generated}:${city.zoneTiles.length}:${city.buildings.size}:${city.types.length}`;
  let actEntry = activityCache.get(city);
  if (!actEntry || actEntry.sig !== actSig) {
    actEntry = { sig: actSig, map: new Map<number, number>() };
    activityCache.set(city, actEntry);
  }
  const actCache = actEntry.map;
  const activityOf = (r: number, c: number): number => {
    const key = r * MAP_W + c;
    let a = actCache.get(key);
    if (a === undefined) {
      a = localActivity(city, r, c);
      actCache.set(key, a);
    }
    return a;
  };
  // quota del piano stradale (per i ponti è l'impalcato alla quota della riva)
  const elevOf = (r: number, c: number) => roadElevationPx(city, r, c, zoom);
  // galleria: la strada o il binario passa sotto la montagna (niente auto sopra)
  const isTunnelAt = (r: number, c: number) => {
    const i = r * MAP_W + c;
    const tt = tiles[i];
    return (tt === T.ROCK || tt === T.SNOW) && isDriveCode(types[i]);
  };
  // quota dei binari (per i ponti è l'impalcato sull'acqua)
  const projRail = (R: number, C: number, wr: number, wc: number): P => [
    w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha,
    h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - roadElevationPx(city, wr, wc, zoom),
  ];
  // punto lungo la strada tra due tile ruotati: piano sul primo tile, verticale
  // sulla rampa se c'è dislivello, poi piano sul tile vicino
  const roadPoint = (
    R: number, C: number, wr: number, wc: number,
    Rn: number, Cn: number, wnr: number, wnc: number, along: number,
  ) => {
    const eA = elevOf(wr, wc);
    const eB = elevOf(wnr, wnc);
    const ax = w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha;
    const ay = h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb;
    const bx = w / 2 + ((Cn - cam.cx) - (Rn - cam.cy)) * ha;
    const by = h / 2 + ((Cn - cam.cx) + (Rn - cam.cy)) * hb;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const pts: P[] = [[ax, ay - eA], [mx, my - eA], [mx, my - eB], [bx, by - eB]];
    const segs = [
      Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]),
      Math.abs(eA - eB),
      Math.hypot(pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]),
    ];
    const total = segs[0] + segs[1] + segs[2] || 1;
    let dist = Math.max(0, Math.min(1, along)) * total;
    let k = 0;
    while (k < 2 && dist > segs[k]) { dist -= segs[k]; k++; }
    const u = segs[k] > 0 ? Math.min(1, dist / segs[k]) : 0;
    const [x0, y0] = pts[k];
    const [x1, y1] = pts[k + 1];
    return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, gx: bx - ax, gy: by - ay };
  };

  if (showCars) for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      if (!isDriveCode(types[i]) || isTunnelAt(r, c)) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const Rn = R + dir[0];
        const Cn = C + dir[1];
        if (Rn < 0 || Cn < 0 || Rn >= rotR || Cn >= rotC) continue;
        const ni = idxAt[Rn * rotC + Cn];
        const nr = Math.floor(ni / MAP_W);
        const nc = ni - nr * MAP_W;
        if (!isDriveCode(types[ni]) || isTunnelAt(nr, nc)) continue;
        const act = (activityOf(r, c) + activityOf(nr, nc)) / 2;
        const share = carShare(city, act);
        if (share <= 0) continue;
        const roll = hash2i(c, r, 211 + dir[0] * 7 + dir[1] * 13);
        if (roll > share) continue;
        const count = roll < share * 0.24 && zoom >= LOD.extraPedZoom ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const seed = hash2i(c + k * 31, r + k * 17, 223 + dir[0] * 5 + dir[1] * 9);
          const speed = 0.16 + seed * 0.12;
          const t0 = fract(time * speed + hash2i(c, r, 227 + k));
          const forward = hash2i(c, r, 229 + k) < 0.5;
          const along = forward ? t0 : 1 - t0;
          const pt = roadPoint(R, C, r, c, Rn, Cn, nr, nc, along);
          // corsia di destra rispetto al senso di marcia (in coordinate ruotate)
          const lane = ha * 0.15 * (forward ? 1 : -1);
          const latY = (dir[0] === 0 ? hb : -hb) * 0.15 * (forward ? 1 : -1);
          const x = pt.x - lane;
          const y = pt.y + latY;
          const angle = Math.atan2(pt.gy, pt.gx) + (forward ? 0 : Math.PI);
          const kr = hash2i(c + k * 13, r + 3, 239);
          const isBus = busShare > 0 && hash2i(c + k * 19, r + 7, 241) < busShare;
          const kind = isBus ? 2 : kr > 0.93 ? 2 : kr > 0.82 ? 1 : 0;
          // comparsa e uscita morbide ai capi della rotta
          const fade = endFade(along, MOTION.carFade);
          if (fade <= MOTION.fadeCutoff) continue;
          ctx.globalAlpha = fade;
          drawCar(ctx, x, y, angle, zoom, Math.floor(hash2i(c + k, r, 233) * CAR_COLORS.length), kind);
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  // ============================================================== semafori agli incroci
  if (deco && zoom >= LOD.trafficLightsZoom) {
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
        const i = idxAt[R * rotC + C];
        const r = Math.floor(i / MAP_W);
        const c = i - r * MAP_W;
        if (!isDriveCode(types[i]) || isTunnelAt(r, c)) continue;
        if (hash2i(c, r, 331) < 0.45) continue;
        let deg = 0;
        for (const [dR, dC] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as P[]) {
          const Rn = R + dR;
          const Cn = C + dC;
          if (Rn < 0 || Cn < 0 || Rn >= rotR || Cn >= rotC) continue;
          const ni = idxAt[Rn * rotC + Cn];
          const nr = Math.floor(ni / MAP_W);
          const nc = ni - nr * MAP_W;
          if (isDriveCode(types[ni]) && !isTunnelAt(nr, nc)) deg++;
        }
        if (deg < 3) continue;
        const [x, y] = projRC(R, C, r, c);
        const k = Math.max(0.6, Math.min(1.4, zoom));
        const phase = (time * 0.55 + hash2i(c, r, 337)) % 1;
        const state = phase < 0.46 ? 0 : phase < 0.54 ? 1 : 2;
        const col: Rgb = state === 0 ? ACTORS.trafficGreen : state === 1 ? ACTORS.trafficAmber : ACTORS.trafficRed;
        ctx.strokeStyle = rgba(ACTORS.trafficPole, 0.9);
        ctx.lineWidth = Math.max(1, 1.4 * k);
        ctx.beginPath(); ctx.moveTo(x + ha * 0.42, y - hb * 0.05); ctx.lineTo(x + ha * 0.42, y - 10 * k); ctx.stroke();
        ctx.fillStyle = rgba(ACTORS.trafficBox, 0.92);
        ctx.fillRect(x + ha * 0.42 - 2.2 * k, y - 14 * k, 4.4 * k, 7.2 * k);
        ctx.fillStyle = rgba(col, ACTORS.trafficGlow);
        ctx.beginPath(); ctx.arc(x + ha * 0.42, y - 11.2 * k, 4.2 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(col, ACTORS.trafficLit);
        ctx.beginPath(); ctx.arc(x + ha * 0.42, y - 11.2 * k, 1.8 * k, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ============================================================== pedoni sui marciapiedi
  for (let s = sMin; s <= sMax && showPeds; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      if (!isDriveCode(types[i]) || isTunnelAt(r, c)) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const Rn = R + dir[0];
        const Cn = C + dir[1];
        if (Rn < 0 || Cn < 0 || Rn >= rotR || Cn >= rotC) continue;
        const ni = idxAt[Rn * rotC + Cn];
        const nr = Math.floor(ni / MAP_W);
        const nc = ni - nr * MAP_W;
        if (!isDriveCode(types[ni]) || isTunnelAt(nr, nc)) continue;
        const act = (activityOf(r, c) + activityOf(nr, nc)) / 2;
        const share = pedShare(city, act);
        if (share <= 0) continue;
        const roll = hash2i(c, r, 271 + dir[0] * 3 + dir[1] * 5);
        if (roll > share) continue;
        const seed = hash2i(c + 11, r + 7, 273 + dir[0] * 3 + dir[1] * 5);
        const t0 = fract(time * (0.05 + seed * 0.04) + hash2i(c, r, 277 + dir[0]));
        const along = seed < 0.5 ? t0 : 1 - t0;
        const side = seed < 0.5 ? -1 : 1;
        const pt = roadPoint(R, C, r, c, Rn, Cn, nr, nc, along);
        const off = side * 0.4;
        const x = pt.x - ha * off;
        const y = pt.y + (dir[0] === 0 ? hb : -hb) * off;
        // comparsa e uscita morbide ai capi del tratto di marciapiede
        const fade = endFade(along, MOTION.pedFade);
        if (fade <= MOTION.fadeCutoff) continue;
        ctx.globalAlpha = fade;
        drawPed(ctx, x, y, zoom, seed, time);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ============================================================== treni
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      if (tiles[i] !== T.RAIL) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const Rn = R + dir[0];
        const Cn = C + dir[1];
        if (Rn < 0 || Cn < 0 || Rn >= rotR || Cn >= rotC) continue;
        const ni = idxAt[Rn * rotC + Cn];
        const nr = Math.floor(ni / MAP_W);
        const nc = ni - nr * MAP_W;
        if (tiles[ni] !== T.RAIL) continue;
        const roll = hash2i(c, r, 281 + dir[0] * 5 + dir[1] * 11);
        if (roll > 0.32) continue;
        const [ax, ay] = projRC(R, C, r, c);
        const [bx, by] = projRC(Rn, Cn, nr, nc);
        const dx = bx - ax;
        const dy = by - ay;
        const angle = Math.atan2(dy, dx);
        const seed = hash2i(c + 5, r + 9, 283 + dir[0] * 5 + dir[1] * 11);
        const t0 = fract(time * (0.045 + seed * 0.025) + hash2i(c, r, 287 + dir[0]));
        const forward = seed < 0.5;
        for (let k = 0; k < 3; k++) {
          const along = forward ? t0 - k * 0.05 : 1 - t0 + k * 0.05;
          if (along < -0.05 || along > 1.05) continue;
          const fade = endFade(Math.min(1, Math.max(0, along)), MOTION.trainFade);
          if (fade <= MOTION.fadeCutoff) continue;
          ctx.globalAlpha = fade;
          drawTrainCar(ctx, ax + dx * along, ay + dy * along, angle, zoom, k === 0 ? 0 : 1);
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  // ============================================================== treni sui binari della città
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      if (types[i] !== ROAD_CODES.railtrack) continue;
      // gallerie ferroviarie: sotto la montagna non si vedono i treni
      if (tiles[i] === T.ROCK || tiles[i] === T.SNOW) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const Rn = R + dir[0];
        const Cn = C + dir[1];
        if (Rn < 0 || Cn < 0 || Rn >= rotR || Cn >= rotC) continue;
        const ni = idxAt[Rn * rotC + Cn];
        const nr = Math.floor(ni / MAP_W);
        const nc = ni - nr * MAP_W;
        if (types[ni] !== ROAD_CODES.railtrack) continue;
        if (tiles[ni] === T.ROCK || tiles[ni] === T.SNOW) continue;
        const roll = hash2i(c, r, 321 + dir[0] * 5 + dir[1] * 11);
        if (roll > 0.2) continue;
        const [ax, ay] = projRail(R, C, r, c);
        const [bx, by] = projRail(Rn, Cn, nr, nc);
        const dx = bx - ax;
        const dy = by - ay;
        const angle = Math.atan2(dy, dx);
        const seed = hash2i(c + 5, r + 9, 323 + dir[0] * 5 + dir[1] * 11);
        const t0 = fract(time * (0.06 + seed * 0.03) + hash2i(c, r, 327 + dir[0]));
        const forward = seed < 0.5;
        for (let k = 0; k < 3; k++) {
          const along = forward ? t0 - k * 0.06 : 1 - t0 + k * 0.06;
          if (along < -0.05 || along > 1.05) continue;
          const fade = endFade(Math.min(1, Math.max(0, along)), MOTION.trainFade);
          if (fade <= MOTION.fadeCutoff) continue;
          ctx.globalAlpha = fade;
          drawTrainCar(ctx, ax + dx * along, ay + dy * along, angle, zoom, k === 0 ? 0 : 1);
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  // ============================================================== navi
  const ports: P[] = [];
  for (const b of city.buildings.values()) {
    if (b.key === 'seaport') ports.push([Math.floor(b.o / MAP_W), b.o % MAP_W]);
  }
  const nearPort = (r: number, c: number) => {
    for (const [pr, pc] of ports) if (Math.abs(pr - r) <= 24 && Math.abs(pc - c) <= 24) return true;
    return false;
  };
  const nearCoast = (r: number, c: number, dist: number) => {
    for (let dy = -dist; dy <= dist; dy++) for (let dx = -dist; dx <= dist; dx++) {
      if (!dx && !dy) continue;
      const rr = r + dy, cc = c + dx;
      if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
      const tt = tiles[rr * MAP_W + cc];
      if (tt !== T.WATER && tt !== T.RIVER) return true;
    }
    return false;
  };
  const ROUTE = 5;
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      const t = tiles[i];
      if (t !== T.WATER && t !== T.RIVER) continue;
      if (zoom < LOD.boatsZoom) continue;
      const port = nearPort(r, c);
      const coast = !port && t === T.WATER && nearCoast(r, c, 3);
      if (!port && !coast) continue; // niente barche in mezzo al mare aperto
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        // rotta dritta di ROUTE tile tutta sull'acqua
        let ok = true;
        for (let k = 1; k <= ROUTE && ok; k++) {
          const j = worldR(R + dir[0] * k, C + dir[1] * k);
          if (j < 0) ok = false;
          else if (tiles[j] !== T.WATER && tiles[j] !== T.RIVER) ok = false;
        }
        if (!ok) continue;
        const roll = hash2i(c, r, 291 + dir[0] * 5 + dir[1] * 11);
        if (port) { if (roll > 0.3) continue; }
        else if (roll > 0.022) continue;
        const seed = hash2i(c + 3, r + 7, 293 + dir[0] * 5 + dir[1] * 11);
        const speed = 0.018 + seed * 0.014;
        const ph = fract(time * speed + hash2i(c, r, 297 + dir[0]));
        const [ax, ay] = projRC(R, C);
        const [bx, by] = projRC(R + dir[0] * ROUTE, C + dir[1] * ROUTE);
        const x = ax + (bx - ax) * ph;
        const y = ay + (by - ay) * ph;
        const fade = endFade(ph, MOTION.boatFade);
        if (fade <= 0.02) continue;
        ctx.globalAlpha = Math.min(1, fade);
        drawBoat(ctx, x, y, Math.atan2(by - ay, bx - ax), zoom, seed, port && seed > 0.35);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ============================================================== fumo delle zone industriali
  if (fx) for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      if (zoneOfCode(types[i]) !== 'i') continue;
      const lvl = city.levelOf(i);
      if (lvl < 2) continue;
      const [sx, sy] = projRC(R, C, r, c);
      smokeStack(ctx, sx + 0.43 * ha, sy - 52 * zoom, zoom, time, hash2i(c, r, 261));
      if (lvl >= 3) {
        smokeStack(ctx, sx - 0.62 * ha, sy - 36 * zoom, zoom, time, hash2i(c, r, 263));
        smokeStack(ctx, sx - 0.36 * ha, sy - 31 * zoom, zoom, time, hash2i(c, r, 265));
      }
    }
  }

  // ============================================================== fumo
  if (fx) for (const b of city.buildings.values()) {
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const n = b.bt.size;
    const [sx, sy] = anchor(r, c, n);
    const cyBase = sy + (n - 1) * hb;
    const fxList = SMOKE_SOURCES[b.key];
    if (b.key === 'fusion_plant') {
      for (const fx of [-0.42, 0.42]) smokeStack(ctx, sx + fx * n * HA * zoom, cyBase - 34 * zoom, zoom, time, hash2i(c, r, 241) + fx);
    }
    if (!fxList) continue;
    for (const [fx, top] of fxList) {
      smokeStack(ctx, sx + fx * n * HA * zoom, cyBase + top * zoom, zoom, time, hash2i(c, r, 241) + fx);
    }
  }

  // ============================================================== cantieri in corso
  if (fx && zoom >= LOD.constructionZoom) for (const b of city.buildings.values()) {
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const builtAt = city.ages.get(b.o);
    const n = b.bt.size;
    const totalDays = 8 + n * 4;
    if (builtAt === undefined) continue;
    const age = city.generated - builtAt;
    if (age >= totalDays + PARTICLES.doneDays) continue;
    const [sx, sy] = anchor(r, c, n);
    const cyBase = sy + (n - 1) * hb;
    const bw = n * ha * 0.66;
    const bh = n * hb * 0.66;
    if (age < totalDays) {
      const prog = Math.max(0.05, Math.min(1, age / totalDays));
      const cb = b.customId !== undefined ? city.customBuildings[b.customId] : undefined;
      const maxH = cb ? cb.height : buildingRise(b.key, n);
      constructionFx(ctx, sx, cyBase, bw, bh, maxH * prog, maxH, zoom, time, hash2i(c, r, 401));
    } else {
      // polvere di fine cantiere che si dirada in pochi giorni
      doneFx(ctx, sx, cyBase, bw, zoom, time, hash2i(c, r, 405), (age - totalDays) / PARTICLES.doneDays);
    }
  }
  // cantieri delle zone (lotti in crescita)
  if (fx && zoom >= LOD.constructionZoom) for (const [o, stamp] of city.zoneStamps) {
    const r = Math.floor(o / MAP_W);
    const c = o % MAP_W;
    if (!inView(r, c)) continue;
    const lvl = city.levelOf(o);
    const totalDays = 4 + lvl * 2;
    const age = city.generated - stamp;
    if (age >= totalDays + PARTICLES.doneDays) continue;
    const [sx, sy] = anchor(r, c, 1);
    if (age < totalDays) {
      const prog = Math.max(0.05, Math.min(1, age / totalDays));
      const maxH = lvl >= 4 ? 60 : lvl === 3 ? 44 : lvl === 2 ? 28 : 18;
      constructionFx(ctx, sx, sy, ha * 0.55, hb * 0.55, maxH * prog, maxH, zoom, time, hash2i(c, r, 409));
    } else {
      doneFx(ctx, sx, sy, ha * 0.55, zoom, time, hash2i(c, r, 413), (age - totalDays) / PARTICLES.doneDays);
    }
  }

  // ============================================================== particelle dei disastri
  const adFx = city.activeDisaster;
  if (adFx && prefs.animations && deco) {
    const [px, py] = worldScreen(adFx.r, adFx.c);
    if (px > -160 * zoom && px < w + 160 * zoom && py > -220 * zoom && py < h + 140 * zoom) {
      if (adFx.kind === 'disaster_tornado') drawTornadoFx(ctx, px, py, zoom, time);
      else if (adFx.kind === 'disaster_meltdown') drawMeltdownFx(ctx, px, py, zoom, time);
      else if (adFx.kind === 'disaster_riot') drawRiotFx(ctx, px, py, zoom, time);
      else if (adFx.kind === 'disaster_fire') drawBlazeFx(ctx, px, py, zoom, time);
    }
  }

  // ============================================================== fontane e getti
  if (deco) for (const b of city.buildings.values()) {
    if (b.key !== 'park' && b.key !== 'plaza') continue;
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const n = b.bt.size;
    const [sx, sy] = anchor(r, c, n);
    const cyBase = sy + (n - 1) * hb;
    const ox = b.key === 'plaza' ? 0 : ha * 0.24;
    const oy = b.key === 'plaza' ? 2 * zoom : -hb * 0.16;
    for (let k = 0; k < 6; k++) {
      const ph = fract(time * 0.8 + k / 6 + hash2i(c, r, 251));
      const dx = Math.sin(time * 2.2 + k * 1.7) * 5 * zoom * (0.4 + ph);
      const dy = -oy - (6 + ph * 12) * zoom;
      ctx.fillStyle = `rgba(226, 246, 255, ${((1 - ph) * 0.6).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx + ox + dx, cyBase + oy + dy, Math.max(0.9, (1.4 + ph * 0.8) * zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ============================================================== luci lampeggianti
  if (deco) for (const b of city.buildings.values()) {
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const key = b.key;
    let pos: P | null = null;
    if (key === 'tv_tower') pos = [0, -130];
    else if (key === 'airport') pos = [b.bt.size * HA * 0.42, -64];
    else if (key === 'tower') pos = [0, -50];
    else if (key === 'fusion') pos = [0, -50];
    if (!pos) continue;
    const n = b.bt.size;
    const [sx, sy] = anchor(r, c, n);
    const cyBase = sy + (n - 1) * hb;
    const on = Math.sin(time * 2.4 + r * 0.7 + c * 0.3) > 0.35;
    if (!on) continue;
    const col = BEACON_COLORS[key] ?? '255, 70, 60';
    const bx = sx + pos[0] * zoom;
    const by = cyBase + pos[1] * zoom;
    ctx.fillStyle = `rgba(${col}, 0.28)`;
    ctx.beginPath();
    ctx.arc(bx, by, 7 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${col}, 0.95)`;
    ctx.beginPath();
    ctx.arc(bx, by, 2.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  // riflessi che corrono sulle vetrate dei grattacieli
  if (deco) for (const b of city.buildings.values()) {
    const key = b.key;
    if (key !== 'tv_tower' && key !== 'hospital' && key !== 'university') continue;
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const n = b.bt.size;
    const [sx, sy] = anchor(r, c, n);
    const cyBase = sy + (n - 1) * hb;
    const rise = buildingRise(key, n);
    const ph = fract(time * 0.12 + hash2i(c, r, 341));
    if (ph > 0.22) continue;
    const gy = cyBase - rise * (0.25 + 0.6 * (ph / 0.22));
    ctx.fillStyle = 'rgba(226, 244, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, gy, n * ha * 0.22, Math.max(1.2, 2 * zoom), -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // luci sulle torri residenziali/commerciali alte
  if (deco) for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      const i = idxAt[R * rotC + C];
      const r = Math.floor(i / MAP_W);
      const c = i - r * MAP_W;
      const zone = zoneOfCode(types[i]);
      if (zone !== 'r' && zone !== 'c') continue;
      const lvl = city.levelOf(i);
      if (zone === 'r' ? lvl < 4 : lvl < 3) continue;
      const on = Math.sin(time * 2.4 + r * 0.7 + c * 0.4) > 0.35;
      if (!on) continue;
      const [sx, sy] = projRC(R, C, r, c);
      const by = sy + (zone === 'r' ? -86 : -93) * zoom;
      ctx.fillStyle = 'rgba(255, 70, 60, 0.28)';
      ctx.beginPath(); ctx.arc(sx, by, 7 * zoom, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 96, 80, 0.95)';
      ctx.beginPath(); ctx.arc(sx, by, 2.2 * zoom, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ============================================================== aerei
  if (deco) for (const b of city.buildings.values()) {
    if (b.key !== 'airport') continue;
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const n = b.bt.size;
    const [sx, sy] = anchor(r, c, n);
    const cx = sx;
    const cy = sy + (n - 1) * hb - 34 * zoom;
    const ang = time * 0.55;
    const rad = ha * 1.25;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad * 0.5;
    drawPlane(ctx, px, py, ang + Math.PI / 2, zoom, 1.3);
  }

  // ============================================================== dirigibile
  if (fx) {
    const blimpX = w * (0.12 + 0.76 * fract(time * 0.011 + 0.3));
    const blimpY = h * 0.13 + Math.sin(time * 0.35) * 4;
    drawBlimp(ctx, blimpX, blimpY, zoom * 0.9, time);
  }

  // ============================================================== uccelli
  if (fx) for (let k = 0; k < 6; k++) {
    const seed = hash2i(k * 3 + 7, k * 5 + 1, 511);
    const bx = ((time * (0.018 + seed * 0.01) + seed * 3.7) % 1.3 - 0.15) * w;
    const by = (0.1 + 0.35 * hash2i(k + 2, k + 4, 513)) * h + Math.sin(time * 1.4 + k * 2.1) * 9 * zoom;
    const flap = Math.sin(time * 8 + k * 1.7 + seed * 10);
    const s2 = (1.8 + seed * 1.4) * Math.max(0.6, Math.min(1.3, zoom));
    ctx.strokeStyle = 'rgba(18, 26, 40, 0.72)';
    ctx.lineWidth = Math.max(1, 1.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(bx - s2, by - s2 * 0.45 * flap);
    ctx.quadraticCurveTo(bx - s2 * 0.4, by - s2 * 0.2, bx, by);
    ctx.quadraticCurveTo(bx + s2 * 0.4, by - s2 * 0.2, bx + s2, by - s2 * 0.45 * flap);
    ctx.stroke();
  }

  // Budget adattivo: media mobile del costo del frame e cambio di livello.
  // Lento per più frame di fila → si sale (meno animazioni); veloce per più
  // frame di fila → si scende (di nuovo tutto).
  if (animStart > 0) {
    const dt = performance.now() - animStart;
    animState.cost = animState.cost === 0 ? dt : animState.cost * 0.8 + dt * 0.2;
    if (animState.cost > ANIM_BUDGET.slowMs) {
      animState.fast = 0;
      animState.slow++;
      if (animState.slow >= ANIM_BUDGET.hold && animState.level < ANIM_BUDGET.maxLevel) {
        animState.level++;
        animState.slow = 0;
      }
    } else if (animState.cost < ANIM_BUDGET.fastMs) {
      animState.slow = 0;
      animState.fast++;
      if (animState.fast >= ANIM_BUDGET.hold && animState.level > 0) {
        animState.level--;
        animState.fast = 0;
      }
    } else {
      animState.slow = 0;
      animState.fast = 0;
    }
  }
}

/** Polvere, scintille di saldatura e luce di ingombro di un cantiere in corso. */
function constructionFx(
  ctx: CanvasRenderingContext2D, cx: number, cy: number, bw: number, bh: number,
  hBuilt: number, maxH: number, zoom: number, time: number, seed: number,
) {
  // polvere sollevata dal cantiere
  for (let k = 0; k < EFFECTS.dustPuffs; k++) {
    const ph = fract(time * 0.22 + seed * 0.61 + k / EFFECTS.dustPuffs);
    const a = (1 - ph) * EFFECTS.dustAlpha;
    if (a < 0.012) continue;
    const dx = Math.sin(time * 0.8 + k * 1.9 + seed * 6) * bw * 0.55 + (k - 2) * bw * 0.28;
    const dy = -ph * (EFFECTS.dustLift + EFFECTS.dustRise * hash2i(k + 1, Math.floor(seed * 997), 403)) * zoom;
    ctx.fillStyle = rgba(EFFECTS.dust, a);
    ctx.beginPath();
    ctx.ellipse(cx + dx, cy + dy, (2.4 + ph * 3.2) * zoom, (1.6 + ph * 1.8) * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // scintille di saldatura sulla struttura in crescita
  const topY = cy - hBuilt;
  const blink = Math.sin(time * 9 + seed * 12);
  if (blink > 0.55) {
    const sx = cx + Math.sin(seed * 31 + time * 2.1) * bw * 0.5;
    const sy = topY + Math.cos(seed * 17 + time * 1.3) * bh * 0.3;
    ctx.fillStyle = rgba(EFFECTS.sparkCore, 0.55 + 0.4 * blink);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.1, 1.7 * zoom), 0, Math.PI * 2);
    ctx.fill();
    if (blink > 0.85) {
      for (let j = 0; j < 3; j++) {
        const ang = seed * 20 + j * 2.1 + time * 5;
        ctx.strokeStyle = EFFECTS.spark;
        ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * 4.5 * zoom, sy + Math.sin(ang) * 2.6 * zoom);
        ctx.stroke();
      }
    }
  }
  // luce di ingombro lampeggiante in cima alla gru
  const k = Math.max(0.55, Math.min(1.5, zoom));
  const fullH = maxH + 10 * k;
  const craneTop = cy - Math.max(fullH * 0.92, maxH * 0.9) - 14 * k;
  const lx = cx + bw * 1.55;
  const on = Math.sin(time * 3.4 + seed * 8) > 0.3;
  if (on) {
    ctx.fillStyle = EFFECTS.beaconHalo;
    ctx.beginPath();
    ctx.arc(lx, craneTop - 4 * k, Math.max(3, 6 * k), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EFFECTS.beacon;
    ctx.beginPath();
    ctx.arc(lx, craneTop - 4 * k, Math.max(1.2, 2 * k), 0, Math.PI * 2);
    ctx.fill();
  }
  // nuvoletta di vapore della gru
  for (let j = 0; j < 2; j++) {
    const ph = fract(time * 0.3 + seed * 0.7 + j / 2);
    const a = (1 - ph) * EFFECTS.steamAlpha;
    if (a < 0.015) continue;
    ctx.fillStyle = rgba(EFFECTS.steam, a);
    ctx.beginPath();
    ctx.arc(lx + ph * 8 * zoom, craneTop - 8 * k - ph * 12 * zoom, (1.6 + ph * 2.4) * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Polvere leggera che si alza e si dirada quando il cantiere è finito. */
function doneFx(
  ctx: CanvasRenderingContext2D, cx: number, cy: number, bw: number,
  zoom: number, time: number, seed: number, progress: number,
) {
  const p = Math.max(0, Math.min(1, progress));
  for (let k = 0; k < PARTICLES.donePuffs; k++) {
    const ph = fract(time * 0.5 + seed * 0.4 + k / PARTICLES.donePuffs);
    const a = (1 - p) * (1 - ph) * PARTICLES.doneAlpha;
    if (a < 0.012) continue;
    const dx = (k - (PARTICLES.donePuffs - 1) / 2) * bw * 0.36 + Math.sin(time * 1.1 + k * 1.7 + seed * 5) * bw * 0.2;
    const dy = -(4 + ph * 14 + p * 10) * zoom;
    ctx.fillStyle = rgba(PARTICLES.doneDust, a);
    ctx.beginPath();
    ctx.ellipse(cx + dx, cy + dy, (2.2 + ph * 3) * zoom, (1.5 + ph * 1.6) * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Tornado: imbuto a spirale con detriti che girano attorno. */
function drawTornadoFx(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, time: number) {
  const k = Math.max(0.6, Math.min(1.5, zoom));
  for (let j = 0; j < 6; j++) {
    const w = (4 + j * 2.6) * k;
    const wob = Math.sin(time * 2.2 + j * 0.8) * 2.2 * k;
    const h = (14 + j * 9) * k;
    const a = 0.34 - j * 0.035;
    ctx.fillStyle = rgba(PARTICLES.funnelDark, a);
    ctx.beginPath();
    ctx.ellipse(x + wob + w * 0.26, y - h, w, w * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(PARTICLES.funnelLight, a);
    ctx.beginPath();
    ctx.ellipse(x + wob - w * 0.2, y - h, w * 0.74, w * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let j = 0; j < PARTICLES.tornadoDebris; j++) {
    const ph = fract(time * 0.85 + j * 0.37);
    const ang = time * 4.2 + j * 1.7;
    const rad = (8 + j * 1.4 + ph * 6) * k;
    const dx = Math.cos(ang) * rad;
    const dy = Math.sin(ang) * rad * 0.4 - (10 + ph * 42) * k;
    ctx.fillStyle = rgba(PARTICLES.debris, 0.72 * (1 - ph * 0.5));
    ctx.fillRect(x + dx - 1.2 * k, y + dy - 1.2 * k, 2.4 * k, 2.4 * k);
  }
}

/** Meltdown: alone caldo, nucleo chiaro, vapore che sale e scintille. */
function drawMeltdownFx(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, time: number) {
  const k = Math.max(0.6, Math.min(1.5, zoom));
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.1);
  ctx.fillStyle = PARTICLES.meltGlow;
  ctx.beginPath();
  ctx.ellipse(x, y - 8 * k, (34 + pulse * 6) * k, (17 + pulse * 3) * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PARTICLES.meltCore;
  ctx.beginPath();
  ctx.arc(x, y - 10 * k, (5 + pulse * 2) * k, 0, Math.PI * 2);
  ctx.fill();
  for (let j = 0; j < PARTICLES.meltSparks; j++) {
    const ph = fract(time * 0.7 + j * 0.23);
    const ang = j * 2.1 + time * 1.4;
    const rad = (6 + (j % 4) * 5) * k;
    const px = x + Math.cos(ang) * rad;
    const py = y - (6 + ph * 40) * k;
    ctx.fillStyle = rgba(PARTICLES.meltSteam, (1 - ph) * 0.24);
    ctx.beginPath();
    ctx.arc(px, py, (2.4 + ph * 4) * k, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let j = 0; j < 4; j++) {
    const ph = fract(time * 1.1 + j * 0.27);
    const px = x + Math.sin(j * 2.6 + time) * 9 * k;
    const py = y - 6 * k - ph * 30 * k;
    ctx.fillStyle = rgba(PARTICLES.blazeEmber, (1 - ph) * 0.85);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.9, 1.3 * k), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Rivolta: folla che si muove con cartelli e torce. */
function drawRiotFx(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, time: number) {
  const k = Math.max(0.6, Math.min(1.5, zoom));
  for (let j = 0; j < PARTICLES.riotParticles; j++) {
    const a = j * 0.7 + Math.sin(time * 1.2 + j) * 0.3;
    const rad = (6 + (j % 4) * 5) * k;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad * 0.5;
    const bob = Math.abs(Math.sin(time * 5 + j)) * 2 * k;
    ctx.fillStyle = rgba(PARTICLES.riotCrowd, 0.92);
    ctx.fillRect(px - 1.2 * k, py - 5 * k - bob, 2.4 * k, 4 * k);
    ctx.beginPath();
    ctx.arc(px, py - 6.2 * k - bob, 1.2 * k, 0, Math.PI * 2);
    ctx.fill();
    if (j % 3 === 0) {
      ctx.fillStyle = rgba(PARTICLES.riotSign, 0.92);
      ctx.fillRect(px - 2.6 * k, py - 11 * k - bob, 5.2 * k, 3.4 * k);
    }
    if (j % 4 === 1) {
      ctx.fillStyle = PARTICLES.riotFire;
      ctx.beginPath();
      ctx.arc(px + 2.4 * k, py - 7 * k - bob, 1.5 * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Incendio: fumo del disastro e braci che salgono in cerchio. */
function drawBlazeFx(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, time: number) {
  const k = Math.max(0.6, Math.min(1.5, zoom));
  for (let j = 0; j < PARTICLES.blazeParticles; j++) {
    const ph = fract(time * 0.5 + j * 0.29);
    const ang = j * 2.3;
    const rad = (4 + (j % 5) * 6) * k;
    const px = x + Math.cos(ang) * rad + Math.sin(time * 1.6 + j) * 2 * k;
    const py = y + Math.sin(ang) * rad * 0.5 - ph * 28 * k;
    const a = (1 - ph) * 0.55;
    if (a < 0.02) continue;
    if (j % 3 === 0) {
      ctx.fillStyle = rgba(PARTICLES.blazeEmber, a * 0.9);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1, 1.6 * k * (1 - ph * 0.5)), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(PARTICLES.blazeSmoke, a * 0.6);
      ctx.beginPath();
      ctx.arc(px, py - 6 * k, (2 + ph * 4) * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPed(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, seed: number, time: number) {
  const k = Math.max(0.55, Math.min(1.4, zoom));
  const step = Math.sin(time * 7 + seed * 31);
  const bob = Math.abs(step) * 0.9 * k;
  // ombra
  ctx.fillStyle = ACTORS.pedShadow;
  ctx.beginPath();
  ctx.ellipse(x + 1.2 * k, y + 0.9 * k, 2.1 * k, 0.85 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  // gambe
  ctx.strokeStyle = seed > 0.5 ? ACTORS.legsDark : ACTORS.legsLight;
  ctx.lineWidth = Math.max(0.8, 1.1 * k);
  ctx.beginPath();
  ctx.moveTo(x - 0.5 * k, y - 2.4 * k - bob);
  ctx.lineTo(x - 0.5 * k - step * 1.2 * k, y - 0.15 * k);
  ctx.moveTo(x + 0.5 * k, y - 2.4 * k - bob);
  ctx.lineTo(x + 0.5 * k + step * 1.2 * k, y - 0.15 * k);
  ctx.stroke();
  // busto / cappotto
  const coat = ACTORS.coats[Math.floor(seed * ACTORS.coats.length) % ACTORS.coats.length];
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.roundRect(x - 1.15 * k, y - 5.5 * k - bob, 2.3 * k, 3.5 * k, 0.8 * k);
  ctx.fill();
  // braccia
  ctx.strokeStyle = coat;
  ctx.lineWidth = Math.max(0.7, 0.9 * k);
  ctx.beginPath();
  ctx.moveTo(x - 1.1 * k, y - 4.6 * k - bob);
  ctx.lineTo(x - 1.6 * k - step * 0.8 * k, y - 3 * k - bob);
  ctx.moveTo(x + 1.1 * k, y - 4.6 * k - bob);
  ctx.lineTo(x + 1.6 * k + step * 0.8 * k, y - 3 * k - bob);
  ctx.stroke();
  // testa e capelli
  ctx.fillStyle = ACTORS.skins[Math.floor(seed * 17 * ACTORS.skins.length) % ACTORS.skins.length];
  ctx.beginPath();
  ctx.arc(x, y - 6.6 * k - bob, 1.25 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ACTORS.hairs[Math.floor(seed * 29 * ACTORS.hairs.length) % ACTORS.hairs.length];
  ctx.beginPath();
  ctx.arc(x, y - 7.15 * k - bob, 1.05 * k, Math.PI, Math.PI * 2);
  ctx.fill();
  if (seed > ACTORS.capChance) {
    // berretto a visiera
    ctx.fillStyle = ACTORS.cap;
    ctx.beginPath();
    ctx.roundRect(x - 1.4 * k, y - 8.2 * k - bob, 2.8 * k, 0.9 * k, 0.5 * k);
    ctx.fill();
    ctx.fillRect(x + 0.9 * k, y - 7.7 * k - bob, 1.1 * k, 0.5 * k);
  }
  if (seed > ACTORS.bagChance) {
    // borsa o zaino
    ctx.fillStyle = ACTORS.bag;
    ctx.fillRect(x + 1.3 * k, y - 3.7 * k - bob, 1.2 * k, 1.6 * k);
  }
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, colorIdx: number, kind = 0) {
  const k = Math.max(0.55, Math.min(1.5, zoom));
  const len = Math.max(2.4, (kind === 2 ? 11 : kind === 1 ? 8.4 : 6.2) * zoom);
  const wid = Math.max(1.5, (kind === 2 ? 4.2 : kind === 1 ? 3.5 : 3.1) * zoom);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = ACTORS.shadow;
  ctx.beginPath();
  ctx.ellipse(-1 * zoom, 1.4 * zoom, len * 0.62, wid * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 2) {
    // camion: cassone chiaro dietro e cabina colorata davanti
    ctx.fillStyle = ACTORS.cargo;
    ctx.beginPath();
    ctx.roundRect(-len * 0.48, -wid * 0.52, len * 0.62, wid * 1.04, Math.max(0.5, 0.7 * zoom));
    ctx.fill();
    ctx.strokeStyle = ACTORS.cargoRib;
    ctx.lineWidth = Math.max(0.5, 0.6 * k);
    for (let i = 0; i < 3; i++) {
      const px = -len * 0.42 + i * len * 0.17;
      ctx.beginPath(); ctx.moveTo(px, -wid * 0.5); ctx.lineTo(px, wid * 0.5); ctx.stroke();
    }
    ctx.fillStyle = CAR_COLORS[colorIdx % CAR_COLORS.length];
    ctx.beginPath();
    ctx.roundRect(len * 0.16, -wid * 0.5, len * 0.32, wid, Math.max(0.6, 1 * zoom));
    ctx.fill();
    ctx.fillStyle = ACTORS.glassTruck;
    ctx.beginPath();
    ctx.roundRect(len * 0.27, -wid * 0.36, len * 0.15, wid * 0.72, Math.max(0.4, 0.5 * zoom));
    ctx.fill();
  } else {
    // auto o furgone: carrozzeria, parabrezza e lunotto
    ctx.fillStyle = CAR_COLORS[colorIdx % CAR_COLORS.length];
    ctx.beginPath();
    ctx.roundRect(-len / 2, -wid / 2, len, wid, Math.max(1, 1.4 * zoom));
    ctx.fill();
    ctx.fillStyle = kind === 1 ? ACTORS.glassVan : ACTORS.glass;
    ctx.beginPath();
    ctx.roundRect(-len * 0.16, -wid * 0.38, kind === 1 ? len * 0.5 : len * 0.34, wid * 0.76, Math.max(0.6, 0.8 * zoom));
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
    ctx.beginPath();
    ctx.roundRect(len * 0.22, -wid * 0.34, len * 0.2, wid * 0.68, Math.max(0.5, 0.6 * zoom));
    ctx.fill();
    if (kind === 1) {
      ctx.strokeStyle = 'rgba(80, 86, 94, 0.5)';
      ctx.lineWidth = Math.max(0.5, 0.6 * zoom);
      ctx.beginPath(); ctx.moveTo(-len * 0.08, -wid * 0.42); ctx.lineTo(-len * 0.08, wid * 0.42); ctx.stroke();
      // portapacchi sul tetto del furgone
      ctx.strokeStyle = ACTORS.rack;
      ctx.lineWidth = Math.max(0.6, 0.8 * zoom);
      ctx.beginPath();
      ctx.moveTo(-len * 0.44, -wid * 0.56); ctx.lineTo(-len * 0.04, -wid * 0.56);
      ctx.moveTo(-len * 0.44, wid * 0.56); ctx.lineTo(-len * 0.04, wid * 0.56);
      ctx.stroke();
    }
  }
  // ruote
  ctx.fillStyle = ACTORS.tyre;
  for (const wx of [-len * 0.3, len * 0.28]) {
    ctx.beginPath();
    ctx.roundRect(wx, -wid * 0.62, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    ctx.roundRect(wx, wid * 0.38, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    ctx.fill();
  }
  // fari e luci posteriori
  ctx.fillStyle = ACTORS.headlight;
  ctx.beginPath();
  ctx.roundRect(len * 0.42, -wid * 0.38, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  ctx.roundRect(len * 0.42, wid * 0.12, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  ctx.fill();
  ctx.fillStyle = ACTORS.taillight;
  ctx.beginPath();
  ctx.roundRect(-len * 0.48, -wid * 0.36, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  ctx.roundRect(-len * 0.48, wid * 0.1, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  ctx.fill();
  // alone dei fari
  const head = ctx.createRadialGradient(len * 0.55, 0, 0.3, len * 0.55, 0, len * 0.95);
  head.addColorStop(0, ACTORS.lightCone);
  head.addColorStop(1, 'rgba(255, 246, 200, 0)');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(len * 0.64, 0, len * 0.52, wid * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function smokeStack(ctx: CanvasRenderingContext2D, x: number, yTop: number, zoom: number, time: number, phase: number) {
  for (let k = 0; k < EFFECTS.smokePuffs; k++) {
    const ph = fract(time * 0.42 + phase * 0.37 + k / EFFECTS.smokePuffs);
    const alpha = (1 - ph) * EFFECTS.smokeAlpha * Math.min(1, ph * 5 + 0.2);
    if (alpha < 0.015) continue;
    const r = (3.6 + ph * EFFECTS.smokeSpread) * zoom;
    const px = x + (ph * EFFECTS.smokeDrift + Math.sin(time * 1.4 + k + phase) * 2.5) * zoom;
    const py = yTop - ph * EFFECTS.smokeLift * zoom;
    ctx.fillStyle = rgba(EFFECTS.smokeShade, alpha * 0.6);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(EFFECTS.smokeLight, alpha * 0.75);
    ctx.beginPath();
    ctx.arc(px - r * 0.22, py - r * 0.22, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlane(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(8, 18, 30, 0.18)';
  ctx.beginPath(); ctx.ellipse(4 * zoom, 9 * zoom, 11 * zoom, 3 * zoom, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2f4f6';
  ctx.beginPath(); ctx.ellipse(0, 0, 12 * zoom, 2.3 * zoom, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d7dde3';
  ctx.beginPath();
  ctx.moveTo(-1 * zoom, 0); ctx.lineTo(-9 * zoom, 9 * zoom); ctx.lineTo(-4 * zoom, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1 * zoom, 0); ctx.lineTo(-9 * zoom, -9 * zoom); ctx.lineTo(-4 * zoom, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4 * zoom, 0); ctx.lineTo(9 * zoom, 4 * zoom); ctx.lineTo(7 * zoom, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4 * zoom, 0); ctx.lineTo(9 * zoom, -4 * zoom); ctx.lineTo(7 * zoom, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c43c32';
  ctx.beginPath(); ctx.arc(0, -1.4 * zoom, 1.3 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBlimp(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number, time: number) {
  const bob = Math.sin(time * 0.8) * 2;
  const yy = y + bob;
  ctx.save();
  ctx.translate(x, yy);
  // corpo
  const gr = ctx.createLinearGradient(0, -11 * zoom, 0, 11 * zoom);
  gr.addColorStop(0, '#f4f6f8');
  gr.addColorStop(0.5, '#d3dbe2');
  gr.addColorStop(1, '#8e9dab');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.ellipse(0, 0, 31 * zoom, 10 * zoom, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(80, 100, 120, 0.45)';
  ctx.lineWidth = Math.max(0.8, 1 * zoom);
  ctx.stroke();
  // fascia blu
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 31 * zoom, 10 * zoom, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(56, 110, 164, 0.75)';
  ctx.fillRect(-31 * zoom, -1.4 * zoom, 62 * zoom, 3.2 * zoom);
  ctx.restore();
  // pinne
  ctx.fillStyle = '#8fa2b2';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-26 * zoom, side * 4 * zoom);
    ctx.lineTo(-42 * zoom, side * 15 * zoom);
    ctx.lineTo(-38 * zoom, side * 3 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(27 * zoom, side * 3 * zoom);
    ctx.lineTo(37 * zoom, side * 8 * zoom);
    ctx.lineTo(33 * zoom, side * 1 * zoom);
    ctx.closePath();
    ctx.fill();
  }
  // gondola
  ctx.fillStyle = '#3f4b57';
  ctx.beginPath(); ctx.roundRect(-8 * zoom, 7.5 * zoom, 17 * zoom, 5.2 * zoom, 2 * zoom); ctx.fill();
  ctx.fillStyle = 'rgba(255, 232, 150, 0.9)';
  ctx.beginPath(); ctx.ellipse(0, 9.8 * zoom, 6 * zoom, 1 * zoom, 0, 0, Math.PI * 2); ctx.fill();
  // emblema
  ctx.fillStyle = 'rgba(56, 110, 164, 0.9)';
  ctx.beginPath(); ctx.arc(11 * zoom, -0.6 * zoom, 3.8 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f8fb';
  ctx.beginPath(); ctx.arc(11 * zoom, -0.6 * zoom, 1.6 * zoom, 0, Math.PI * 2); ctx.fill();
  // luce di coda
  ctx.fillStyle = 'rgba(255, 90, 70, 0.85)';
  ctx.beginPath(); ctx.arc(-29 * zoom, 0, 1.5 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawTrainCar(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, kind: number) {
  const len = Math.max(3, 9 * zoom);
  const wid = Math.max(1.8, 4 * zoom);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(8, 16, 28, 0.32)';
  ctx.beginPath(); ctx.ellipse(-1 * zoom, 1.6 * zoom, len * 0.62, wid * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kind === 0 ? '#9c3f36' : '#5d6b62';
  ctx.beginPath(); ctx.roundRect(-len / 2, -wid / 2, len, wid, Math.max(1, 1.2 * zoom)); ctx.fill();
  if (kind === 0) {
    ctx.fillStyle = '#e8c860';
    ctx.beginPath(); ctx.roundRect(len * 0.26, -wid * 0.42, len * 0.2, wid * 0.84, Math.max(0.6, 0.8 * zoom)); ctx.fill();
  }
  ctx.fillStyle = 'rgba(210, 232, 248, 0.8)';
  for (const ox of [-len * 0.24, 0, len * 0.24]) {
    ctx.beginPath(); ctx.roundRect(ox - len * 0.07, -wid * 0.3, len * 0.14, wid * 0.6, Math.max(0.4, 0.5 * zoom)); ctx.fill();
  }
  ctx.restore();
}

function drawBoat(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, seed: number, ship: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (ship) {
    // nave mercantile: scafo, container, ponte di comando e fumaiolo
    const len = Math.max(10, 30 * zoom);
    const wid = Math.max(3.5, 9 * zoom);
    ctx.strokeStyle = EFFECTS.wake;
    ctx.lineWidth = Math.max(1, 1.5 * zoom);
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, -wid * 0.32); ctx.lineTo(-len * 1.06, -wid * 0.74);
    ctx.moveTo(-len * 0.5, wid * 0.32); ctx.lineTo(-len * 1.06, wid * 0.74);
    ctx.stroke();
    ctx.fillStyle = EFFECTS.wakeShade;
    ctx.beginPath(); ctx.ellipse(0, 2 * zoom, len * 0.55, wid * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = seed > 0.5 ? '#8a3a2e' : '#2f4a66';
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.lineTo(len * 0.32, -wid * 0.5);
    ctx.lineTo(-len * 0.46, -wid * 0.5);
    ctx.lineTo(-len * 0.5, 0);
    ctx.lineTo(-len * 0.46, wid * 0.5);
    ctx.lineTo(len * 0.32, wid * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.5)';
    ctx.lineWidth = Math.max(0.7, 0.8 * zoom);
    ctx.stroke();
    ctx.fillStyle = 'rgba(236, 238, 240, 0.85)';
    ctx.fillRect(-len * 0.44, -wid * 0.5, len * 0.84, Math.max(1, 1.2 * zoom));
    const cols = ['#c8503c', '#e2a83c', '#3f7ab0', '#4f9a64', '#d8d8d0'];
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = cols[(k + Math.floor(seed * 7)) % cols.length];
      ctx.fillRect(-len * 0.3 + k * len * 0.13, -wid * 0.32, len * 0.11, wid * 0.5);
    }
    ctx.fillStyle = '#eef0f2';
    ctx.beginPath(); ctx.roundRect(-len * 0.46, -wid * 0.42, len * 0.16, wid * 0.84, Math.max(0.6, 1 * zoom)); ctx.fill();
    ctx.fillStyle = 'rgba(90, 140, 176, 0.85)';
    ctx.fillRect(-len * 0.43, -wid * 0.28, len * 0.1, wid * 0.3);
    ctx.fillStyle = '#d8483a';
    ctx.fillRect(-len * 0.4, -wid * 0.5 - 3 * zoom, Math.max(1.2, 2.4 * zoom), 3.4 * zoom);
  } else {
    // barca a vela: scafo, albero e vele
    const len = Math.max(6, 15 * zoom);
    const wid = Math.max(2.2, 4.6 * zoom);
    ctx.strokeStyle = EFFECTS.wake;
    ctx.lineWidth = Math.max(0.8, 1.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, -wid * 0.3); ctx.lineTo(-len * 0.95, -wid * 0.6);
    ctx.moveTo(-len * 0.45, wid * 0.3); ctx.lineTo(-len * 0.95, wid * 0.6);
    ctx.stroke();
    ctx.fillStyle = EFFECTS.wakeShade;
    ctx.beginPath(); ctx.ellipse(0, 1.4 * zoom, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = seed > 0.5 ? '#f2f4f6' : '#3f6f96';
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.lineTo(len * 0.25, -wid * 0.5);
    ctx.lineTo(-len * 0.42, -wid * 0.42);
    ctx.lineTo(-len * 0.45, 0);
    ctx.lineTo(-len * 0.42, wid * 0.42);
    ctx.lineTo(len * 0.25, wid * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = seed > 0.5 ? '#c0483c' : '#e8e4dc';
    ctx.fillRect(-len * 0.42, -wid * 0.4, len * 0.8, Math.max(1, 1.1 * zoom));
    ctx.strokeStyle = '#7a5a3a';
    ctx.lineWidth = Math.max(0.8, 1 * zoom);
    ctx.beginPath();
    ctx.moveTo(len * 0.05, -wid * 0.2);
    ctx.lineTo(len * 0.05, -len * 0.55);
    ctx.stroke();
    ctx.fillStyle = 'rgba(248, 246, 236, 0.95)';
    ctx.beginPath();
    ctx.moveTo(len * 0.07, -len * 0.52);
    ctx.lineTo(len * 0.42, -wid * 0.35);
    ctx.lineTo(len * 0.07, -wid * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 228, 214, 0.9)';
    ctx.beginPath();
    ctx.moveTo(len * 0.03, -len * 0.46);
    ctx.lineTo(-len * 0.22, -wid * 0.3);
    ctx.lineTo(len * 0.03, -wid * 0.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
