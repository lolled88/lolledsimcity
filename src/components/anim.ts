import { CODE, zoneOfCode, type City } from '@/game/city';
import { MAP_W, MAP_H } from '@/game/constants';
import { T } from '@/game/terrain';
import { hash2i } from '@/game/rng';
import { HA, HB } from './sprites';
import { tileElevationPx, type Camera } from './iso';
import { carShare, localActivity, pedShare } from '@/game/traffic';

// ---------------------------------------------------------------------------
// Animazioni sopra il render statico: fumo delle ciminiere, auto sulle strade,
// onde e battigia, luci lampeggianti delle torri, fontane, aereo e dirigibile.
// ---------------------------------------------------------------------------

export interface AnimInput {
  city: City;
  cam: Camera;
  width: number;
  height: number;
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

const CAR_COLORS = ['#d94f43', '#e8b24a', '#4f86c6', '#e6e8ea', '#5a9c6a', '#7a6ba8', '#c47a3e', '#2f3a44'];

function fract(v: number) {
  return v - Math.floor(v);
}

export function drawAnimations(ctx: CanvasRenderingContext2D, input: AnimInput, time: number) {
  const { city, cam, width: w, height: h } = input;
  const zoom = cam.zoom;
  const ha = HA * zoom;
  const hb = HB * zoom;
  const tiles = city.terrain.tiles;
  const types = city.types;

  const s0 = cam.cx + cam.cy;
  const d0 = cam.cx - cam.cy;
  const uMax = (w / 2 + 70 * zoom) / ha;
  const vMax = (h / 2 + 90 * zoom) / hb;
  const sMin = Math.floor(s0 - vMax);
  const sMax = Math.ceil(s0 + vMax);
  const dMin = Math.floor(d0 - uMax);
  const dMax = Math.ceil(d0 + uMax);

  const project = (r: number, c: number): P => [
    w / 2 + ((c - cam.cx) - (r - cam.cy)) * ha,
    h / 2 + ((c - cam.cx) + (r - cam.cy)) * hb - tileElevationPx(city, r, c, zoom),
  ];

  const inView = (r: number, c: number) => r >= -2 && c >= -2 && r < MAP_H + 2 && c < MAP_W + 2;
  const terrainAt = (r: number, c: number) => (r >= 0 && c >= 0 && r < MAP_H && c < MAP_W ? tiles[r * MAP_W + c] : T.GRASS);
  const isWaterAt = (r: number, c: number) => {
    const t = terrainAt(r, c);
    return t === T.WATER || t === T.RIVER;
  };

  // ============================================================== acqua
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const t = tiles[r * MAP_W + c];
      if (t !== T.WATER && t !== T.RIVER) continue;
      const [sx, sy] = project(r, c);
      const phase = hash2i(c, r, 301) * 6.283;
      const wave = Math.sin(time * 0.9 + phase + (r + c) * 0.17);
      if (wave > 0.25) {
        ctx.strokeStyle = `rgba(214, 240, 255, ${(0.04 + 0.1 * (wave - 0.25)).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
        const ox = Math.sin(time * 0.6 + phase) * ha * 0.16 + (hash2i(c, r, 303) - 0.5) * ha * 0.7;
        const oy = (hash2i(c, r, 307) - 0.5) * hb * 0.6;
        ctx.beginPath();
        ctx.moveTo(sx + ox - ha * 0.22, sy + oy);
        ctx.quadraticCurveTo(sx + ox, sy + oy + hb * 0.16, sx + ox + ha * 0.24, sy + oy);
        ctx.stroke();
      }
      // battigia pulsante
      const foamA = 0.16 + 0.18 * (0.5 + 0.5 * Math.sin(time * 1.7 + phase));
      ctx.strokeStyle = `rgba(236, 248, 255, ${foamA.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, 2.1 * zoom);
      if (!isWaterAt(r - 1, c)) { ctx.beginPath(); ctx.moveTo(sx, sy - hb); ctx.lineTo(sx + ha, sy); ctx.stroke(); }
      if (!isWaterAt(r, c - 1)) { ctx.beginPath(); ctx.moveTo(sx - ha, sy); ctx.lineTo(sx, sy - hb); ctx.stroke(); }
      if (!isWaterAt(r + 1, c)) { ctx.beginPath(); ctx.moveTo(sx - ha, sy); ctx.lineTo(sx, sy + hb); ctx.stroke(); }
      if (!isWaterAt(r, c + 1)) { ctx.beginPath(); ctx.moveTo(sx, sy + hb); ctx.lineTo(sx + ha, sy); ctx.stroke(); }
    }
  }

  // ============================================================== auto
  // auto e pedoni solo dove ci sono case o edifici: l'attività del quartiere
  // (residenti + posti di lavoro entro 3 tile) decide quante persone e auto
  const actCache = new Map<number, number>();
  const activityOf = (r: number, c: number): number => {
    const key = r * MAP_W + c;
    let a = actCache.get(key);
    if (a === undefined) {
      a = localActivity(city, r, c);
      actCache.set(key, a);
    }
    return a;
  };
  const elevOf = (r: number, c: number) => tileElevationPx(city, r, c, zoom);
  const groundPos = (r: number, c: number): P => [
    w / 2 + ((c - cam.cx) - (r - cam.cy)) * ha,
    h / 2 + ((c - cam.cx) + (r - cam.cy)) * hb,
  ];
  // punto lungo la strada tra due tile: piano sul primo tile, verticale sulla
  // rampa se c'è dislivello, poi piano sul tile vicino (come il render statico)
  const roadPoint = (r: number, c: number, nr: number, nc: number, along: number) => {
    const [ax, ay] = groundPos(r, c);
    const [bx, by] = groundPos(nr, nc);
    const ea = elevOf(r, c);
    const eb = elevOf(nr, nc);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const pts: P[] = [[ax, ay - ea], [mx, my - ea], [mx, my - eb], [bx, by - eb]];
    const segs = [
      Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]),
      Math.abs(ea - eb),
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

  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const i = r * MAP_W + c;
      if (types[i] !== CODE.road) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const nr = r + dir[0];
        const nc = c + dir[1];
        if (nr >= MAP_H || nc >= MAP_W) continue;
        if (types[nr * MAP_W + nc] !== CODE.road) continue;
        const act = (activityOf(r, c) + activityOf(nr, nc)) / 2;
        const share = carShare(city, act);
        if (share <= 0) continue;
        const roll = hash2i(c, r, 211 + dir[0] * 7 + dir[1] * 13);
        if (roll > share) continue;
        const count = roll < share * 0.24 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const seed = hash2i(c + k * 31, r + k * 17, 223 + dir[0] * 5 + dir[1] * 9);
          const speed = 0.16 + seed * 0.12;
          const t0 = fract(time * speed + hash2i(c, r, 227 + k));
          const forward = hash2i(c, r, 229 + k) < 0.5;
          const along = forward ? t0 : 1 - t0;
          const pt = roadPoint(r, c, nr, nc, along);
          // corsia di destra rispetto al senso di marcia: direzione laterale
          // della strada in coordinate griglia ((-ha, +hb) o (-ha, -hb))
          const lane = ha * 0.15 * (forward ? 1 : -1);
          const latY = (dir[0] === 0 ? hb : -hb) * 0.15 * (forward ? 1 : -1);
          const x = pt.x - lane;
          const y = pt.y + latY;
          const angle = Math.atan2(pt.gy, pt.gx) + (forward ? 0 : Math.PI);
          drawCar(ctx, x, y, angle, zoom, Math.floor(hash2i(c + k, r, 233) * CAR_COLORS.length));
        }
      }
    }
  }

  // ============================================================== pedoni sui marciapiedi
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const i = r * MAP_W + c;
      if (types[i] !== CODE.road) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const nr = r + dir[0];
        const nc = c + dir[1];
        if (nr >= MAP_H || nc >= MAP_W) continue;
        if (types[nr * MAP_W + nc] !== CODE.road) continue;
        const act = (activityOf(r, c) + activityOf(nr, nc)) / 2;
        const share = pedShare(city, act);
        if (share <= 0) continue;
        const roll = hash2i(c, r, 271 + dir[0] * 3 + dir[1] * 5);
        if (roll > share) continue;
        const seed = hash2i(c + 11, r + 7, 273 + dir[0] * 3 + dir[1] * 5);
        const t0 = fract(time * (0.05 + seed * 0.04) + hash2i(c, r, 277 + dir[0]));
        const along = seed < 0.5 ? t0 : 1 - t0;
        const side = seed < 0.5 ? -1 : 1;
        const pt = roadPoint(r, c, nr, nc, along);
        // marciapiede: fascia esterna della carreggiata (direzione laterale della strada)
        const off = side * 0.4;
        const x = pt.x - ha * off;
        const y = pt.y + (dir[0] === 0 ? hb : -hb) * off;
        ctx.fillStyle = 'rgba(8, 16, 28, 0.35)';
        ctx.beginPath(); ctx.ellipse(x + 1.2 * zoom, y + 0.8 * zoom, 1.7 * zoom, 0.8 * zoom, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = seed > 0.5 ? '#3f5f8a' : '#7a4a3c';
        ctx.beginPath(); ctx.arc(x, y - 2 * zoom, Math.max(0.9, 1.5 * zoom), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e8c9a6';
        ctx.beginPath(); ctx.arc(x, y - 3.6 * zoom, Math.max(0.7, 1.05 * zoom), 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ============================================================== treni
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const i = r * MAP_W + c;
      if (tiles[i] !== T.RAIL) continue;
      for (const dir of [[0, 1], [1, 0]] as P[]) {
        const nr = r + dir[0];
        const nc = c + dir[1];
        if (nr >= MAP_H || nc >= MAP_W) continue;
        if (tiles[nr * MAP_W + nc] !== T.RAIL) continue;
        const roll = hash2i(c, r, 281 + dir[0] * 5 + dir[1] * 11);
        if (roll > 0.32) continue;
        const [ax, ay] = project(r, c);
        const [bx, by] = project(nr, nc);
        const dx = bx - ax;
        const dy = by - ay;
        const angle = Math.atan2(dy, dx);
        const seed = hash2i(c + 5, r + 9, 283 + dir[0] * 5 + dir[1] * 11);
        const t0 = fract(time * (0.045 + seed * 0.025) + hash2i(c, r, 287 + dir[0]));
        const forward = seed < 0.5;
        for (let k = 0; k < 3; k++) {
          const along = forward ? t0 - k * 0.05 : 1 - t0 + k * 0.05;
          if (along < -0.05 || along > 1.05) continue;
          drawTrainCar(ctx, ax + dx * along, ay + dy * along, angle, zoom, k === 0 ? 0 : 1);
        }
      }
    }
  }

  // ============================================================== navi
  const ports: P[] = [];
  for (const b of city.buildings.values()) {
    if (b.key === 'seaport') ports.push([Math.floor(b.o / MAP_W), b.o % MAP_W]);
  }
  if (ports.length >= 0) {
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const r = (s - d) >> 1;
        const c = (s + d) >> 1;
        if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
        const t = tiles[r * MAP_W + c];
        if (t !== T.WATER && t !== T.RIVER) continue;
        for (const dir of [[0, 1], [1, 0]] as P[]) {
          const nr = r + dir[0];
          const nc = c + dir[1];
          if (nr >= MAP_H || nc >= MAP_W) continue;
          const nt = tiles[nr * MAP_W + nc];
          if (nt !== T.WATER && nt !== T.RIVER) continue;
          const roll = hash2i(c, r, 291 + dir[0] * 5 + dir[1] * 11);
          if (roll > (ports.length > 0 ? 0.08 : 0.03)) continue;
          let near = ports.length === 0;
          for (const [pr, pc] of ports) if (Math.hypot(pr - r, pc - c) < 28) { near = true; break; }
          if (!near) continue;
          const [ax, ay] = project(r, c);
          const [bx, by] = project(nr, nc);
          const dx = bx - ax;
          const dy = by - ay;
          const seed = hash2i(c + 3, r + 7, 293 + dir[0] * 5 + dir[1] * 11);
          const t0 = fract(time * (0.03 + seed * 0.02) + hash2i(c, r, 297 + dir[0]));
          const along = seed < 0.5 ? t0 : 1 - t0;
          drawBoat(ctx, ax + dx * along, ay + dy * along, Math.atan2(dy, dx), zoom, seed);
        }
      }
    }
  }

  // ============================================================== fumo delle zone industriali
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const i = r * MAP_W + c;
      if (zoneOfCode(types[i]) !== 'i') continue;
      const lvl = city.levelOf(i);
      if (lvl < 2) continue;
      const [sx, sy] = project(r, c);
      smokeStack(ctx, sx + 0.43 * ha, sy - 52 * zoom, zoom, time, hash2i(c, r, 261));
      if (lvl >= 3) {
        smokeStack(ctx, sx - 0.62 * ha, sy - 36 * zoom, zoom, time, hash2i(c, r, 263));
        smokeStack(ctx, sx - 0.36 * ha, sy - 31 * zoom, zoom, time, hash2i(c, r, 265));
      }
    }
  }

  // ============================================================== fumo
  for (const b of city.buildings.values()) {
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const [sx, sy] = project(r, c);
    const n = b.bt.size;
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

  // ============================================================== fontane e getti
  for (const b of city.buildings.values()) {
    if (b.key !== 'park' && b.key !== 'plaza') continue;
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const [sx, sy] = project(r, c);
    const n = b.bt.size;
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
  for (const b of city.buildings.values()) {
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
    const [sx, sy] = project(r, c);
    const cyBase = sy + (b.bt.size - 1) * hb;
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
  // luci sulle torri residenziali/commerciali alte
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const zone = zoneOfCode(types[r * MAP_W + c]);
      if (zone !== 'r' && zone !== 'c') continue;
      const lvl = city.levelOf(r * MAP_W + c);
      if (zone === 'r' ? lvl < 4 : lvl < 3) continue;
      const on = Math.sin(time * 2.4 + r * 0.7 + c * 0.4) > 0.35;
      if (!on) continue;
      const [sx, sy] = project(r, c);
      const by = sy + (zone === 'r' ? -86 : -93) * zoom;
      ctx.fillStyle = 'rgba(255, 70, 60, 0.28)';
      ctx.beginPath(); ctx.arc(sx, by, 7 * zoom, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 96, 80, 0.95)';
      ctx.beginPath(); ctx.arc(sx, by, 2.2 * zoom, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ============================================================== aerei
  for (const b of city.buildings.values()) {
    if (b.key !== 'airport') continue;
    const r = Math.floor(b.o / MAP_W);
    const c = b.o % MAP_W;
    if (!inView(r, c)) continue;
    const [sx, sy] = project(r, c);
    const n = b.bt.size;
    const cx = sx;
    const cy = sy + (n - 1) * hb - 34 * zoom;
    const ang = time * 0.55;
    const rad = ha * 1.25;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad * 0.5;
    drawPlane(ctx, px, py, ang + Math.PI / 2, zoom, 1.3);
  }

  // ============================================================== dirigibile
  const blimpX = w * (0.12 + 0.76 * fract(time * 0.011 + 0.3));
  const blimpY = h * 0.13 + Math.sin(time * 0.35) * 4;
  drawBlimp(ctx, blimpX, blimpY, zoom * 0.9, time);
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, colorIdx: number) {
  const len = Math.max(2.4, 6.2 * zoom);
  const wid = Math.max(1.5, 3.1 * zoom);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(8, 18, 30, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-1 * zoom, 1.4 * zoom, len * 0.62, wid * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CAR_COLORS[colorIdx % CAR_COLORS.length];
  ctx.beginPath();
  ctx.roundRect(-len / 2, -wid / 2, len, wid, Math.max(1, 1.4 * zoom));
  ctx.fill();
  ctx.fillStyle = 'rgba(210, 234, 250, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-len * 0.16, -wid * 0.38, len * 0.34, wid * 0.76, Math.max(0.6, 0.8 * zoom));
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
  ctx.beginPath();
  ctx.roundRect(len * 0.22, -wid * 0.34, len * 0.2, wid * 0.68, Math.max(0.5, 0.6 * zoom));
  ctx.fill();
  // wheels
  ctx.fillStyle = 'rgba(16, 18, 22, 0.9)';
  for (const wx of [-len * 0.3, len * 0.28]) {
    ctx.beginPath();
    ctx.roundRect(wx, -wid * 0.62, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    ctx.roundRect(wx, wid * 0.38, len * 0.15, wid * 0.24, Math.max(0.4, 0.5 * zoom));
    ctx.fill();
  }
  // headlights and tail lights
  ctx.fillStyle = 'rgba(255, 244, 190, 0.9)';
  ctx.beginPath();
  ctx.roundRect(len * 0.42, -wid * 0.38, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  ctx.roundRect(len * 0.42, wid * 0.12, len * 0.08, wid * 0.28, Math.max(0.3, 0.4 * zoom));
  ctx.fill();
  ctx.fillStyle = 'rgba(220, 70, 60, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-len * 0.48, -wid * 0.36, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  ctx.roundRect(-len * 0.48, wid * 0.1, len * 0.07, wid * 0.26, Math.max(0.3, 0.4 * zoom));
  ctx.fill();
  ctx.restore();
}

function smokeStack(ctx: CanvasRenderingContext2D, x: number, yTop: number, zoom: number, time: number, phase: number) {
  for (let k = 0; k < 4; k++) {
    const ph = fract(time * 0.42 + phase * 0.37 + k / 4);
    const alpha = (1 - ph) * 0.46 * Math.min(1, ph * 5 + 0.2);
    if (alpha < 0.015) continue;
    const r = (3.6 + ph * 9.5) * zoom;
    const px = x + (ph * 16 + Math.sin(time * 1.4 + k + phase) * 2.5) * zoom;
    const py = yTop - ph * 24 * zoom;
    ctx.fillStyle = `rgba(226, 232, 238, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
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

function drawBoat(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, zoom: number, seed: number) {
  const len = Math.max(4, 16 * zoom);
  const wid = Math.max(2, 5 * zoom);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // scia
  ctx.strokeStyle = 'rgba(236, 246, 255, 0.35)';
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, -wid * 0.3); ctx.lineTo(-len * 0.95, -wid * 0.6);
  ctx.moveTo(-len * 0.5, wid * 0.3); ctx.lineTo(-len * 0.95, wid * 0.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(6, 20, 34, 0.28)';
  ctx.beginPath(); ctx.ellipse(0, 1.4 * zoom, len * 0.55, wid * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  // scafo
  ctx.fillStyle = seed > 0.5 ? '#f0f2f4' : '#3f6b8a';
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.lineTo(len * 0.2, -wid * 0.5);
  ctx.lineTo(-len * 0.45, -wid * 0.5);
  ctx.lineTo(-len * 0.5, 0);
  ctx.lineTo(-len * 0.45, wid * 0.5);
  ctx.lineTo(len * 0.2, wid * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = seed > 0.5 ? '#b8443a' : '#e8e4dc';
  ctx.fillRect(-len * 0.42, -wid * 0.45, len * 0.86, Math.max(1.2, 1.4 * zoom));
  // cabina
  ctx.fillStyle = '#e8eaec';
  ctx.beginPath(); ctx.roundRect(-len * 0.24, -wid * 0.42, len * 0.28, wid * 0.84, Math.max(0.6, 0.8 * zoom)); ctx.fill();
  ctx.fillStyle = 'rgba(90, 140, 176, 0.85)';
  ctx.beginPath(); ctx.roundRect(-len * 0.2, -wid * 0.3, len * 0.16, wid * 0.5, Math.max(0.4, 0.5 * zoom)); ctx.fill();
  // fumaiolo
  ctx.fillStyle = seed > 0.5 ? '#3a3f46' : '#3a3f46';
  ctx.fillRect(-len * 0.16, -wid * 0.42 - 5 * zoom, Math.max(1, 2 * zoom), 5 * zoom);
  ctx.restore();
}
