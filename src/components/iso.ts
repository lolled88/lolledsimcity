import { CODE, isZoneCode, zoneOfCode, type City } from '@/game/city';
import { MAP_W, MAP_H } from '@/game/constants';
import { T, tileElevation } from '@/game/terrain';
import { crosswalk, edgeOf, rampFace } from '@/game/roadPaint';
import { hash2i } from '@/game/rng';
import type { GridSnapshot, ZoneType } from '@/game/types';
import { getBuildingSprite, getFarmSprite, getLotSprite, getZoneSprite, HA, HB, type Sprite } from './sprites';

// ---------------------------------------------------------------------------
// Renderer isometrico 2:1 stile SimCity 3000: tile 64×32, rilievo a terrazze,
// strade con marciapiedi e corsie, alberi, acqua con costa, sprite dettagliati
// pre-renderizzati (edifici, zone, reti) ordinati per profondità.
// ---------------------------------------------------------------------------

export const TW = HA * 2;
export const TH = HB * 2;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.2;
const ELEV_STEP = 7;
const ELEV_LEVELS = 10;

export type OverlayKind = 'none' | 'pol' | 'lv' | 'tr' | 'rci' | 'net';

export interface Camera {
  cx: number;
  cy: number;
  zoom: number;
}

export interface TileCoord {
  row: number;
  col: number;
}

export interface OverlayMax {
  pol: number;
  lv: number;
  tr: number;
  rci: number;
}

export interface DrawInput {
  city: City;
  cam: Camera;
  width: number;
  height: number;
  hover: TileCoord | null;
  overlay: OverlayKind;
  grid: GridSnapshot | null;
  overlayMax: OverlayMax;
  gridLines?: boolean;
}

type RGB = [number, number, number];
type P = [number, number];

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function scale(a: RGB, f: number): RGB {
  return [a[0] * f, a[1] * f, a[2] * f];
}

function css(a: RGB, alpha = 1): string {
  const r = clamp255(a[0]);
  const g = clamp255(a[1]);
  const b = clamp255(a[2]);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

export function clampCamera(c: Camera): Camera {
  return {
    cx: Math.max(0, Math.min(MAP_W - 1, c.cx)),
    cy: Math.max(0, Math.min(MAP_H - 1, c.cy)),
    zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom)),
  };
}

/** Converte un punto dello schermo (in px CSS del canvas) in tile della mappa. */
export function screenToTile(cam: Camera, w: number, h: number, px: number, py: number): TileCoord {
  const ha = HA * cam.zoom;
  const hb = HB * cam.zoom;
  const u = (px - w / 2) / ha;
  const v = (py - h / 2) / hb;
  return {
    row: Math.floor(cam.cy + (v - u) / 2),
    col: Math.floor(cam.cx + (u + v) / 2),
  };
}

// ------------------------------------------------------------------ palette

function terrainPalette(season: [number, number, number]) {
  const s: RGB = [season[0], season[1], season[2]];
  const grassBase = mix([96, 156, 84], s, 0.34);
  const dirt = mix(grassBase, [124, 100, 72], 0.62);
  const ramp = (base: RGB) => Array.from({ length: 12 }, (_, k) => css(scale(base, 0.93 + k * 0.013)));
  return {
    grassRamp: ramp(grassBase),
    forestRamp: ramp(mix(grassBase, [42, 92, 56], 0.72)),
    rockRamp: ramp([150, 146, 138]),
    snowRamp: ramp([230, 238, 246]),
    sandRamp: ramp([224, 206, 160]),
    waterShallow: [css([54, 116, 170]), css([62, 128, 182]), css([70, 138, 194]), css([50, 108, 162])],
    water: [css([36, 82, 138]), css([42, 91, 150]), css([48, 100, 162]), css([32, 76, 130])],
    river: [css([62, 128, 186]), css([54, 118, 176]), css([70, 138, 196]), css([50, 112, 170])],
    asphalt: css([74, 78, 84]),
    asphaltRampL: css(scale([74, 78, 84], 0.92)),
    asphaltRampR: css(scale([74, 78, 84], 0.78)),
    sidewalk: css([202, 196, 184]),
    sidewalkWallL: css(scale([202, 196, 184], 0.84)),
    sidewalkWallR: css(scale([202, 196, 184], 0.68)),
    retainL: css(scale([158, 152, 140], 0.88)),
    retainR: css(scale([158, 152, 140], 0.7)),
    curb: css([158, 152, 140]),
    railBallast: css([122, 102, 80]),
    dirtLeft: css(scale(dirt, 0.95)),
    grassSlopeL: css(scale(mix(grassBase, [124, 172, 96], 0.4), 0.96)),
    grassSlopeR: css(scale(mix(grassBase, [110, 158, 84], 0.4), 0.78)),
    rockLeftDark: css(scale([120, 116, 110], 0.86)),
    rockRightDark: css(scale([120, 116, 110], 0.68)),
    dirtRight: css(scale(dirt, 0.74)),
    rockLeft: css(scale([140, 136, 128], 0.92)),
    rockRight: css(scale([140, 136, 128], 0.72)),
    sandLeft: css(scale([214, 196, 150], 0.95)),
    sandRight: css(scale([214, 196, 150], 0.76)),
  };
}

