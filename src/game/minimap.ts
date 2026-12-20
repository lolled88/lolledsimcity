import { isZoneCode, roadKindOf, zoneOfCode } from './city';
import { T } from './terrain';

// ---------------------------------------------------------------------------
// Minimappa della città (64×64): colori del terreno, delle strade, delle zone
// (anche a densità media e alta, codici 40..45) e degli edifici. Funzioni pure
// per poterle provare nei test del motore.
// ---------------------------------------------------------------------------

export const MINIMAP_COLORS = {
  background: '#0a1422',
  water: '#2f6ea8',
  rock: '#8a9098',
  sand: '#bfae84',
  forest: '#3f6b48',
  grass: '#6fa060',
  roads: { street: '#6b7280', road: '#474c55', avenue: '#8a6a3a', highway: '#d08a2e', railtrack: '#7a5aa8' },
  zones: { r: '#8ee07a', c: '#6ac8f0', i: '#f0c84a' },
  building: '#c8d0d8',
  pipe: '#56b6e8',
  wire: '#ffd45c',
} as const;

/** Colore del terreno nella minimappa. */
export function minimapTerrainColor(t: number): string {
  if (t === T.WATER || t === T.RIVER) return MINIMAP_COLORS.water;
  if (t === T.ROCK || t === T.SNOW) return MINIMAP_COLORS.rock;
  if (t === T.SAND) return MINIMAP_COLORS.sand;
  if (t === T.FOREST || t === T.TREES || t === T.GIANT_TREE) return MINIMAP_COLORS.forest;
  return MINIMAP_COLORS.grass;
}

/** Colore sopra il terreno nella minimappa (null = niente da disegnare). */
export function minimapOverlayColor(code: number): string | null {
  if (code === 0) return null;
  const rk = roadKindOf(code);
  if (rk) return MINIMAP_COLORS.roads[rk];
  // le zone valgono per tutti i codici: 1..3 (bassa) e 40..45 (media e alta)
  if (isZoneCode(code)) {
    const z = zoneOfCode(code);
    return z ? MINIMAP_COLORS.zones[z] : null;
  }
  if (code >= 7) return MINIMAP_COLORS.building;
  return null;
}

/** Mappa dati della vista (overlay) o sovrapposta alla minimappa. */
export type OverlayKind = 'none' | 'pol' | 'lv' | 'tr' | 'rci' | 'rciR' | 'rciC' | 'rciI' | 'net' | 'aura' | 'crime' | 'dens' | 'power' | 'flam' | 'water' | 'zones';

/**
 * Mappa dati della minimappa dopo un cambio di vista: torna 'normal' quando
 * la vista torna a Normal map (`none`), segue la vista se la mini-mappa è
 * attiva (non 'normal'), altrimenti resta 'normal'.
 */
export function nextMiniLayer(mini: OverlayKind | 'normal', overlay: OverlayKind): OverlayKind | 'normal' {
  if (overlay === 'none') return 'normal';
  return mini === 'normal' ? 'normal' : overlay;
}
