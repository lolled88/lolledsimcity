// ---------------------------------------------------------------------------
// Strumenti della palette (View, Landscape, Zones, Transport, Utilities, Civic,
// Specials, Emergency): tipi, elenchi e testi del pannello dello strumento.
// Modulo puro senza React: i numeri vengono da BALANCE e si provano nei test.
// ---------------------------------------------------------------------------

import { ROAD_INFO, SUBWAY_INFO, type RoadVariant, type SpecialKind } from '../game/city';
import { ZONE_TYPES, buildingType } from '../game/buildingTypes';
import { BALANCE } from '../game/balance';
import type { BuildingKey, ZoneType } from '../game/types';

export type ZoneTool = 'rL' | 'rM' | 'rH' | 'cL' | 'cM' | 'cH' | 'iL' | 'iM' | 'iH';
export type SpecialTool = 'zLandfill' | 'zAirport' | 'zSeaport';
export type TerrainTool = 'raise' | 'lower' | 'level' | 'tree' | 'pond';
export type RoadTool = RoadVariant;
export type Tool = 'pan' | 'query' | 'bulldoze' | 'dezone' | 'wire' | 'pipe' | 'subwayrail' | RoadTool | ZoneTool | SpecialTool | TerrainTool | Exclude<BuildingKey, ZoneType>;

/** Varianti di trasporto: strada stretta, strada, viale, superstrada e binari. */
export const ROAD_TOOLS: RoadTool[] = ['road', 'street', 'avenue', 'highway', 'railtrack'];
export const isRoadTool = (t: Tool | string): t is RoadTool => (ROAD_TOOLS as string[]).includes(t);
export const isDriveTool = (t: Tool | string): boolean => t === 'road' || t === 'street' || t === 'avenue' || t === 'highway';

export const ZONE_TOOLS: Record<ZoneTool, { zone: ZoneType; density: 0 | 1 | 2; label: string }> = {
  rL: { zone: 'r', density: 0, label: 'Residential, low density' },
  rM: { zone: 'r', density: 1, label: 'Residential, medium density' },
  rH: { zone: 'r', density: 2, label: 'Residential, high density' },
  cL: { zone: 'c', density: 0, label: 'Commercial, low density' },
  cM: { zone: 'c', density: 1, label: 'Commercial, medium density' },
  cH: { zone: 'c', density: 2, label: 'Commercial, high density' },
  iL: { zone: 'i', density: 0, label: 'Industrial, low density' },
  iM: { zone: 'i', density: 1, label: 'Industrial, medium density' },
  iH: { zone: 'i', density: 2, label: 'Industrial, high density' },
};
export const ZONE_TOOL_KEYS = Object.keys(ZONE_TOOLS) as ZoneTool[];
/** Zone speciali (WP-05): discarica, aeroporto e porto, si disegnano trascinando. */
export const SPECIAL_TOOLS: Record<SpecialTool, { kind: SpecialKind; label: string; short: string }> = {
  zLandfill: { kind: 'landfill', label: 'Landfill zone', short: 'Landfill' },
  zAirport: { kind: 'airport', label: 'Airport zone', short: 'Airport' },
  zSeaport: { kind: 'seaport', label: 'Seaport zone', short: 'Seaport' },
};
export const SPECIAL_TOOL_KEYS = Object.keys(SPECIAL_TOOLS) as SpecialTool[];