function elevSteps(city: City, r: number, c: number, fallback = 0): number {
  if (r < 0 || c < 0 || r >= MAP_H || c >= MAP_W) return fallback;
  const i = r * MAP_W + c;
  return Math.round(tileElevation(city.terrain.height[i], city.terrain.tiles[i]) * ELEV_LEVELS);
}

export function tileElevationPx(city: City, r: number, c: number, zoom: number): number {
  return elevSteps(city, r, c) * ELEV_STEP * zoom;
}

// --------------------------------------------------------------- primitive

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, ha: number, hb: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - hb);
  ctx.lineTo(x + ha, y);
  ctx.lineTo(x, y + hb);
  ctx.lineTo(x - ha, y);
  ctx.closePath();
}

function blit(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, zoom: number) {
  const k = zoom / sp.scale;
  const dw = sp.canvas.width * k;
  const dh = sp.canvas.height * k;
  ctx.drawImage(sp.canvas, x - sp.ox * zoom, y - sp.oy * zoom, dw, dh);
}

function quad(ctx: CanvasRenderingContext2D, pts: P[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// -------------------------------------------------------------------- scene

export function drawScene(ctx: CanvasRenderingContext2D, input: DrawInput) {
  const { city, cam, width: w, height: h, grid, overlay } = input;
  const zoom = cam.zoom;
  const ha = HA * zoom;
  const hb = HB * zoom;
  const tiles = city.terrain.tiles;
  const types = city.types;
  const pal = terrainPalette(city.seasonColor() as [number, number, number]);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#16263c');
  bg.addColorStop(1, '#0a1422');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const s0 = cam.cx + cam.cy;
  const d0 = cam.cx - cam.cy;
  const uMax = (w / 2 + 70 * zoom) / ha;
  const vMax = (h / 2 + 90 * zoom) / hb;
  const sMin = Math.floor(s0 - vMax);
  const sMax = Math.ceil(s0 + vMax);
  const dMin = Math.floor(d0 - uMax);
  const dMax = Math.ceil(d0 + uMax);

  const maxPol = input.overlayMax.pol || 1;
  const maxLv = input.overlayMax.lv || 1;
  const maxTr = input.overlayMax.tr || 1;
  const maxRci = input.overlayMax.rci || 1;
  const ovAlpha = (v: number) => 0.08 + Math.min(0.62, Math.round(Math.max(0, Math.min(1, v)) * 7) * 0.088);

  const isRoadAt = (r: number, c: number) => r >= 0 && c >= 0 && r < MAP_H && c < MAP_W && types[r * MAP_W + c] === CODE.road;
  const terrainAt = (r: number, c: number) => (r >= 0 && c >= 0 && r < MAP_H && c < MAP_W ? tiles[r * MAP_W + c] : T.GRASS);

  interface Struct {
    r: number;
    c: number;
    depth: number;
    kind: 'zone' | 'building' | 'wire';
    zone?: ZoneType;
    lvl?: number;
    key?: string;
    size?: number;
    farm?: boolean;
    lot?: number;
  }
  const structs: Struct[] = [];
  const claimed = new Set<number>();

  // ======================================================== passaggio terreno
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const r = (s - d) >> 1;
      const c = (s + d) >> 1;
      if (r < 0 || r >= MAP_H || c < 0 || c >= MAP_W) continue;
      const i = r * MAP_W + c;
      const t = tiles[i];
      const step = elevSteps(city, r, c);
      const sx = w / 2 + ((c - cam.cx) - (r - cam.cy)) * ha;
      const sy = h / 2 + ((c - cam.cx) + (r - cam.cy)) * hb - step * ELEV_STEP * zoom;
      const variant = Math.min(3, Math.floor(hash2i(c, r, 5) * 4));
      const hk = Math.max(0, Math.min(11, Math.round(city.terrain.height[i] * 11)));
      const gha = ha + 0.6;
      const ghb = hb + 0.4;
      const code = types[i];
      const isW = t === T.WATER || t === T.RIVER;
      const isLandNeighbor = (rr: number, cc: number) => {
        const nt = terrainAt(rr, cc);
        return nt !== T.WATER && nt !== T.RIVER;
      };

      // --- facciate verticali (terrazze) verso i vicini più bassi in primo piano
      const frontR = elevSteps(city, r + 1, c, step);
      const frontC = elevSteps(city, r, c + 1, step);
      const dropL = Math.max(0, step - frontR) * ELEV_STEP * zoom;
      const dropR = Math.max(0, step - frontC) * ELEV_STEP * zoom;
      if (!isW && code !== CODE.road && (dropL > 0.2 || dropR > 0.2)) {
        // 5 classi di pendenza: prato, prato ripido, terra, roccia, parete
        const slopeCol = (cls: number, right: boolean) => {
          if (t === T.ROCK || t === T.SNOW || cls >= 4) {
            return right ? (cls >= 5 ? pal.rockRightDark : pal.rockRight) : (cls >= 5 ? pal.rockLeftDark : pal.rockLeft);
          }
          if (t === T.SAND) return right ? pal.sandRight : pal.sandLeft;
          return cls <= 1 ? (right ? pal.grassSlopeR : pal.grassSlopeL) : (right ? pal.dirtRight : pal.dirtLeft);
        };
        const clsL = Math.max(1, Math.min(5, step - frontR));
        const clsR = Math.max(1, Math.min(5, step - frontC));
        if (dropL > 0.2) {
          ctx.fillStyle = slopeCol(clsL, false);
          ctx.beginPath();
          ctx.moveTo(sx - ha, sy);
          ctx.lineTo(sx, sy + hb);
          ctx.lineTo(sx, sy + hb + dropL);
          ctx.lineTo(sx - ha, sy + dropL);
          ctx.closePath();
          ctx.fill();
          if (clsL >= 4) {
            ctx.strokeStyle = 'rgba(58, 54, 48, 0.35)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            line(ctx, sx - ha, sy + dropL * 0.35, sx, sy + hb + dropL * 0.35);
            line(ctx, sx - ha, sy + dropL * 0.68, sx, sy + hb + dropL * 0.68);
          }
          ctx.strokeStyle = 'rgba(24, 20, 16, 0.22)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          for (const k of [0.36, 0.68]) line(ctx, sx - ha, sy + dropL * k, sx, sy + hb + dropL * k);
          ctx.strokeStyle = clsL <= 1 ? 'rgba(136, 186, 108, 0.95)' : clsL === 2 ? 'rgba(116, 166, 92, 0.9)' : 'rgba(96, 88, 72, 0.8)';
          ctx.lineWidth = Math.max(1, 1.7 * zoom);
          line(ctx, sx - ha, sy, sx, sy + hb);
        }
        if (dropR > 0.2) {
          ctx.fillStyle = slopeCol(clsR, true);
          ctx.beginPath();
          ctx.moveTo(sx + ha, sy);
          ctx.lineTo(sx, sy + hb);
          ctx.lineTo(sx, sy + hb + dropR);
          ctx.lineTo(sx + ha, sy + dropR);
          ctx.closePath();
          ctx.fill();
          if (clsR >= 4) {
            ctx.strokeStyle = 'rgba(40, 36, 30, 0.35)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            line(ctx, sx + ha, sy + dropR * 0.35, sx, sy + hb + dropR * 0.35);
            line(ctx, sx + ha, sy + dropR * 0.68, sx, sy + hb + dropR * 0.68);
          }
          ctx.strokeStyle = 'rgba(16, 12, 10, 0.26)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          for (const k of [0.36, 0.68]) line(ctx, sx + ha, sy + dropR * k, sx, sy + hb + dropR * k);
          ctx.strokeStyle = clsR <= 1 ? 'rgba(118, 168, 94, 0.95)' : clsR === 2 ? 'rgba(98, 148, 78, 0.9)' : 'rgba(78, 70, 56, 0.8)';
          ctx.lineWidth = Math.max(1, 1.7 * zoom);
          line(ctx, sx + ha, sy, sx, sy + hb);
        }
      }

      // --- terreno base
      if (isW) {
        const landNear = t === T.WATER && (isLandNeighbor(r - 1, c) || isLandNeighbor(r, c - 1) || isLandNeighbor(r + 1, c) || isLandNeighbor(r, c + 1));
        ctx.fillStyle = landNear ? pal.waterShallow[variant] : (t === T.WATER ? pal.water : pal.river)[variant];
        diamond(ctx, sx, sy, gha, ghb);
        ctx.fill();
        ctx.fillStyle = 'rgba(226, 244, 255, 0.10)';
        quad(ctx, [[sx - ha * 0.1, sy - hb * 0.15], [sx + ha * 0.15, sy - hb * 0.28], [sx + ha * 0.45, sy - hb * 0.1], [sx + ha * 0.1, sy + hb * 0.04]]);
        ctx.fill();
        if (variant % 2 === 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = Math.max(1, 1.2 * zoom);
          line(ctx, sx - ha * 0.45, sy + hb * 0.1, sx - ha * 0.05, sy - hb * 0.12);
          line(ctx, sx + ha * 0.05, sy + hb * 0.3, sx + ha * 0.4, sy + hb * 0.08);
        }
        ctx.strokeStyle = 'rgba(226, 244, 255, 0.55)';
        ctx.lineWidth = Math.max(1.2, 2.2 * zoom);
        if (isLandNeighbor(r - 1, c)) line(ctx, sx, sy - hb, sx + ha, sy);
        if (isLandNeighbor(r, c - 1)) line(ctx, sx - ha, sy, sx, sy - hb);
        if (isLandNeighbor(r + 1, c)) line(ctx, sx - ha, sy, sx, sy + hb);
        if (isLandNeighbor(r, c + 1)) line(ctx, sx, sy + hb, sx + ha, sy);
      } else {
        if (t === T.SNOW) ctx.fillStyle = pal.snowRamp[hk];
        else if (t === T.ROCK) ctx.fillStyle = pal.rockRamp[hk];
        else if (t === T.SAND) ctx.fillStyle = pal.sandRamp[hk];
        else if (t === T.FOREST || t === T.TREES) ctx.fillStyle = pal.forestRamp[hk];
        else if (t === T.HIGHWAY) ctx.fillStyle = pal.asphalt;
        else if (t === T.RAIL) ctx.fillStyle = pal.railBallast;
        else ctx.fillStyle = pal.grassRamp[hk];
        diamond(ctx, sx, sy, gha, ghb);
        ctx.fill();

        if (t === T.GRASS) {
          if (hash2i(c, r, 23) > 0.74) {
            ctx.strokeStyle = 'rgba(58, 108, 60, 0.22)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            const ox = (hash2i(c, r, 29) - 0.5) * ha * 0.8;
            const oy = (hash2i(c, r, 37) - 0.5) * hb * 0.8;
            line(ctx, sx + ox, sy + oy, sx + ox + 1.6 * zoom, sy + oy - 2.6 * zoom);
          }
          if (hash2i(c, r, 47) > 0.9) {
            const ox = (hash2i(c, r, 49) - 0.5) * ha * 0.7;
            const oy = (hash2i(c, r, 53) - 0.5) * hb * 0.7;
            ctx.fillStyle = hash2i(c, r, 59) > 0.55 ? 'rgba(244, 240, 210, 0.75)' : 'rgba(240, 214, 120, 0.7)';
            ctx.beginPath();
            ctx.arc(sx + ox, sy + oy, Math.max(0.8, 1.1 * zoom), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (t === T.ROCK) {
          ctx.strokeStyle = 'rgba(78, 74, 68, 0.35)';
          ctx.lineWidth = Math.max(1, 1.3 * zoom);
          line(ctx, sx - ha * 0.5, sy - hb * 0.1, sx + ha * 0.1, sy + hb * 0.3);
          line(ctx, sx + ha * 0.1, sy + hb * 0.05, sx + ha * 0.55, sy - hb * 0.2);
          if (variant % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 250, 238, 0.14)';
            diamond(ctx, sx, sy - hb * 0.15, ha * 0.5, hb * 0.4);
            ctx.fill();
          }
        } else if (t === T.SAND) {
          ctx.fillStyle = 'rgba(160, 138, 96, 0.4)';
          ctx.beginPath();
          ctx.arc(sx + (hash2i(c, r, 41) - 0.5) * ha, sy + (hash2i(c, r, 43) - 0.5) * hb, Math.max(1, 1.4 * zoom), 0, Math.PI * 2);
          ctx.fill();
        } else if (t === T.HIGHWAY) {
          const horiz = terrainAt(r, c - 1) === T.HIGHWAY || terrainAt(r, c + 1) === T.HIGHWAY;
          const vert = terrainAt(r - 1, c) === T.HIGHWAY || terrainAt(r + 1, c) === T.HIGHWAY;
          ctx.strokeStyle = 'rgba(244, 208, 96, 0.85)';
          ctx.lineWidth = Math.max(1.4, 2.2 * zoom);
          ctx.setLineDash([6 * zoom, 6 * zoom]);
          if (horiz) line(ctx, sx - ha * 0.5, sy - hb * 0.5, sx + ha * 0.5, sy + hb * 0.5);
          if (vert) line(ctx, sx + ha * 0.5, sy - hb * 0.5, sx - ha * 0.5, sy + hb * 0.5);
          ctx.setLineDash([]);
        } else if (t === T.RAIL) {
          const horiz = terrainAt(r, c - 1) === T.RAIL || terrainAt(r, c + 1) === T.RAIL;
          const vert = terrainAt(r - 1, c) === T.RAIL || terrainAt(r + 1, c) === T.RAIL;
          ctx.strokeStyle = 'rgba(58, 44, 30, 0.75)';
          ctx.lineWidth = Math.max(1.2, 2 * zoom);
          const track = (x0: number, y0: number, x1: number, y1: number) => {
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          };
          if (horiz) {
            track(sx - ha * 0.5, sy - hb * 0.5 - 2 * zoom, sx + ha * 0.55, sy + hb * 0.55 - 2 * zoom);
            track(sx - ha * 0.5, sy - hb * 0.5 + 2 * zoom, sx + ha * 0.55, sy + hb * 0.55 + 2 * zoom);
          }
          if (vert) {
            track(sx + ha * 0.5, sy - hb * 0.5 - 2 * zoom, sx - ha * 0.55, sy + hb * 0.55 - 2 * zoom);
            track(sx + ha * 0.5, sy - hb * 0.5 + 2 * zoom, sx - ha * 0.55, sy + hb * 0.55 + 2 * zoom);
          }
          ctx.strokeStyle = 'rgba(206, 210, 214, 0.75)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          if (horiz) track(sx - ha * 0.5, sy - hb * 0.5, sx + ha * 0.55, sy + hb * 0.55);
          if (vert) track(sx + ha * 0.5, sy - hb * 0.5, sx - ha * 0.55, sy + hb * 0.55);
        } else if (t === T.FOREST || t === T.TREES) {
          const tx = sx + (hash2i(c, r, 51) - 0.5) * ha * 0.7;
          const ty = sy + (hash2i(c, r, 53) - 0.5) * hb * 0.5;
          drawSpeciesTree(ctx, tx, ty, 7.5 * zoom, hash2i(c, r, 57), zoom);
          if (t === T.FOREST || hash2i(c, r, 59) > 0.35) {
            drawSpeciesTree(ctx, tx + ha * 0.34, ty + hb * 0.16, 5.6 * zoom, hash2i(c, r, 59), zoom);
          }
          if (t === T.FOREST && hash2i(c, r, 69) > 0.5) {
            drawSpeciesTree(ctx, tx - ha * 0.36, ty + hb * 0.28, 5 * zoom, hash2i(c, r, 71), zoom);
          }
        } else if (t === T.GRASS && hash2i(c, r, 73) > 0.975) {
          drawSpeciesTree(ctx, sx, sy, 6 * zoom, hash2i(c, r, 75), zoom);
        }
      }

      // --- griglia dei blocchi (tasto G, stile SimCity 3000)
      if (input.gridLines && (r % 8 === 0 || c % 8 === 0)) {
        ctx.strokeStyle = 'rgba(255, 232, 130, 0.42)';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        diamond(ctx, sx, sy, gha, ghb);
        ctx.stroke();
      }

      // --- urban roads: sidewalks, asphalt, lane markings, crosswalks and bridges
      if (code === CODE.road) {
        const conn = [isRoadAt(r - 1, c), isRoadAt(r, c + 1), isRoadAt(r + 1, c), isRoadAt(r, c - 1)];
        const degree = conn.filter(Boolean).length;
        const stamp = { sx, sy, ha, hb };
        // rampe verso i vicini più bassi: la strada (o il marciapiede) prosegue sul dislivello
        const drawRamp = (k: number, drop: number, left: boolean) => {
          const f = rampFace(stamp, k, drop);
          const [a, b] = edgeOf(stamp, k);
          const wall = f.wall.map((p) => [p.x, p.y] as P);
          if (conn[k]) {
            // rampa stradale: marciapiedi ai lati, asfalto al centro, mezzeria
            ctx.fillStyle = left ? pal.sidewalkWallL : pal.sidewalkWallR;
            quad(ctx, wall);
            ctx.fill();
            ctx.fillStyle = left ? pal.asphaltRampL : pal.asphaltRampR;
            quad(ctx, f.lane.map((p) => [p.x, p.y] as P));
            ctx.fill();
            ctx.strokeStyle = pal.curb;
            ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
            for (const [p0, p1] of f.curbs) line(ctx, p0.x, p0.y, p1.x, p1.y);
            if (degree === 2) {
              ctx.strokeStyle = 'rgba(244, 226, 150, 0.8)';
              ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
              ctx.setLineDash([3.5 * zoom, 2.8 * zoom]);
              line(ctx, f.centre[0].x, f.centre[0].y, f.centre[1].x, f.centre[1].y);
              ctx.setLineDash([]);
            }
          } else {
            // muro di sostegno del rilevato: marciapiede in cima, conci di pietra sotto
            ctx.fillStyle = left ? pal.retainL : pal.retainR;
            quad(ctx, wall);
            ctx.fill();
            ctx.fillStyle = left ? pal.sidewalkWallL : pal.sidewalkWallR;
            quad(ctx, [[a.x, a.y], [b.x, b.y], [b.x, b.y + drop * 0.34], [a.x, a.y + drop * 0.34]]);
            ctx.fill();
            ctx.strokeStyle = 'rgba(60, 54, 46, 0.32)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            for (const v of [0.34, 0.67]) line(ctx, a.x, a.y + drop * v, b.x, b.y + drop * v);
          }
        };
        if (dropL > 0.2) drawRamp(2, dropL, true);
        if (dropR > 0.2) drawRamp(1, dropR, false);

        const bridge = t === T.WATER || t === T.RIVER;
        if (bridge) {
          // bridge deck over water
          ctx.fillStyle = pal.asphalt;
          diamond(ctx, sx, sy, gha * 0.96, ghb * 0.96);
          ctx.fill();
          ctx.strokeStyle = 'rgba(30, 34, 40, 0.55)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          diamond(ctx, sx, sy, gha * 0.96, ghb * 0.96);
          ctx.stroke();
          // railings along the edges parallel to the deck
          const alongC = isRoadAt(r, c - 1) || isRoadAt(r, c + 1);
          const alongR = isRoadAt(r - 1, c) || isRoadAt(r + 1, c);
          const rail = 'rgba(226, 232, 238, 0.95)';
          if (alongC) {
            line(ctx, sx, sy - hb * 0.96, sx + ha * 0.96, sy);
            line(ctx, sx - ha * 0.96, sy, sx, sy + hb * 0.96);
          } else if (alongR) {
            line(ctx, sx, sy - hb * 0.96, sx - ha * 0.96, sy);
            line(ctx, sx + ha * 0.96, sy, sx, sy + hb * 0.96);
          }
          ctx.strokeStyle = rail;
          ctx.lineWidth = Math.max(1.1, 1.8 * zoom);
          if (alongC) {
            line(ctx, sx, sy - hb * 0.82, sx + ha * 0.82, sy);
            line(ctx, sx - ha * 0.82, sy, sx, sy + hb * 0.82);
          } else if (alongR) {
            line(ctx, sx, sy - hb * 0.82, sx - ha * 0.82, sy);
            line(ctx, sx + ha * 0.82, sy, sx, sy + hb * 0.82);
          }
        } else {
          // sidewalk base
          ctx.fillStyle = pal.sidewalk;
          diamond(ctx, sx, sy, gha, ghb);
          ctx.fill();
        }

        const edges: [P, P, P][] = [
          [[sx, sy - hb], [sx + ha, sy], [sx, sy]],
          [[sx + ha, sy], [sx, sy + hb], [sx, sy]],
          [[sx, sy + hb], [sx - ha, sy], [sx, sy]],
          [[sx - ha, sy], [sx, sy - hb], [sx, sy]],
        ];
        // curb only along edges without a road continuation
        ctx.strokeStyle = pal.curb;
        ctx.lineWidth = Math.max(1, 1.6 * zoom);
        if (!bridge) {
          for (let k = 0; k < 4; k++) {
            if (conn[k]) continue;
            line(ctx, edges[k][0][0], edges[k][0][1], edges[k][1][0], edges[k][1][1]);
          }
        }

        if (degree === 0) {
          ctx.fillStyle = pal.asphalt;
          diamond(ctx, sx, sy, ha * 0.42, hb * 0.42);
          ctx.fill();
        } else {
          // asphalt arms toward each connected edge
          for (let k = 0; k < 4; k++) {
            if (!conn[k]) continue;
            const [e1, e2, center] = edges[k];
            const mx = (e1[0] + e2[0]) / 2;
            const my = (e1[1] + e2[1]) / 2;
            const dx = e2[0] - e1[0];
            const dy = e2[1] - e1[1];
            const o1x = mx - dx * 0.3, o1y = my - dy * 0.3;
            const o2x = mx + dx * 0.3, o2y = my + dy * 0.3;
            const vx = center[0] - mx;
            const vy = center[1] - my;
            ctx.fillStyle = pal.asphalt;
            ctx.beginPath();
            ctx.moveTo(o1x, o1y);
            ctx.lineTo(o2x, o2y);
            ctx.lineTo(o2x + vx, o2y + vy);
            ctx.lineTo(o1x + vx, o1y + vy);
            ctx.closePath();
            ctx.fill();
            // dark edge along the arm
            ctx.strokeStyle = 'rgba(30, 34, 40, 0.55)';
            ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
            ctx.stroke();

            // crosswalk stripes at intersections (3 or 4 ways)
            if (degree >= 3) {
              ctx.strokeStyle = 'rgba(240, 240, 236, 0.82)';
              ctx.lineWidth = Math.max(1.1, 2.2 * zoom);
              for (const [p0, p1] of crosswalk(stamp, k, 4)) line(ctx, p0.x, p0.y, p1.x, p1.y);
            }
          }
          // center diamond and lane markings
          ctx.fillStyle = pal.asphalt;
          diamond(ctx, sx, sy, ha * 0.22, hb * 0.22);
          ctx.fill();
          ctx.strokeStyle = 'rgba(244, 226, 150, 0.82)';
          ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
          const opposite = (conn[0] && conn[2]) || (conn[1] && conn[3]);
          if (degree === 2 && opposite) {
            // straight road: center line across the tile
            const k = conn[0] && conn[2] ? 0 : 1;
            const a1 = edges[k][0], a2 = edges[k][1];
            const b1 = edges[k + 2][0], b2 = edges[k + 2][1];
            ctx.setLineDash([5 * zoom, 4 * zoom]);
            line(ctx, (a1[0] + a2[0]) / 2, (a1[1] + a2[1]) / 2, (b1[0] + b2[0]) / 2, (b1[1] + b2[1]) / 2);
            ctx.setLineDash([]);
          } else if (degree === 2) {
            // corner: curved dashed center line between the two open edges
            const open: number[] = [];
            for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
            const ea1 = edges[open[0]][0], ea2 = edges[open[0]][1];
            const eb1 = edges[open[1]][0], eb2 = edges[open[1]][1];
            const ax = (ea1[0] + ea2[0]) / 2, ay = (ea1[1] + ea2[1]) / 2;
            const bx = (eb1[0] + eb2[0]) / 2, by = (eb1[1] + eb2[1]) / 2;
            ctx.setLineDash([3.5 * zoom, 3.5 * zoom]);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo(sx, sy, bx, by);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (degree === 1) {
            // dead end: center line from the open edge to the tile center
            const k = conn.findIndex(Boolean);
            const [a, b] = edgeOf(stamp, k);
            ctx.setLineDash([5 * zoom, 4 * zoom]);
            line(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, sx, sy);
            ctx.setLineDash([]);
          }
        }
      }

      // --- overlay dati
      if (overlay !== 'none' && overlay !== 'net' && grid) {
        const N = 64;
        const gi = Math.floor(r / (MAP_W / N)) * N + Math.floor(c / (MAP_W / N));
        let a = 0;
        let col = 'rgba(239,68,68,';
        if (overlay === 'pol') a = ovAlpha(grid.pol[gi] / maxPol);
        else if (overlay === 'lv') { a = ovAlpha(grid.lv[gi] / maxLv); col = 'rgba(34,197,94,'; }
        else if (overlay === 'tr') { a = ovAlpha(grid.tr[gi] / maxTr); col = 'rgba(168,85,247,'; }
        else if (overlay === 'rci') { a = ovAlpha(grid.rci[gi] / maxRci); col = 'rgba(56,189,248,'; }
        if (a > 0.02) {
          ctx.fillStyle = `${col}${a.toFixed(2)})`;
          diamond(ctx, sx, sy, gha, ghb);
          ctx.fill();
        }
      }

      // --- overlay reti (acqua e cavi)
      if (overlay === 'net') {
        if (code === CODE.pipe) {
          ctx.strokeStyle = 'rgba(86, 190, 255, 0.95)';
          ctx.lineWidth = Math.max(2, 4 * zoom);
          for (const [rr, cc] of [[r - 1, c], [r, c + 1], [r + 1, c], [r, c - 1]] as const) {
            if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
            if (types[rr * MAP_W + cc] === CODE.pipe) {
              const nx = w / 2 + ((cc - cam.cx) - (rr - cam.cy)) * ha;
              const ny = h / 2 + ((cc - cam.cx) + (rr - cam.cy)) * hb - elevSteps(city, rr, cc) * ELEV_STEP * zoom;
              line(ctx, sx, sy, nx, ny);
            }
          }
          ctx.fillStyle = 'rgba(160, 224, 255, 0.95)';
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2, 3.6 * zoom), 0, Math.PI * 2);
          ctx.fill();
        } else if (code === CODE.wire) {
          ctx.fillStyle = 'rgba(255, 213, 92, 0.95)';
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2, 3.4 * zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // --- raccolta strutture
      if (isZoneCode(code)) {
        const zone = zoneOfCode(code) as ZoneType;
        const lvl = city.levelOf(i);
        if (lvl === 0) {
          const tint = zone === 'r' ? 'rgba(116, 214, 120, 0.17)' : zone === 'c' ? 'rgba(92, 182, 238, 0.17)' : 'rgba(244, 206, 74, 0.17)';
          ctx.fillStyle = tint;
          diamond(ctx, sx, sy, gha, ghb);
          ctx.fill();
        } else if (!claimed.has(i)) {
          const farm = zone === 'i' && lvl <= 2 && hash2i(c, r, 77) < 0.6 && city.stats.landValue < 45 && city.stats.pollution < 35;
          if (farm) {
            claimed.add(i);
            structs.push({ r, c, depth: s, kind: 'zone', zone, lvl, farm });
          } else {
            // lotti di superficie diversa: 1×1, 2×2, 3×3
            let size = 1;
            const want = lvl >= 4 ? 3 : lvl === 3 ? 2 : lvl === 2 && hash2i(c, r, 79) < 0.4 ? 2 : 1;
            if (want > 1 && r + want <= MAP_H && c + want <= MAP_W) {
              let ok = true;
              for (let dy = 0; dy < want && ok; dy++) for (let dx = 0; dx < want; dx++) {
                const j = (r + dy) * MAP_W + c + dx;
                if (claimed.has(j) || types[j] !== code || city.levelOf(j) <= 0) { ok = false; break; }
              }
              if (ok && want === 3 && hash2i(c, r, 81) > 0.55) ok = false;
              if (ok && want === 2 && lvl === 2 && hash2i(c, r, 83) > 0.7) ok = false;
              if (ok) size = want;
            }
            if (size > 1) {
              for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) claimed.add((r + dy) * MAP_W + c + dx);
              structs.push({ r, c, depth: s + (size - 1) * 2, kind: 'zone', zone, lvl, lot: size });
            } else {
              claimed.add(i);
              structs.push({ r, c, depth: s, kind: 'zone', zone, lvl });
            }
          }
        }
      } else if (code === CODE.wire) {
        structs.push({ r, c, depth: s, kind: 'wire' });
      } else if (code >= 7) {
        const bld = city.buildings.get(i);
        if (bld) {
          const size = bld.bt.size;
          structs.push({ r, c, depth: s + (size - 1) * 2, kind: 'building', key: bld.key, size });
        }
      }
    }
  }

  // ====================================================== passaggio strutture
  structs.sort((p, q) => p.depth - q.depth || p.r - q.r);
  for (const st of structs) {
    const sx = w / 2 + ((st.c - cam.cx) - (st.r - cam.cy)) * ha;
    const sy = h / 2 + ((st.c - cam.cx) + (st.r - cam.cy)) * hb - tileElevationPx(city, st.r, st.c, zoom);
    if (st.kind === 'wire') {
      blit(ctx, getBuildingSprite('wire', 1), sx, sy, zoom);
    } else if (st.kind === 'zone' && st.zone) {
      const landV = city.stats.landValue;
      if (st.farm) {
        blit(ctx, getFarmSprite(st.lvl ?? 1, Math.floor(hash2i(st.c, st.r, 31) * 4)), sx, sy, zoom);
      } else if (st.lot && st.lot > 1) {
        // quartieri per fascia di ricchezza: varianti basse per quartieri poveri, alte per quelli ricchi
        const baseV = Math.floor(hash2i(st.c, st.r, 31) * 4);
        const variant = landV > 60 ? baseV + 4 : landV < 35 ? baseV : baseV + (hash2i(st.c, st.r, 33) < 0.5 ? 0 : 4);
        blit(ctx, getLotSprite(st.zone, st.lvl ?? 1, st.lot, variant), sx, sy + (st.lot - 1) * hb, zoom);
      } else {
        const baseV = Math.floor(hash2i(st.c, st.r, 31) * 4);
        const variant = landV > 60 ? baseV + 4 : landV < 35 ? baseV : baseV + (hash2i(st.c, st.r, 33) < 0.5 ? 0 : 4);
        blit(ctx, getZoneSprite(st.zone, st.lvl ?? 1, variant), sx, sy, zoom);
      }
    } else if (st.kind === 'building' && st.key) {
      const n = st.size ?? 1;
      blit(ctx, getBuildingSprite(st.key, n), sx, sy + (n - 1) * hb, zoom);
    }
  }

  // ------------------------------------------------------- cursore del tile
  if (input.hover) {
    const { row, col } = input.hover;
    if (row >= 0 && col >= 0 && row < MAP_H && col < MAP_W) {
      const sx = w / 2 + ((col - cam.cx) - (row - cam.cy)) * ha;
      const sy = h / 2 + ((col - cam.cx) + (row - cam.cy)) * hb - tileElevationPx(city, row, col, zoom);
      ctx.strokeStyle = '#ffe36a';
      ctx.lineWidth = Math.max(2, 2.6 * zoom);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 4;
      diamond(ctx, sx, sy, ha * 0.97, hb * 0.97);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
}

/** Alberello stilizzato per le tile di bosco. */
function drawLeafTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, h: number) {
  ctx.fillStyle = 'rgba(10, 24, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.7, y + r * 0.15, r * 0.9, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5f452c';
  ctx.fillRect(x - r * 0.13, y - r * 0.7, r * 0.26, r * 0.75);
  const g1: RGB = h > 0.5 ? [58, 116, 64] : [70, 128, 70];
  const g2: RGB = h > 0.5 ? [82, 142, 78] : [98, 156, 86];
  ctx.fillStyle = css(g1);
  ctx.beginPath();
  ctx.arc(x, y - r * 1.15, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(g2);
  ctx.beginPath();
  ctx.arc(x - r * 0.36, y - r * 0.95, r * 0.58, 0, Math.PI * 2);
  ctx.arc(x + r * 0.4, y - r * 0.9, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(224, 246, 196, 0.34)';
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 1.4, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

/** Alberi di specie diverse: quercia, pino, sequoia, palma. */
function drawSpeciesTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, hash: number, zoom: number) {
  const kind = Math.floor(hash * 4);
  if (kind === 0) {
    drawLeafTree(ctx, x, y, r, hash);
    return;
  }
  // ombra
  ctx.fillStyle = 'rgba(10, 24, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.7, y + r * 0.15, r * 0.9, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 1) {
    // pino: chioma a cono a tre piani
    ctx.fillStyle = '#5f452c';
    ctx.fillRect(x - r * 0.12, y - r * 0.9, r * 0.24, r * 0.95);
    const greens: RGB[] = [[44, 96, 64], [56, 110, 72], [72, 124, 82]];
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
    }
    return;
  }
  if (kind === 2) {
    // sequoia: tronco altissimo e chioma stretta
    ctx.fillStyle = '#6e3f2c';
    ctx.fillRect(x - r * 0.2, y - r * 2.4, r * 0.4, r * 2.45);
    ctx.fillStyle = 'rgba(40, 22, 16, 0.4)';
    ctx.fillRect(x + r * 0.04, y - r * 2.4, r * 0.16, r * 2.45);
    ctx.fillStyle = '#3a6e44';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 2.35, r * 0.7, r * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4f8a56';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.22, y - r * 2.6, r * 0.36, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // palma: tronco curvo e foglie a ventaglio
  ctx.strokeStyle = '#8a6a44';
  ctx.lineWidth = Math.max(1.2, r * 0.22);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + r * 0.35, y - r * 0.9, x + r * 0.2, y - r * 1.8);
  ctx.stroke();
  ctx.fillStyle = '#3f7f4e';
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
  ctx.fillStyle = '#5f9e62';
  ctx.beginPath();
  ctx.arc(x + r * 0.2, y - r * 1.8, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  void zoom;
}
