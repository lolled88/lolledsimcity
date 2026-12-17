import { CODE, CODE_BUILDING, isZoneCode, zoneOfCode, type City } from '@/game/city';
import { buildingType } from '@/game/buildingTypes';
import { MAP_W, MAP_H } from '@/game/constants';
import { T, tileElevation } from '@/game/terrain';
import {
  armPoint, cornerLifts, crosswalk, isLifted, laneArms, NO_LIFT,
  surfacePoint, surfaceRect, wallFace,
} from '@/game/roadPaint';
import { hash2i } from '@/game/rng';
import { blockOrigin, pickTile, rotateTile, unrotateTile } from '@/game/view';
import type { GridSnapshot, ZoneType } from '@/game/types';
import { getBuildingSprite, getCustomBuildingSprite, getFarmSprite, getLotSprite, getZoneSprite, HA, HB, type Sprite } from './sprites';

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

export type OverlayKind = 'none' | 'pol' | 'lv' | 'tr' | 'rci' | 'net' | 'aura';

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
  aura?: number;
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
  /** anteprima del trascinamento in corso (linea o rettangolo) */
  ghost?: TileCoord[] | null;
  /** rotazione della vista in passi di 90° (0..3) */
  rot?: number;
  /** vista sotterranea: condutture dell'acqua, linee elettriche e copertura */
  showPipes?: boolean;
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