/** Testo del pannello dello strumento: titolo, descrizione e righe di numeri. */
export function toolDetails(tool: Tool): { title: string; desc: string; lines: string[] } {
  if (tool === 'pan') return { title: 'Hand', desc: 'Drag to pan the map, scroll to zoom.', lines: [] as string[] };
  if (tool === 'query') return { title: 'Query', desc: 'Click a tile to inspect its terrain, zone, building and networks.', lines: [] as string[] };
  if (tool === 'bulldoze') return { title: 'Demolish', desc: 'Removes zones, roads, networks, buildings and planted trees.', lines: ['Cost: 1-25 §'] };
  if (tool === 'dezone') return { title: 'De-zone', desc: 'Clears a zone (residential, commercial, industrial or special) back to empty land without demolishing roads, networks or buildings.', lines: ['Cost: 1 § per tile', 'A landfill zone that still holds garbage cannot be cleared'] };
  if (tool in SPECIAL_TOOLS) {
    const sp = SPECIAL_TOOLS[tool as SpecialTool];
    const spec = BALANCE.zones.special[sp.kind];
    const extra = sp.kind === 'airport'
      ? ' Invented in 1915: it brings tourism and noise, and needs power and water.'
      : sp.kind === 'seaport'
        ? ' It needs a shoreline with water connected to the map edge: it brings freight and jobs.'
        : ' It stores garbage until full, lowers land value (NIMBY) and cannot be bulldozed while it holds trash.';
    return {
      title: sp.label,
      desc: `Drag a rectangle of at least ${spec.minW}×${spec.minH} tiles (${spec.minW} wide, ${spec.minH} high) on empty land beside a street, road or avenue.${extra}`,
      lines: [`Cost: ${spec.cost} § per tile · upkeep ${spec.upkeep} §/month per tile`],
    };
  }
  if (isRoadTool(tool)) {
    const info = ROAD_INFO[tool];
    const works = ` Drag across water: bridges are built straight, joining land on both sides (${info.bridge} §). Drag across mountains: a tunnel runs through the rock (${info.tunnel} §).`;
    const lines = [`Cost: ${info.cost} § per tile · ${info.bridge} § bridge · ${info.tunnel} § tunnel`, `Traffic capacity: ${info.capacity}`];
    return { title: info.label, desc: `${info.desc}${works}`, lines };
  }
  if (tool === 'subwayrail') return { title: SUBWAY_INFO.label, desc: SUBWAY_INFO.desc, lines: [`Cost: ${SUBWAY_INFO.cost} § per tile`, 'Underground layer: the underground view opens while this tool is active'] };
  if (tool === 'wire') return { title: 'Power Line', desc: 'Carries power from plants to zones and buildings. It is an overhead layer: it crosses roads, zones and buildings.', lines: [`Cost: ${BALANCE.rules.wireCost} § per tile`] };
  if (tool === 'pipe') return { title: 'Water Pipe', desc: 'Brings water from towers to zones and buildings. It is an underground layer on land: it runs under roads, zones and buildings.', lines: [`Cost: ${BALANCE.rules.pipeCost} § per tile`] };
  const tc = BALANCE.rules.terrain;
  if (tool === 'raise') return { title: 'Raise land', desc: 'Lifts the terrain by one contour step (terraces and hills). Roads, zones, buildings, networks, water, rock and beaches stay as they are.', lines: [`Cost: ${tc.raise} § per tile`] };
  if (tool === 'lower') return { title: 'Lower land', desc: 'Digs the terrain down by one contour step. It stops at sea level and does not touch water, rock, roads, zones, buildings or networks.', lines: [`Cost: ${tc.lower} § per tile`] };
  if (tool === 'level') return { title: 'Level land', desc: 'Flattens the tile to the average height of its neighbours. Water, rock, beaches and occupied tiles stay as they are.', lines: [`Cost: ${tc.level} § per tile`] };
  if (tool === 'tree') return { title: 'Plant trees', desc: 'Plants a tree on empty grass tiles. Click a planted tree again to grow a giant sequoia. The bulldozer clears them.', lines: [`Cost: ${tc.tree} § per tree · ${tc.giantTree} § giant tree · clear ${tc.clearTree} § (${tc.clearGiantTree} § giant)`] };
  if (tool === 'pond') return { title: 'Create water', desc: 'Drag across empty grass, forest or sand to dig a pond, a lake or a canal: the tile becomes water and its land neighbours get a sandy shore. Rock, mountains, regional routes, roads, zones, buildings and networks stay dry. The bulldozer drains water you dug (natural lakes and rivers stay).', lines: [`Cost: ${tc.pond} § per tile · drain ${tc.drain} §`] };
  if (tool in ZONE_TOOLS) {
    const zt = ZONE_TOOLS[tool as ZoneTool];
    const z = ZONE_TYPES[zt.zone];
    const dens = zt.density === 0 ? 'low density: houses and small shops' : zt.density === 1 ? 'medium density: apartments and offices' : 'high density: towers and big business';
    const dn = BALANCE.thresholds.rci.density;
    const lines = [`Cost: ${BALANCE.zones.cost} § per tile`];
    lines.push(zt.density === 1
      ? `First building grows with demand; apartments need land value ${dn.medium.toFixed(2)} and water pipes`
      : zt.density === 2
        ? `First building grows with demand; towers need land value ${dn.high.toFixed(2)} and water pipes`
        : 'Houses grow with demand: power, water and road access');
    return { title: zt.label, desc: `${z.desc} Zone: ${dens}.`, lines };
  }
  const bt = buildingType(tool as Exclude<BuildingKey, ZoneType>);
  const lines = [`Size: ${bt.size}×${bt.size} tiles · Cost: ${bt.cost.toLocaleString('en-US')} §`];
  if (bt.upkeep) lines.push(`Upkeep: ${bt.upkeep} §/month`);
  if (bt.power > 0) lines.push(`Power: +${bt.power} (produces)`);
  else if (bt.power < 0) lines.push(`Power: −${-bt.power} (uses)`);
  if (bt.water > 0) lines.push(`Water: +${bt.water} (produces)`);
  else if (bt.water < 0) lines.push(`Water: −${-bt.water} (uses)`);
  if (bt.jobs) lines.push(`Jobs: +${bt.jobs}`);
  if (bt.pollution) lines.push(`Pollution: ${Math.round(bt.pollution * 100)}%`);
  if (bt.radius) lines.push(`Coverage radius: ${bt.radius} tiles`);
  if (bt.capacity) lines.push(`Capacity: ${bt.capacity}`);
  if (bt.year) lines.push(`Invention year: ${bt.year} (not available before)`);
  if (bt.landmark) lines.push(`Landmark: max ${BALANCE.rules.maxLandmarks} per city`);
  return { title: bt.label, desc: bt.desc, lines };
}
