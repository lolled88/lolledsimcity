import {
  CODE_BUILDING, ROAD_CODES, isDriveCode, isRoadCode, isSpecialCode, isZoneCode, roadKindOf, specialOfCode, zoneOfCode,
  type City, type CustomBuilding, type SpecialKind,
} from '@/game/city';
import { buildingType } from '@/game/buildingTypes';
import { baseKeyOf } from '@/game/buildingStyles';
import { MAP_W, MAP_H } from '@/game/constants';
import { T, tileElevation } from '@/game/terrain';
import {
  armPoint, cornerLifts, crosswalk, isLifted, laneArms, NO_LIFT,
  surfacePoint, surfaceRect, wallFace, type CornerLifts, type TileStamp,
} from '@/game/roadPaint';
import { hash2i } from '@/game/rng';
import { lotCandidates, lotTileFits } from '@/game/lots';
import type { OverlayKind } from '@/game/minimap';
import { blockOrigin, pickTile, rotateTile, unrotateTile, viewRows, viewCols } from '@/game/view';
import type { BuildingKey, GridSnapshot, ZoneType } from '@/game/types';
import { getBuildingSprite, getCustomBuildingSprite, getDesignSprite, getFarmSprite, getLotSprite, getZoneSprite, buildingRise, HA, HB, type Sprite } from './sprites';
import { zoneFarm, zoneLook } from './zoneLook';
import { DETAILS, EFFECTS, FEEDBACK, ISO, LANDSCAPE, MIX, NIGHT, PALETTE, RENDER_QUALITY, SHADOW, SPRITE_LOD } from '@/game/renderSpec';
import {
  drawBush, drawGiantTree, drawSpeciesTree, getGroundSprite, getTreeSprite, groundSpritesFor, treeSpriteVariant,
  type GroundKind, type TreeKind, type TreeSpecies,
} from './terrainSprites';
import { getRoadSprite, roadSpritesFor, roadSpriteVariant, roadWearBucket } from './roadSprites';
import { qualityLevel } from './renderQuality';

// ---------------------------------------------------------------------------
// Renderer isometrico 2:1 stile SimCity 3000: tile 64×32, rilievo a terrazze,
// strade con marciapiedi e corsie, alberi, acqua con costa, sprite dettagliati
// pre-renderizzati (edifici, zone, reti) ordinati per profondità.
// ---------------------------------------------------------------------------

export const TW = ISO.tileW;
export const TH = ISO.tileH;
export const MIN_ZOOM = ISO.minZoom;
export const MAX_ZOOM = ISO.maxZoom;
const ELEV_STEP = ISO.elevStep;
const ELEV_LEVELS = ISO.elevLevels;

export type { OverlayKind };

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
  rciR?: number;
  rciC?: number;
  rciI?: number;
  aura?: number;
  crime?: number;
  dens?: number;
  power?: number;
  flam?: number;
  water?: number;
  zones?: number;
}

/** Layer visibili nella vista città (cap. 40-43, View City Layers). */
export interface ViewLayers {
  /** strade, superstrade e ferrovie */
  transport: boolean;
  /** linee elettriche */
  wires: boolean;
  /** alberi e foreste */
  flora: boolean;
  /** edifici di zona e lotti */
  zoned: boolean;
  /** edifici non di zona (servizi, impianti, monumenti) */
  buildings: boolean;
  /** zone colorate (anche speciali) */
  zones: boolean;
  /** binari della metropolitana (vista sotterranea) */
  subway: boolean;
  /** tubi dell'acqua (vista sotterranea) */
  pipes: boolean;
}

export interface PreviewInput {
  city: City;
  cam: Camera;
  width: number;
  height: number;
  hover: TileCoord | null;
  /** anteprima del trascinamento in corso (linea o rettangolo) */
  ghost?: TileCoord[] | null;
  /** rotazione della vista in passi di 90° (0..3) */
  rot?: number;
  /** vista sotterranea: condutture dell'acqua, linee elettriche e copertura */
  showPipes?: boolean;
  /** tipo di tile dell'anteprima: decide l'alone mostrato nella vista sotterranea */
  ghostKind?: 'pipe' | 'wire' | 'subway' | 'other';
  /** anteprima dell'edificio da piazzare: impronta a terra n×n, esito e sprite fantasma */
  footprint?: { row: number; col: number; size: number; ok: boolean; key?: string; customId?: number } | null;
  /** trascinamento: true = blu (valido), false = rosso (bloccato), assente = giallo */
  ghostOk?: boolean;
  /** etichetta viva del trascinamento: costo, numero di tile o motivo del divieto */
  ghostInfo?: string;
}

export interface DrawInput extends PreviewInput {
  overlay: OverlayKind;
  grid: GridSnapshot | null;
  overlayMax: OverlayMax;
  gridLines?: boolean;
  /** città vicine nel settore adiacente (per i marcatori sul confine) */
  neighbors?: { sector_x: number; sector_y: number; name?: string; plot_w?: number; plot_h?: number }[];
  /** true per non disegnare anteprima/cursore (la scena base resta in cache) */
  skipPreview?: boolean;
  /** layer visibili (View City Layers); assente = tutti visibili */
  viewLayers?: ViewLayers;
  /** Peek-a-boo (WP-08): true = disegna gli edifici originali ignorando le sostituzioni */
  peekReplacements?: boolean;
  /** punto 6: grado di buio 0..1 (ciclo giorno/notte facoltativo, 0 = giorno) */
  night?: number;
}

