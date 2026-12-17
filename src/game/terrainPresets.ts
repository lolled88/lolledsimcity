// ---------------------------------------------------------------------------
// Terreni predefiniti (Real City Terrain, p. 33): quattro mondi originali con
// opzioni della regione (rilievo, acqua, fiume, alberi, neve, mare) e un seed
// base deterministico. Nel wizard di creazione regione scelgono forma del mondo
// e seed in un clic.
// ---------------------------------------------------------------------------
import type { RegionOptions } from './terrain';

export interface TerrainPreset {
  id: string;
  name: string;
  hint: string;
  options: RegionOptions;
  /** seed base di 16 caratteri esadecimali (anteprima e regione) */
  base: string;
}

export const TERRAIN_PRESETS: TerrainPreset[] = [
  {
    id: 'archipelago', name: 'Archipelago', hint: 'Many islands, open sea and shallow bays',
    options: { relief: 0.22, water: 0.78, river: 0.25, trees: 0.42, snow: 0.04, sea: 0.82 },
    base: 'a5c1e0f00d1a2b3c',
  },
  {
    id: 'valley', name: 'Green valley', hint: 'A wide river between wooded hills',
    options: { relief: 0.55, water: 0.42, river: 0.9, trees: 0.72, snow: 0.16, sea: 0.18 },
    base: '1a7e5c0d2b3f4a51',
  },
  {
    id: 'highland', name: 'Highland', hint: 'High plateaus, lakes and snowy peaks',
    options: { relief: 0.88, water: 0.34, river: 0.38, trees: 0.35, snow: 0.62, sea: 0.08 },
    base: 'b1c2d3e4f5061728',
  },
  {
    id: 'desert_coast', name: 'Coastal desert', hint: 'Dry flat land with a long beach and the sea',
    options: { relief: 0.14, water: 0.12, river: 0.06, trees: 0.08, snow: 0.0, sea: 0.72 },
    base: 'd3e2f1a0b9c8d7e6',
  },
];

export function terrainPresetFor(id: string): TerrainPreset | null {
  return TERRAIN_PRESETS.find((p) => p.id === id) ?? null;
}