/** Converte un punto dello schermo (in px CSS del canvas) in tile della mappa (con quota e rotazione). */
export function screenToTile(
  cam: Camera, w: number, h: number, px: number, py: number,
  elevAt?: (row: number, col: number) => number,
  rot = 0,
): TileCoord {
  return pickTile(cam, w, h, HA * cam.zoom, HB * cam.zoom, rot, px, py, elevAt);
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
    /** acqua liscia: colore continuo tra profondo e chiaro, più chiaro vicino alla riva */
    waterStyle: (r: number, c: number, nearLand: boolean, river: boolean): string => {
      const t = 0.5 + 0.28 * Math.sin(r * 0.37 + c * 0.13) + 0.22 * Math.sin(c * 0.29 - r * 0.11 + 1.7);
      const deep: RGB = river ? [44, 104, 162] : [24, 66, 116];
      const mid: RGB = river ? [66, 134, 190] : [38, 92, 148];
      const shal: RGB = river ? [94, 162, 210] : [60, 124, 174];
      let col = mix(deep, mid, Math.max(0, Math.min(1, t)));
      if (nearLand) col = mix(col, shal, 0.6);
      return css(col);
    },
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

/** Quota visiva del piano stradale (per i ponti è l'impalcato alla quota della riva). */
export function roadElevationPx(city: City, r: number, c: number, zoom: number): number {
  return city.roadStep(r, c) * ELEV_STEP * zoom;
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

/**
 * Dimensione del lotto di zona [larghezza (colonne), altezza (righe)]: i lotti
 * crescono con il livello e con il valore del quartiere, con forme rettangolari
 * (2×1, 1×2, 3×2, 2×3, 4×2, 2×4, 4×3, 3×4) oltre ai quadrati fino a 4×4.
 */
function pickLot(lvl: number, value: number, rnd: number): [number, number] {
  const pick = (list: [number, number][]): [number, number] =>
    list[Math.min(list.length - 1, Math.floor(rnd * list.length))];
  if (lvl >= 4) {
    return pick(value >= 0.55
      ? [[4, 4], [4, 3], [3, 4], [4, 2], [2, 4], [3, 3], [4, 4]]
      : [[3, 3], [4, 2], [2, 4], [3, 2], [2, 3], [2, 2]]);
  }
  if (lvl === 3) {
    return pick(value >= 0.5
      ? [[3, 3], [3, 2], [2, 3], [4, 2], [2, 4], [3, 1], [1, 3]]
      : [[2, 2], [3, 2], [2, 3], [3, 1], [1, 3]]);
  }
  if (lvl === 2) {
    return pick(value >= 0.55
      ? [[2, 2], [3, 2], [2, 3], [2, 1], [1, 2]]
      : [[1, 1], [2, 1], [1, 2], [2, 2]]);
  }
  return rnd < 0.62 ? [1, 1] : rnd < 0.81 ? [2, 1] : [1, 2];
}

export function drawScene(ctx: CanvasRenderingContext2D, input: DrawInput) {
  const { city, cam, width: w, height: h, grid, overlay } = input;
  const rot = (((input.rot ?? 0) % 4) + 4) % 4;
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
  const maxAura = input.overlayMax.aura || 1;
  const ovAlpha = (v: number) => 0.08 + Math.min(0.62, Math.round(Math.max(0, Math.min(1, v)) * 7) * 0.088);

  // accessori in coordinate ruotate (schermo): il tile del mondo si ottiene con unrotateTile
  const worldAt = (R: number, C: number): number => {
    if (R < 0 || C < 0 || R >= MAP_W || C >= MAP_W) return -1;
    const [wr, wc] = unrotateTile(rot, R, C);
    return wr * MAP_W + wc;
  };
  const isRoadR = (R: number, C: number) => {
    const j = worldAt(R, C);
    return j >= 0 && types[j] === CODE.road;
  };
  const terrainR = (R: number, C: number) => {
    const j = worldAt(R, C);
    return j >= 0 ? tiles[j] : T.GRASS;
  };
  const stepR = (R: number, C: number, fallback: number) => {
    const j = worldAt(R, C);
    if (j < 0) return fallback;
    const tt = tiles[j];
    if (tt === T.WATER || tt === T.RIVER) {
      return types[j] === CODE.road ? city.roadStep(Math.floor(j / MAP_W), j % MAP_W) : 0;
    }
    return Math.round(tileElevation(city.terrain.height[j], tt) * ELEV_LEVELS);
  };

  interface Struct {
    r: number;
    c: number;
    /** posizione ruotata (schermo) e tile del mondo per la quota */
    R: number;
    C: number;
    ar: number;
    ac: number;
    depth: number;
    kind: 'zone' | 'building' | 'wire';
    zone?: ZoneType;
    lvl?: number;
    key?: string;
    size?: number;
    customId?: number;
    farm?: boolean;
    /** superficie del lotto di zona: larghezza (colonne) e altezza (righe) */
    lotW?: number;
    lotH?: number;
  }
  const structs: Struct[] = [];
  const claimed = new Set<number>();

  // ======================================================== passaggio terreno
  for (let s = sMin; s <= sMax; s++) {
    for (let d = dMax; d >= dMin; d--) {
      if (((s + d) & 1) !== 0) continue;
      const R = (s - d) >> 1;
      const C = (s + d) >> 1;
      if (R < 0 || R >= MAP_W || C < 0 || C >= MAP_W) continue;
      const [r, c] = unrotateTile(rot, R, C);
      const i = r * MAP_W + c;
      const t = tiles[i];
      const step = elevSteps(city, r, c);
      const sx = w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha;
      const sy = h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - step * ELEV_STEP * zoom;
      const variant = Math.min(3, Math.floor(hash2i(c, r, 5) * 4));
      const hk = Math.max(0, Math.min(11, Math.round(city.terrain.height[i] * 11)));
      const gha = ha + 0.6;
      const ghb = hb + 0.4;
      const code = types[i];
      const isW = t === T.WATER || t === T.RIVER;
      const isLandNeighbor = (RR: number, CC: number) => {
        const nt = terrainR(RR, CC);
        return nt !== T.WATER && nt !== T.RIVER;
      };

      // --- facciate verticali (terrazze) verso i vicini più bassi in primo piano
      const frontR = stepR(R + 1, C, step);
      const frontC = stepR(R, C + 1, step);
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
        const edge0 = isLandNeighbor(R - 1, C);
        const edge3 = isLandNeighbor(R, C - 1);
        const edge2 = isLandNeighbor(R + 1, C);
        const edge1 = isLandNeighbor(R, C + 1);
        const landNear = t === T.WATER && (edge0 || edge3 || edge2 || edge1);
        ctx.fillStyle = pal.waterStyle(r, c, landNear, t === T.RIVER);
        diamond(ctx, sx, sy, gha, ghb);
        ctx.fill();
        // riflesso morbido e onde lunghe (posizione legata al tile: continua tra i tile)
        const ph = r * 0.9 + c * 0.35;
        const shimmer = 0.05 + 0.05 * Math.sin(ph * 1.7);
        ctx.fillStyle = `rgba(226, 244, 255, ${Math.max(0, shimmer).toFixed(3)})`;
        quad(ctx, [[sx - ha * 0.55, sy - hb * 0.05], [sx + ha * 0.05, sy - hb * 0.42], [sx + ha * 0.55, sy - hb * 0.05], [sx - ha * 0.05, sy + hb * 0.32]]);
        ctx.fill();
        if (hash2i(c, r, 5) > 0.55) {
          ctx.strokeStyle = 'rgba(214, 238, 255, 0.18)';
          ctx.lineWidth = Math.max(1, 1.3 * zoom);
          const wx = (hash2i(c, r, 7) - 0.5) * ha * 0.5;
          const wy = (hash2i(c, r, 9) - 0.5) * hb * 0.5;
          ctx.beginPath();
          ctx.moveTo(sx + wx - ha * 0.3, sy + wy);
          ctx.quadraticCurveTo(sx + wx, sy + wy - hb * 0.22, sx + wx + ha * 0.3, sy + wy);
          ctx.stroke();
        }
        // battigia: bordo chiaro lungo le rive
        ctx.strokeStyle = 'rgba(226, 244, 255, 0.6)';
        ctx.lineWidth = Math.max(1.2, 2.2 * zoom);
        if (edge0) line(ctx, sx, sy - hb, sx + ha, sy);
        if (edge3) line(ctx, sx - ha, sy, sx, sy - hb);
        if (edge2) line(ctx, sx - ha, sy, sx, sy + hb);
        if (edge1) line(ctx, sx, sy + hb, sx + ha, sy);
      } else {
        if (t === T.SNOW) ctx.fillStyle = pal.snowRamp[hk];
        else if (t === T.ROCK) ctx.fillStyle = pal.rockRamp[hk];
        else if (t === T.SAND) ctx.fillStyle = pal.sandRamp[5 + (variant & 1)];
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
          const horiz = terrainR(R, C - 1) === T.HIGHWAY || terrainR(R, C + 1) === T.HIGHWAY;
          const vert = terrainR(R - 1, C) === T.HIGHWAY || terrainR(R + 1, C) === T.HIGHWAY;
          ctx.strokeStyle = 'rgba(244, 208, 96, 0.85)';
          ctx.lineWidth = Math.max(1.4, 2.2 * zoom);
          ctx.setLineDash([6 * zoom, 6 * zoom]);
          if (horiz) line(ctx, sx - ha * 0.5, sy - hb * 0.5, sx + ha * 0.5, sy + hb * 0.5);
          if (vert) line(ctx, sx + ha * 0.5, sy - hb * 0.5, sx - ha * 0.5, sy + hb * 0.5);
          ctx.setLineDash([]);
        } else if (t === T.RAIL) {
          const horiz = terrainR(R, C - 1) === T.RAIL || terrainR(R, C + 1) === T.RAIL;
          const vert = terrainR(R - 1, C) === T.RAIL || terrainR(R + 1, C) === T.RAIL;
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

      // --- urban roads: inclined ramps/bridges, sidewalks, asphalt, markings
      if (code === CODE.road) {
        const conn = [isRoadR(R - 1, C), isRoadR(R, C + 1), isRoadR(R + 1, C), isRoadR(R, C - 1)];
        const degree = conn.filter(Boolean).length;
        const bridge = t === T.WATER || t === T.RIVER;
        // quota del piano stradale: per i ponti è l'impalcato alla quota della riva più alta
        const surfaceStep = bridge ? city.roadStep(r, c) : step;
        const stamp = { sx, sy: sy - (surfaceStep - step) * ELEV_STEP * zoom, ha, hb };
        // rampa/ponte obliquo verso le strade vicine più alte
        const nSteps: [number, number, number, number] = [
          stepR(R - 1, C, surfaceStep), stepR(R, C + 1, surfaceStep),
          stepR(R + 1, C, surfaceStep), stepR(R, C - 1, surfaceStep),
        ];
        const lift = cornerLifts(surfaceStep, conn, nSteps, ELEV_STEP * zoom);
        const lifted = isLifted(lift);
        const sp = (a: number, b: number) => surfacePoint(stamp, lift, a, b);
        const sp0 = (a: number, b: number) => surfacePoint(stamp, NO_LIFT, a, b);
        const poly = (pts: { x: number; y: number }[]) => quad(ctx, pts.map((p) => [p.x, p.y] as P));
        const rect = (a0: number, b0: number, a1: number, b1: number) => poly(surfaceRect(stamp, lift, a0, b0, a1, b1));

        // muro di sostegno verso i vicini più bassi che non sono strade
        const wall = (k: number, drop: number, left: boolean) => {
          const [a, b, b2, a2] = wallFace(stamp, k, drop);
          ctx.fillStyle = left ? pal.retainL : pal.retainR;
          poly([a, b, b2, a2]);
          ctx.fill();
          ctx.fillStyle = left ? pal.sidewalkWallL : pal.sidewalkWallR;
          poly([a, b, { x: b.x, y: b.y + drop * 0.34 }, { x: a.x, y: a.y + drop * 0.34 }]);
          ctx.fill();
          ctx.strokeStyle = 'rgba(60, 54, 46, 0.32)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          for (const v of [0.34, 0.67]) line(ctx, a.x, a.y + drop * v, b.x, b.y + drop * v);
        };
        if (!conn[2] && dropL > 0.2) wall(2, dropL, true);
        if (!conn[1] && dropR > 0.2) wall(1, dropR, false);

        // sponde della rampa/ponte: pareti verticali sotto i bordi sollevati
        const skirt = (
          p1: { x: number; y: number }, p2: { x: number; y: number },
          b1: { x: number; y: number }, b2: { x: number; y: number }, left: boolean,
        ) => {
          ctx.fillStyle = left ? pal.sidewalkWallL : pal.sidewalkWallR;
          poly([p1, p2, b2, b1]);
          ctx.fill();
          ctx.strokeStyle = pal.curb;
          ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
          line(ctx, p1.x, p1.y, p2.x, p2.y);
          ctx.strokeStyle = 'rgba(30, 34, 40, 0.32)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          line(ctx, b1.x, b1.y, b2.x, b2.y);
        };
        if (lifted) {
          if (lift.right > 0.2 || lift.bottom > 0.2) skirt(sp(0, 1), sp(1, 1), sp0(0, 1), sp0(1, 1), false);
          if (lift.bottom > 0.2 || lift.left > 0.2) skirt(sp(1, 1), sp(1, 0), sp0(1, 1), sp0(1, 0), true);
        }

        if (bridge) {
          const drop = (surfaceStep - step) * ELEV_STEP * zoom; // impalcato sopra l'acqua
          const alongC = isRoadR(R, C - 1) || isRoadR(R, C + 1);
          const alongR = isRoadR(R - 1, C) || isRoadR(R + 1, C);
          // piloni sotto l'impalcato (uno ogni due tile)
          if (drop > 0.5 && ((R + C) & 1) === 0) {
            const pillars = alongC
              ? [[0.08, 0.5], [0.92, 0.5]]
              : alongR ? [[0.5, 0.08], [0.5, 0.92]] : [];
            for (const [pa, pb] of pillars) {
              const top = sp(pa, pb);
              const pw = Math.max(1.1, ha * 0.09);
              ctx.fillStyle = 'rgba(8, 22, 40, 0.3)';
              ctx.beginPath();
              ctx.ellipse(top.x + 2 * zoom, top.y + drop, pw * 1.7, pw * 0.8, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = pal.sidewalkWallR;
              quad(ctx, [[top.x - pw, top.y + 1], [top.x - pw * 0.1, top.y + 1], [top.x - pw * 0.1, top.y + drop], [top.x - pw, top.y + drop]]);
              ctx.fill();
              ctx.fillStyle = pal.sidewalkWallL;
              quad(ctx, [[top.x - pw * 0.1, top.y + 1], [top.x + pw, top.y + 1], [top.x + pw, top.y + drop], [top.x - pw * 0.1, top.y + drop]]);
              ctx.fill();
            }
          }
          // fascia laterale dell'impalcato lungo il lato visibile
          const th = Math.max(2.2, 3.2 * zoom);
          const side = alongR ? [sp(0, 1), sp(1, 1)] : [sp(1, 1), sp(1, 0)];
          ctx.fillStyle = alongR ? pal.sidewalkWallR : pal.sidewalkWallL;
          poly([side[0], side[1], { x: side[1].x, y: side[1].y + th }, { x: side[0].x, y: side[0].y + th }]);
          ctx.fill();
          ctx.strokeStyle = 'rgba(30, 34, 40, 0.45)';
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          line(ctx, side[0].x, side[0].y + th, side[1].x, side[1].y + th);
          // ringhiere lungo i due lati dell'impalcato
          ctx.strokeStyle = 'rgba(236, 240, 244, 0.95)';
          ctx.lineWidth = Math.max(1.1, 1.8 * zoom);
          const rail = (a0: number, b0: number, a1: number, b1: number) => {
            const p = sp(a0, b0), q = sp(a1, b1);
            line(ctx, p.x, p.y, q.x, q.y);
          };
          if (alongC) {
            rail(0.08, 0.03, 0.08, 0.97);
            rail(0.92, 0.03, 0.92, 0.97);
          } else if (alongR) {
            rail(0.03, 0.08, 0.97, 0.08);
            rail(0.03, 0.92, 0.97, 0.92);
          }
        }
        // marciapiede / impalcato di base
        ctx.fillStyle = pal.sidewalk;
        rect(-0.012, -0.012, 1.012, 1.012);
        ctx.fill();

        // cordolo lungo gli archi senza continuazione stradale
        ctx.strokeStyle = pal.curb;
        ctx.lineWidth = Math.max(1, 1.6 * zoom);
        if (!bridge) {
          const corners: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
          for (let k = 0; k < 4; k++) {
            if (conn[k]) continue;
            const c1 = corners[k];
            const c2 = corners[(k + 1) % 4];
            const p1 = sp(c1[0], c1[1]);
            const p2 = sp(c2[0], c2[1]);
            line(ctx, p1.x, p1.y, p2.x, p2.y);
          }
        }

        if (degree === 0) {
          ctx.fillStyle = pal.asphalt;
          rect(0.29, 0.29, 0.71, 0.71);
          ctx.fill();
        } else {
          // bracci dell'asfalto verso gli archi collegati
          for (const arm of laneArms(conn)) {
            const { k, a0, b0, a1, b1 } = arm;
            ctx.fillStyle = pal.asphalt;
            rect(a0, b0, a1, b1);
            ctx.fill();
            // bordi scuri tra asfalto e marciapiede (solo i lati lunghi)
            ctx.strokeStyle = 'rgba(30, 34, 40, 0.55)';
            ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
            const e1 = sp(a0, b0), e2 = sp(a1, b0), e3 = sp(a0, b1), e4 = sp(a1, b1);
            if (k % 2 === 0) {
              line(ctx, e1.x, e1.y, e2.x, e2.y);
              line(ctx, e3.x, e3.y, e4.x, e4.y);
            } else {
              line(ctx, e1.x, e1.y, e3.x, e3.y);
              line(ctx, e2.x, e2.y, e4.x, e4.y);
            }
            // strisce pedonali agli incroci (3 o 4 bracci)
            if (degree >= 3) {
              ctx.strokeStyle = 'rgba(240, 240, 236, 0.82)';
              ctx.lineWidth = Math.max(1.1, 2.2 * zoom);
              for (const [p0, p1] of crosswalk(stamp, lift, k, 4)) line(ctx, p0.x, p0.y, p1.x, p1.y);
            }
          }
          // incrocio al centro e segnaletica di mezzeria
          ctx.fillStyle = pal.asphalt;
          rect(0.39, 0.39, 0.61, 0.61);
          ctx.fill();
          ctx.strokeStyle = 'rgba(244, 226, 150, 0.82)';
          ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
          const opposite = (conn[0] && conn[2]) || (conn[1] && conn[3]);
          if (degree === 2 && opposite) {
            // strada dritta: mezzeria da un arco all'altro passando per il centro
            const alongC = conn[1] && conn[3];
            const p1 = alongC ? sp(0.5, 0) : sp(0, 0.5);
            const p2 = alongC ? sp(0.5, 1) : sp(1, 0.5);
            ctx.setLineDash([5 * zoom, 4 * zoom]);
            line(ctx, p1.x, p1.y, p2.x, p2.y);
            ctx.setLineDash([]);
          } else if (degree === 2) {
            // angolo: mezzeria curva tra i due archi aperti
            const open: number[] = [];
            for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
            const p1 = armPoint(stamp, lift, open[0], 0, 0);
            const p2 = armPoint(stamp, lift, open[1], 0, 0);
            const pc = sp(0.5, 0.5);
            ctx.setLineDash([3.5 * zoom, 3.5 * zoom]);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.quadraticCurveTo(pc.x, pc.y, p2.x, p2.y);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (degree === 1) {
            // vicolo cieco: mezzeria dal bordo al centro
            const k = conn.findIndex(Boolean);
            const p1 = armPoint(stamp, lift, k, 0, 0);
            const pc = sp(0.5, 0.5);
            ctx.setLineDash([5 * zoom, 4 * zoom]);
            line(ctx, p1.x, p1.y, pc.x, pc.y);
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
        else if (overlay === 'aura') {
          a = ovAlpha(Math.max(0, grid.aura?.[gi] ?? 0) / maxAura);
          col = (grid.aura?.[gi] ?? 0) < 0 ? 'rgba(244,63,94,' : 'rgba(244,114,182,';
        }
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
          for (const [dR, dC] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
            const RR = R + dR, CC = C + dC;
            const j = worldAt(RR, CC);
            if (j < 0 || types[j] !== CODE.pipe) continue;
            const [wr, wc] = unrotateTile(rot, RR, CC);
            const nx = w / 2 + ((CC - cam.cx) - (RR - cam.cy)) * ha;
            const ny = h / 2 + ((CC - cam.cx) + (RR - cam.cy)) * hb - tileElevationPx(city, wr, wc, zoom);
            line(ctx, sx, sy, nx, ny);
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
            structs.push({ r, c, R, C, ar: r, ac: c, depth: s, kind: 'zone', zone, lvl, farm });
          } else {
            // lotti di superficie variabile: rettangoli e quadrati fino a 4×4,
            // più grandi dove il quartiere è di pregio
            const value = city.valueAt(r, c);
            const want = pickLot(lvl, value, hash2i(c, r, 79));
            const trySize = (ww: number, hh: number) => {
              if (ww < 1 || hh < 1 || r + hh > MAP_H || c + ww > MAP_W) return false;
              for (let dy = 0; dy < hh; dy++) for (let dx = 0; dx < ww; dx++) {
                const j = (r + dy) * MAP_W + c + dx;
                if (claimed.has(j) || types[j] !== code || city.levelOf(j) <= 0) return false;
              }
              // i lotti enormi nascono solo nelle zone di pregio
              if (ww * hh > 6 && value < 0.34) return false;
              if (ww * hh > 9 && value < 0.5) return false;
              return true;
            };
            let lotW = 1;
            let lotH = 1;
            const tries: [number, number][] = [
              [want[0], want[1]],
              [Math.min(want[0], 3), Math.min(want[1], 3)],
              [Math.min(want[0], 2), Math.min(want[1], 2)],
              [2, 2], [2, 1], [1, 2], [1, 1],
            ];
            for (const [ww, hh] of tries) {
              if (trySize(ww, hh)) { lotW = ww; lotH = hh; break; }
            }
            if (lotW > 1 || lotH > 1) {
              for (let dy = 0; dy < lotH; dy++) for (let dx = 0; dx < lotW; dx++) claimed.add((r + dy) * MAP_W + c + dx);
              const [R0, C0] = blockOrigin(rot, r, c, lotH, lotW);
              const [ar, ac] = unrotateTile(rot, R0, C0);
              structs.push({
                r, c, R: R0, C: C0, ar, ac, depth: R0 + C0 + lotW + lotH - 2,
                kind: 'zone', zone, lvl, lotW, lotH,
              });
            } else {
              claimed.add(i);
              structs.push({ r, c, R, C, ar: r, ac: c, depth: s, kind: 'zone', zone, lvl });
            }
          }
        }
      } else if (code === CODE.wire) {
        structs.push({ r, c, R, C, ar: r, ac: c, depth: s, kind: 'wire' });
      } else if (code >= 7) {
        const bld = city.buildings.get(i);
        if (bld) {
          const size = bld.bt.size;
          const [R0, C0] = blockOrigin(rot, r, c, size);
          const [ar, ac] = unrotateTile(rot, R0, C0);
          structs.push({ r, c, R: R0, C: C0, ar, ac, depth: R0 + C0 + (size - 1) * 2, kind: 'building', key: bld.key, size, customId: bld.customId });
        }
      }
    }
  }

  // ====================================================== passaggio strutture
  structs.sort((p, q) => p.depth - q.depth || p.R - q.R || p.C - q.C);
  for (const st of structs) {
    const sx = w / 2 + ((st.C - cam.cx) - (st.R - cam.cy)) * ha;
    const sy = h / 2 + ((st.C - cam.cx) + (st.R - cam.cy)) * hb - tileElevationPx(city, st.ar, st.ac, zoom);
    if (st.kind === 'wire') {
      blit(ctx, getBuildingSprite('wire', 1), sx, sy, zoom);
    } else if (st.kind === 'zone' && st.zone) {
      // 16 edifici diversi per zona e livello: 8 stili x 2 fasce di pregio; il
      // valore del quartiere decide se cresce la versione modesta o quella ricca
      const value = city.valueAt(st.r, st.c);
      const baseV = Math.floor(hash2i(st.c, st.r, 31) * 8);
      const richP = value <= 0.34 ? 0 : value >= 0.62 ? 1 : (value - 0.34) / 0.28;
      const variant = baseV + (hash2i(st.c, st.r, 33) < richP ? 8 : 0);
      if (st.farm) {
        blit(ctx, getFarmSprite(st.lvl ?? 1, Math.floor(hash2i(st.c, st.r, 31) * 4)), sx, sy, zoom);
      } else if (st.lotW && st.lotH && (st.lotW > 1 || st.lotH > 1)) {
        // in vista ruotata di 90° il rettangolo scambia larghezza e altezza
        const sw = rot % 2 === 0 ? st.lotW : st.lotH;
        const sh = rot % 2 === 0 ? st.lotH : st.lotW;
        const lotCx = sx + ((sw - sh) / 2) * ha;
        const lotCy = sy + ((sw + sh - 2) / 2) * hb;
        blit(ctx, getLotSprite(st.zone, st.lvl ?? 1, sw, variant, sh), lotCx, lotCy, zoom);
      } else {
        blit(ctx, getZoneSprite(st.zone, st.lvl ?? 1, variant), sx, sy, zoom);
      }
    } else if (st.kind === 'building' && st.key) {
      const n = st.size ?? 1;
      const cb = st.customId !== undefined ? city.customBuildings[st.customId] : undefined;
      if (cb) {
        blit(ctx, getCustomBuildingSprite(cb.color, cb.accent, cb.height, cb.size, cb.id), sx, sy + (n - 1) * hb, zoom);
      } else {
        blit(ctx, getBuildingSprite(st.key, n), sx, sy + (n - 1) * hb, zoom);
      }
    }
  }

  // ------------------------------------------------- cartelli dei collegamenti
  for (const cn of city.connections) {
    const t = cn.tiles[0];
    if (!t || t.row < 0 || t.col < 0 || t.row >= MAP_H || t.col >= MAP_W) continue;
    const name = cn.neighborName ?? (cn.dir === 'N' ? 'North city' : cn.dir === 'S' ? 'South city' : cn.dir === 'E' ? 'East city' : 'West city');
    const [hR, hC] = rotateTile(rot, t.row, t.col);
    const sx = w / 2 + ((hC - cam.cx) - (hR - cam.cy)) * ha;
    const sy = h / 2 + ((hC - cam.cx) + (hR - cam.cy)) * hb - tileElevationPx(city, t.row, t.col, zoom);
    if (sx < -90 * zoom || sx > w + 90 * zoom || sy < -40 || sy > h + 80 * zoom) continue;
    drawConnectionSign(ctx, sx, sy, name, cn.kind, zoom, cn.incoming === true);
  }

  // --------------------------------------- vista sotterranea delle condutture
  if (input.showPipes) {
    const layers = city.siteLayers();
    ctx.fillStyle = 'rgba(5, 9, 18, 0.64)';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const screenAt = (R: number, C: number, r: number, c: number) => ({
      x: w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha,
      y: h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - tileElevationPx(city, r, c, zoom),
    });
    // copertura: zone con acqua (azzurro) e zone senza acqua (rosso)
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= MAP_W || C < 0 || C >= MAP_W) continue;
        const [r, c] = unrotateTile(rot, R, C);
        const i = r * MAP_W + c;
        if (!isZoneCode(types[i])) continue;
        const p = screenAt(R, C, r, c);
        if (p.x < -ha * 2 || p.x > w + ha * 2 || p.y < -hb * 2 || p.y > h + hb * 4) continue;
        const ok = layers.watered[i] === 1;
        ctx.fillStyle = ok ? 'rgba(64, 190, 255, 0.24)' : 'rgba(255, 96, 96, 0.16)';
        diamond(ctx, p.x, p.y, ha * 0.94, hb * 0.94);
        ctx.fill();
        ctx.strokeStyle = ok ? 'rgba(126, 220, 255, 0.92)' : 'rgba(255, 128, 128, 0.9)';
        ctx.lineWidth = Math.max(1, 1.5 * zoom);
        ctx.stroke();
      }
    }
    // condutture: alone di copertura (ellisse isometrica) e tratto tra i tile
    const pipeLinks: [number, number, number, number][] = [];
    const wireLinks: [number, number, number, number][] = [];
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= MAP_W || C < 0 || C >= MAP_W) continue;
        const [r, c] = unrotateTile(rot, R, C);
        const i = r * MAP_W + c;
        const code = types[i];
        const key = code >= 7 ? CODE_BUILDING.get(code) : undefined;
        const isPipe = code === CODE.pipe;
        const isWire = code === CODE.wire;
        const isWaterB = key === 'water' || key === 'pump';
        const isPowerB = key === 'tower' || key === 'coal' || key === 'oil' || key === 'gas' || key === 'nuclear' || key === 'fusion' || key === 'fusion_plant' || key === 'wind' || key === 'solar';
        if (!isPipe && !isWire && !isWaterB && !isPowerB) continue;
        const p = screenAt(R, C, r, c);
        if (p.x < -ha * 8 || p.x > w + ha * 8 || p.y < -hb * 8 || p.y > h + hb * 10) continue;
        if (isWaterB || isPowerB) {
          // raggio di copertura reale dell'impianto (in tile), ellisse isometrica
          const bt = buildingType(key);
          const rad = Math.max(3, bt.radius);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(1, HB / HA);
          const rr = rad * ha;
          const gr = ctx.createRadialGradient(0, 0, Math.max(2, rr * 0.08), 0, 0, rr);
          if (isWaterB) {
            gr.addColorStop(0, 'rgba(72, 196, 255, 0.26)');
            gr.addColorStop(0.7, 'rgba(72, 196, 255, 0.10)');
            gr.addColorStop(1, 'rgba(72, 196, 255, 0)');
          } else {
            gr.addColorStop(0, 'rgba(255, 208, 92, 0.24)');
            gr.addColorStop(0.7, 'rgba(255, 208, 92, 0.09)');
            gr.addColorStop(1, 'rgba(255, 208, 92, 0)');
          }
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isWaterB ? 'rgba(126, 220, 255, 0.55)' : 'rgba(255, 222, 132, 0.5)';
          ctx.lineWidth = Math.max(1, 1.4 * zoom);
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (isPipe || isWire) {
          // alone locale: la conduttura copre i tile adiacenti
          ctx.fillStyle = isPipe ? 'rgba(72, 190, 255, 0.12)' : 'rgba(255, 208, 92, 0.10)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, ha * 2.2, hb * 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
          // collegamenti ai 4 vicini della stessa rete
          for (const [dR, dC] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
            const RR = R + dR;
            const CC = C + dC;
            if (RR < 0 || CC < 0 || RR >= MAP_W || CC >= MAP_W) continue;
            const [nr, nc] = unrotateTile(rot, RR, CC);
            const nj = nr * MAP_W + nc;
            if (types[nj] !== code) continue;
            const q = screenAt(RR, CC, nr, nc);
            (isPipe ? pipeLinks : wireLinks).push([p.x, p.y, q.x, q.y]);
          }
        }
      }
    }
    const strokeNet = (links: [number, number, number, number][], style: string, width: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of links) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
      ctx.stroke();
    };
    strokeNet(pipeLinks, 'rgba(24, 110, 170, 0.9)', Math.max(3, 5 * zoom));
    strokeNet(pipeLinks, 'rgba(126, 222, 255, 0.98)', Math.max(1.5, 2.4 * zoom));
    strokeNet(wireLinks, 'rgba(120, 84, 20, 0.9)', Math.max(2, 3.4 * zoom));
    strokeNet(wireLinks, 'rgba(255, 220, 120, 0.95)', Math.max(1, 1.6 * zoom));
    // nodi delle condutture
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= MAP_W || C < 0 || C >= MAP_W) continue;
        const [r, c] = unrotateTile(rot, R, C);
        const i = r * MAP_W + c;
        const code = types[i];
        if (code !== CODE.pipe && code !== CODE.wire) continue;
        const p = screenAt(R, C, r, c);
        if (p.x < -ha || p.x > w + ha || p.y < -hb || p.y > h + hb * 2) continue;
        ctx.fillStyle = code === CODE.pipe ? '#8ee0ff' : '#ffe08a';
        ctx.strokeStyle = code === CODE.pipe ? '#1a6fa8' : '#a06c1a';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, 3.2 * zoom), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    // anteprima delle condutture in posa: alone di copertura e tratto
    if (input.ghost && input.ghost.length > 0) {
      for (const g of input.ghost) {
        if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
        const [gR, gC] = rotateTile(rot, g.row, g.col);
        const p = screenAt(gR, gC, g.row, g.col);
        ctx.fillStyle = 'rgba(72, 190, 255, 0.16)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, ha * 2.2, hb * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(126, 222, 255, 0.95)';
        ctx.strokeStyle = '#1a6fa8';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, 3.4 * zoom), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------- cursore del tile
  if (input.hover) {
    const { row, col } = input.hover;
    if (row >= 0 && col >= 0 && row < MAP_H && col < MAP_W) {
      const [hR, hC] = rotateTile(rot, row, col);
      const sx = w / 2 + ((hC - cam.cx) - (hR - cam.cy)) * ha;
      const sy = h / 2 + ((hC - cam.cx) + (hR - cam.cy)) * hb - tileElevationPx(city, row, col, zoom);
      ctx.strokeStyle = '#ffe36a';
      ctx.lineWidth = Math.max(2, 2.6 * zoom);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 4;
      diamond(ctx, sx, sy, ha * 0.97, hb * 0.97);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // ------------------------------------------- anteprima del trascinamento
  if (input.ghost && input.ghost.length > 0) {
    ctx.fillStyle = 'rgba(255, 227, 106, 0.26)';
    ctx.strokeStyle = 'rgba(255, 227, 106, 0.92)';
    ctx.lineWidth = Math.max(1, 1.4 * zoom);
    for (const g of input.ghost) {
      if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
      const [gR, gC] = rotateTile(rot, g.row, g.col);
      const gsx = w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha;
      const gsy = h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, g.row, g.col, zoom);
      diamond(ctx, gsx, gsy, ha * 0.94, hb * 0.94);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Cartello al confine con il nome della città collegata (strada, corrente o acqua). */
function drawConnectionSign(
  ctx: CanvasRenderingContext2D, x: number, y: number, name: string, kind: string, zoom: number, incoming: boolean,
) {
  const k = Math.max(0.55, Math.min(1.5, zoom));
  const postH = 26 * k;
  const fs = Math.max(7, 10 * k);
  ctx.save();
  ctx.font = `700 ${fs}px system-ui, sans-serif`;
  const text = name.length > 18 ? `${name.slice(0, 17)}…` : name;
  const tw = Math.min(130 * k, Math.max(38 * k, ctx.measureText(text).width + 13 * k));
  const bh = Math.max(13, 16 * k);
  const bx = x - tw / 2;
  const by = y - postH - bh;
  // palo e piastra di base
  ctx.fillStyle = 'rgba(10, 16, 26, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 2 * k, y + 1, 7 * k, 3 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4f58';
  ctx.fillRect(x - Math.max(1, 1.6 * k), by + bh, Math.max(2, 2.6 * k), postH + bh);
  // pannello
  ctx.fillStyle = incoming ? '#e9f2fc' : '#f5e6b8';
  ctx.strokeStyle = kind === 'road' ? '#2f6496' : kind === 'wire' ? '#a87a1e' : '#1f7aa8';
  ctx.lineWidth = Math.max(1, 1.7 * k);
  roundRectPath(ctx, bx, by, tw, bh, 3.2 * k);
  ctx.fill();
  ctx.stroke();
  // bordo interno e icona del tipo di collegamento
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = Math.max(0.6, 0.9 * k);
  roundRectPath(ctx, bx + 1.6 * k, by + 1.6 * k, tw - 3.2 * k, bh - 3.2 * k, 2.2 * k);
  ctx.stroke();
  ctx.fillStyle = kind === 'road' ? '#2f6496' : kind === 'wire' ? '#a87a1e' : '#1f7aa8';
  ctx.fillRect(bx + 4 * k, by + bh / 2 - 1.2 * k, 2.2 * k, 2.4 * k);
  ctx.fillStyle = '#1b2a47';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 2.6 * k, by + bh / 2 + 0.5, tw - 12 * k);
  ctx.restore();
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