/** Sprite di un edificio dell'architetto: progetto a blocchi (WP-08) o progetto semplice. */
function customSprite(cb: CustomBuilding): Sprite {
  return cb.design
    ? getDesignSprite(cb.design, cb.color, cb.accent, cb.height, cb.size, cb.id)
    : getCustomBuildingSprite(cb.color, cb.accent, cb.height, cb.size, cb.id);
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

/** Tinta continua dell'acqua (0..1) per profondità e riflessi: niente mosaico. */
function waterTint(r: number, c: number): number {
  return 0.5 + 0.10 * Math.sin(r * 0.045 + c * 0.03) + 0.08 * Math.sin(c * 0.038 - r * 0.026 + 1.7) +
    0.05 * Math.sin((r + c) * 0.021 + 0.6);
}

function terrainPalette(season: [number, number, number]) {
  const s: RGB = [season[0], season[1], season[2]];
  const grassBase = mix(PALETTE.grass, s, MIX.seasonGrass);
  const dirt = mix(grassBase, PALETTE.dirt, MIX.dirt);
  const ramp = (base: RGB) => Array.from({ length: 12 }, (_, k) => css(scale(base, 0.93 + k * 0.013)));
  return {
    grassRamp: ramp(grassBase),
    forestRamp: ramp(mix(grassBase, PALETTE.forest, MIX.forest)),
    rockRamp: ramp(PALETTE.rock),
    snowRamp: ramp(PALETTE.snow),
    sandRamp: ramp(PALETTE.sand),
    /** acqua liscia: colore continuo tra profondo e chiaro, più chiaro vicino alla riva */
    waterStyle: (r: number, c: number, nearLand: boolean, river: boolean): string => {
      // colore continuo su larga scala: niente mosaico di tile, solo onde morbide
      const t = waterTint(r, c);
      const deep: RGB = river ? PALETTE.riverDeep : PALETTE.waterDeep;
      const mid: RGB = river ? PALETTE.riverMid : PALETTE.waterMid;
      const shal: RGB = river ? PALETTE.riverShallow : PALETTE.waterShallow;
      let col = mix(deep, mid, Math.max(0, Math.min(1, t)));
      if (nearLand) col = mix(col, shal, 0.55);
      return css(col);
    },
    asphalt: css(PALETTE.asphalt),
    asphaltRampL: css(scale(PALETTE.asphalt, 0.92)),
    asphaltRampR: css(scale(PALETTE.asphalt, 0.78)),
    sidewalk: css(PALETTE.sidewalk),
    sidewalkWallL: css(scale(PALETTE.sidewalk, 0.84)),
    sidewalkWallR: css(scale(PALETTE.sidewalk, 0.68)),
    retainL: css(scale(PALETTE.curb, 0.88)),
    retainR: css(scale(PALETTE.curb, 0.7)),
    curb: css(PALETTE.curb),
    railBallast: css(PALETTE.railBallast),
    dirtLeft: css(scale(dirt, 0.95)),
    grassSlopeL: css(scale(mix(grassBase, [124, 172, 96], 0.4), 0.96)),
    grassSlopeR: css(scale(mix(grassBase, [110, 158, 84], 0.4), 0.78)),
    rockLeftDark: css(scale(PALETTE.rockDark, 0.86)),
    rockRightDark: css(scale(PALETTE.rockDark, 0.68)),
    dirtRight: css(scale(dirt, 0.74)),
    rockLeft: css(scale(PALETTE.rockLight, 0.92)),
    rockRight: css(scale(PALETTE.rockLight, 0.72)),
    sandLeft: css(scale(PALETTE.sandBank, 0.95)),
    sandRight: css(scale(PALETTE.sandBank, 0.76)),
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

export function blit(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, zoom: number) {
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
 * Forme candidate del lotto [larghezza (colonne), altezza (righe)]: si parte
 * dalla più grande possibile e si prende la prima che entra nel terreno della
 * zona, così i lotti occupano sempre il massimo spazio disponibile.
 */
/** Altezza indicativa delle case di un lotto per zona e livello (fasi di costruzione). */
function zoneRise(zone: ZoneType, lvl: number): number {
  const base = zone === 'r' ? [0, 18, 28, 44, 62] : zone === 'c' ? [0, 20, 32, 52, 70] : [0, 14, 22, 32, 34];
  return base[Math.max(0, Math.min(4, lvl))] ?? 30;
}

function parseHex(hex: string): [number, number, number] {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return [190, 182, 164];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbShade(c: [number, number, number], f: number): string {
  const v = (x: number) => Math.max(0, Math.min(255, Math.round(x * f)));
  return `rgb(${v(c[0])},${v(c[1])},${v(c[2])})`;
}

/**
 * Cantiere in fasi: fondamenta, struttura che cresce con l'avanzamento (0..1),
 * ponteggio, gru e barra di avanzamento. Usato per edifici e lotti in crescita.
 */
function drawConstruction(
  ctx: CanvasRenderingContext2D, cx: number, cy: number, bw: number, bh: number,
  maxH: number, p: number, wallHex: string, accentHex: string, zoom: number,
) {
  const wall = parseHex(wallHex);
  const acc = parseHex(accentHex);
  const k = Math.max(0.55, Math.min(1.5, zoom));
  const prog = Math.max(0, Math.min(1, p));
  const fullH = maxH + 10 * k;
  const hBuilt = Math.max(3, maxH * Math.max(0.08, prog));
  // area di cantiere: terra battuta, ghiaia e sassi
  ctx.fillStyle = 'rgba(126, 108, 82, 0.55)';
  diamond(ctx, cx, cy + 2 * k, bw * 1.5, bh * 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(152, 130, 98, 0.5)';
  diamond(ctx, cx, cy + 0.8 * k, bw * 1.38, bh * 1.38);
  ctx.fill();
  ctx.fillStyle = 'rgba(96, 82, 62, 0.5)';
  for (let i = 0; i < 7; i++) {
    const gx = cx + (((i * 37) % 13) / 13 - 0.5) * bw * 2.1;
    const gy = cy + (((i * 53) % 11) / 11 - 0.35) * bh * 2.0;
    ctx.beginPath();
    ctx.ellipse(gx, gy, Math.max(0.8, 1.4 * k), Math.max(0.5, 0.8 * k), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // fondamenta in cemento
  ctx.fillStyle = 'rgba(118, 114, 104, 0.94)';
  diamond(ctx, cx, cy, bw * 1.24, bh * 1.24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(68, 64, 58, 0.85)';
  ctx.lineWidth = Math.max(1, 1.2 * k);
  diamond(ctx, cx, cy, bw * 1.24, bh * 1.24);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(176, 172, 160, 0.6)';
  ctx.lineWidth = Math.max(0.8, 1 * k);
  diamond(ctx, cx, cy, bw * 1.1, bh * 1.1);
  ctx.stroke();
  // recinzione di cantiere lungo i due lati frontali
  const fenceEdge = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = 'rgba(232, 112, 48, 0.5)';
    ctx.lineWidth = Math.max(2.2, 3.4 * k);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 2 * k);
    ctx.lineTo(x1, y1 - 2 * k);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(246, 246, 240, 0.45)';
    ctx.lineWidth = Math.max(0.7, 0.9 * k);
    for (let i = 1; i < 6; i++) {
      const tt = i / 6;
      const px = x0 + (x1 - x0) * tt;
      const py = y0 + (y1 - y0) * tt;
      ctx.beginPath();
      ctx.moveTo(px, py - 2 * k);
      ctx.lineTo(px, py - 9 * k);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(210, 96, 40, 0.85)';
    ctx.lineWidth = Math.max(1.4, 2 * k);
    for (let i = 0; i <= 6; i++) {
      const tt = i / 6;
      const px = x0 + (x1 - x0) * tt;
      const py = y0 + (y1 - y0) * tt;
      ctx.beginPath();
      ctx.moveTo(px, py - 2 * k);
      ctx.lineTo(px, py - 9 * k);
      ctx.stroke();
    }
  };
  fenceEdge(cx - bw * 1.3, cy + bh * 0.02, cx, cy + bh * 1.32);
  fenceEdge(cx, cy + bh * 1.32, cx + bw * 1.3, cy + bh * 0.02);

  // impalcature: pali, piattaforme, diagonali e rete di protezione
  const post = (x: number, y: number, topY: number, w: number) => {
    ctx.strokeStyle = 'rgba(72, 58, 42, 0.9)';
    ctx.lineWidth = Math.max(1.3, (2.2 + w) * k);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, topY); ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 202, 140, 0.95)';
    ctx.lineWidth = Math.max(0.8, (1.2 + w * 0.4) * k);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, topY); ctx.stroke();
  };
  const scaffoldTop = cy - Math.max(hBuilt + 9 * k, fullH * 0.55);
  const scafH = Math.max(8 * k, cy - scaffoldTop);
  post(cx, cy - bh * 1.08, cy - fullH * 0.95, 0.4);
  post(cx - bw * 1.08, cy, cy - fullH * 0.88, 0.4);
  post(cx + bw * 1.08, cy, cy - fullH * 0.88, 0.4);
  post(cx, cy + bh * 1.08, scaffoldTop, 0.8);
  const levels = 4;
  for (let lv = 0; lv < levels; lv++) {
    const yL = cy - ((lv + 0.6) / levels) * scafH;
    const yR = yL + bh * 1.08;
    ctx.strokeStyle = 'rgba(228, 198, 138, 0.92)';
    ctx.lineWidth = Math.max(1, 1.4 * k);
    ctx.beginPath();
    ctx.moveTo(cx - bw * 1.08, yL); ctx.lineTo(cx, yR);
    ctx.moveTo(cx + bw * 1.08, yL); ctx.lineTo(cx, yR);
    ctx.stroke();
    // assi della piattaforma
    ctx.strokeStyle = 'rgba(246, 220, 160, 0.85)';
    ctx.lineWidth = Math.max(1.6, 2.4 * k);
    ctx.beginPath();
    ctx.moveTo(cx - bw * 1.0, yL - 1.5 * k); ctx.lineTo(cx, yR - 1.5 * k);
    ctx.moveTo(cx + bw * 1.0, yL - 1.5 * k); ctx.lineTo(cx, yR - 1.5 * k);
    ctx.stroke();
    if (lv < levels - 1) {
      const yL2 = cy - ((lv + 1.6) / levels) * scafH;
      ctx.strokeStyle = 'rgba(190, 164, 114, 0.6)';
      ctx.lineWidth = Math.max(0.7, 0.9 * k);
      ctx.beginPath();
      ctx.moveTo(cx - bw * 1.08, yL); ctx.lineTo(cx - bw * 1.08, yL2);
      ctx.moveTo(cx + bw * 1.08, yL); ctx.lineTo(cx + bw * 1.08, yL2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(196, 170, 120, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx - bw * 1.08, yL); ctx.lineTo(cx, yR + 3 * k);
      ctx.moveTo(cx + bw * 1.08, yL); ctx.lineTo(cx, yR + 3 * k);
      ctx.stroke();
    }
  }
  // rete verde di protezione sul lato destro
  ctx.fillStyle = 'rgba(72, 150, 96, 0.2)';
  quad(ctx, [[cx, cy + bh * 1.02], [cx + bw * 1.02, cy], [cx + bw * 1.02, cy - hBuilt * 0.92], [cx, cy + bh * 1.02 - hBuilt * 0.92]]);
  ctx.fill();

  // struttura in crescita: pilastri, solai e facciate
  const leftPts: [number, number][] = [[cx - bw, cy], [cx - bw, cy - hBuilt], [cx, cy - hBuilt + bh], [cx, cy + bh]];
  const rightPts: [number, number][] = [[cx + bw, cy], [cx + bw, cy - hBuilt], [cx, cy - hBuilt + bh], [cx, cy + bh]];
  ctx.fillStyle = rgbShade(wall, 1.08);
  quad(ctx, leftPts); ctx.fill();
  ctx.fillStyle = rgbShade(wall, 0.76);
  quad(ctx, rightPts); ctx.fill();
  // pilastri in cemento agli spigoli
  ctx.strokeStyle = 'rgba(168, 164, 154, 0.9)';
  ctx.lineWidth = Math.max(1.4, 2.1 * k);
  ctx.beginPath();
  ctx.moveTo(cx - bw, cy); ctx.lineTo(cx - bw, cy - hBuilt);
  ctx.moveTo(cx + bw, cy); ctx.lineTo(cx + bw, cy - hBuilt);
  ctx.moveTo(cx, cy + bh); ctx.lineTo(cx, cy + bh - hBuilt);
  ctx.stroke();
  // piani in costruzione e bucature delle finestre
  const floors = Math.max(1, Math.round(hBuilt / (10 * k)));
  for (let f = 1; f < floors; f++) {
    const yOff = (f / floors) * hBuilt;
    ctx.strokeStyle = 'rgba(36, 30, 24, 0.26)';
    ctx.lineWidth = Math.max(0.6, 0.9 * k);
    ctx.beginPath();
    ctx.moveTo(cx - bw, cy - yOff); ctx.lineTo(cx, cy - yOff + bh);
    ctx.moveTo(cx + bw, cy - yOff); ctx.lineTo(cx, cy - yOff + bh);
    ctx.stroke();
    if (f <= floors - 1) {
      ctx.fillStyle = 'rgba(30, 40, 54, 0.5)';
      const ww = Math.max(2, bw * 0.26);
      const hh = Math.max(1.6, 2.6 * k);
      ctx.fillRect(cx - bw * 0.5 - ww / 2, cy - yOff + bh * 0.5 - hh, ww, hh);
      ctx.fillRect(cx + bw * 0.5 - ww / 2, cy - yOff + bh * 0.72 - hh, ww, hh);
    }
  }
  // solaio grezzo e travi del piano successivo
  ctx.fillStyle = rgbShade(acc, 0.92);
  diamond(ctx, cx, cy - hBuilt, bw, bh);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 64, 56, 0.55)';
  ctx.lineWidth = Math.max(0.8, 1 * k);
  diamond(ctx, cx, cy - hBuilt, bw, bh);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 206, 126, 0.9)';
  ctx.lineWidth = Math.max(1, 1.2 * k);
  ctx.beginPath();
  for (let i = 1; i <= 2; i++) {
    const y = cy - hBuilt - i * 4 * k;
    ctx.moveTo(cx - bw * 0.92, y); ctx.lineTo(cx + bw * 0.92, y);
  }
  ctx.stroke();
  // casseforme in legno ai piedi della struttura
  ctx.strokeStyle = 'rgba(168, 124, 78, 0.8)';
  ctx.lineWidth = Math.max(1.2, 1.8 * k);
  ctx.beginPath();
  ctx.moveTo(cx - bw * 1.02, cy - 2 * k); ctx.lineTo(cx - bw * 1.02, cy - 7 * k);
  ctx.moveTo(cx + bw * 1.02, cy - 2 * k); ctx.lineTo(cx + bw * 1.02, cy - 7 * k);
  ctx.moveTo(cx, cy + bh * 1.02 - 2 * k); ctx.lineTo(cx, cy + bh * 1.02 - 7 * k);
  ctx.stroke();
  // tondini di ferro sul solaio grezzo
  ctx.strokeStyle = 'rgba(156, 96, 58, 0.85)';
  ctx.lineWidth = Math.max(0.8, 1.1 * k);
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    const rx = cx + i * bw * 0.3;
    const ry = cy - hBuilt + bh - Math.abs(i) * bh * 0.26;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, ry - 4.6 * k);
  }
  ctx.stroke();

  // gru a torre con traliccio, cabina, contrappeso, carrello e carico
  const craneX = cx + bw * 1.55;
  const craneBase = cy - bh * 0.15;
  const craneTop = cy - Math.max(fullH * 0.92, maxH * 0.9) - 14 * k;
  ctx.fillStyle = 'rgba(80, 70, 54, 0.35)';
  ctx.beginPath(); ctx.ellipse(craneX, craneBase + 2 * k, 7 * k, 3 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5c4c34';
  ctx.lineWidth = Math.max(2, 3 * k);
  ctx.beginPath(); ctx.moveTo(craneX - 2.6 * k, craneBase); ctx.lineTo(craneX - 2.6 * k, craneTop); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(craneX + 2.6 * k, craneBase); ctx.lineTo(craneX + 2.6 * k, craneTop); ctx.stroke();
  ctx.strokeStyle = 'rgba(241, 198, 74, 0.95)';
  ctx.lineWidth = Math.max(1, 1.5 * k);
  ctx.beginPath();
  for (let y = craneBase - 4 * k; y > craneTop + 4 * k; y -= 8 * k) {
    ctx.moveTo(craneX - 2.6 * k, y); ctx.lineTo(craneX + 2.6 * k, y - 8 * k);
    ctx.moveTo(craneX + 2.6 * k, y); ctx.lineTo(craneX - 2.6 * k, y - 8 * k);
  }
  ctx.stroke();
  ctx.fillStyle = '#e9b83a';
  ctx.fillRect(craneX - 4 * k, craneTop + 10 * k, 8 * k, 7 * k);
  ctx.fillStyle = 'rgba(150, 210, 240, 0.9)';
  ctx.fillRect(craneX - 2.6 * k, craneTop + 11.4 * k, 5.2 * k, 3.6 * k);
  const jib = Math.max(bw * 1.5, 22 * k);
  ctx.strokeStyle = '#5c4c34';
  ctx.lineWidth = Math.max(2, 3.2 * k);
  ctx.beginPath(); ctx.moveTo(craneX - jib * 0.35, craneTop); ctx.lineTo(craneX + jib, craneTop); ctx.stroke();
  ctx.strokeStyle = '#f6d264';
  ctx.lineWidth = Math.max(1, 1.8 * k);
  ctx.beginPath(); ctx.moveTo(craneX - jib * 0.35, craneTop); ctx.lineTo(craneX + jib, craneTop); ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 210, 100, 0.7)';
  ctx.lineWidth = Math.max(0.7, 0.9 * k);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = craneX + jib * (i / 5) * 0.95;
    ctx.moveTo(x, craneTop); ctx.lineTo(x + jib * 0.08, craneTop - 5 * k);
  }
  ctx.stroke();
  ctx.fillStyle = '#7a6a52';
  ctx.fillRect(craneX - jib * 0.35 - 6 * k, craneTop - 3 * k, 7 * k, 6 * k);
  const hookX = craneX + jib * (0.55 + 0.12 * Math.sin(prog * Math.PI));
  const hookY = craneTop + Math.max(8 * k, (maxH - hBuilt) * 0.5 + 8 * k);
  ctx.fillStyle = '#d9a12f';
  ctx.fillRect(hookX - 3 * k, craneTop - 1 * k, 6 * k, 3 * k);
  ctx.strokeStyle = 'rgba(70, 62, 50, 0.9)';
  ctx.lineWidth = Math.max(0.8, 1 * k);
  ctx.beginPath(); ctx.moveTo(hookX, craneTop); ctx.lineTo(hookX, hookY); ctx.stroke();
  ctx.fillStyle = '#d9a12f';
  ctx.fillRect(hookX - 2.4 * k, hookY, 4.8 * k, 3.4 * k);
  ctx.fillStyle = 'rgba(92, 100, 110, 0.95)';
  ctx.fillRect(hookX - 8 * k, hookY + 3.4 * k, 16 * k, 3 * k);
  ctx.fillStyle = 'rgba(180, 186, 194, 0.9)';
  ctx.fillRect(hookX - 7 * k, hookY + 3.4 * k, 14 * k, 1 * k);

  // baracca di cantiere, mucchio di terra e materiali
  const sxCabin = cx - bw * 1.62;
  const syCabin = cy + bh * 0.35;
  ctx.fillStyle = 'rgba(232, 232, 226, 0.95)';
  ctx.fillRect(sxCabin - 10 * k, syCabin - 9 * k, 20 * k, 11 * k);
  ctx.fillStyle = 'rgba(56, 122, 170, 0.95)';
  ctx.fillRect(sxCabin - 10 * k, syCabin - 11.5 * k, 20 * k, 3 * k);
  ctx.fillStyle = 'rgba(30, 36, 44, 0.85)';
  ctx.fillRect(sxCabin - 8 * k, syCabin - 6.5 * k, 4 * k, 5 * k);
  ctx.fillStyle = 'rgba(150, 204, 236, 0.9)';
  ctx.fillRect(sxCabin + 1 * k, syCabin - 7.5 * k, 7 * k, 4.4 * k);
  ctx.fillStyle = 'rgba(110, 84, 56, 0.92)';
  ctx.beginPath(); ctx.ellipse(cx - bw * 1.62, cy + bh * 1.0, bw * 0.34, bh * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(144, 112, 76, 0.9)';
  ctx.beginPath(); ctx.ellipse(cx - bw * 1.62, cy + bh * 0.85, bw * 0.22, bh * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(196, 188, 168, 0.95)';
  ctx.fillRect(cx + bw * 1.38, cy + bh * 0.75, 9 * k, 4 * k);
  ctx.fillRect(cx + bw * 1.38, cy + bh * 0.75 - 4 * k, 9 * k, 4 * k);
  ctx.fillStyle = 'rgba(188, 112, 72, 0.95)';
  for (let i = 0; i < 3; i++) ctx.fillRect(cx + bw * 1.5 + i * 3.4 * k, cy + bh * 1.05, 3 * k, 2.6 * k);

  // cartello di cantiere
  ctx.fillStyle = '#f6d264';
  ctx.fillRect(cx - bw * 0.38, cy + bh * 0.32, bw * 0.76, Math.max(6, 4.6 * k));
  ctx.fillStyle = '#3a3226';
  ctx.fillRect(cx - bw * 0.3, cy + bh * 0.32 + 1.6 * k, bw * 0.6, Math.max(1.6, 1.4 * k));
  // barra di avanzamento
  const barW = Math.max(18 * k, bw * 1.5);
  const barX = cx - barW / 2;
  const barY = cy - fullH - 16 * k;
  ctx.fillStyle = 'rgba(20, 26, 36, 0.8)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, 5 * k + 2);
  ctx.fillStyle = prog < 0.5 ? '#ffb347' : '#ffd35a';
  ctx.fillRect(barX, barY, barW * Math.max(0.05, prog), 5 * k);
}

/** Etichetta sul confine per la città vicina ancora da collegare. */
function drawNeighborBadge(ctx: CanvasRenderingContext2D, x: number, y: number, dir: string, name: string, zoom: number) {
  const k = Math.max(0.55, Math.min(1.4, zoom));
  ctx.save();
  ctx.font = `700 ${Math.max(8, 10 * k)}px system-ui, sans-serif`;
  const arrow = dir === 'E' ? '→' : dir === 'W' ? '←' : dir === 'S' ? '↓' : '↑';
  const text = `${arrow} ${name.length > 16 ? name.slice(0, 15) + '…' : name}`;
  const tw = Math.max(62 * k, Math.min(170 * k, ctx.measureText(text).width + 16 * k));
  const bh = Math.max(16, 18 * k);
  const bx = x - tw / 2;
  const by = y - bh - 24 * k;
  ctx.fillStyle = 'rgba(10, 18, 32, 0.84)';
  roundRectPath(ctx, bx, by, tw, bh, 5 * k);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 110, 0.95)';
  ctx.lineWidth = Math.max(1.2, 1.6 * k);
  roundRectPath(ctx, bx, by, tw, bh, 5 * k);
  ctx.stroke();
  // freccia verso il punto del confine
  const ay = by + bh + 14 * k;
  ctx.setLineDash([3 * k, 3 * k]);
  ctx.strokeStyle = 'rgba(255, 214, 110, 0.55)';
  ctx.lineWidth = Math.max(1, 1.2 * k);
  ctx.beginPath(); ctx.moveTo(x, ay + 8 * k); ctx.lineTo(x, y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(10, 18, 32, 0.84)';
  ctx.beginPath();
  ctx.moveTo(x - 6 * k, ay); ctx.lineTo(x + 6 * k, ay); ctx.lineTo(x, ay + 9 * k); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 110, 0.95)';
  ctx.lineWidth = Math.max(1, 1.3 * k);
  ctx.stroke();
  ctx.fillStyle = '#ffe6a8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, by + bh / 2 + 0.5, tw - 8 * k);
  ctx.restore();
}

/** Arco di pietra all'imbocco di una galleria (strada o binario sotto la montagna). */
function drawTunnelPortal(
  ctx: CanvasRenderingContext2D,
  st: TileStamp, lift: CornerLifts, k: number, zoom: number,
  stone: string, stoneDark: string, open: string,
) {
  const arch = (h: number, inset: number) => {
    const q0 = armPoint(st, lift, k, 0.02 + inset, 0.36 - inset * 2);
    const q1 = armPoint(st, lift, k, 0.02 + inset, -(0.36 - inset * 2));
    const mx = (q0.x + q1.x) / 2;
    const my = (q0.y + q1.y) / 2;
    ctx.beginPath();
    ctx.moveTo(q0.x, q0.y);
    ctx.lineTo(q0.x, q0.y - h * 0.62);
    ctx.quadraticCurveTo(q0.x, q0.y - h, mx, my - h * 1.06);
    ctx.quadraticCurveTo(q1.x, q1.y - h, q1.x, q1.y - h * 0.62);
    ctx.lineTo(q1.x, q1.y);
    ctx.closePath();
  };
  const hh = 10 * zoom;
  arch(hh, 0);
  ctx.fillStyle = stone;
  ctx.fill();
  ctx.strokeStyle = stoneDark;
  ctx.lineWidth = Math.max(0.8, 1.2 * zoom);
  ctx.stroke();
  arch(hh * 0.72, 0.05);
  ctx.fillStyle = open;
  ctx.fill();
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
  // punto 6: qualità adattiva — al livello essenziale terreno e strade tornano vettoriali
  const quality = qualityLevel();
  // step 1 del piano grafica edifici 2: dai 1,4× di zoom e in qualità piena o
  // standard gli edifici, le zone, i lotti e le fattorie usano lo sprite nitido
  // a scala 3 (cache separate); sotto la soglia e in essenziale resta il base
  const lod = zoom >= SPRITE_LOD.crispZoom && SPRITE_LOD.crispLevels.includes(quality) ? 1 : 0;
  // punto 6: sprite notturni (finestre accese) solo oltre la soglia di buio
  const nightOn = (input.night ?? 0) > NIGHT.nightSwitch;
  // sotto 1,55× il terreno e gli alberi usano gli sprite in cache (una chiamata per tile)
  const spriteTerrain = groundSpritesFor(zoom) && quality < RENDER_QUALITY.essential;
  // sotto 1,55× anche le strade piatte usano gli sprite (ponti, rampe e binari in curva restano vettoriali)
  const spriteRoads = roadSpritesFor(zoom) && quality < RENDER_QUALITY.essential;
  const wearBucket = spriteRoads ? roadWearBucket(city.roadWear()) : 0;
  const treeAt = (kind: TreeKind, x: number, y: number, r: number, hash: number) => {
    if (spriteTerrain) {
      blit(ctx, getTreeSprite(kind, treeSpriteVariant(hash), r / zoom), x, y, zoom);
    } else if (kind === 'bush') {
      drawBush(ctx, x, y, r);
    } else if (kind === 'giant') {
      drawGiantTree(ctx, x, y, r, hash, zoom);
    } else {
      drawSpeciesTree(ctx, x, y, r, hash, zoom, kind);
    }
  };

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
  const maxRciR = input.overlayMax.rciR || 1;
  const maxRciC = input.overlayMax.rciC || 1;
  const maxRciI = input.overlayMax.rciI || 1;
  const maxAura = input.overlayMax.aura || 1;
  const maxCrime = input.overlayMax.crime || 1;
  const maxDens = input.overlayMax.dens || 1;
  const maxPower = input.overlayMax.power || 1;
  const maxFlam = input.overlayMax.flam || 1;
  const maxWater = input.overlayMax.water || 1;
  // layer visibili (View City Layers): assenti = tutto visibile
  const vl = input.viewLayers;
  const showTransport = vl?.transport !== false;
  const showWires = vl?.wires !== false;
  const showFlora = vl?.flora !== false;
  const showZoned = vl?.zoned !== false;
  const showBuildings = vl?.buildings !== false;
  const showZones = vl?.zones !== false;
  // fasce di alpha dell'overlay: 8 valori da 0,08 a 0,696 (le stesse di prima) più
  // 0,55 per la vista «zones»; il colore di riempimento si prepara una volta per
  // colore e fascia, niente stringhe con toFixed per ogni tile
  const ovStyleRows = new Map<string, string[]>();
  const ovStyle = (col: string, k: number): string => {
    let row = ovStyleRows.get(col);
    if (!row) {
      row = [];
      for (let i = 0; i < 8; i++) row.push(`${col}${(0.08 + Math.min(0.62, i * 0.088)).toFixed(2)})`);
      row.push(`${col}0.55)`);
      ovStyleRows.set(col, row);
    }
    return row[k];
  };
  const ovBucket = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 7);

  // accessori in coordinate ruotate (schermo): il tile del mondo si ottiene con unrotateTile
  const rotR = viewRows(rot);
  const rotC = viewCols(rot);
  const worldAt = (R: number, C: number): number => {
    if (R < 0 || C < 0 || R >= rotR || C >= rotC) return -1;
    // inversa di rotateTile senza creare un array a ogni chiamata
    let wr: number;
    let wc: number;
    if (rot === 1) { wr = MAP_H - 1 - C; wc = R; }
    else if (rot === 2) { wr = MAP_H - 1 - R; wc = MAP_W - 1 - C; }
    else if (rot === 3) { wr = C; wc = MAP_W - 1 - R; }
    else { wr = R; wc = C; }
    return wr * MAP_W + wc;
  };
  const isRoadR = (R: number, C: number) => {
    const j = worldAt(R, C);
    if (j < 0) return false;
    // le strade costruite si collegano anche alle autostrade regionali
    if (isDriveCode(types[j])) return true;
    return types[j] === 0 && tiles[j] === T.HIGHWAY;
  };
  const isRailR = (R: number, C: number) => {
    const j = worldAt(R, C);
    if (j < 0) return false;
    if (types[j] === ROAD_CODES.railtrack) return true;
    return types[j] === 0 && tiles[j] === T.RAIL;
  };
  const terrainR = (R: number, C: number) => {
    const j = worldAt(R, C);
    return j >= 0 ? tiles[j] : T.GRASS;
  };
  const stepR = (R: number, C: number, fallback: number) => {
    const j = worldAt(R, C);
    if (j < 0) return fallback;
    const tt = tiles[j];
    // ponti (acqua) e gallerie (montagna): quota del piano stradale/binario
    if ((isDriveCode(types[j]) || types[j] === ROAD_CODES.railtrack) &&
      (tt === T.WATER || tt === T.RIVER || tt === T.ROCK || tt === T.SNOW)) {
      return city.roadStep(Math.floor(j / MAP_W), j % MAP_W);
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
    kind: 'zone' | 'building' | 'wire' | 'special';
    zone?: ZoneType;
    /** tipo di zona speciale (discarica, aeroporto, porto) */
    skind?: SpecialKind;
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
      if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
      // inversa di rotateTile senza allocare un array per ogni tile
      let r: number;
      let c: number;
      if (rot === 1) { r = MAP_H - 1 - C; c = R; }
      else if (rot === 2) { r = MAP_H - 1 - R; c = MAP_W - 1 - C; }
      else if (rot === 3) { r = C; c = MAP_W - 1 - R; }
      else { r = R; c = C; }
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

      // --- facciate verticali (terrazze) verso i vicini più bassi in primo piano
      const frontR = stepR(R + 1, C, step);
      const frontC = stepR(R, C + 1, step);
      const dropL = Math.max(0, step - frontR) * ELEV_STEP * zoom;
      const dropR = Math.max(0, step - frontC) * ELEV_STEP * zoom;
      if (!isW && !isDriveCode(code) && (dropL > 0.2 || dropR > 0.2)) {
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
        const isLandNeighbor = (RR: number, CC: number) => {
          const nt = terrainR(RR, CC);
          return nt !== T.WATER && nt !== T.RIVER;
        };
        const edge0 = isLandNeighbor(R - 1, C);
        const edge3 = isLandNeighbor(R, C - 1);
        const edge2 = isLandNeighbor(R + 1, C);
        const edge1 = isLandNeighbor(R, C + 1);
        if (spriteTerrain) {
          // sprite dell'acqua: colore, caustiche, riflessi, battigia e canne cotti una volta
          const river = t === T.RIVER;
          const shore = (edge0 ? 1 : 0) | (edge1 ? 2 : 0) | (edge2 ? 4 : 0) | (edge3 ? 8 : 0);
          const nearLand = !river && shore !== 0;
          const wt = Math.max(0, Math.min(9, Math.floor(Math.max(0, Math.min(1, waterTint(r, c))) * 10)));
          const wv = Math.floor(hash2i(c, r, 15) * 8) & 7;
          blit(ctx, getGroundSprite(river ? 'river' : 'water', `${river ? 'r' : 'w'}${wt}`, 0, wv, shore, nearLand), sx, sy, zoom);
        } else {
        const landNear = t === T.WATER && (edge0 || edge3 || edge2 || edge1);
        ctx.fillStyle = pal.waterStyle(r, c, landNear, t === T.RIVER);
        diamond(ctx, sx, sy, gha, ghb);
        ctx.fill();
        // onde statiche sparse (posizione legata al tile: continua tra i tile)
        if (hash2i(c, r, 5) > 0.72) {
          ctx.strokeStyle = 'rgba(214, 238, 255, 0.18)';
          ctx.lineWidth = Math.max(1, 1.3 * zoom);
          const wx = (hash2i(c, r, 7) - 0.5) * ha * 0.5;
          const wy = (hash2i(c, r, 9) - 0.5) * hb * 0.5;
          ctx.beginPath();
          ctx.moveTo(sx + wx - ha * 0.3, sy + wy);
          ctx.quadraticCurveTo(sx + wx, sy + wy - hb * 0.22, sx + wx + ha * 0.3, sy + wy);
          ctx.stroke();
        }
        // riflessi chiari sparsi sull'acqua
        if (hash2i(c, r, 11) > 0.84) {
          ctx.fillStyle = 'rgba(226, 246, 255, 0.5)';
          ctx.beginPath();
          ctx.ellipse(sx + (hash2i(c, r, 13) - 0.5) * ha * 0.6, sy + (hash2i(c, r, 15) - 0.5) * hb * 0.6, Math.max(1, 2.2 * zoom), Math.max(0.6, 0.9 * zoom), 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // battigia: bordo chiaro lungo le rive
        ctx.strokeStyle = 'rgba(226, 244, 255, 0.6)';
        ctx.lineWidth = Math.max(1.2, 2.2 * zoom);
        if (edge0) line(ctx, sx, sy - hb, sx + ha, sy);
        if (edge3) line(ctx, sx - ha, sy, sx, sy - hb);
        if (edge2) line(ctx, sx - ha, sy, sx, sy + hb);
        if (edge1) line(ctx, sx, sy + hb, sx + ha, sy);
        // canne sulla riva: ciuffi con punta scura lungo gli archi di terra
        if (edge0 || edge1 || edge2 || edge3) {
          const corners: [number, number][] = [[sx, sy - hb], [sx + ha, sy], [sx, sy + hb], [sx - ha, sy]];
          const edgePoint = (k: number, f: number) => {
            const a = corners[k], b = corners[(k + 1) % 4];
            const px = a[0] + (b[0] - a[0]) * f;
            const py = a[1] + (b[1] - a[1]) * f;
            return { x: sx + (px - sx) * 0.88, y: sy + (py - sy) * 0.88 };
          };
          const landEdges = [edge0, edge1, edge2, edge3];
          ctx.strokeStyle = css(LANDSCAPE.reed);
          ctx.lineWidth = Math.max(0.7, 1.1 * zoom);
          for (let k = 0; k < 4; k++) {
            if (!landEdges[k] || hash2i(c, r, 95 + k) <= LANDSCAPE.reedChance) continue;
            for (const f of [0.35, 0.65]) {
              const p = edgePoint(k, f);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - 0.7 * zoom, p.y - 3 * zoom);
              ctx.moveTo(p.x + 0.5 * zoom, p.y);
              ctx.lineTo(p.x + 0.3 * zoom, p.y - 2.6 * zoom);
              ctx.stroke();
              ctx.fillStyle = LANDSCAPE.reedTip;
              ctx.beginPath();
              ctx.ellipse(p.x - 0.7 * zoom, p.y - 3.2 * zoom, Math.max(0.5, 0.8 * zoom), Math.max(1, 1.4 * zoom), 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        }
      } else {
        if (spriteTerrain) {
          // sprite del terreno: prato, bosco, roccia, neve, sabbia, asfalto o massicciata
          let kind: GroundKind = 'grass';
          let tone: string = pal.grassRamp[hk];
          let sHk = hk;
          let dv = Math.floor(hash2i(c, r, 23) * 32) & 31;
          let shore = 0;
          if (t === T.SNOW) { kind = 'snow'; tone = pal.snowRamp[hk]; }
          else if (t === T.ROCK) { kind = 'rock'; tone = pal.rockRamp[hk]; }
          else if (t === T.SAND) {
            kind = 'sand';
            tone = pal.sandRamp[5 + (variant & 1)];
            dv = Math.floor(hash2i(c, r, 43) * 32) & 31;
            const wetN = terrainR(R - 1, C), wetE = terrainR(R, C + 1);
            const wetS = terrainR(R + 1, C), wetW = terrainR(R, C - 1);
            const isW2 = (v: number) => v === T.WATER || v === T.RIVER;
            shore = (isW2(wetN) ? 1 : 0) | (isW2(wetE) ? 2 : 0) | (isW2(wetS) ? 4 : 0) | (isW2(wetW) ? 8 : 0);
          } else if (t === T.FOREST || t === T.TREES || t === T.GIANT_TREE) {
            kind = 'forest';
            tone = pal.forestRamp[hk];
          } else if (t === T.HIGHWAY) { kind = 'asphalt'; tone = pal.asphalt; sHk = 0; dv = 0; }
          else if (t === T.RAIL) { kind = 'ballast'; tone = pal.railBallast; sHk = 0; dv = 0; }
          // la strada costruita copre tutto il tile (marciapiede compreso): niente sprite sotto
          const roadCover = showTransport && (isDriveCode(code) || code === ROAD_CODES.railtrack) &&
            t !== T.ROCK && t !== T.SNOW;
          if (!roadCover) blit(ctx, getGroundSprite(kind, tone, sHk, dv, shore), sx, sy, zoom);
        }
        if (!spriteTerrain) {
        if (t === T.SNOW) ctx.fillStyle = pal.snowRamp[hk];
        else if (t === T.ROCK) ctx.fillStyle = pal.rockRamp[hk];
        else if (t === T.SAND) ctx.fillStyle = pal.sandRamp[5 + (variant & 1)];
        else if (t === T.FOREST || t === T.TREES || t === T.GIANT_TREE) ctx.fillStyle = pal.forestRamp[hk];
        else if (t === T.HIGHWAY) ctx.fillStyle = pal.asphalt;
        else if (t === T.RAIL) ctx.fillStyle = pal.railBallast;
        else ctx.fillStyle = pal.grassRamp[hk];
        diamond(ctx, sx, sy, gha, ghb);
        ctx.fill();
        }

        if (t === T.GRASS) {
          if (!spriteTerrain && hash2i(c, r, 23) > 0.74) {
            ctx.strokeStyle = 'rgba(58, 108, 60, 0.22)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            const ox = (hash2i(c, r, 29) - 0.5) * ha * 0.8;
            const oy = (hash2i(c, r, 37) - 0.5) * hb * 0.8;
            line(ctx, sx + ox, sy + oy, sx + ox + 1.6 * zoom, sy + oy - 2.6 * zoom);
            if (hash2i(c, r, 24) > 0.55) line(ctx, sx + ox + 1.9 * zoom, sy + oy + 0.8 * zoom, sx + ox + 3 * zoom, sy + oy - 1 * zoom);
          }
          if (!spriteTerrain && hash2i(c, r, 25) > 0.8) {
            ctx.strokeStyle = 'rgba(86, 138, 82, 0.2)';
            ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
            const gx = sx + (hash2i(c, r, 26) - 0.5) * ha * 0.7;
            const gy = sy + (hash2i(c, r, 27) - 0.5) * hb * 0.7;
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx - 1.4 * zoom, gy - 2.2 * zoom);
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + 1.3 * zoom, gy - 2.4 * zoom);
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + 0.2 * zoom, gy - 2.8 * zoom);
            ctx.stroke();
          }
          if (!spriteTerrain && hash2i(c, r, 47) > 0.9) {
            const ox = (hash2i(c, r, 49) - 0.5) * ha * 0.7;
            const oy = (hash2i(c, r, 53) - 0.5) * hb * 0.7;
            const col = hash2i(c, r, 59) > 0.55 ? 'rgba(244, 240, 210, 0.75)' : 'rgba(240, 214, 120, 0.7)';
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(sx + ox, sy + oy, Math.max(0.8, 1.1 * zoom), 0, Math.PI * 2);
            ctx.fill();
            if (hash2i(c, r, 61) > 0.5) {
              ctx.fillStyle = hash2i(c, r, 63) > 0.5 ? 'rgba(246, 200, 214, 0.7)' : 'rgba(240, 232, 176, 0.7)';
              ctx.beginPath();
              ctx.arc(sx + ox + 3.2 * zoom, sy + oy - 1.4 * zoom, Math.max(0.6, 0.85 * zoom), 0, Math.PI * 2);
              ctx.fill();
            }
          }
          // flora del prato: albero isolato raro (specie per quota e vicinanza al bosco) e arbusti
          if (showFlora) {
            if (hash2i(c, r, 73) > 0.975) {
              const nearForest = terrainR(R - 1, C) === T.FOREST || terrainR(R + 1, C) === T.FOREST ||
                terrainR(R, C - 1) === T.FOREST || terrainR(R, C + 1) === T.FOREST;
              const kind: TreeSpecies = step >= LANDSCAPE.sequoiaStep ? 'sequoia'
                : nearForest || (step >= LANDSCAPE.pineStep && hash2i(c, r, 74) > 0.45) ? 'pine' : 'oak';
              treeAt(kind, sx, sy, 6 * zoom, hash2i(c, r, 75));
            } else if (hash2i(c, r, 80) > LANDSCAPE.bushChance) {
              // arbusto sparso sul prato
              treeAt('bush', sx + (hash2i(c, r, 81) - 0.5) * ha * 0.6, sy + (hash2i(c, r, 82) - 0.5) * hb * 0.5, 4.2 * zoom, hash2i(c, r, 81));
            }
          }
        } else if (!spriteTerrain && t === T.ROCK) {
          ctx.strokeStyle = 'rgba(78, 74, 68, 0.35)';
          ctx.lineWidth = Math.max(1, 1.3 * zoom);
          line(ctx, sx - ha * 0.5, sy - hb * 0.1, sx + ha * 0.1, sy + hb * 0.3);
          line(ctx, sx + ha * 0.1, sy + hb * 0.05, sx + ha * 0.55, sy - hb * 0.2);
          if (variant % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 250, 238, 0.14)';
            diamond(ctx, sx, sy - hb * 0.15, ha * 0.5, hb * 0.4);
            ctx.fill();
          }
          // sassi sparsi sulla roccia: luce in alto e bordo in ombra sotto
          if (hash2i(c, r, 91) > 0.55) {
            const px = sx + (hash2i(c, r, 92) - 0.5) * ha * 0.6;
            const py = sy + (hash2i(c, r, 93) - 0.5) * hb * 0.6;
            const pw = Math.max(1, 1.8 * zoom), ph = Math.max(0.6, 1.1 * zoom);
            ctx.fillStyle = LANDSCAPE.pebbleLight;
            ctx.beginPath();
            ctx.ellipse(px, py, pw, ph, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = LANDSCAPE.pebbleShade;
            ctx.lineWidth = Math.max(0.6, 0.9 * zoom);
            ctx.beginPath();
            ctx.ellipse(px, py, pw, ph, 0, 0.15, Math.PI - 0.15);
            ctx.stroke();
          }
        } else if (t === T.SAND) {
          if (!spriteTerrain) {
          ctx.fillStyle = 'rgba(160, 138, 96, 0.4)';
          ctx.beginPath();
          ctx.arc(sx + (hash2i(c, r, 41) - 0.5) * ha, sy + (hash2i(c, r, 43) - 0.5) * hb, Math.max(1, 1.4 * zoom), 0, Math.PI * 2);
          ctx.fill();
          if (hash2i(c, r, 44) > 0.6) {
            // increspature della sabbia
            ctx.strokeStyle = 'rgba(198, 176, 132, 0.32)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            const rx = sx + (hash2i(c, r, 45) - 0.5) * ha * 0.5;
            const ry = sy + (hash2i(c, r, 46) - 0.5) * hb * 0.5;
            ctx.beginPath();
            ctx.moveTo(rx - ha * 0.26, ry);
            ctx.quadraticCurveTo(rx, ry - hb * 0.3, rx + ha * 0.26, ry);
            ctx.stroke();
          }
          // sabbia bagnata lungo la riva (acqua accanto alla sabbia)
          const wet = [
            terrainR(R - 1, C), terrainR(R, C + 1), terrainR(R + 1, C), terrainR(R, C - 1),
          ].map((nt) => nt === T.WATER || nt === T.RIVER);
          if (wet.some(Boolean)) {
            const corners: [number, number][] = [[sx, sy - hb], [sx + ha, sy], [sx, sy + hb], [sx - ha, sy]];
            ctx.strokeStyle = LANDSCAPE.wetSand;
            ctx.lineWidth = Math.max(1.6, 2.6 * zoom);
            for (let k = 0; k < 4; k++) {
              if (!wet[k]) continue;
              const a = corners[k], b = corners[(k + 1) % 4];
              line(ctx, sx + (a[0] - sx) * 0.9, sy + (a[1] - sy) * 0.9, sx + (b[0] - sx) * 0.9, sy + (b[1] - sy) * 0.9);
            }
          }
          }
          // palme sulle spiagge e sulle rive sabbiose
          if (showFlora && hash2i(c, r, 83) > LANDSCAPE.palmChance) {
            treeAt('palm', sx + (hash2i(c, r, 84) - 0.5) * ha * 0.4, sy + (hash2i(c, r, 85) - 0.5) * hb * 0.3,
              6.2 * zoom, hash2i(c, r, 86));
          }
        } else if (showTransport && t === T.HIGHWAY) {
          // autostrada regionale a 3 tile: due carreggiate, spartitraffico verde e guard-rail
          const hw = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < MAP_H && cc < MAP_W && tiles[rr * MAP_W + cc] === T.HIGHWAY;
          // direzione a 3 tile: la fascia è larga 3, così il verso non si confonde con la larghezza
          const hDir = hw(r, c - 3) || hw(r, c + 3);
          const vDir = hw(r - 3, c) || hw(r + 3, c);
          const tileScreen = (wr: number, wc: number) => {
            const [Rr, Cc] = rotateTile(rot, wr, wc);
            return { x: sx + ((Cc - C) - (Rr - R)) * ha, y: sy + ((Cc - C) + (Rr - R)) * hb };
          };
          const halfV = (wr: number, wc: number) => {
            const p = tileScreen(wr, wc);
            return { x: (p.x - sx) / 2, y: (p.y - sy) / 2 };
          };
          const drawLane = (alongC: boolean, role: number, outerSide: number) => {
            // halfD: metà tile lungo la marcia; halfN: metà tile di traverso (n -1..1)
            const halfD = alongC ? halfV(r, c + 1) : halfV(r + 1, c);
            const halfN = alongC ? halfV(r + 1, c) : halfV(r, c + 1);
            const pt = (t2: number, n: number) => ({
              x: sx + halfD.x * (t2 * 2 - 1) + halfN.x * n,
              y: sy + halfD.y * (t2 * 2 - 1) + halfN.y * n,
            });
            const quadN = (t0: number, n0: number, t1: number, n1: number) => {
              const p0 = pt(t0, n0), p1 = pt(t1, n0), p2 = pt(t1, n1), p3 = pt(t0, n1);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
              ctx.closePath();
            };
            if (role === 0) {
              // spartitraffico verde con cespugli e doppio guard-rail
              ctx.fillStyle = 'rgba(108, 156, 94, 0.98)';
              quadN(-0.02, -0.52, 1.02, 0.52);
              ctx.fill();
              ctx.fillStyle = 'rgba(136, 184, 110, 0.72)';
              quadN(0.04, -0.3, 0.96, 0.3);
              ctx.fill();
              ctx.strokeStyle = 'rgba(216, 216, 206, 0.92)';
              ctx.lineWidth = Math.max(1.1, 1.7 * zoom);
              for (const n of [-0.54, 0.54]) {
                const a0 = pt(0, n), a1 = pt(1, n);
                ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
              }
              ctx.strokeStyle = 'rgba(242, 246, 250, 0.92)';
              ctx.lineWidth = Math.max(0.9, 1.4 * zoom);
              for (const n of [-0.68, 0.68]) {
                const a0 = pt(0, n), a1 = pt(1, n);
                ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
              }
              if (hash2i(c, r, 149) > 0.35) {
                for (const t2 of [0.3, 0.7]) {
                  const p = pt(t2, (hash2i(c, r, 151 + Math.round(t2 * 10)) - 0.5) * 0.5);
                  ctx.fillStyle = 'rgba(20, 48, 28, 0.35)';
                  ctx.beginPath();
                  ctx.ellipse(p.x + 1.4 * zoom, p.y + 1 * zoom, 3.4 * zoom, 1.5 * zoom, 0, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.fillStyle = '#3f7a4c';
                  ctx.beginPath(); ctx.arc(p.x, p.y - 2.2 * zoom, 2.6 * zoom, 0, Math.PI * 2); ctx.fill();
                  ctx.fillStyle = '#5c9a62';
                  ctx.beginPath(); ctx.arc(p.x - 0.9 * zoom, p.y - 3.2 * zoom, 1.5 * zoom, 0, Math.PI * 2); ctx.fill();
                }
              }
              return;
            }
            // carreggiata a due corsie: asfalto più chiaro, bordi e corsia tratteggiata
            const outer = outerSide * 0.92;
            const inner = -outerSide * 0.9;
            ctx.fillStyle = 'rgba(96, 100, 108, 0.4)';
            quadN(0, Math.min(outer, inner), 1, Math.max(outer, inner));
            ctx.fill();
            ctx.strokeStyle = 'rgba(242, 244, 238, 0.9)';
            ctx.lineWidth = Math.max(1, 1.4 * zoom);
            {
              const a0 = pt(0.02, outer), a1 = pt(0.98, outer);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(246, 214, 92, 0.85)';
            ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
            {
              const a0 = pt(0.02, inner), a1 = pt(0.98, inner);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(238, 240, 232, 0.85)';
            ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
            for (const s0 of [0.08, 0.34, 0.6]) {
              const a0 = pt(s0, 0), a1 = pt(s0 + 0.2, 0);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(30, 32, 36, 0.16)';
            ctx.lineWidth = Math.max(1.4, 2.2 * zoom);
            for (const n of [-outerSide * 0.4, outerSide * 0.4]) {
              const a0 = pt(0, n), a1 = pt(1, n);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
          };
          const nearDrive = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < MAP_H && cc < MAP_W && isDriveCode(types[rr * MAP_W + cc]);
          const join = nearDrive(r - 1, c) || nearDrive(r + 1, c) || nearDrive(r, c - 1) || nearDrive(r, c + 1);
          if (join) {
            // raccordo con una strada costruita: asfalto pieno nel tile
            ctx.fillStyle = 'rgba(96, 100, 108, 0.42)';
            diamond(ctx, sx, sy, ha + 0.6, hb + 0.4);
            ctx.fill();
          } else if (hDir && vDir) {
            // incrocio fra due autostrade regionali: solo asfalto pulito, senza griglia
            ctx.fillStyle = 'rgba(96, 100, 108, 0.42)';
            diamond(ctx, sx, sy, ha + 0.6, hb + 0.4);
            ctx.fill();
          } else if (hDir) {
            const mid = hw(r - 1, c) && hw(r + 1, c);
            const north = hw(r - 1, c);
            const south = hw(r + 1, c);
            drawLane(true, mid ? 0 : 1, north && !south ? 1 : -1);
          } else if (vDir) {
            const mid = hw(r, c - 1) && hw(r, c + 1);
            const west = hw(r, c - 1);
            const east = hw(r, c + 1);
            drawLane(false, mid ? 0 : 1, west && !east ? 1 : -1);
          } else {
            ctx.fillStyle = 'rgba(96, 100, 108, 0.35)';
            diamond(ctx, sx, sy, ha * 0.9, hb * 0.9);
            ctx.fill();
            ctx.strokeStyle = 'rgba(242, 244, 238, 0.8)';
            ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
            ctx.beginPath(); ctx.moveTo(sx - ha * 0.82, sy); ctx.lineTo(sx + ha * 0.82, sy); ctx.stroke();
          }
        } else if (showTransport && t === T.RAIL) {
          // ferrovia regionale: massicciata, traversine e due rotaie
          const rl = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < MAP_H && cc < MAP_W && tiles[rr * MAP_W + cc] === T.RAIL;
          const hDir = rl(r, c - 1) || rl(r, c + 1);
          const vDir = rl(r - 1, c) || rl(r + 1, c);
          const tileScreen = (wr: number, wc: number) => {
            const [Rr, Cc] = rotateTile(rot, wr, wc);
            return { x: sx + ((Cc - C) - (Rr - R)) * ha, y: sy + ((Cc - C) + (Rr - R)) * hb };
          };
          const halfV = (wr: number, wc: number) => {
            const p = tileScreen(wr, wc);
            return { x: (p.x - sx) / 2, y: (p.y - sy) / 2 };
          };
          const track = (alongC: boolean) => {
            const halfD = alongC ? halfV(r, c + 1) : halfV(r + 1, c);
            const halfN = alongC ? halfV(r + 1, c) : halfV(r, c + 1);
            const pt = (t2: number, n: number) => ({
              x: sx + halfD.x * (t2 * 2 - 1) + halfN.x * n,
              y: sy + halfD.y * (t2 * 2 - 1) + halfN.y * n,
            });
            // traversine
            ctx.strokeStyle = 'rgba(52, 38, 26, 0.85)';
            ctx.lineWidth = Math.max(1.1, 1.7 * zoom);
            for (let i = 1; i < 8; i++) {
              const t2 = i / 8;
              const a0 = pt(t2, -0.34), a1 = pt(t2, 0.34);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
            // due rotaie d'acciaio
            for (const n of [-0.18, 0.18]) {
              const a0 = pt(0.01, n), a1 = pt(0.99, n);
              ctx.strokeStyle = 'rgba(42, 48, 56, 0.95)';
              ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
              ctx.strokeStyle = 'rgba(206, 214, 222, 0.92)';
              ctx.lineWidth = Math.max(0.7, 1 * zoom);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
          };
          if (hDir) track(true);
          if (vDir) track(false);
          if (!hDir && !vDir) track(true);
        } else if (showFlora && t === T.GIANT_TREE) {
          const tx = sx + (hash2i(c, r, 51) - 0.5) * ha * 0.3;
          const ty = sy + (hash2i(c, r, 53) - 0.5) * hb * 0.25;
          treeAt('giant', tx, ty, 12.5 * zoom, hash2i(c, r, 57));
        } else if (showFlora && (t === T.FOREST || t === T.TREES)) {
          const tx = sx + (hash2i(c, r, 51) - 0.5) * ha * 0.7;
          const ty = sy + (hash2i(c, r, 53) - 0.5) * hb * 0.5;
          // specie per ambiente: pino e sequoia nel bosco (sequoia sulle quote alte),
          // quercia o pino sugli alberi sparsi
          const forest = t === T.FOREST;
          const tall = forest
            ? hash2i(c, r, 56) > 0.78 || step >= LANDSCAPE.sequoiaStep
            : step >= LANDSCAPE.sequoiaStep;
          const kind: TreeSpecies = forest
            ? (tall ? 'sequoia' : 'pine')
            : tall ? 'sequoia' : step >= LANDSCAPE.pineStep && hash2i(c, r, 56) > 0.45 ? 'pine' : 'oak';
          treeAt(kind, tx, ty, 7.5 * zoom, hash2i(c, r, 57));
          if (forest || hash2i(c, r, 59) > 0.35) {
            const kind2: TreeSpecies = forest ? kind : kind === 'sequoia' ? 'pine' : kind;
            treeAt(kind2, tx + ha * 0.34, ty + hb * 0.16, 5.6 * zoom, hash2i(c, r, 59));
          }
          if (forest && hash2i(c, r, 69) > 0.5) {
            treeAt('pine', tx - ha * 0.36, ty + hb * 0.28, 5 * zoom, hash2i(c, r, 71));
          }
        } else if (t === T.SNOW) {
          // dune di neve: crosta chiara sul lato illuminato e in ombra su quello opposto
          if (!spriteTerrain && hash2i(c, r, 88) > LANDSCAPE.driftChance) {
            ctx.strokeStyle = LANDSCAPE.driftLight;
            ctx.lineWidth = Math.max(1, 1.4 * zoom);
            ctx.beginPath();
            ctx.moveTo(sx - ha * 0.4, sy - hb * 0.08);
            ctx.quadraticCurveTo(sx - ha * 0.04, sy - hb * 0.42, sx + ha * 0.34, sy - hb * 0.1);
            ctx.stroke();
            ctx.strokeStyle = LANDSCAPE.driftShade;
            ctx.beginPath();
            ctx.moveTo(sx - ha * 0.28, sy + hb * 0.18);
            ctx.quadraticCurveTo(sx + ha * 0.04, sy + hb * 0.42, sx + ha * 0.4, sy + hb * 0.12);
            ctx.stroke();
          }
          // abeti innevati sparsi sulla neve
          if (showFlora && hash2i(c, r, 89) > LANDSCAPE.firChance) {
            treeAt('fir', sx + (hash2i(c, r, 90) - 0.5) * ha * 0.5, sy + (hash2i(c, r, 91) - 0.5) * hb * 0.4,
              6.4 * zoom, hash2i(c, r, 92));
          }
          if (!spriteTerrain && hash2i(c, r, 77) > 0.8) {
            // scintillio della neve
            ctx.fillStyle = 'rgba(250, 254, 255, 0.85)';
            ctx.beginPath();
            ctx.arc(sx + (hash2i(c, r, 78) - 0.5) * ha * 0.7, sy + (hash2i(c, r, 79) - 0.5) * hb * 0.7, Math.max(0.7, 0.95 * zoom), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // --- griglia dei blocchi (tasto G, stile SimCity 3000)
      if (input.gridLines && (r % 8 === 0 || c % 8 === 0)) {
        ctx.strokeStyle = 'rgba(255, 232, 130, 0.42)';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        diamond(ctx, sx, sy, gha, ghb);
        ctx.stroke();
      }

      // --- conduttura sotterranea: pozzetto/valvola visibile in superficie
      if (city.pipes[i] === 1) {
        ctx.fillStyle = 'rgba(14, 40, 64, 0.6)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, Math.max(2, 4 * zoom), Math.max(1, 2 * zoom), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(110, 210, 255, 0.95)';
        ctx.beginPath();
        ctx.ellipse(sx, sy - Math.max(0.6, 1 * zoom), Math.max(1.4, 2.6 * zoom), Math.max(0.7, 1.3 * zoom), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- gallerie: strada o binario sotto la montagna (si vedono gli imbocchi)
      if ((isDriveCode(code) || code === ROAD_CODES.railtrack) && (t === T.ROCK || t === T.SNOW)) continue;

      // --- urban roads: inclined ramps/bridges, sidewalks, asphalt, markings
      if (showTransport && isDriveCode(code)) {
        const rk = roadKindOf(code) ?? 'road';
        // larghezza della carreggiata e colore: strada stretta, strada, viale, superstrada
        const laneW = rk === 'street' ? 0.68 : rk === 'highway' ? 1.1 : 1;
        const asphaltCol = rk === 'street' ? '#5f6369' : rk === 'highway' ? '#3e4249' : pal.asphalt;
        const conn = [isRoadR(R - 1, C), isRoadR(R, C + 1), isRoadR(R + 1, C), isRoadR(R, C - 1)];
        const degree = (conn[0] ? 1 : 0) + (conn[1] ? 1 : 0) + (conn[2] ? 1 : 0) + (conn[3] ? 1 : 0);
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

        const wallL = !conn[2] && dropL > 0.2;
        const wallR = !conn[1] && dropR > 0.2;
        const flatRoad = spriteRoads && !bridge && !lifted && !wallL && !wallR;
        if (flatRoad) {
          // sprite della strada piatta: un drawImage al posto di decine di tratti
          const mask = (conn[0] ? 1 : 0) | (conn[1] ? 2 : 0) | (conn[2] ? 4 : 0) | (conn[3] ? 8 : 0);
          blit(ctx, getRoadSprite(rk === 'railtrack' ? 'road' : rk, mask, wearBucket, roadSpriteVariant(hash2i(c, r, 137))), sx, sy, zoom);
        } else {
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
            // ombra dell'impalcato sull'acqua sottostante (spostata a destra come le altre ombre)
            if (drop > 0.5 && (alongC || alongR)) {
              const ox = SHADOW.offsetX * zoom;
              const oy = drop + SHADOW.offsetY * zoom;
              const shadowPt = (a: number, b: number) => {
                const p = sp0(a, b);
                return { x: p.x + ox, y: p.y + oy };
              };
              ctx.fillStyle = DETAILS.bridgeShadow;
              poly([shadowPt(0, 0), shadowPt(0, 1), shadowPt(1, 1), shadowPt(1, 0)]);
              ctx.fill();
            }
            const binfo = city.bridgeInfo(i);
            const suspended = binfo?.kind === 'suspended';
            // piloni sotto l'impalcato (causeway: uno ogni due tile, non sospeso)
            if (!suspended && drop > 0.5 && ((R + C) & 1) === 0) {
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
          // giunti dei lastroni negli angoli esposti del marciapiede (senza strade adiacenti)
          if (!bridge) {
            const slabCorners: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
            const inset = DETAILS.slabInset;
            ctx.lineWidth = Math.max(0.6, 0.9 * zoom);
            for (let j = 0; j < 4; j++) {
              if (conn[(j + 3) % 4] || conn[j]) continue;
              const [ca, cb] = slabCorners[j];
              const sa = ca === 0 ? 1 : -1;
              const sb = cb === 0 ? 1 : -1;
              ctx.strokeStyle = DETAILS.slabJoint;
              for (const s of [inset, inset * 1.7]) {
                const p1 = sp(ca + sa * s, cb);
                const p2 = sp(ca, cb + sb * s);
                line(ctx, p1.x, p1.y, p2.x, p2.y);
              }
            }
          }
          // ponte sospeso: torri, tiranti e cavi lungo il impalcato
          if (bridge && city.bridgeInfo(i)?.kind === 'suspended') {
            const bi = city.bridgeInfo(i)!;
            const isBridgeR = (RR: number, CC: number) => {
              const j = worldAt(RR, CC);
              return j >= 0 && city.bridgeInfo(j) !== null;
            };
            const spanR = isRoadR(R - 1, C) || isRoadR(R + 1, C);
            const dirR = isBridgeR(R + 1, C) ? 1 : isBridgeR(R - 1, C) ? -1 : 0;
            const dirC = isBridgeR(R, C + 1) ? 1 : isBridgeR(R, C - 1) ? -1 : 0;
            // cavi bassi lungo i due lati dell'impalcato
            ctx.strokeStyle = 'rgba(34, 38, 46, 0.92)';
            ctx.lineWidth = Math.max(1.1, 1.6 * zoom);
            for (const sb of [0.1, 0.9]) {
              const a0 = spanR ? sp(0, sb) : sp(sb, 0);
              const a1 = spanR ? sp(1, sb) : sp(sb, 1);
              line(ctx, a0.x, a0.y - 5 * zoom, a1.x, a1.y - 5 * zoom);
            }
            // torri all'inizio e alla fine del tratto sospeso
            if (bi.first || bi.last) {
              const th = 44 * zoom;
              const top: { x: number; y: number }[] = [];
              for (const sb of [0.12, 0.88]) {
                const base = sp(0.5, sb);
                ctx.fillStyle = '#8a8f98';
                quad(ctx, [[base.x - 2.2 * zoom, base.y + 1], [base.x + 2.2 * zoom, base.y + 1], [base.x + 1.5 * zoom, base.y - th], [base.x - 1.5 * zoom, base.y - th]]);
                ctx.fill();
                ctx.fillStyle = 'rgba(40, 46, 56, 0.5)';
                quad(ctx, [[base.x + 0.4 * zoom, base.y + 1], [base.x + 2.2 * zoom, base.y + 1], [base.x + 1.5 * zoom, base.y - th], [base.x + 0.5 * zoom, base.y - th]]);
                ctx.fill();
                top.push({ x: base.x, y: base.y - th });
              }
              // traversa in cima
              ctx.strokeStyle = '#8a8f98';
              ctx.lineWidth = Math.max(1.6, 2.6 * zoom);
              line(ctx, top[0].x, top[0].y + 4 * zoom, top[1].x, top[1].y + 4 * zoom);
              // tiranti verso l'interno del tratto
              ctx.strokeStyle = 'rgba(38, 42, 50, 0.9)';
              ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
              for (let k = 0; k < 2; k++) {
                const tp = top[k];
                for (const frac of [0.25, 0.5, 0.75]) {
                  const along = spanR ? sp(0.5 + dirR * 0.5, frac) : sp(frac, 0.5 + dirC * 0.5);
                  line(ctx, tp.x, tp.y + 5 * zoom, along.x, along.y);
                }
              }
            }
          }
          // buche sulle strade usurate (usura dopo anni e budget trasporti basso)
          if (city.roadHoleAt(i)) {
            ctx.fillStyle = 'rgba(18, 20, 24, 0.62)';
            ctx.beginPath();
            ctx.ellipse(sx + (hash2i(c, r, 83) - 0.5) * ha * 0.5, sy + (hash2i(c, r, 85) - 0.5) * hb * 0.5,
              Math.max(1.4, 4.2 * zoom), Math.max(0.9, 2.4 * zoom), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(140, 140, 140, 0.35)';
            ctx.lineWidth = Math.max(0.6, 0.9 * zoom);
            ctx.stroke();
          }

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
            // bordo del cordolo negli angoli esposti: lato destro in ombra, sinistro illuminato
            const inset = DETAILS.slabInset;
            ctx.lineWidth = Math.max(1.1, 1.8 * zoom);
            const rim = (lit: boolean, a0: number, b0: number, a1: number, b1: number) => {
              ctx.strokeStyle = lit ? DETAILS.kerbLight : DETAILS.kerbShade;
              const p1 = sp(a0, b0);
              const p2 = sp(a1, b1);
              line(ctx, p1.x, p1.y, p2.x, p2.y);
            };
            if (!conn[0] && !conn[1]) rim(false, 0, 1, inset, 1);
            if (!conn[1] && !conn[2]) {
              rim(false, 1 - inset, 1, 1, 1);
              rim(true, 1, 1, 1, 1 - inset);
            }
            if (!conn[2] && !conn[3]) rim(true, 1, inset, 1, 0);
          }

          const opposite = (conn[0] && conn[2]) || (conn[1] && conn[3]);
          const alongC = conn[1] && conn[3];
          const turning = degree === 2 && !opposite;
          const junction = degree >= 3;
          if (degree === 0) {
            ctx.fillStyle = asphaltCol;
            const dhw = 0.21 * laneW;
            rect(0.5 - dhw, 0.5 - dhw, 0.5 + dhw, 0.5 + dhw);
            ctx.fill();
          } else {
            if (junction || (turning && (rk === 'highway' || rk === 'avenue'))) {
              // incroci e curve: tutto asfalto, niente angoli di marciapiede
              ctx.fillStyle = asphaltCol;
              rect(0, 0, 1, 1);
              ctx.fill();
            } else {
              // bracci dell'asfalto verso gli archi collegati
              for (const arm of laneArms(conn, laneW)) {
                const { k, a0, b0, a1, b1 } = arm;
                ctx.fillStyle = asphaltCol;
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
              }
            }
            // incrocio al centro e segnaletica di mezzeria
            if (!junction) {
              ctx.fillStyle = asphaltCol;
              const ihw = 0.11 * laneW;
              rect(0.5 - ihw, 0.5 - ihw, 0.5 + ihw, 0.5 + ihw);
              ctx.fill();
            }
            if (junction) {
              // strisce pedonali sugli archi aperti, prima dell'incrocio
              ctx.strokeStyle = 'rgba(240, 240, 236, 0.82)';
              ctx.lineWidth = Math.max(1.1, 2.2 * zoom);
              for (let k = 0; k < 4; k++) if (conn[k]) {
                for (const [p0, p1] of crosswalk(stamp, lift, k, 4, laneW)) line(ctx, p0.x, p0.y, p1.x, p1.y);
              }
            }
            // segnaletica secondo il tipo di strada
            ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
            if (rk === 'avenue' && degree === 2 && opposite) {
              // viale: spartitraffico verde con alberi al centro
              const m0 = 0.5 - 0.05;
              const m1 = 0.5 + 0.05;
              ctx.fillStyle = '#4d8a56';
              if (alongC) rect(m0, 0.04, m1, 0.96);
              else rect(0.04, m0, 0.96, m1);
              ctx.fill();
              ctx.strokeStyle = 'rgba(30, 70, 40, 0.5)';
              ctx.lineWidth = Math.max(0.6, 0.8 * zoom);
              if (alongC) {
                const q0 = sp(m0, 0.04), q1 = sp(m0, 0.96), q2 = sp(m1, 0.96), q3 = sp(m1, 0.04);
                line(ctx, q0.x, q0.y, q1.x, q1.y);
                line(ctx, q2.x, q2.y, q3.x, q3.y);
              } else {
                const q0 = sp(0.04, m0), q1 = sp(0.96, m0), q2 = sp(0.96, m1), q3 = sp(0.04, m1);
                line(ctx, q0.x, q0.y, q1.x, q1.y);
                line(ctx, q2.x, q2.y, q3.x, q3.y);
              }
              for (const t of [0.25, 0.75]) {
                const tp = alongC ? sp(0.5, t) : sp(t, 0.5);
                ctx.fillStyle = 'rgba(26, 62, 40, 0.35)';
                ctx.beginPath();
                ctx.ellipse(tp.x + 1.5 * zoom, tp.y + 1.5 * zoom, Math.max(2, 5 * zoom), Math.max(1, 2.4 * zoom), 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#2f6b3c';
                ctx.beginPath();
                ctx.arc(tp.x, tp.y - 3 * zoom, Math.max(2.4, 5.2 * zoom), 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#4f9257';
                ctx.beginPath();
                ctx.arc(tp.x - 1.2 * zoom, tp.y - 4.6 * zoom, Math.max(1.6, 3.2 * zoom), 0, Math.PI * 2);
                ctx.fill();
              }
            }
            // punto (a,b) all'arco k a s=0 con offset w lungo l'arco
            const abArm = (k: number, w: number): [number, number] => {
              switch (k & 3) {
                case 0: return [0, 0.5 + w];
                case 1: return [0.5 + w, 1];
                case 2: return [1, 0.5 + w];
                default: return [0.5 + w, 0];
              }
            };
            const cornerCurve = (k0: number, k1: number, w: number, n = 10): { x: number; y: number }[] => {
              const cIdx = k1 === (k0 + 1) % 4 ? k1 : k0;
              const cnr = [[0, 0], [0, 1], [1, 1], [1, 0]][cIdx];
              const p0 = abArm(k0, w);
              const p2 = abArm(k1, -w);
              // il centro della curva si sposta verso il centro del tile (curve morbide)
              const sh = Math.max(0, Math.min(0.65, (0.5 - w) * 0.74));
              const ctrl = [cnr[0] + (0.5 - cnr[0]) * sh, cnr[1] + (0.5 - cnr[1]) * sh];
              const pts: { x: number; y: number }[] = [];
              for (let i = 0; i <= n; i++) {
                const t = i / n;
                const u = 1 - t;
                const a = u * u * p0[0] + 2 * u * t * ctrl[0] + t * t * p2[0];
                const b = u * u * p0[1] + 2 * u * t * ctrl[1] + t * t * p2[1];
                pts.push(sp(a, b));
              }
              return pts;
            };
            const strokePts = (pts: { x: number; y: number }[]) => {
              ctx.beginPath();
              pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
              ctx.stroke();
            };
            if (rk === 'highway') {
              if (turning) {
                // curva della superstrada: doppia linea gialla e corsie bianche morbide
                const open: number[] = [];
                for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
                ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
                ctx.strokeStyle = 'rgba(244, 220, 120, 0.92)';
                for (const w of [-0.035, 0.035]) strokePts(cornerCurve(open[0], open[1], w));
                ctx.strokeStyle = 'rgba(240, 240, 236, 0.8)';
                ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
                ctx.setLineDash([4 * zoom, 4 * zoom]);
                for (const w of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) {
                  strokePts(cornerCurve(open[0], open[1], w));
                }
                ctx.setLineDash([]);
              } else if (degree === 2 && opposite) {
                // tratto dritto: doppia linea gialla continua e corsie bianche
                ctx.strokeStyle = 'rgba(244, 220, 120, 0.92)';
                ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
                for (const off of [-0.022, 0.022]) {
                  const p1 = alongC ? sp(0.5 + off, 0) : sp(0, 0.5 + off);
                  const p2 = alongC ? sp(0.5 + off, 1) : sp(1, 0.5 + off);
                  line(ctx, p1.x, p1.y, p2.x, p2.y);
                }
                ctx.strokeStyle = 'rgba(240, 240, 236, 0.78)';
                ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
                for (const off of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) {
                  const p1 = alongC ? sp(0.5 + off, 0.04) : sp(0.04, 0.5 + off);
                  const p2 = alongC ? sp(0.5 + off, 0.96) : sp(0.96, 0.5 + off);
                  line(ctx, p1.x, p1.y, p2.x, p2.y);
                }
              } else if (junction) {
                // incrocio: corsie e bordi si fermano prima del riquadro centrale
                const s1 = 0.66;
                for (const k of [0, 1, 2, 3]) {
                  if (!conn[k]) continue;
                  ctx.strokeStyle = 'rgba(244, 220, 120, 0.92)';
                  ctx.lineWidth = Math.max(0.9, 1.2 * zoom);
                  for (const w of [-0.035, 0.035]) {
                    const p1 = armPoint(stamp, lift, k, 0.05, w);
                    const p2 = armPoint(stamp, lift, k, s1, w);
                    line(ctx, p1.x, p1.y, p2.x, p2.y);
                  }
                  ctx.strokeStyle = 'rgba(240, 240, 236, 0.78)';
                  ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
                  for (const w of [-(0.3 * laneW - 0.03), 0.3 * laneW - 0.03]) {
                    const p1 = armPoint(stamp, lift, k, 0.05, w);
                    const p2 = armPoint(stamp, lift, k, s1, w);
                    line(ctx, p1.x, p1.y, p2.x, p2.y);
                  }
                }
                // riquadro giallo tratteggiato dell'incrocio
                ctx.strokeStyle = 'rgba(244, 220, 120, 0.9)';
                ctx.lineWidth = Math.max(1, 1.4 * zoom);
                ctx.setLineDash([3 * zoom, 2.5 * zoom]);
                const q0 = sp(0.26, 0.26), q1 = sp(0.26, 0.74), q2 = sp(0.74, 0.74), q3 = sp(0.74, 0.26);
                ctx.beginPath();
                ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y);
                ctx.closePath();
                ctx.stroke();
                ctx.setLineDash([]);
              }
            } else if (rk === 'avenue') {
              if (turning) {
                const open: number[] = [];
                for (let k = 0; k < 4; k++) if (conn[k]) open.push(k);
                ctx.strokeStyle = 'rgba(238, 238, 228, 0.72)';
                ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
                ctx.setLineDash([4 * zoom, 4 * zoom]);
                for (const w of [-0.16, 0.16]) strokePts(cornerCurve(open[0], open[1], w));
                ctx.setLineDash([]);
              } else {
                const s1 = junction ? 0.66 : 0.9;
                for (const k of [0, 1, 2, 3]) {
                  if (!conn[k]) continue;
                  ctx.strokeStyle = 'rgba(238, 238, 228, 0.72)';
                  ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
                  ctx.setLineDash([4 * zoom, 4 * zoom]);
                  for (const w of [-0.16, 0.16]) {
                    const p1 = armPoint(stamp, lift, k, 0.08, w);
                    const p2 = armPoint(stamp, lift, k, s1, w);
                    line(ctx, p1.x, p1.y, p2.x, p2.y);
                  }
                  ctx.setLineDash([]);
                }
              }
            } else if (rk === 'road') {
              ctx.strokeStyle = 'rgba(244, 226, 150, 0.82)';
              ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
              if (degree === 2 && opposite) {
                // strada dritta: mezzeria da un arco all'altro passando per il centro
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
          // usura, tombini e macchie d'olio sull'asfalto
          if (degree >= 1) {
            if (hash2i(c, r, 137) > 0.72) {
              const mp = sp(0.5, 0.5);
              ctx.fillStyle = 'rgba(38, 42, 48, 0.92)';
              ctx.beginPath();
              ctx.ellipse(mp.x, mp.y, Math.max(1.5, 3 * zoom), Math.max(1, 1.7 * zoom), 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(120, 126, 132, 0.6)';
              ctx.lineWidth = Math.max(0.5, 0.7 * zoom);
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(mp.x - 2 * zoom, mp.y); ctx.lineTo(mp.x + 2 * zoom, mp.y);
              ctx.moveTo(mp.x, mp.y - 1.2 * zoom); ctx.lineTo(mp.x, mp.y + 1.2 * zoom);
              ctx.stroke();
            } else if (hash2i(c, r, 139) > 0.82) {
              const ox = sx + (hash2i(c, r, 141) - 0.5) * ha * 0.5;
              const oy = sy + (hash2i(c, r, 143) - 0.5) * hb * 0.5;
              ctx.fillStyle = 'rgba(22, 24, 28, 0.25)';
              ctx.beginPath();
              ctx.ellipse(ox, oy, 3.2 * zoom, 1.6 * zoom, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            // segni di pneumatici lungo i bracci
            ctx.strokeStyle = 'rgba(24, 26, 30, 0.10)';
            ctx.lineWidth = Math.max(1.2, 2 * zoom);
            for (const arm of laneArms(conn, laneW)) {
              for (const w of [-0.13, 0.13]) {
                const a0 = armPoint(stamp, lift, arm.k, 0.04, w);
                const a1 = armPoint(stamp, lift, arm.k, 0.96, w);
                line(ctx, a0.x, a0.y, a1.x, a1.y);
              }
            }
          }
        }
        // punto 6: accessori extra del livello 0 piena — lampioni lungo le strade
        // (palo scuro, alone caldo e luce accesa), uno ogni cinque tile circa
        if (quality === RENDER_QUALITY.full && zoom >= RENDER_QUALITY.extraZoom &&
            !bridge && hash2i(c, r, 171) > RENDER_QUALITY.lampChance) {
          const lp = { x: sx, y: sy - Math.max(1.6, 3.2 * zoom) };
          const lh = NIGHT.lampHeight * zoom;
          const lr = Math.max(1.6, NIGHT.lampRadius * zoom);
          // alone caldo attorno alla lampada
          ctx.fillStyle = css(NIGHT.lampGlow, NIGHT.lampGlowAlpha);
          ctx.beginPath();
          ctx.arc(lp.x, lp.y - lh, lr * 1.9, 0, Math.PI * 2);
          ctx.fill();
          // palo scuro con base
          ctx.strokeStyle = css(NIGHT.lampPole);
          ctx.lineWidth = Math.max(0.9, 1.3 * zoom);
          ctx.beginPath();
          ctx.moveTo(lp.x, lp.y);
          ctx.lineTo(lp.x, lp.y - lh);
          ctx.stroke();
          // lampada accesa
          ctx.fillStyle = css(NIGHT.lampLight, NIGHT.lampLightAlpha);
          ctx.beginPath();
          ctx.arc(lp.x, lp.y - lh, lr, 0, Math.PI * 2);
          ctx.fill();
        }
        // imbocchi delle gallerie: arco di pietra verso i tile di montagna
        for (let k = 0; k < 4; k++) {
          const Rn = k === 0 ? R - 1 : k === 1 ? R : k === 2 ? R + 1 : R;
          const Cn = k === 0 ? C : k === 1 ? C + 1 : k === 2 ? C : C - 1;
          const j = worldAt(Rn, Cn);
          if (j < 0 || !isDriveCode(types[j])) continue;
          const nt = tiles[j];
          if (nt !== T.ROCK && nt !== T.SNOW) continue;
          drawTunnelPortal(ctx, stamp, lift, k, zoom, '#9a9384', 'rgba(52, 48, 42, 0.9)', 'rgba(14, 16, 20, 0.96)');
        }
      }

      // --- binari: massicciata, traversine e rotaie (anche ponti e rampe)
      if (code === ROAD_CODES.railtrack) {
        const conn = [isRailR(R - 1, C), isRailR(R, C + 1), isRailR(R + 1, C), isRailR(R, C - 1)];
        const degree = (conn[0] ? 1 : 0) + (conn[1] ? 1 : 0) + (conn[2] ? 1 : 0) + (conn[3] ? 1 : 0);
        const bridge = t === T.WATER || t === T.RIVER;
        const surfaceStep = bridge ? city.roadStep(r, c) : step;
        const nSteps: [number, number, number, number] = [
          stepR(R - 1, C, surfaceStep), stepR(R, C + 1, surfaceStep),
          stepR(R + 1, C, surfaceStep), stepR(R, C - 1, surfaceStep),
        ];
        const lift = cornerLifts(surfaceStep, conn, nSteps, ELEV_STEP * zoom);
        const stamp = { sx, sy: sy - (surfaceStep - step) * ELEV_STEP * zoom, ha, hb };
        const rp = (a: number, b: number) => surfacePoint(stamp, lift, a, b);
        const rrect = (a0: number, b0: number, a1: number, b1: number) => {
          const pts = surfaceRect(stamp, lift, a0, b0, a1, b1);
          quad(ctx, pts.map((p) => [p.x, p.y] as P));
        };
        const flatRail = spriteRoads && !bridge && !isLifted(lift);
        if (flatRail) {
          // sprite del binario piatto: traversine e rotaie cotte una volta
          const mask = degree === 0 ? 0b1010 : (conn[0] ? 1 : 0) | (conn[1] ? 2 : 0) | (conn[2] ? 4 : 0) | (conn[3] ? 8 : 0);
          blit(ctx, getRoadSprite('rail', mask, 0, roadSpriteVariant(hash2i(c, r, 151))), sx, sy, zoom);
        } else {
          // massicciata di ghiaia
          ctx.fillStyle = pal.railBallast;
          rrect(-0.03, -0.03, 1.03, 1.03);
          ctx.fill();
          ctx.strokeStyle = 'rgba(70, 56, 40, 0.55)';
          ctx.lineWidth = Math.max(1, 1.4 * zoom);
          const corners: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
          for (let k = 0; k < 4; k++) {
            if (conn[k]) continue;
            const c1 = corners[k];
            const c2 = corners[(k + 1) % 4];
            const p1 = rp(c1[0], c1[1]);
            const p2 = rp(c2[0], c2[1]);
            line(ctx, p1.x, p1.y, p2.x, p2.y);
          }
          const drawRail = (k: number) => {
            ctx.strokeStyle = 'rgba(46, 34, 22, 0.85)';
            ctx.lineWidth = Math.max(1.2, 1.8 * zoom);
            for (let sIdx = 1; sIdx < 8; sIdx++) {
              const s = sIdx / 8;
              const p0 = armPoint(stamp, lift, k, s, -0.2);
              const p1 = armPoint(stamp, lift, k, s, 0.2);
              line(ctx, p0.x, p0.y, p1.x, p1.y);
            }
            for (const w of [-0.12, 0.12]) {
              const r0 = armPoint(stamp, lift, k, 0, w);
              const r1 = armPoint(stamp, lift, k, 1, w);
              ctx.strokeStyle = 'rgba(40, 46, 54, 0.95)';
              ctx.lineWidth = Math.max(1.6, 2.4 * zoom);
              line(ctx, r0.x, r0.y, r1.x, r1.y);
              ctx.strokeStyle = 'rgba(200, 212, 224, 0.95)';
              ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
              line(ctx, r0.x, r0.y, r1.x, r1.y);
            }
          };
          if (degree === 0) {
            drawRail(1);
            drawRail(3);
          } else {
            for (let k = 0; k < 4; k++) if (conn[k]) drawRail(k);
          }
          if (bridge) {
            // ponte ferroviario: impalcato, fianchi e ringhiere sopra l'acqua
            const alongC = conn[1] && conn[3];
            const th = Math.max(2.2, 3.2 * zoom);
            const side = alongC ? [rp(0, 1), rp(1, 1)] : [rp(1, 1), rp(1, 0)];
            ctx.fillStyle = alongC ? pal.sidewalkWallR : pal.sidewalkWallL;
            quad(ctx, [[side[0].x, side[0].y], [side[1].x, side[1].y], [side[1].x, side[1].y + th], [side[0].x, side[0].y + th]]);
            ctx.fill();
            ctx.strokeStyle = 'rgba(30, 34, 40, 0.45)';
            ctx.lineWidth = Math.max(0.8, 1 * zoom);
            line(ctx, side[0].x, side[0].y + th, side[1].x, side[1].y + th);
            ctx.strokeStyle = 'rgba(236, 240, 244, 0.95)';
            ctx.lineWidth = Math.max(1.1, 1.8 * zoom);
            const railSide = (a0: number, b0: number, a1: number, b1: number) => {
              const p = rp(a0, b0), q = rp(a1, b1);
              line(ctx, p.x, p.y, q.x, q.y);
            };
            if (alongC) {
              railSide(0.08, 0.03, 0.08, 0.97);
              railSide(0.92, 0.03, 0.92, 0.97);
            } else {
              railSide(0.03, 0.08, 0.97, 0.08);
              railSide(0.03, 0.92, 0.97, 0.92);
            }
          }
        }
        // imbocchi delle gallerie ferroviarie
        for (let k = 0; k < 4; k++) {
          const Rn = k === 0 ? R - 1 : k === 1 ? R : k === 2 ? R + 1 : R;
          const Cn = k === 0 ? C : k === 1 ? C + 1 : k === 2 ? C : C - 1;
          const j = worldAt(Rn, Cn);
          if (j < 0 || types[j] !== ROAD_CODES.railtrack) continue;
          const nt = tiles[j];
          if (nt !== T.ROCK && nt !== T.SNOW) continue;
          drawTunnelPortal(ctx, stamp, lift, k, zoom, '#9a9384', 'rgba(52, 48, 42, 0.9)', 'rgba(14, 16, 20, 0.96)');
        }
      }

      // --- overlay dati
      if (overlay !== 'none' && overlay !== 'net' && grid) {
        const N = 64;
        const gi = Math.floor(r / (MAP_H / N)) * N + Math.floor(c / (MAP_W / N));
        let k = -1;
        let col = 'rgba(239,68,68,';
        if (overlay === 'pol') k = ovBucket(grid.pol[gi] / maxPol);
        else if (overlay === 'lv') { k = ovBucket(grid.lv[gi] / maxLv); col = 'rgba(34,197,94,'; }
        else if (overlay === 'tr') { k = ovBucket(grid.tr[gi] / maxTr); col = 'rgba(168,85,247,'; }
        else if (overlay === 'rci' || overlay === 'rciR' || overlay === 'rciC' || overlay === 'rciI') {
          const rArr = grid.rciR;
          const cArr = grid.rciC;
          const iArr = grid.rciI;
          if (overlay === 'rciR') { k = ovBucket((rArr?.[gi] ?? 0) / maxRciR); col = 'rgba(74,222,128,'; }
          else if (overlay === 'rciC') { k = ovBucket((cArr?.[gi] ?? 0) / maxRciC); col = 'rgba(56,189,248,'; }
          else if (overlay === 'rciI') { k = ovBucket((iArr?.[gi] ?? 0) / maxRciI); col = 'rgba(251,191,36,'; }
          else if (rArr && cArr && iArr) {
            const rv = rArr[gi] / maxRciR;
            const cv = cArr[gi] / maxRciC;
            const iv = iArr[gi] / maxRciI;
            if (rv >= cv && rv >= iv && rv > 0) { k = ovBucket(rv); col = 'rgba(74,222,128,'; }
            else if (cv >= iv && cv > 0) { k = ovBucket(cv); col = 'rgba(56,189,248,'; }
            else if (iv > 0) { k = ovBucket(iv); col = 'rgba(251,191,36,'; }
          } else { k = ovBucket(grid.rci[gi] / maxRci); col = 'rgba(56,189,248,'; }
        }
        else if (overlay === 'aura') {
          k = ovBucket(Math.max(0, grid.aura?.[gi] ?? 0) / maxAura);
          col = (grid.aura?.[gi] ?? 0) < 0 ? 'rgba(244,63,94,' : 'rgba(244,114,182,';
        }
        else if (overlay === 'crime') {
          k = ovBucket((grid.crime?.[gi] ?? 0) / maxCrime);
          col = 'rgba(239,68,68,';
        }
        else if (overlay === 'dens') {
          k = ovBucket((grid.dens?.[gi] ?? 0) / maxDens);
          col = 'rgba(59,130,246,';
        }
        else if (overlay === 'power') {
          k = ovBucket((grid.power?.[gi] ?? 0) / maxPower);
          col = 'rgba(125,211,252,';
        }
        else if (overlay === 'flam') {
          k = ovBucket((grid.flam?.[gi] ?? 0) / maxFlam);
          col = 'rgba(249,115,22,';
        }
        else if (overlay === 'water') {
          k = ovBucket((grid.water?.[gi] ?? 0) / maxWater);
          col = 'rgba(37,99,235,';
        }
        else if (overlay === 'zones') {
          const zk = grid.zones?.[gi] ?? 0;
          if (zk > 0) {
            k = 8;
            col = zk === 1 ? 'rgba(74,222,128,' : zk === 2 ? 'rgba(56,189,248,' : zk === 3 ? 'rgba(251,191,36,' :
              zk === 4 ? 'rgba(148,163,184,' : zk === 5 ? 'rgba(45,212,191,' : 'rgba(146,116,88,';
          }
        }
        if (k >= 0) {
          ctx.fillStyle = ovStyle(col, k);
          diamond(ctx, sx, sy, gha, ghb);
          ctx.fill();
        }
      }

      // --- overlay reti (acqua e cavi, indipendenti dalla superficie)
      if (overlay === 'net') {
        const netLink = (isWater: boolean, style: string, width: number, node: string, rNode: number) => {
          ctx.strokeStyle = style;
          ctx.lineWidth = width;
          for (const [dR, dC] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
            const RR = R + dR, CC = C + dC;
            const j = worldAt(RR, CC);
            if (j < 0 || (isWater ? city.pipes[j] !== 1 : city.wires[j] !== 1)) continue;
            const [wr, wc] = unrotateTile(rot, RR, CC);
            const nx = w / 2 + ((CC - cam.cx) - (RR - cam.cy)) * ha;
            const ny = h / 2 + ((CC - cam.cx) + (RR - cam.cy)) * hb - tileElevationPx(city, wr, wc, zoom);
            line(ctx, sx, sy, nx, ny);
          }
          ctx.fillStyle = node;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2, rNode * zoom), 0, Math.PI * 2);
          ctx.fill();
        };
        if (city.pipes[i] === 1) netLink(true, 'rgba(86, 190, 255, 0.95)', Math.max(2, 4 * zoom), 'rgba(160, 224, 255, 0.95)', 3.6);
        if (city.wires[i] === 1) netLink(false, 'rgba(255, 213, 92, 0.9)', Math.max(1.4, 2.4 * zoom), 'rgba(255, 226, 140, 0.95)', 3.2);
      }

      // --- raccolta strutture
      if (isZoneCode(code)) {
        const zone = zoneOfCode(code) as ZoneType;
        const lvl = city.levelOf(i);
        if (lvl === 0) {
          if (showZones) {
            const tint = zone === 'r' ? 'rgba(116, 214, 120, 0.17)' : zone === 'c' ? 'rgba(92, 182, 238, 0.17)' : 'rgba(244, 206, 74, 0.17)';
            ctx.fillStyle = tint;
            diamond(ctx, sx, sy, gha, ghb);
            ctx.fill();
          }
        } else if (showZoned && !claimed.has(i)) {
          // il progetto resta fisso: dipende dal seme del tile e dal livello,
          // non dal valore o dall'inquinamento che cambiano di giorno in giorno
          const farm = zoneFarm(zone, lvl, r, c);
          if (farm) {
            claimed.add(i);
            structs.push({ r, c, R, C, ar: r, ac: c, depth: s, kind: 'zone', zone, lvl, farm });
          } else {
            // lotti di superficie variabile: si cerca sempre la forma più
            // grande che entra nel terreno della zona (fino a 4×4 per livello)
            const candidates = lotCandidates(lvl, hash2i(c, r, 79), zone);
            const trySize = (ww: number, hh: number) => {
              if (ww < 1 || hh < 1 || r + hh > MAP_H || c + ww > MAP_W) return false;
              for (let dy = 0; dy < hh; dy++) for (let dx = 0; dx < ww; dx++) {
                const j = (r + dy) * MAP_W + c + dx;
                // stesso codice (zona e densità) e stesso livello (o vuoto):
                // una casetta nuova non toglie il lotto a una torre
                if (claimed.has(j) || types[j] !== code || !lotTileFits(city.levelOf(j), lvl)) return false;
              }
              return true;
            };
            let lotW = 0;
            let lotH = 0;
            for (const [ww, hh] of candidates) {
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
      } else if (isSpecialCode(code)) {
        // zona speciale (discarica, aeroporto, porto): piastrella con dettagli
        if (showZoned) {
          const sk = specialOfCode(code);
          if (sk) structs.push({ r, c, R, C, ar: r, ac: c, depth: s, kind: 'special', skind: sk });
        }
      } else if (code >= 7 && !isRoadCode(code)) {
        const bld = city.buildings.get(i);
        if (bld && showBuildings) {
          const size = bld.bt.size;
          const [R0, C0] = blockOrigin(rot, r, c, size);
          const [ar, ac] = unrotateTile(rot, R0, C0);
          structs.push({ r, c, R: R0, C: C0, ar, ac, depth: R0 + C0 + (size - 1) * 2, kind: 'building', key: bld.key, size, customId: bld.customId });
        }
      }
      // palo della linea elettrica: layer indipendente dalla superficie
      if (showWires && city.wires[i] === 1) structs.push({ r, c, R, C, ar: r, ac: c, depth: s + 0.25, kind: 'wire' });
    }
  }

  // ====================================================== passaggio strutture
  structs.sort((p, q) => p.depth - q.depth || p.R - q.R || p.C - q.C);
  for (const st of structs) {
    const sx = w / 2 + ((st.C - cam.cx) - (st.R - cam.cy)) * ha;
    const sy = h / 2 + ((st.C - cam.cx) + (st.R - cam.cy)) * hb - tileElevationPx(city, st.ar, st.ac, zoom);
    if (st.kind === 'wire') {
      blit(ctx, getBuildingSprite('wire', 1), sx, sy, zoom);
    } else if (st.kind === 'special' && st.skind) {
      drawSpecialZoneTile(ctx, sx, sy, ha, hb, zoom, st.skind, st.r, st.c);
    } else if (st.kind === 'zone' && st.zone) {
      // 160 edifici diversi per zona e livello: 8 stili x 2 fasce di pregio x 10 temi;
      // stile, fascia e tema vengono dai semi del tile (la fascia sale col livello)
      // e restano fissi: il progetto cambia solo quando la zona cresce
      const lvl = st.lvl ?? 1;
      const variant = zoneLook(st.zone, lvl, st.r, st.c).variant;
      // fasi di costruzione: dopo ogni crescita si vede il cantiere per qualche giorno
      const stamp = city.zoneStamps.get(st.r * MAP_W + st.c);
      const span = st.lotW && st.lotH ? st.lotW + st.lotH : 2;
      const totalDays = 4 + lvl * 2 + Math.max(0, span - 4) * 2;
      const prog = stamp !== undefined && city.generated - stamp < totalDays
        ? Math.max(0.05, (city.generated - stamp) / totalDays) : 1;
      const zWall = st.zone === 'r' ? '#d6c39c' : st.zone === 'c' ? '#c2d0dc' : '#b6a17e';
      const zAcc = st.zone === 'r' ? '#a4543e' : st.zone === 'c' ? '#3c6c96' : '#6e695e';
      if (prog < 1) {
        if (st.lotW && st.lotH && (st.lotW > 1 || st.lotH > 1)) {
          const sw = rot % 2 === 0 ? st.lotW : st.lotH;
          const sh = rot % 2 === 0 ? st.lotH : st.lotW;
          const lotCx = sx + ((sw - sh) / 2) * ha;
          const lotCy = sy + ((sw + sh - 2) / 2) * hb;
          const bw = ((sw + sh) / 2) * ha * 0.62;
          const bh = ((sw + sh) / 2) * hb * 0.62;
          const maxH = zoneRise(st.zone, lvl) * (0.8 + Math.min(0.4, Math.max(0, sw + sh - 2) * 0.05));
          drawConstruction(ctx, lotCx, lotCy, bw, bh, maxH, prog, zWall, zAcc, zoom);
        } else {
          drawConstruction(ctx, sx, sy, ha * 0.55, hb * 0.55, zoneRise(st.zone, lvl), prog, zWall, zAcc, zoom);
        }
      } else if (st.farm) {
        blit(ctx, getFarmSprite(lvl, Math.floor(hash2i(st.c, st.r, 31) * 4), lod), sx, sy, zoom);
      } else if (st.lotW && st.lotH && (st.lotW > 1 || st.lotH > 1)) {
        // in vista ruotata di 90° il rettangolo scambia larghezza e altezza
        const sw = rot % 2 === 0 ? st.lotW : st.lotH;
        const sh = rot % 2 === 0 ? st.lotH : st.lotW;
        const lotCx = sx + ((sw - sh) / 2) * ha;
        const lotCy = sy + ((sw + sh - 2) / 2) * hb;
        blit(ctx, getLotSprite(st.zone, lvl, sw, variant, sh, nightOn, lod), lotCx, lotCy, zoom);
      } else {
        blit(ctx, getZoneSprite(st.zone, lvl, variant, nightOn, lod), sx, sy, zoom);
      }
    } else if (st.kind === 'building' && st.key) {
      const n = st.size ?? 1;
      const cb = st.customId !== undefined ? city.customBuildings[st.customId] : undefined;
      // sostituzione (WP-08): un progetto dell'architetto della stessa misura
      // prende il posto dell'edificio; Peek-a-boo mostra gli originali
      const rep = !cb && st.key !== 'custom' && !input.peekReplacements
        ? city.replacementFor(st.key as Exclude<BuildingKey, ZoneType>) ?? undefined
        : undefined;
      const custom = cb ?? rep;
      const builtAt = city.ages.get(st.r * MAP_W + st.c);
      const totalDays = 8 + n * 4;
      const prog = builtAt !== undefined && city.generated - builtAt < totalDays
        ? Math.max(0.05, (city.generated - builtAt) / totalDays) : 1;
      if (prog < 1) {
        const btKey = st.key === 'custom' ? null : buildingType(st.key as BuildingKey);
        const wallHex = custom ? custom.color : (btKey?.color ?? '#c8c0b0');
        const accHex = custom ? custom.accent : (btKey?.accent ?? '#5a6a7a');
        const maxH = custom ? Math.max(28, Math.min(130, custom.height)) : buildingRise(st.key, n);
        const cx = sx;
        const cy = sy + (n - 1) * hb;
        drawConstruction(ctx, cx, cy, n * ha * 0.66, n * hb * 0.66, maxH, prog, wallHex, accHex, zoom);
      } else if (custom) {
        blit(ctx, customSprite(custom), sx, sy + (n - 1) * hb, zoom);
      } else {
        blit(ctx, getBuildingSprite(st.key, n, nightOn, lod), sx, sy + (n - 1) * hb, zoom);
      }
    }
  }

  // ============================================ incendi ed emergenze (WP-07)
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  const isoAt = (r: number, c: number) => {
    const [R, C] = rotateTile(rot, r, c);
    return {
      x: w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha,
      y: h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - tileElevationPx(city, r, c, zoom),
    };
  };
  // campi protetti dal crop duster: velo chiaro sui tile irrorati
  for (const [si, until] of city.sprays) {
    if (until <= city.generated) continue;
    const sr = Math.floor(si / MAP_W), sc = si % MAP_W;
    const [SR, SC] = rotateTile(rot, sr, sc);
    if (Math.abs((SC - cam.cx) - (SR - cam.cy)) * ha > w / 2 + 80 * zoom) continue;
    if (Math.abs((SC - cam.cx) + (SR - cam.cy)) * hb > h / 2 + 80 * zoom) continue;
    const p = isoAt(sr, sc);
    ctx.fillStyle = 'rgba(214, 240, 150, 0.22)';
    diamond(ctx, p.x, p.y, ha, hb);
    ctx.fill();
  }
  // fiamme animate sui tile in fiamme: fumo, tre lingue di fuoco e giorni rimasti
  for (const [fi, days] of city.fires) {
    const fr = Math.floor(fi / MAP_W), fc = fi % MAP_W;
    const p = isoAt(fr, fc);
    if (p.x < -80 * zoom || p.x > w + 80 * zoom || p.y < -90 * zoom || p.y > h + 60 * zoom) continue;
    const flick = Math.sin(now / 170 + fi * 1.7) * 0.5 + 0.5;
    // fumo grigio che sale
    ctx.fillStyle = css(EFFECTS.fireSmoke, 0.34);
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(p.x + (k - 1) * 5 * zoom, p.y - (16 + k * 12 + flick * 6) * zoom, Math.max(1.5, (5 - k) * zoom), 0, Math.PI * 2);
      ctx.fill();
    }
    // fiamme: rosso, arancio e giallo
    const flameCols = [
      css(EFFECTS.fireRed, EFFECTS.fireAlpha),
      css(EFFECTS.fireOrange, EFFECTS.fireAlpha),
      css(EFFECTS.fireYellow, 0.96),
    ];
    for (let k = 0; k < EFFECTS.fireTongues; k++) {
      const fx = p.x + (k - (EFFECTS.fireTongues - 1) / 2) * 7 * zoom;
      const fh = (18 + (k % 2) * 8 + flick * 8) * zoom;
      const fw = 8 * zoom;
      ctx.fillStyle = flameCols[k % flameCols.length];
      ctx.beginPath();
      ctx.moveTo(fx - fw, p.y);
      ctx.quadraticCurveTo(fx - fw * 0.6, p.y - fh * 0.55, fx, p.y - fh);
      ctx.quadraticCurveTo(fx + fw * 0.6, p.y - fh * 0.55, fx + fw, p.y);
      ctx.closePath();
      ctx.fill();
    }
    if (zoom >= 1.3) {
      ctx.fillStyle = EFFECTS.fireCore;
      ctx.font = `${Math.max(8, 9 * zoom)}px sans-serif`;
      ctx.fillText(`${days}`, p.x + 9 * zoom, p.y - 36 * zoom);
    }
  }
  // sirena d'allarme: onde sonore che si allargano dal centro città
  if (city.sirenActive()) {
    const p = isoAt(Math.floor(MAP_H / 2), Math.floor(MAP_W / 2));
    const phase = (now % 1400) / 1400;
    for (let k = 0; k < 3; k++) {
      const rr = (40 + k * 70 + phase * 70) * zoom;
      ctx.strokeStyle = `rgba(255, 226, 120, ${(0.55 - k * 0.15) * (1 - phase * 0.5)})`;
      ctx.lineWidth = Math.max(1.5, 2.5 * zoom);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rr, rr * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // disastro in corso: nube tossica, vortice, locuste con crop duster e detriti spaziali
  const adNow = city.activeDisaster;
  if (adNow) {
    const p = isoAt(adNow.r, adNow.c);
    const pulse = Math.sin(now / 260) * 0.5 + 0.5;
    if (adNow.kind === 'disaster_toxic') {
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + now / 900;
        ctx.fillStyle = `rgba(132, 186, 64, ${0.45 + pulse * 0.15})`;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(ang) * 14 * zoom, p.y - (18 + Math.sin(ang) * 7) * zoom, Math.max(2, (20 + (k % 2) * 8) * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(84, 128, 40, 0.8)';
      ctx.lineWidth = Math.max(1, 1.6 * zoom);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, 26 * zoom), 0, Math.PI * 2);
      ctx.stroke();
    } else if (adNow.kind === 'disaster_whirlpool') {
      for (let k = 0; k < 4; k++) {
        const rr = Math.max(4, (10 + k * 9 + pulse * 4) * zoom);
        ctx.strokeStyle = k % 2 ? 'rgba(190, 236, 255, 0.85)' : 'rgba(38, 120, 190, 0.85)';
        ctx.lineWidth = Math.max(1.5, (3 - k * 0.4) * zoom);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rr, rr * 0.55, now / 700 + k, 0.4, Math.PI * 1.7);
        ctx.stroke();
      }
    } else if (adNow.kind === 'disaster_locusts') {
      // sciame di locuste
      for (let k = 0; k < 14; k++) {
        const ang = k * 2.4 + now / 400;
        const rr = (12 + (k % 5) * 7) * zoom;
        ctx.fillStyle = k % 3 === 0 ? 'rgba(120, 92, 40, 0.9)' : 'rgba(96, 140, 44, 0.9)';
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(ang) * rr, p.y - (22 + Math.sin(ang * 1.3) * 10) * zoom, Math.max(1.5, 2.2 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      // aereo crop duster con la scia di spruzzo
      const ang = now / 600;
      const px = p.x + Math.cos(ang) * 60 * zoom;
      const py = p.y - (46 + Math.sin(ang) * 10) * zoom;
      ctx.fillStyle = 'rgba(240, 246, 230, 0.35)';
      for (let k = 1; k <= 6; k++) {
        ctx.beginPath();
        ctx.arc(px - Math.cos(ang) * k * 7 * zoom, py + k * 3.2 * zoom, Math.max(1, (9 - k) * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d8d03a';
      ctx.beginPath();
      ctx.moveTo(px - 14 * zoom, py);
      ctx.lineTo(px + 12 * zoom, py - 3 * zoom);
      ctx.lineTo(px + 4 * zoom, py + 4 * zoom);
      ctx.closePath();
      ctx.fill();
    } else if (adNow.kind === 'disaster_junk') {
      for (let k = 0; k < 4; k++) {
        const jx = p.x + (k - 1.5) * 16 * zoom;
        const jy = p.y - (18 + (k % 2) * 14) * zoom + pulse * 4 * zoom;
        ctx.strokeStyle = 'rgba(255, 180, 90, 0.7)';
        ctx.lineWidth = Math.max(1.2, 2 * zoom);
        ctx.beginPath();
        ctx.moveTo(jx + 10 * zoom, jy - 22 * zoom);
        ctx.lineTo(jx, jy);
        ctx.stroke();
        ctx.fillStyle = k % 2 ? '#9aa3ad' : '#6e7680';
        ctx.beginPath();
        ctx.rect(jx - 6 * zoom, jy - 5 * zoom, 12 * zoom, 10 * zoom);
        ctx.fill();
      }
    }
  }

  // --------------------------------------- confine della città e città vicine
  if (input.neighbors && input.neighbors.length > 0) {
    const corner = (cr: number, cc: number) => {
      const [R, C] = rotateTile(rot, cr, cc);
      return {
        x: w / 2 + ((C - cam.cx) - (R - cam.cy)) * ha,
        y: h / 2 + ((C - cam.cx) + (R - cam.cy)) * hb - tileElevationPx(city, cr, cc, zoom),
      };
    };
    const a0 = corner(0, 0);
    const a1 = corner(0, MAP_W - 1);
    const a2 = corner(MAP_H - 1, MAP_W - 1);
    const a3 = corner(MAP_H - 1, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 232, 150, 0.82)';
    ctx.lineWidth = Math.max(1.8, 2.4 * zoom);
    ctx.setLineDash([10 * zoom, 7 * zoom]);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(a0.x, a0.y);
    ctx.lineTo(a1.x, a1.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.lineTo(a3.x, a3.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.restore();
    // lotti di città: il confine è quello del lotto (plotW x plotH settori)
    const aw = city.plotW;
    const ah = city.plotH;
    for (const nb of input.neighbors) {
      const nbx = nb.sector_x;
      const nby = nb.sector_y;
      const nbw = Math.max(1, nb.plot_w ?? 1);
      const nbh = Math.max(1, nb.plot_h ?? 1);
      const ovY0 = Math.max(city.sy, nby);
      const ovY1 = Math.min(city.sy + ah, nby + nbh);
      const ovX0 = Math.max(city.sx, nbx);
      const ovX1 = Math.min(city.sx + aw, nbx + nbw);
      let dir: 'N' | 'E' | 'S' | 'W' | null = null;
      let rr = 0;
      let cc = 0;
      if (nbx === city.sx + aw && ovY1 > ovY0) {
        dir = 'E'; cc = MAP_W - 1; rr = Math.floor(((ovY0 + ovY1) / 2 - city.sy) * 256);
      } else if (nbx + nbw === city.sx && ovY1 > ovY0) {
        dir = 'W'; cc = 0; rr = Math.floor(((ovY0 + ovY1) / 2 - city.sy) * 256);
      } else if (nby === city.sy + ah && ovX1 > ovX0) {
        dir = 'S'; rr = MAP_H - 1; cc = Math.floor(((ovX0 + ovX1) / 2 - city.sx) * 256);
      } else if (nby + nbh === city.sy && ovX1 > ovX0) {
        dir = 'N'; rr = 0; cc = Math.floor(((ovX0 + ovX1) / 2 - city.sx) * 256);
      }
      if (!dir) continue;
      rr = Math.max(0, Math.min(MAP_H - 1, rr));
      cc = Math.max(0, Math.min(MAP_W - 1, cc));
      const connected = city.connections.some((cn) =>
        !cn.incoming && cn.neighborX >= nbx && cn.neighborX < nbx + nbw &&
        cn.neighborY >= nby && cn.neighborY < nby + nbh);
      if (connected) continue;
      const [hR, hC] = rotateTile(rot, rr, cc);
      const px = w / 2 + ((hC - cam.cx) - (hR - cam.cy)) * ha;
      const py = h / 2 + ((hC - cam.cx) + (hR - cam.cy)) * hb - tileElevationPx(city, rr, cc, zoom);
      if (px < -150 || px > w + 150 || py < -110 || py > h + 150) continue;
      drawNeighborBadge(ctx, px, py, dir, nb.name ?? 'Neighbor city', zoom);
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
        if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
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
    const subwayLinks: [number, number, number, number][] = [];
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
        const [r, c] = unrotateTile(rot, R, C);
        const i = r * MAP_W + c;
        const code = types[i];
        const key = code >= 7 ? CODE_BUILDING.get(code) : undefined;
        const isPipe = city.pipes[i] === 1;
        const isWire = city.wires[i] === 1;
        const isSubway = city.subway[i] === 1;
        const bk = key ? baseKeyOf(key) : '';
        const isWaterB = bk === 'water' || bk === 'pump' || bk === 'desalination' || bk === 'treatment';
        const isPowerB = bk === 'tower' || bk === 'coal' || bk === 'oil' || bk === 'gas' || bk === 'nuclear' || bk === 'fusion' || bk === 'fusion_plant' || bk === 'wind' || bk === 'solar' || bk === 'microwave' || bk === 'wte';
        const isSubwayB = bk === 'subway' || bk === 'subway_rail';
        if (!isPipe && !isWire && !isSubway && !isWaterB && !isPowerB && !isSubwayB) continue;
        const p = screenAt(R, C, r, c);
        if (p.x < -ha * 8 || p.x > w + ha * 8 || p.y < -hb * 8 || p.y > h + hb * 10) continue;
        if (isSubwayB) {
          // raggio di copertura della stazione della metropolitana (viola)
          const bt = buildingType(key!);
          const rad = Math.max(3, bt.radius);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(1, HB / HA);
          const rr = rad * ha;
          const gr = ctx.createRadialGradient(0, 0, Math.max(2, rr * 0.08), 0, 0, rr);
          gr.addColorStop(0, 'rgba(190, 120, 255, 0.26)');
          gr.addColorStop(0.7, 'rgba(190, 120, 255, 0.10)');
          gr.addColorStop(1, 'rgba(190, 120, 255, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(214, 168, 255, 0.55)';
          ctx.lineWidth = Math.max(1, 1.4 * zoom);
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (isWaterB || isPowerB) {
          // raggio di copertura reale dell'impianto (in tile), ellisse isometrica
          const bt = buildingType(key!);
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
        } else if (isPipe || isWire || isSubway) {
          // le linee elettriche irradiano 5 tile lungo il percorso (alone dorato)
          if (isWire) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.scale(1, HB / HA);
            ctx.fillStyle = 'rgba(255, 208, 92, 0.055)';
            ctx.beginPath();
            ctx.arc(0, 0, 5 * ha, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          // alone locale: la rete copre i tile adiacenti
          for (const [on, col] of [[isPipe, 'rgba(72, 190, 255, 0.12)'], [isWire, 'rgba(255, 208, 92, 0.10)'], [isSubway, 'rgba(190, 120, 255, 0.12)']] as const) {
            if (!on) continue;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, ha * 2.2, hb * 2.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          // collegamenti ai 4 vicini della stessa rete
          for (const [dR, dC] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
            const RR = R + dR;
            const CC = C + dC;
            if (RR < 0 || CC < 0 || RR >= rotR || CC >= rotC) continue;
            const [nr, nc] = unrotateTile(rot, RR, CC);
            const nj = nr * MAP_W + nc;
            const q = screenAt(RR, CC, nr, nc);
            if (isPipe && city.pipes[nj] === 1) pipeLinks.push([p.x, p.y, q.x, q.y]);
            if (isWire && city.wires[nj] === 1) wireLinks.push([p.x, p.y, q.x, q.y]);
            if (isSubway && city.subway[nj] === 1) subwayLinks.push([p.x, p.y, q.x, q.y]);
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
    strokeNet(subwayLinks, 'rgba(88, 40, 140, 0.9)', Math.max(3, 5 * zoom));
    strokeNet(subwayLinks, 'rgba(214, 168, 255, 0.98)', Math.max(1.5, 2.4 * zoom));
    // nodi delle condutture
    for (let s = sMin; s <= sMax; s++) {
      for (let d = dMax; d >= dMin; d--) {
        if (((s + d) & 1) !== 0) continue;
        const R = (s - d) >> 1;
        const C = (s + d) >> 1;
        if (R < 0 || R >= rotR || C < 0 || C >= rotC) continue;
        const [r, c] = unrotateTile(rot, R, C);
        const i = r * MAP_W + c;
        const isPipe = city.pipes[i] === 1;
        const isWire = city.wires[i] === 1;
        const isSubway = city.subway[i] === 1;
        if (!isPipe && !isWire && !isSubway) continue;
        const p = screenAt(R, C, r, c);
        if (p.x < -ha || p.x > w + ha || p.y < -hb || p.y > h + hb * 2) continue;
        for (const [on, fill, stroke] of [[isPipe, '#8ee0ff', '#1a6fa8'], [isWire, '#ffe08a', '#a06c1a'], [isSubway, '#d6a8ff', '#6a3aa0']] as const) {
          if (!on) continue;
          ctx.fillStyle = fill;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = Math.max(1, 1.2 * zoom);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, 3.2 * zoom), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // -------------------------------------------- luce e vignetta atmosferica
  {
    const vg = ctx.createRadialGradient(w * 0.44, h * 0.34, Math.min(w, h) * 0.28, w * 0.5, h * 0.52, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(255, 240, 204, 0.06)');
    vg.addColorStop(0.5, 'rgba(20, 34, 58, 0.0)');
    vg.addColorStop(1, 'rgba(4, 8, 20, 0.34)');
    ctx.save();
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (input.skipPreview !== true) drawPreview(ctx, input);
}

/**
 * Anteprima dinamica sopra la scena base: cursore, trascinamento, impronta
 * dell'edificio e reti in posa. Si disegna ogni frame senza ridisegnare la mappa.
 */
/** Piastrelle delle zone speciali (WP-05): discarica, aeroporto e porto. */
function drawSpecialZoneTile(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, ha: number, hb: number, zoom: number,
  kind: SpecialKind, r: number, c: number,
) {
  if (kind === 'airport') {
    // pista: asfalto, striscia tratteggiata e soglia bianca
    ctx.fillStyle = '#6f777f';
    diamond(ctx, sx, sy, ha * 0.94, hb * 0.94);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 64, 70, 0.55)';
    ctx.lineWidth = Math.max(0.8, 1 * zoom);
    diamond(ctx, sx, sy, ha * 0.94, hb * 0.94);
    ctx.stroke();
    if (r % 3 === 1) {
      ctx.strokeStyle = 'rgba(245, 245, 238, 0.85)';
      ctx.lineWidth = Math.max(1.2, 2.4 * zoom);
      ctx.setLineDash([Math.max(3, 6 * zoom), Math.max(3, 6 * zoom)]);
      ctx.beginPath();
      ctx.moveTo(sx - ha * 0.55, sy + hb * 0.1);
      ctx.lineTo(sx + ha * 0.55, sy - hb * 0.1);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (r % 3 === 0 && c % 4 === 0) {
      ctx.strokeStyle = 'rgba(240, 240, 232, 0.8)';
      ctx.lineWidth = Math.max(1, 1.6 * zoom);
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(sx + k * ha * 0.16 - ha * 0.12, sy + k * hb * 0.06 + hb * 0.06);
        ctx.lineTo(sx + k * ha * 0.16 + ha * 0.12, sy + k * hb * 0.06 + hb * 0.06);
        ctx.stroke();
      }
    }
    return;
  }
  if (kind === 'seaport') {
    // porto: banchina in cemento con assi di legno e pali
    ctx.fillStyle = '#8a8f92';
    diamond(ctx, sx, sy, ha * 0.94, hb * 0.94);
    ctx.fill();
    ctx.strokeStyle = 'rgba(96, 78, 52, 0.5)';
    ctx.lineWidth = Math.max(0.8, 1 * zoom);
    for (const k of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(sx - ha * 0.9, sy + k * hb);
      ctx.lineTo(sx + ha * 0.9, sy + k * hb);
      ctx.stroke();
    }
    if (c % 3 === 1) {
      ctx.fillStyle = '#6a5a3e';
      ctx.beginPath();
      ctx.ellipse(sx - ha * 0.4, sy + hb * 0.2, Math.max(1.6, 2.4 * zoom), Math.max(1.2, 2 * zoom), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // discarica: terra smossa con cumuli di rifiuti e rifiuti sparsi
  ctx.fillStyle = '#8b7a5f';
  diamond(ctx, sx, sy, ha * 0.94, hb * 0.94);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 104, 80, 0.75)';
  diamond(ctx, sx, sy, ha * 0.78, hb * 0.78);
  ctx.fill();
  const h1 = hash2i(c, r, 61);
  const h2 = hash2i(c, r, 63);
  if (h1 > 0.35) {
    const rx = (h1 - 0.5) * ha * 0.7;
    const ry = (h2 - 0.5) * hb * 0.7;
    ctx.fillStyle = '#6c6350';
    ctx.beginPath();
    ctx.ellipse(sx + rx, sy + ry + 2, Math.max(2, 7 * zoom), Math.max(1.4, 4 * zoom), 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(206, 196, 170, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx + rx - 2, sy + ry, Math.max(1, 2.4 * zoom), Math.max(0.8, 1.4 * zoom), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (h2 > 0.78) {
    ctx.fillStyle = '#a64f3f';
    ctx.fillRect(sx - ha * 0.1, sy - hb * 0.05, Math.max(2, 4 * zoom), Math.max(1.4, 2.4 * zoom));
  }
}

/**
 * Velatura notturna (punto 6 del piano grafico): un solo gradiente verticale
 * e un fillRect a schermo intero sopra la scena animata, meno di 0,1 ms.
 * `night` è il grado di buio 0..1 (0 = giorno, nessun disegno).
 */
export function drawNightVeil(ctx: CanvasRenderingContext2D, w: number, h: number, night: number): void {
  if (!(night > 0.01) || w <= 0 || h <= 0) return;
  const k = Math.min(1, night);
  const a = k * NIGHT.veilAlpha;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, css(NIGHT.veilTop, a));
  g.addColorStop(0.5, css(NIGHT.veilMid, a * NIGHT.veilMidMul));
  g.addColorStop(1, css(NIGHT.veilBottom, a));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawPreview(ctx: CanvasRenderingContext2D, input: PreviewInput) {
  const { city, cam, width: w, height: h } = input;
  const rot = (((input.rot ?? 0) % 4) + 4) % 4;
  const zoom = cam.zoom;
  const ha = HA * zoom;
  const hb = HB * zoom;
  // anteprima delle reti in posa nella vista sotterranea
  if (input.showPipes && input.ghost && input.ghost.length > 0) {
    const gk = input.ghostKind ?? 'other';
    if (gk === 'pipe' || gk === 'wire' || gk === 'subway') {
      for (const g of input.ghost) {
        if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
        const [gR, gC] = rotateTile(rot, g.row, g.col);
        const p = {
          x: w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha,
          y: h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, g.row, g.col, zoom),
        };
        ctx.fillStyle = gk === 'pipe' ? 'rgba(72, 190, 255, 0.16)' : gk === 'wire' ? 'rgba(255, 208, 92, 0.14)' : 'rgba(196, 120, 255, 0.16)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, ha * 2.2, hb * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = gk === 'pipe' ? 'rgba(126, 222, 255, 0.95)' : gk === 'wire' ? 'rgba(255, 226, 140, 0.95)' : 'rgba(214, 168, 255, 0.95)';
        ctx.strokeStyle = gk === 'pipe' ? '#1a6fa8' : gk === 'wire' ? '#a06c1a' : '#6a3aa0';
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, 3.4 * zoom), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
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
    // blu = si può costruire, rosso = bloccato, giallo = zone/strade/reti
    const okGhost = input.ghostOk;
    // battito lento dell'anteprima: il bordo respira e la croce d'errore pulsa
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const pulse = 0.5 + 0.5 * Math.sin((nowMs / 1000) * ((Math.PI * 2) / FEEDBACK.pulsePeriod));
    ctx.fillStyle = okGhost === undefined ? FEEDBACK.ghostNeutralFill
      : okGhost ? FEEDBACK.ghostOkFill : FEEDBACK.ghostBadFill;
    ctx.strokeStyle = okGhost === undefined ? FEEDBACK.ghostNeutralStroke
      : okGhost ? FEEDBACK.ghostOkStroke : FEEDBACK.ghostBadStroke;
    ctx.lineWidth = Math.max(1, 1.4 * zoom);
    for (const g of input.ghost) {
      if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
      const [gR, gC] = rotateTile(rot, g.row, g.col);
      const gsx = w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha;
      const gsy = h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, g.row, g.col, zoom);
      diamond(ctx, gsx, gsy, ha * 0.94, hb * 0.94);
      ctx.fill();
      ctx.stroke();
      if (okGhost === false) {
        // croce d'errore al centro del tile bloccato
        ctx.save();
        ctx.strokeStyle = FEEDBACK.errorMark;
        ctx.lineWidth = Math.max(1.2, 1.6 * zoom);
        const ew = ha * FEEDBACK.errorMarkSize * (0.85 + pulse * 0.15);
        const eh = hb * FEEDBACK.errorMarkSize * (0.85 + pulse * 0.15);
        ctx.beginPath();
        ctx.moveTo(gsx - ew, gsy - eh); ctx.lineTo(gsx + ew, gsy + eh);
        ctx.moveTo(gsx + ew, gsy - eh); ctx.lineTo(gsx - ew, gsy + eh);
        ctx.stroke();
        ctx.restore();
      } else if (okGhost) {
        // bordo esterno che respira sui tile validi
        ctx.save();
        ctx.strokeStyle = FEEDBACK.ghostOkStroke;
        ctx.lineWidth = Math.max(0.8, (1 + FEEDBACK.pulseAmount * pulse) * zoom);
        diamond(ctx, gsx, gsy, ha * (0.94 + 0.04 * pulse), hb * (0.94 + 0.04 * pulse));
        ctx.stroke();
        ctx.restore();
      }
    }
    // etichetta viva (costo, numero di tile o motivo del divieto) sull'ultimo tile
    if (input.ghostInfo) {
      const last = input.ghost[input.ghost.length - 1];
      if (last.row >= 0 && last.col >= 0 && last.row < MAP_H && last.col < MAP_W) {
        const [gR, gC] = rotateTile(rot, last.row, last.col);
        const lx = w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha;
        const ly = h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, last.row, last.col, zoom) - 20 * zoom;
        const zk = Math.max(0.7, Math.min(1.35, zoom));
        ctx.save();
        ctx.font = `700 ${Math.max(11, FEEDBACK.labelFontPx * zk)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(input.ghostInfo).width + FEEDBACK.labelPadX * zk;
        const bh = Math.max(18, FEEDBACK.labelPadY * zk);
        roundRectPath(ctx, lx - tw / 2, ly - bh / 2, tw, bh, 5 * zk);
        ctx.fillStyle = okGhost === false ? FEEDBACK.labelBadFill : FEEDBACK.labelOkFill;
        ctx.fill();
        ctx.strokeStyle = okGhost === false ? FEEDBACK.labelBadStroke : FEEDBACK.labelOkStroke;
        ctx.lineWidth = Math.max(1.2, 1.6 * zk);
        ctx.stroke();
        ctx.fillStyle = okGhost === false ? FEEDBACK.labelBadText : FEEDBACK.labelOkText;
        ctx.fillText(input.ghostInfo, lx, ly + 0.5);
        ctx.restore();
      }
    }
  }

  // ---------------------------------------- impronta dell'edificio da piazzare
  if (input.footprint) {
    const fp = input.footprint;
    const n = Math.max(1, fp.size);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const pulse = 0.5 + 0.5 * Math.sin((nowMs / 1000) * ((Math.PI * 2) / FEEDBACK.pulsePeriod));
    // tile dell'impronta: verde se si può costruire, rosso se bloccata
    for (let dy = 0; dy < n; dy++) {
      for (let dx = 0; dx < n; dx++) {
        const rr = fp.row + dy;
        const cc = fp.col + dx;
        if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
        const [gR, gC] = rotateTile(rot, rr, cc);
        const gx = w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha;
        const gy = h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, rr, cc, zoom);
        ctx.fillStyle = fp.ok ? FEEDBACK.footOkFill : FEEDBACK.footBadFill;
        diamond(ctx, gx, gy, ha * 0.97, hb * 0.97);
        ctx.fill();
        ctx.strokeStyle = fp.ok ? FEEDBACK.footOkStroke : FEEDBACK.footBadStroke;
        ctx.lineWidth = Math.max(1.4, 1.9 * zoom);
        ctx.stroke();
      }
    }
    // angoli del lotto n×n alla quota dei rispettivi tile: il contorno segue
    // il rilievo e resta coerente con i tile illuminati dell'impronta; in vista
    // ruotata l'angolo in alto è il tile (R0, C0) del blocco ruotato
    const [R0, C0] = blockOrigin(rot, fp.row, fp.col, n, n);
    const cornerAt = (dR: number, dC: number, ox: number, oy: number) => {
      const [wr, wc] = unrotateTile(rot, R0 + dR, C0 + dC);
      return {
        x: w / 2 + ((C0 + dC - cam.cx) - (R0 + dR - cam.cy)) * ha + ox,
        y: h / 2 + ((C0 + dC - cam.cx) + (R0 + dR - cam.cy)) * hb - tileElevationPx(city, wr, wc, zoom) + oy,
      };
    };
    const topC = cornerAt(0, 0, 0, -hb);
    const rightC = cornerAt(0, n - 1, ha, 0);
    const bottomC = cornerAt(n - 1, n - 1, 0, hb);
    const leftC = cornerAt(n - 1, 0, -ha, 0);
    const cx = (topC.x + rightC.x + bottomC.x + leftC.x) / 4;
    const cy = (topC.y + rightC.y + bottomC.y + leftC.y) / 4;
    // sprite fantasma dell'edificio alla stessa quota della posa in drawScene
    const [ar, ac] = unrotateTile(rot, R0, C0);
    const sx0 = w / 2 + ((C0 - cam.cx) - (R0 - cam.cy)) * ha;
    const sy0 = h / 2 + ((C0 - cam.cx) + (R0 - cam.cy)) * hb - tileElevationPx(city, ar, ac, zoom);
    const anchorY = sy0 + (n - 1) * hb;
    let spr: Sprite | null = null;
    if (fp.customId !== undefined) {
      const cb = city.customBuildings[fp.customId];
      if (cb) spr = customSprite(cb);
    } else if (fp.key) {
      // stesso livello di nitidezza della posa: il fantasma coincide con l'edificio
      const fpLod = zoom >= SPRITE_LOD.crispZoom && SPRITE_LOD.crispLevels.includes(qualityLevel()) ? 1 : 0;
      spr = getBuildingSprite(fp.key, n, false, fpLod);
    }
    if (spr) {
      // il fantasma resta dentro i lotti che coprirà: si ritaglia al prisma
      // verticale dell'impronta, così l'ombra dello sprite non esce dal lotto
      const topY = Math.min(topC.y, leftC.y, rightC.y, anchorY - spr.oy * zoom);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bottomC.x, bottomC.y);
      ctx.lineTo(leftC.x, leftC.y);
      ctx.lineTo(leftC.x, topY);
      ctx.lineTo(rightC.x, topY);
      ctx.lineTo(rightC.x, rightC.y);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = fp.ok ? 0.58 : 0.32;
      blit(ctx, spr, sx0, anchorY, zoom);
      ctx.restore();
    }
    // maglia dei tile del lotto: ogni rombo è un tile (un 2×2 mostra quattro
    // tile, un 3×3 nove), così la misura dell'impronta si legge a colpo d'occhio
    ctx.save();
    ctx.strokeStyle = fp.ok ? FEEDBACK.footGridOk : FEEDBACK.footGridBad;
    ctx.lineWidth = Math.max(1, 1.1 * zoom);
    for (let dy = 0; dy < n; dy++) {
      for (let dx = 0; dx < n; dx++) {
        const rr = fp.row + dy;
        const cc = fp.col + dx;
        if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
        const [gR, gC] = rotateTile(rot, rr, cc);
        const gx = w / 2 + ((gC - cam.cx) - (gR - cam.cy)) * ha;
        const gy = h / 2 + ((gC - cam.cx) + (gR - cam.cy)) * hb - tileElevationPx(city, rr, cc, zoom);
        diamond(ctx, gx, gy, ha * 0.97, hb * 0.97);
        ctx.stroke();
      }
    }
    ctx.restore();
    // contorno esterno del lotto n×n con tratteggio che scorre (evidenzia lo spazio occupato)
    const zk = Math.max(0.7, Math.min(1.35, zoom));
    const dash = 8 * Math.max(0.6, zoom);
    const gap = 5 * Math.max(0.6, zoom);
    ctx.save();
    ctx.strokeStyle = fp.ok ? FEEDBACK.outlineOk : FEEDBACK.outlineBad;
    ctx.lineWidth = Math.max(2.2, 3 * zoom);
    ctx.setLineDash([dash, gap]);
    ctx.lineDashOffset = -(((nowMs / 1000) * FEEDBACK.marchSpeed * Math.max(0.6, zoom)) % (dash + gap));
    ctx.beginPath();
    ctx.moveTo(topC.x, topC.y);
    ctx.lineTo(rightC.x, rightC.y);
    ctx.lineTo(bottomC.x, bottomC.y);
    ctx.lineTo(leftC.x, leftC.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.restore();
    // croce d'errore al centro del lotto quando l'impronta è bloccata
    if (!fp.ok) {
      const ew = n * ha * FEEDBACK.errorMarkSize * (0.85 + pulse * 0.15);
      const eh = n * hb * FEEDBACK.errorMarkSize * (0.85 + pulse * 0.15);
      ctx.save();
      ctx.strokeStyle = FEEDBACK.errorMark;
      ctx.lineWidth = Math.max(2, 2.8 * zoom);
      ctx.beginPath();
      ctx.moveTo(cx - ew, cy - eh); ctx.lineTo(cx + ew, cy + eh);
      ctx.moveTo(cx + ew, cy - eh); ctx.lineTo(cx - ew, cy + eh);
      ctx.stroke();
      ctx.restore();
    }
    // etichetta della misura n×n sopra l'impronta
    const label = `${n}×${n}`;
    const lx = topC.x;
    const ly = topC.y - 14 * zk;
    ctx.save();
    ctx.font = `800 ${Math.max(12, FEEDBACK.footLabelFontPx * zk)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + FEEDBACK.footLabelPadX * zk;
    const bh = Math.max(20, FEEDBACK.footLabelPadY * zk);
    roundRectPath(ctx, lx - tw / 2, ly - bh / 2, tw, bh, 5 * zk);
    ctx.fillStyle = fp.ok ? FEEDBACK.footOkLabelFill : FEEDBACK.footBadLabelFill;
    ctx.fill();
    ctx.strokeStyle = fp.ok ? FEEDBACK.footOkLabelStroke : FEEDBACK.footBadLabelStroke;
    ctx.lineWidth = Math.max(1.6, 2.2 * zk);
    ctx.stroke();
    ctx.fillStyle = FEEDBACK.footLabelText;
    ctx.fillText(label, lx, ly + 0.5);
    ctx.restore();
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
