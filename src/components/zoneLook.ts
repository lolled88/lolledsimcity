import { hash2i } from '../game/rng';
import type { ZoneType } from '../game/types';
import { ZONE_STYLES, ZONE_THEMES, zoneVariant } from './sprites';

/** Probabilità della fascia di pregio di una zona: sale con il livello (0,35 → 0,8). */
export function zoneRichChance(level: number): number {
  return 0.2 + Math.min(4, Math.max(0, level)) * 0.15;
}

/** Vero se il tile è un campo: solo industria a bassa o media densità, seme del tile. */
export function zoneFarm(zone: ZoneType, level: number, row: number, col: number): boolean {
  return zone === 'i' && level <= 2 && hash2i(col, row, 77) < 0.45;
}

export interface ZoneLook {
  style: number;
  rich: boolean;
  theme: number;
  variant: number;
  farm: boolean;
}

/**
 * Progetto di un edificio di zona (160 varianti: 8 stili × 2 fasce di pregio ×
 * 10 temi): stile, fascia e tema vengono dai semi del tile e dal livello, non
 * dal valore o dall'inquinamento del giorno; restano fissi finché la zona non
 * cresce di livello.
 */
export function zoneLook(zone: ZoneType, level: number, row: number, col: number): ZoneLook {
  const style = Math.floor(hash2i(col, row, 31) * ZONE_STYLES);
  const rich = hash2i(col, row, 33) < zoneRichChance(level);
  const theme = Math.floor(hash2i(col, row, 35) * ZONE_THEMES);
  return { style, rich, theme, variant: zoneVariant(style, rich, theme), farm: zoneFarm(zone, level, row, col) };
}
