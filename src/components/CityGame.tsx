'use client';

import {
  Fragment, useCallback, useEffect, useMemo, useRef, useState,
  type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  City, KNOB_NAMES, ROAD_INFO, SUBWAY_INFO, borderDir, isRoadCode,
  type CityFlows, type ConnectionDir, type ConnectionKind, type DialogKind, type NeighborFlow, type Op,
  type RoadVariant, type SpecialKind,
} from '@/game/city';
import { BUILDINGS, ZONE_TYPES, buildingType, type BuildingType } from '@/game/buildingTypes';
import { MAP_H, MAP_W } from '@/game/constants';
import {
  BALANCE, DIFFICULTY_INFO, DIFFICULTY_ORDER, INVENTIONS, LOOK_ORDER, LOOKS, MAYOR_MAX, YEAR_MAX, YEAR_MIN,
  inventedBy, nextInvention, ordinanceYearly, parseCityOptions,
} from '@/game/balance';
import {
  ZOOM_MAX_PREF, ZOOM_MIN_PREF, getPrefs, resetPrefs, savePrefs, type Prefs,
} from '@/game/prefs';
import { playEffect, stopAudio, syncAudio } from './audio';
import { clearOverrideImages, loadOverrideFiles, localOverrideAvailable, overrideCount } from './assetOverrideLoader';
import Exchange from './Exchange';
import HelpPanel from './HelpPanel';
import TutorialGuide from './Tutorial';
import { readTutorial, restartTutorial, writeTutorial } from '@/game/tutorial';
import { advisorQaFor } from '@/game/glossary';
import { applyState, base64ToBytes, bytesToBase64, decodeCitySave, encodeCitySave, stateOf } from '@/game/persist';
import { T } from '@/game/terrain';
import { SCENARIOS, DAYS_PER_MONTH, type ScenarioGoal } from '@/game/scenarios';
import { decodeShare, encodeScenarioShare } from '@/game/share';
import { DEAL_CONNECTION_LABEL, DEAL_LABEL } from '@/game/neighbors';
import Architect from './Architect';
import ScenarioCreator from './ScenarioCreator';
import GameIcon from './GameIcon';
import type { BuildingKey, CityStats, GridSnapshot, ZoneType } from '@/game/types';
import type { CityNeighbor, CityPayload } from '@/lib/apiTypes';
import { animBudgetInfo, drawAnimations } from './anim';
import { dragTiles } from '@/game/roadPaint';
import { rotateTile, turnView, unrotateTile } from '@/game/view';
import { MINIMAP_COLORS, minimapOverlayColor, minimapTerrainColor, nextMiniLayer } from '@/game/minimap';
import {
  clampCamera, drawNightVeil, drawPreview, drawScene, MAX_ZOOM, MIN_ZOOM, screenToTile, TH, TW, tileElevationPx,
  type Camera, type OverlayKind, type OverlayMax, type TileCoord, type ViewLayers,
} from './iso';
import { nightFactor, nightSpritesOn, noteFrameMs, qualityInfo, qualityLevel, setQualityMode } from './renderQuality';

type ZoneTool = 'rL' | 'rM' | 'rH' | 'cL' | 'cM' | 'cH' | 'iL' | 'iM' | 'iH';
type SpecialTool = 'zLandfill' | 'zAirport' | 'zSeaport';
type TerrainTool = 'raise' | 'lower' | 'level' | 'tree' | 'pond';
type RoadTool = RoadVariant;
type Tool = 'pan' | 'query' | 'bulldoze' | 'dezone' | 'wire' | 'pipe' | 'subwayrail' | RoadTool | ZoneTool | SpecialTool | TerrainTool | Exclude<BuildingKey, ZoneType>;

/** Varianti di trasporto: strada stretta, strada, viale, superstrada e binari. */
const ROAD_TOOLS: RoadTool[] = ['road', 'street', 'avenue', 'highway', 'railtrack'];
const isRoadTool = (t: Tool | string): t is RoadTool => (ROAD_TOOLS as string[]).includes(t);
const isDriveTool = (t: Tool | string): boolean => t === 'road' || t === 'street' || t === 'avenue' || t === 'highway';

const ZONE_TOOLS: Record<ZoneTool, { zone: ZoneType; density: 0 | 1 | 2; label: string }> = {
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
const ZONE_TOOL_KEYS = Object.keys(ZONE_TOOLS) as ZoneTool[];
/** Zone speciali (WP-05): discarica, aeroporto e porto, si disegnano trascinando. */
const SPECIAL_TOOLS: Record<SpecialTool, { kind: SpecialKind; label: string; short: string }> = {
  zLandfill: { kind: 'landfill', label: 'Landfill zone', short: 'Landfill' },
  zAirport: { kind: 'airport', label: 'Airport zone', short: 'Airport' },
  zSeaport: { kind: 'seaport', label: 'Seaport zone', short: 'Seaport' },
};
const SPECIAL_TOOL_KEYS = Object.keys(SPECIAL_TOOLS) as SpecialTool[];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ZOOM_STEPS = [0.65, 0.85, 1.1, 1.55, 2.2];
const DRAG_TOOLS: Tool[] = [...ZONE_TOOL_KEYS, ...SPECIAL_TOOL_KEYS, ...ROAD_TOOLS, 'wire', 'pipe', 'subwayrail', 'bulldoze', 'dezone', 'raise', 'lower', 'level', 'tree', 'pond'];

const TOOL_ICON = (tool: Tool): string => {
  if (tool === 'pan') return '🖐️';
  if (tool === 'query') return '🔍';
  if (tool === 'raise') return '🏔️';
  if (tool === 'lower') return '🕳️';
  if (tool === 'level') return '📐';
  if (tool === 'tree') return '🌲';
  if (tool === 'pond') return '🌊';
  if (tool === 'subwayrail') return '🚇';
  if (tool === 'busstop') return '🚏';
  if (tool === 'subway_rail') return '🔁';
  if (tool === 'onramp') return '↗️';
  if (tool === 'rL') return '🏠';
  if (tool === 'rM') return '🏘️';
  if (tool === 'rH') return '🏙️';
  if (tool === 'cL') return '🏪';
  if (tool === 'cM') return '🏬';
  if (tool === 'cH') return '🏢';
  if (tool === 'iL') return '🏭';
  if (tool === 'iM') return '🏭';
  if (tool === 'iH') return '🏭';
  if (tool === 'road') return '🛣️';
  if (tool === 'street') return '🚸';
  if (tool === 'avenue') return '🌆';
  if (tool === 'highway') return '🛤️';
  if (tool === 'railtrack') return '🚆';
  if (tool === 'wire') return '⚡';
  if (tool === 'pipe') return '💧';
  if (tool === 'bulldoze') return '🚜';
  if (tool === 'dezone') return '🧽';
  if (tool === 'zLandfill') return '🗑️';
  if (tool === 'zAirport') return '🛫';
  if (tool === 'zSeaport') return '⚓';
  if (tool === 'coal') return '⚫';
  if (tool === 'oil') return '🛢️';
  if (tool === 'gas') return '🔥';
  if (tool === 'nuclear') return '☢️';
  if (tool === 'fusion' || tool === 'fusion_plant') return '⚛️';
  if (tool === 'wind') return '🌀';
  if (tool === 'solar') return '☀️';
  if (tool === 'water' || tool === 'pump') return '💧';
  if (tool === 'desalination') return '🚰';
  if (tool === 'treatment') return '🧪';
  if (tool === 'microwave') return '🛰️';
  if (tool === 'wte') return '♻️';
  if (tool === 'police') return '🚓';
  if (tool === 'fire') return '🚒';
  if (tool === 'hospital') return '🏥';
  if (tool === 'school') return '🎓';
  if (tool === 'university') return '🏛️';
  if (tool === 'library') return '📚';
  if (tool === 'museum') return '🖼️';
  if (tool === 'theater') return '🎭';
  if (tool === 'stadium' || tool === 'ferris') return '🎡';
  if (tool === 'park' || tool === 'plaza') return '🌳';
  if (tool === 'airport') return '✈️';
  if (tool === 'seaport') return '🚢';
  if (tool === 'rail' || tool === 'subway') return '🚉';
  if (tool === 'landfill' || tool === 'recycling') return '♻️';
  if (tool === 'arco' || tool === 'pyramid') return '🏆';
  if (tool === 'tv_tower' || tool === 'tower') return '📡';
  return '🏗️';
};

const SECRET_CODES = ['goldenkey', 'greencity', 'boomtown', 'calmharbor'] as const;

const KEY_HINT: Partial<Record<Tool, string>> = {
  rL: 'Q', rM: 'W', rH: 'E', cL: 'A', cM: 'S', cH: 'D', iL: 'Z', iM: 'X', iH: 'C',
  road: 'R', wire: 'L', pipe: 'I', bulldoze: 'B', hospital: 'H', fire: 'F', police: 'P',
  park: 'J', school: 'K', rail: 'T', landfill: 'Y',
};

interface PaletteItem {
  tool: Tool;
  label: string;
  key?: string;
  /** sezione del menu (Water, Power, Waste, ...) */
  section?: string;
}
type GroupKind = 'view' | 'land' | 'zones' | 'tools' | 'dispatch' | 'action';
interface PaletteGroup {
  id: string;
  label: string;
  icon: string;
  kind: GroupKind;
  columns?: number;
  items?: PaletteItem[];
}

const BUILDING_KEYS = Object.keys(BUILDINGS) as Exclude<BuildingKey, ZoneType>[];
/** Vero se lo strumento è un edificio del catalogo (non zona, strada, rete o paesaggio). */
const isBuildingTool = (t: Tool): boolean => (BUILDING_KEYS as string[]).includes(t);
/** Etichetta della misura (n×n) dell'edificio selezionato, per palette e anteprima. */
const toolSizeTag = (t: Tool): string | null => {
  if (!isBuildingTool(t)) return null;
  const bt = BUILDINGS[t as Exclude<BuildingKey, ZoneType>];
  return bt ? `${bt.size}×${bt.size}` : null;
};
const keysIn = (...cats: BuildingType['category'][]): PaletteItem[] =>
  BUILDING_KEYS.filter((k) => cats.includes(BUILDINGS[k].category)).map((k) => ({
    tool: k as Tool,
    label: BUILDINGS[k].label,
    key: KEY_HINT[k as Tool],
  }));
const keysOf = (...keys: Exclude<BuildingKey, ZoneType>[]): PaletteItem[] =>
  keys.map((k) => ({ tool: k as Tool, label: BUILDINGS[k].label, key: KEY_HINT[k as Tool] }));
/** Mette l'intestazione di sezione sul primo elemento di un gruppo. */
const withSection = (section: string, items: PaletteItem[]): PaletteItem[] =>
  items.map((it, i) => (i === 0 ? { ...it, section } : it));

/** Palette degli strumenti in stile SC3000: colonna a destra, sottopalette a scomparsa. */
const PALETTE: PaletteGroup[] = [
  { id: 'view', label: 'View', icon: '🖐️', kind: 'view' },
  {
    id: 'land', label: 'Landscape', icon: '⛰️', kind: 'land', columns: 2,
    items: [
      ...withSection('Terrain', [
        { tool: 'raise', label: 'Raise land' },
        { tool: 'lower', label: 'Lower land' },
        { tool: 'level', label: 'Level land' },
      ]),
      ...withSection('Water', [{ tool: 'pond', label: 'Create water' }]),
      ...withSection('Greenery', [{ tool: 'tree', label: 'Plant trees' }]),
    ],
  },
  { id: 'zones', label: 'Zones', icon: '🏘️', kind: 'zones' },
  {
    id: 'transport', label: 'Transport', icon: '🛣️', kind: 'tools', columns: 2,
    items: [
      ...withSection('Roads', [
        { tool: 'road', label: 'Road', key: 'R' },
        { tool: 'street', label: 'Street' },
        { tool: 'avenue', label: 'Avenue' },
        { tool: 'highway', label: 'Highway' },
      ]),
      ...withSection('Rail', [{ tool: 'railtrack', label: 'Rail Track' }, ...keysOf('rail')]),
      ...withSection('Subway', [{ tool: 'subwayrail', label: 'Lay Subway Rail' }, ...keysOf('subway', 'subway_rail')]),
      ...withSection('Bus & Ramp', keysOf('busstop', 'onramp')),
      ...withSection('Air & Sea', keysOf('airport', 'seaport')),
    ],
  },
  {
    id: 'utilities', label: 'Utilities', icon: '⚡', kind: 'tools', columns: 2,
    items: [
      ...withSection('Water', [{ tool: 'pipe', label: 'Water Pipe', key: 'I' }, ...keysIn('water')]),
      ...withSection('Power', [{ tool: 'wire', label: 'Power Line', key: 'L' }, ...keysIn('power')]),
      ...withSection('Waste', keysIn('utility')),
    ],
  },
  {
    id: 'civic', label: 'Civic', icon: '🏛️', kind: 'tools', columns: 2,
    items: [
      ...withSection('Safety', keysOf('police', 'fire', 'jail')),
      ...withSection('Health', keysOf('hospital')),
      ...withSection('Education', keysOf('school', 'college', 'university', 'library')),
      ...withSection('Parks & Culture', keysOf('park', 'small_park', 'large_park', 'fountain', 'park_pond', 'playground', 'plaza', 'museum', 'theater', 'cathedral', 'stadium', 'tv_tower', 'marina', 'zoo', 'sports_park')),
    ],
  },
  {
    id: 'specials', label: 'Specials', icon: '🏆', kind: 'tools', columns: 2,
    items: withSection('Landmarks', keysIn('gift')),
  },
  { id: 'dispatch', label: 'Emergency', icon: '🚨', kind: 'dispatch' },
  { id: 'demolish', label: 'Demolish', icon: '🚜', kind: 'action' },
];

const SECTION_ICON: Record<string, string> = {
  Terrain: 'terrain', Greenery: 'greenery', Roads: 'transport', Rail: 'rail', Subway: 'rail',
  'Bus & Ramp': 'transport', 'Air & Sea': 'air',
  Water: 'water', Power: 'power', Waste: 'waste', Safety: 'safety', Health: 'health', Education: 'education',
  'Parks & Culture': 'parks', Landmarks: 'landmarks',
};

const GROUP_INFO: Record<string, { title: string; desc: string }> = {  view: { title: 'View', desc: 'Pan, query tiles, zoom, center the map and toggle the block grid.' },
  land: { title: 'Landscape', desc: 'Terrain: raise, lower or level the land. Water: dig ponds, lakes and canals with sandy shores. Greenery: plant trees; click a tree again to grow a giant tree.' },
  zones: { title: 'Zones', desc: 'Zone residential, commercial and industrial land at low, medium or high density. Special zones: drag a rectangle for a Landfill (2×2+), an Airport (5×3+, invented 1915, power and water) or a Seaport (6×2+, with a shoreline connected to the map edge). De-zone clears a zone without demolishing it.' },
  transport: { title: 'Transport', desc: 'Roads: road, street, avenue and highway (bridges over water, tunnels through rock). Rail: rail track and train station. Subway: underground subway rail, subway station and subway-to-rail link. Bus & Ramp: bus stop and on-ramp (corner between a highway and a road). Air & Sea: airport and seaport.' },
  utilities: { title: 'Utilities', desc: 'Water (pipe, tower, pumping station, treatment plant, desalination), Power (line and plants, wind, solar, microwave) and Waste (landfill, incinerator, recycling, waste-to-energy).' },
  civic: { title: 'Civic', desc: 'Safety, Health, Education and Parks & Culture services of the city.' },
  specials: { title: 'Specials', desc: 'Landmarks: City Arch, Ferris Wheel, Crystal Pyramid, TV Tower, Cathedral, Museum and the S.C. 3000 Reactor.' },
  dispatch: { title: 'Emergency', desc: 'Go to the disaster, sound the warning siren, send the fire brigade, police or rescue teams, call the crop dusters and start a disaster.' },
  demolish: { title: 'Demolish', desc: 'Bulldoze zones, roads, networks, buildings and planted trees.' },
};

/** Gruppo della palette a cui appartiene uno strumento. */
function paletteOf(tool: Tool): string {
  if (tool === 'pan' || tool === 'query') return 'view';
  if (tool === 'raise' || tool === 'lower' || tool === 'level' || tool === 'tree' || tool === 'pond') return 'land';
  if (tool in ZONE_TOOLS || tool in SPECIAL_TOOLS || tool === 'dezone') return 'zones';
  if (tool === 'bulldoze') return 'demolish';
  if (isRoadTool(tool) || tool === 'subwayrail') return 'transport';
  if (tool === 'wire' || tool === 'pipe') return 'utilities';
  const cat = BUILDINGS[tool as Exclude<BuildingKey, ZoneType>]?.category;
  if (cat === 'power' || cat === 'water' || cat === 'utility') return 'utilities';
  if (cat === 'transport') return 'transport';
  if (cat === 'gift') return 'specials';
  return 'civic';
}

/** Livello ottimale (marcatore azzurro) dei budget di servizio: knob 3..8. */
const SERVICE_OPTIMUM: Partial<Record<number, number>> = {
  3: BALANCE.finance.optimum.transport, 4: BALANCE.finance.optimum.police, 5: BALANCE.finance.optimum.fire,
  6: BALANCE.finance.optimum.health, 7: BALANCE.finance.optimum.education, 8: BALANCE.finance.optimum.parks,
};

const DIALOG_TEXT: Record<DialogKind, { title: string; body: string; accept: string; reject?: string }> = {
  gift_arco: { title: 'A gift from the Foundation', body: 'The Foundation wants to donate the City Arch: a monument that will bring a big image boost. Do you accept?', accept: 'Accept the Arch', reject: 'Refuse' },
  gift_fusion: { title: 'S.C. 3000 Reactor', body: 'A benefactor offers the city a fusion reactor and 60,000 § for the works: nearly endless clean power. Do you accept? You choose where to place it.', accept: 'Accept the reactor', reject: 'Refuse' },
  gift_cash: { title: 'Donation', body: 'A generous citizen donates 10,000 § to the city.', accept: 'Accept', reject: 'Refuse' },
  disaster_fire: { title: 'Fire!', body: 'A fire broke out in the city: without firefighters it will spread.', accept: 'Close' },
  disaster_tornado: { title: 'Tornado!', body: 'A tornado hit the city.', accept: 'Close' },
  disaster_earthquake: { title: 'Earthquake!', body: 'An earthquake damaged some buildings.', accept: 'Close' },
  disaster_ufo: { title: 'UFO!', body: 'Strange visitors are flying over the city.', accept: 'Close' },
  disaster_meltdown: { title: 'Reactor meltdown!', body: 'A nuclear plant melted down: the area is contaminated.', accept: 'Close' },
  disaster_riot: { title: 'Riot in the city!', body: 'Citizens took to the streets: restore order with more services.', accept: 'Close' },
  advice: { title: 'Advisor advice', body: 'Residential taxes are very high: citizens are unhappy. Consider lowering them in the Budget.', accept: 'Got it' },
  news: { title: 'News', body: 'The city is the focus of regional attention.', accept: 'OK' },
  offer: { title: 'Regional offer', body: 'A 5,000 § grant to support city growth. Do you accept?', accept: 'Accept', reject: 'Refuse' },
  casino: { title: 'Proposal from outside the city', body: 'Investors want to open a casino: 15,000 § now, but more crime and lower land value. Do you accept?', accept: 'Accept casino', reject: 'Refuse' },
  prison: { title: 'Maximum security prison', body: 'The state offers 12,000 § to host a prison: funds now, but land value drops. Do you accept?', accept: 'Accept prison', reject: 'Refuse' },
  petition: { title: 'Citizens petition', body: 'Citizens ask to cut residential taxes by 20%. Do you accept? (approval +4, or -4 if you refuse)', accept: 'Accept petition', reject: 'Refuse' },
  garbage: { title: 'Garbage emergency', body: 'Trash is piling up: build a landfill or an incinerator to dispose of it.', accept: 'Got it' },
  deal_renegotiate: { title: 'Deal renegotiation', body: 'A neighboring city asks to renegotiate the deals: accepting pays 1,200 § and keeps the terms; refusing cancels the deals with a 1,500 § penalty.', accept: 'Renegotiate (+1,200 §)', reject: 'Cancel deals (−1,500 §)' },
  scenario_won: { title: 'Scenario complete!', body: 'You reached the scenario goal before the deadline: the reward has been paid into the treasury and the medal is yours.', accept: 'Close' },
  scenario_lost: { title: 'Scenario failed', body: 'The deadline passed before the goal was reached. Study the city, fix the weak services and try another scenario.', accept: 'Close' },
  deal_expired: { title: 'Business deal expired', body: 'A trade contract with a neighboring city has reached the end of its term. Open the Budget panel to sign a new deal.', accept: 'Close' },
  transport_strike: { title: 'Transit strike', body: 'The transportation budget is too low: buses, subways and trains are on strike and roads are wearing out faster. Raise the Transportation Budget in the Budget window.', accept: 'Close' },
  police_strike: { title: 'Police on strike', body: 'The police budget is below 20%: officers are on strike, police stations stop working and crime is rising. Raise the Police Budget (station radius and strength grow with it).', accept: 'Close' },
  fire_strike: { title: 'Firefighters on strike', body: 'The fire budget is below 20%: fire stations are closed and fires burn longer without anyone putting them out. Raise the Fire Budget in the Budget window.', accept: 'Close' },
  disaster_toxic: { title: 'Toxic cloud!', body: 'A toxic cloud is drifting over the city: it damages buildings and zones on its way. Dispatch the rescue teams or wait for it to blow over.', accept: 'Close' },
  disaster_whirlpool: { title: 'Whirlpool!', body: 'A huge whirlpool is churning the water: seaports and marinas near it are swallowed. Dispatch the rescue teams.', accept: 'Close' },
  disaster_locusts: { title: 'Plague of locusts!', body: 'Swarming locusts are eating the zoned land: call the crop dusters (3 per swarm, 1,200 § each) to protect the fields around the swarm.', accept: 'Close' },
  disaster_junk: { title: 'Space junk!', body: 'Debris falling from orbit smashed into the city and hit buildings and zones. Dispatch the police to keep the streets in order.', accept: 'Close' },
};

/** Disastri che si possono far partire dalla palette Emergency (WP-07). */
const DISASTER_KINDS: DialogKind[] = [
  'disaster_fire', 'disaster_tornado', 'disaster_earthquake', 'disaster_riot', 'disaster_ufo', 'disaster_meltdown',
  'disaster_toxic', 'disaster_whirlpool', 'disaster_locusts', 'disaster_junk',
];

const ADVISORS: { name: string; role: string }[] = [
  { name: 'Maria Conti', role: 'Finance' },
  { name: 'Luca Ferri', role: 'Transport' },
  { name: 'Sofia Bianchi', role: 'Environment' },
  { name: 'Giorgio Verdi', role: 'Planning' },
  { name: 'Anna Neri', role: 'Safety' },
  { name: 'Paolo Rossi', role: 'Health & Education' },
  { name: 'Elena Gialli', role: 'Utilities' },
];

/** Ordinanze (knob 13..31) di ogni advisor: il Meet mostra quelle del ruolo (WP-09). */
const ORDINANCE_ROLES: Record<string, number[]> = {
  Finance: [26, 27],
  Transport: [20, 30],
  Environment: [13, 17, 18, 22, 23, 24, 28],
  Planning: [14, 15, 19, 25, 31],
  Safety: [16],
  'Health & Education': [21],
  Utilities: [29],
};

/** Meet · News Topics (WP-09): notizie brevi dell'advisor scelto. */
function advisorTopics(role: string, s: CityStats, city: City): string[] {
  const out: string[] = [];
  switch (role) {
    case 'Finance':
      out.push(`Treasury ${Math.round(city.funds).toLocaleString('en-US')} § · income ${s.income} / expenses ${s.expenses} §/day`);
      if (city.funds < 0) out.push('Treasury in the red: raise taxes or cut services');
      if (s.income < s.expenses) out.push('Income does not cover expenses');
      if (city.knobs[0] > 70) out.push('Residential taxes are high');
      break;
    case 'Transport':
      out.push(`Traffic ${s.traffic}% · transit ${city.transitInfo().strike ? 'on strike' : 'running'}`);
      if (s.traffic > 70) out.push('Gridlock at rush hour');
      if (city.roadWear() < 0.9) out.push('Roads are wearing out');
      break;
    case 'Environment':
      out.push(`Air pollution ${s.pollution}% · water pollution ${s.waterPollution}% · garbage ${s.garbage}%`);
      if (s.garbage > 60) out.push('Garbage is piling up');
      if (s.waterPollution > 55) out.push('Water pollution is high');
      if (s.clean > 60) out.push('Clean industry leads the way');
      break;
    case 'Planning':
      out.push(`Land value ${s.landValue}% · RCI demand ${city.rci.join(' / ')}`);
      if (s.landValue < 35) out.push('Low land value: parks and services help');
      break;
    case 'Safety':
      out.push(`Crime ${s.crime}% · fires ${s.fires} · criminals in jail ${s.criminals}`);
      if (s.crime > 45) out.push('Crime is rising');
      if (city.fires.size > 0) out.push('Fires burning in the city');
      if (city.serviceStrike('police') || city.serviceStrike('fire')) out.push('Police or fire strike');
      break;
    case 'Health & Education':
      out.push(`Life expectancy ${s.lifeExpectancy} yrs · education ${s.education}% · approval ${s.approval}%`);
      if (s.approval < 45) out.push('Citizens are unhappy');
      if (s.education < 35) out.push('Schools and libraries raise education');
      break;
    default:
      out.push(`Power ${s.powered}% · water ${s.watered}%`);
      if (s.blackout) out.push('Blackout in progress');
      if (s.powered < 80) out.push('Power is short');
      if (s.watered < 80) out.push('Water is short');
      break;
  }
  return out;
}

/** Meet · Briefings (WP-09): testo dell'advisor con i numeri chiave. */
function advisorBriefing(role: string, s: CityStats, city: City): string[] {
  const facts: Record<string, string> = {
    Finance: `Income ${s.income} §/day · expenses ${s.expenses} §/day · funds ${Math.round(city.funds).toLocaleString('en-US')} §.`,
    Transport: `Traffic ${s.traffic}% · road wear ${Math.round(city.roadWear() * 100)}% · transit ${city.transitInfo().strike ? 'on strike' : 'running'}.`,
    Environment: `Pollution ${s.pollution}% · water pollution ${s.waterPollution}% · garbage ${s.garbage}%.`,
    Planning: `Land value ${s.landValue}% · desirability ${s.desirability}% · RCI ${city.rci.join(' / ')}.`,
    Safety: `Crime ${s.crime}% · fires ${s.fires} · criminals in jail ${s.criminals}.`,
    'Health & Education': `Life expectancy ${s.lifeExpectancy} yrs · EQ ${s.eqYoung}/${s.eqAdult}/${s.eqOld} · approval ${s.approval}%.`,
  };
  return [advisorText(role, s, city), facts[role] ?? `Power ${s.powered}% · water ${s.watered}% · blackout ${s.blackout ? 'yes' : 'no'}.`];
}

/** Valore con unità dell'Impact Analysis: % attaccato, altrimenti unità separata. */
const fmtImpact = (v: number, unit: string) => (unit.startsWith('%') ? `${v}%` : `${v} ${unit}`);

function advisorText(role: string, s: CityStats, city: City): string {
  switch (role) {
    case 'Finance':
      if (city.funds < 0) return 'We are in the red: raise taxes or cut services in the Budget.';
      if (s.income < s.expenses) return 'Income does not cover expenses: review taxes or ordinances.';
      if (city.knobs[0] > 70) return 'Residential taxes are high: citizens may leave.';
      return `Treasury of ${Math.round(city.funds).toLocaleString('en-US')} §: budget under control.`;
    case 'Transport':
      if (s.traffic > 70) return 'Traffic is gridlocked: add roads or a subway station.';
      if (s.traffic < 15) return 'Roads are flowing: the network holds up.';
      return `Traffic at ${s.traffic}%: watch the main junctions.`;
    case 'Environment':
      if (s.garbage > 60) return `Garbage at ${s.garbage}%: a landfill or incinerator is needed.`;
      if (s.waterPollution > 55) return `Water pollution at ${s.waterPollution}%: build a water treatment plant.`;
      if (s.pollution > 55) return 'Pollution is high: add parks and move industry.';
      return 'Air, water and garbage under control.';
    case 'Planning':
      if (s.landValue < 35) return 'Land value is low: parks, plazas and services will raise it.';
      if (city.rci[0] > 60) return 'Strong residential demand: zone new areas.';
      return `Land value at ${s.landValue}%: good planning.`;
    case 'Safety':
      if (city.serviceStrike('fire') || city.serviceStrike('police')) return 'The Police or Fire budget is below 20%: the service is on strike.';
      if (city.fires.size > 0) return `Fires burning on ${city.fires.size} tiles: dispatch the fire brigade or build fire stations.`;
      if (s.crime > 45) return 'Crime is rising: build police stations and a jail (criminals stay off the streets).';
      return `Crime at ${s.crime}%: the city is safe.`;
    case 'Health & Education':
      if (s.education < 35) return 'Education is low: schools, libraries and universities.';
      if (s.approval < 45) return 'Approval is low: listen to citizens and improve services.';
      return `Education ${s.education}%, approval ${s.approval}%.`;
    default:
      if (s.blackout) return 'Blackout: demand is above capacity, build more plants.';
      if (s.powered < 80) return `Power at ${s.powered}%: add plants and power lines.`;
      if (s.watered < 80) return `Water at ${s.watered}%: water towers and pipes.`;
      return `Power ${s.powered}% and water ${s.watered}%: networks efficient.`;
  }
}

function cityNews(s: CityStats, city: City) {
  if (city.calendarNews && city.generated < city.calendarNewsUntil) {
    return { headline: city.calendarNews, body: city.calendarNewsBody ?? '', advisor: 'Events' };
  }
  if (city.activeDisaster) {
    const info = DIALOG_TEXT[city.activeDisaster.kind];
    return { headline: info.title, body: info.body, advisor: 'Safety' };
  }
  if (city.fires.size > 0) return { headline: 'Fires burning in the city', body: 'Flames are spreading between dry tiles: dispatch the fire brigade or build fire stations.', advisor: 'Safety' };
  if (s.garbage > 65) return { headline: 'Garbage emergency in the city', body: 'Trash is piling up in the neighborhoods: citizens ask for a landfill or incinerator.', advisor: 'Environment' };
  if (s.blackout) return { headline: 'Blackout: the power grid is overloaded', body: 'Demand has been above capacity for weeks: build more plants before one blows up.', advisor: 'Utilities' };
  if (s.powered < 60) return { headline: 'Blackout: the city goes dark', body: 'Power is missing: build a plant and connect it with power lines.', advisor: 'Utilities' };
  if (s.waterPollution > 60) return { headline: 'Water pollution rising', body: 'Waste water is dirtying the lake: a Water Treatment Plant and fewer incinerators will clean it.', advisor: 'Environment' };
  if (s.pollution > 60) return { headline: 'Smog and pollution', body: 'Air quality is getting worse: parks and environmental ordinances can help.', advisor: 'Environment' };
  if (s.traffic > 70) return { headline: 'Traffic gridlocked at rush hour', body: 'Roads are saturated: add new roads or a subway.', advisor: 'Transport' };
  const fun = [
    ['Woman discovers husband is a rare yucca plant', 'After 36 years of marriage, Mrs. Ada finds out her husband is a succulent: the family asks for more parks.'],
    ['City prints all the wrong numbers: 15 weddings', 'The city phone book has a typo: the mayor promises a revision.'],
    ['From the desk of Wise Guy Sammy', 'Our columnist asks for more plazas and a fountain downtown.'],
    ['City festival: new neighborhoods coming', 'Population is growing and residents ask for schools and libraries.'],
  ];
  const seed = Math.abs(Math.floor(city.funds)) + s.population + city.generated;
  const f = fun[seed % fun.length];
  return { headline: f[0], body: f[1], advisor: seed % 2 ? 'Planning' : 'Finance' };
}

const TERRAIN_NAMES: Record<number, string> = {
  0: 'grass', 1: 'forest', 2: 'rock', 3: 'beach', 4: 'lake', 5: 'river', 6: 'railway', 7: 'highway', 8: 'subway', 9: 'snow', 10: 'trees',
};

function nearestWater(city: City): { row: number; col: number } | null {
  let best: { row: number; col: number } | null = null;
  let bd = Infinity;
  const mx = city.w / 2;
  const my = city.h / 2;
  for (let i = 0; i < city.terrain.tiles.length; i++) {
    const t = city.terrain.tiles[i];
    if (t !== 4 && t !== 5) continue;
    const row = Math.floor(i / MAP_W), col = i % MAP_W;
    const d = Math.hypot(row - my, col - mx);
    if (d < bd) { bd = d; best = { row, col }; }
  }
  return best;
}

const connWhat = (kind: ConnectionKind) => (kind === 'road' ? 'road' : kind === 'wire' ? 'power line' : 'water pipe');

function describeTile(city: City, row: number, col: number): { title: string; lines: string[] } {
  const q = city.queryDetails(row, col);
  const lines = [
    `Terrain: ${TERRAIN_NAMES[q.terrain] ?? 'terrain'}`,
    `Elevation: step ${q.elevation} of 10`,
  ];
  if (q.zone) {
    const zn = q.zone.kind === 'r' ? 'Residential' : q.zone.kind === 'c' ? 'Commercial' : 'Industrial';
    const dens = q.zone.density === 0 ? 'low' : q.zone.density === 1 ? 'medium' : 'high';
    lines.push(`Zone: ${zn} (${dens} density), level ${q.zone.level}, capacity ${q.zone.capacity.toLocaleString('en-US')}`);
    lines.push(`Use: ${q.zone.powered ? 'powered' : 'no power'} · ${q.zone.watered ? 'watered' : 'no water'} · ${q.zone.road ? 'road access' : 'no road'}`);
  } else if (q.special) {
    const nm = q.special.kind === 'landfill' ? 'Landfill' : q.special.kind === 'airport' ? 'Airport' : 'Seaport';
    lines.push(`Special zone: ${nm} (${q.special.tiles} tiles, ${q.special.active ? 'active' : 'inactive'})`);
    if (q.special.stored !== undefined && q.special.capacity) {
      lines.push(`Garbage stored: ${(q.special.stored ?? 0).toLocaleString('en-US')} of ${q.special.capacity.toLocaleString('en-US')} units`);
    }
  } else if (q.road) {
    const nm = q.road.variant === 'road' ? 'Road' : ROAD_INFO[q.road.variant].label;
    lines.push(`Road: ${nm}${q.road.bridge ? ` (${q.road.bridge} bridge)` : ''}${q.road.tunnel ? ' (tunnel)' : ''} · wear ${Math.round(q.road.wear * 100)}%${q.road.hole ? ' · pothole' : ''}`);
  }
  if (q.building) {
    const bd = q.building;
    lines.push(`Building: ${bd.label}${bd.custom ? ' (Architect)' : ''} ${bd.size}×${bd.size} — built ${bd.builtYear} (${bd.ageYears} yrs)`);
    const use = [
      bd.capacity !== undefined ? `capacity ${bd.capacity.toLocaleString('en-US')}` : null,
      bd.jobs !== undefined ? `jobs ${bd.jobs.toLocaleString('en-US')}` : null,
      bd.power !== 0 ? `power ${bd.power > 0 ? '+' : '−'}${Math.abs(bd.power)}` : null,
      bd.water !== 0 ? `water ${bd.water > 0 ? '+' : '−'}${Math.abs(bd.water)}` : null,
      bd.pollution ? `pollution ${Math.round(bd.pollution * 100)}%` : null,
      bd.year !== undefined ? `invented ${bd.year}` : null,
    ].filter(Boolean);
    if (use.length) lines.push(`Use: ${use.join(' · ')}`);
    if (bd.historical) lines.push('Historical: protected from the bulldozer');
    if (bd.abandoned) lines.push(`Abandoned: ${bd.abandonReason ?? 'neglected'}`);
    if (bd.replacement) lines.push(`Replaced by: ${bd.replacement.name} (#${bd.replacement.id})`);
  }
  if (q.wires) lines.push(`Power line (overhead layer)${q.wireLive ? ' · live' : ' · not energized'}`);
  if (q.pipes) lines.push(`Water pipe (underground layer)${q.wetPipe ? ' · wet' : ' · dry'}`);
  if (q.subway) lines.push('Subway rail (underground layer)');
  const fireDays = city.fires.get(row * MAP_W + col);
  if (fireDays !== undefined) lines.push(`Fire: ${fireDays} days burning`);
  if (q.history.growthDays !== null) lines.push(`Last zone growth: ${q.history.growthDays} days ago`);
  return { title: `Tile (${row}, ${col})`, lines };
}

interface SnapItem {
  id: string;
  caption: string;
  size: string;
  created_at: string;
  data: string;
}

/** Colore di una cella della minimappa per la mappa dati scelta (Use as mini-map). */
function overlaySwatch(kind: OverlayKind, grid: GridSnapshot, gi: number, mx: OverlayMax): string | null {
  const a = (v: number) => Math.max(0.12, Math.min(0.85, 0.08 + Math.max(0, Math.min(1, v)) * 0.62)).toFixed(2);
  if (kind === 'pol') return `rgba(239,68,68,${a(grid.pol[gi] / Math.max(1, mx.pol))})`;
  if (kind === 'lv') return `rgba(34,197,94,${a(grid.lv[gi] / Math.max(1, mx.lv))})`;
  if (kind === 'tr') return `rgba(168,85,247,${a(grid.tr[gi] / Math.max(1, mx.tr))})`;
  if (kind === 'aura') {
    const v = grid.aura?.[gi] ?? 0;
    return `rgba(${v < 0 ? '244,63,94' : '244,114,182'},${a(Math.max(0, v) / Math.max(1, mx.aura ?? 1))})`;
  }
  if (kind === 'crime') return `rgba(239,68,68,${a((grid.crime?.[gi] ?? 0) / Math.max(1, mx.crime ?? 1))})`;
  if (kind === 'dens') return `rgba(59,130,246,${a((grid.dens?.[gi] ?? 0) / Math.max(1, mx.dens ?? 1))})`;
  if (kind === 'power') return `rgba(125,211,252,${a((grid.power?.[gi] ?? 0) / Math.max(1, mx.power ?? 1))})`;
  if (kind === 'flam') return `rgba(249,115,22,${a((grid.flam?.[gi] ?? 0) / Math.max(1, mx.flam ?? 1))})`;
  if (kind === 'water') return `rgba(37,99,235,${a((grid.water?.[gi] ?? 0) / Math.max(1, mx.water ?? 1))})`;
  if (kind === 'zones') {
    const zk = grid.zones?.[gi] ?? 0;
    if (!zk) return null;
    const col = zk === 1 ? '74,222,128' : zk === 2 ? '56,189,248' : zk === 3 ? '251,191,36' : zk === 4 ? '148,163,184' : zk === 5 ? '45,212,191' : '146,116,88';
    return `rgba(${col},0.75)`;
  }
  if (kind === 'rci' || kind === 'rciR' || kind === 'rciC' || kind === 'rciI') {
    const v = kind === 'rci' ? grid.rci[gi] : kind === 'rciR' ? grid.rciR?.[gi] ?? 0 : kind === 'rciC' ? grid.rciC?.[gi] ?? 0 : grid.rciI?.[gi] ?? 0;
    if (v <= 0) return null;
    const m = kind === 'rci' ? mx.rci : kind === 'rciR' ? mx.rciR ?? 1 : kind === 'rciC' ? mx.rciC ?? 1 : mx.rciI ?? 1;
    return `rgba(56,189,248,${a(v / Math.max(1, m))})`;
  }
  return null;
}

function opFor(tool: Tool, row: number, col: number): Op | null {
  if (tool === 'pan' || tool === 'query') return null;
  if (tool in ZONE_TOOLS) {
    const z = ZONE_TOOLS[tool as ZoneTool];
    return { type: 'zone', zone: z.zone, density: z.density, row, col };
  }
  if (tool in SPECIAL_TOOLS) {
    const sp = SPECIAL_TOOLS[tool as SpecialTool];
    return { type: 'special', kind: sp.kind, row, col };
  }
  if (tool === 'dezone') return { type: 'dezone', row, col };
  if (isRoadTool(tool) || tool === 'wire' || tool === 'pipe' || tool === 'subwayrail' || tool === 'bulldoze'
    || tool === 'raise' || tool === 'lower' || tool === 'level' || tool === 'tree' || tool === 'pond') return { type: tool, row, col };
  return { type: 'build', key: tool as Exclude<BuildingKey, ZoneType>, row, col };
}

function toolDetails(tool: Tool) {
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
  if (tool === 'wire') return { title: 'Power Line', desc: 'Carries power from plants to zones and buildings. It is an overhead layer: it crosses roads, zones and buildings.', lines: ['Cost: 5 § per tile'] };
  if (tool === 'pipe') return { title: 'Water Pipe', desc: 'Brings water from towers to zones and buildings. It is an underground layer on land: it runs under roads, zones and buildings.', lines: ['Cost: 5 § per tile'] };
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
    return { title: zt.label, desc: `${z.desc} Zone: ${dens}.`, lines: ['Cost: 10 § per tile'] };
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
  if (bt.landmark) lines.push('Landmark: max 10 per city');
  return { title: bt.label, desc: bt.desc, lines };
}

/**
 * Vero se il fuoco è su un pulsante o legame raggiunto da tastiera
 * (`:focus-visible`): lì Spazio lo attiva e non centra la mappa.
 */
function spaceForControl(): boolean {
  const a = document.activeElement;
  if (!(a instanceof HTMLElement)) return false;
  const control = a instanceof HTMLButtonElement || a instanceof HTMLAnchorElement ||
    a.tagName === 'SUMMARY' || a.getAttribute('role') === 'button';
  if (!control) return false;
  try {
    return a.matches(':focus-visible');
  } catch {
    return false;
  }
}

type DragState =
  | { mode: 'pan'; startX: number; startY: number; cam: Camera }
  | { mode: 'paint'; start: TileCoord; current: TileCoord; tool: Tool; cancel?: boolean }
  | null;

/** Forma del trascinamento: rettangolo per zone e ruspa, linea per strade, reti e paesaggio. */
function paintShape(tool: Tool): 'line' | 'rect' {
  return tool in ZONE_TOOLS || tool in SPECIAL_TOOLS || tool === 'bulldoze' || tool === 'dezone' ? 'rect' : 'line';
}

/**
 * Tile del trascinamento. Per la strada che tocca l'acqua il ponte deve essere
 * dritto: si aggancia all'asse dominante del trascinamento e si allunga fino
 * alla riva, così il ponte unisce la terraferma da entrambi i lati.
 */
function paintPath(city: City, tool: Tool, a: TileCoord, b: TileCoord): [number, number][] {
  const shape = paintShape(tool);
  const raw = dragTiles(shape, a.row, a.col, b.row, b.col);
  if (shape !== 'line' || !isDriveTool(tool)) return raw;
  const isWater = (r: number, c: number) => {
    if (r < 0 || c < 0 || r >= MAP_H || c >= MAP_W) return false;
    const t = city.terrain.tiles[r * MAP_W + c];
    return t === T.WATER || t === T.RIVER;
  };
  if (!raw.some(([r, c]) => isWater(r, c))) return raw;
  const walk = (r: number, c: number, dr: number, dc: number) => {
    let rr = r, cc = c, k = 0;
    while (k < 24 && isWater(rr, cc)) {
      rr += dr; cc += dc; k++;
      if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) break;
    }
    return { r: Math.max(0, Math.min(MAP_H - 1, rr)), c: Math.max(0, Math.min(MAP_W - 1, cc)) };
  };
  const dr = b.row - a.row, dc = b.col - a.col;
  if (Math.abs(dc) >= Math.abs(dr)) {
    const dir = dc >= 0 ? 1 : -1;
    let c0 = a.col;
    let c1 = b.col;
    if (isWater(a.row, c0)) c0 = walk(a.row, c0, 0, -dir).c;
    if (isWater(a.row, c1) || (dir > 0 ? c1 <= c0 : c1 >= c0)) c1 = walk(a.row, c1, 0, dir).c;
    return dragTiles('line', a.row, c0, a.row, c1);
  }
  const dir = dr >= 0 ? 1 : -1;
  let r0 = a.row;
  let r1 = b.row;
  if (isWater(r0, a.col)) r0 = walk(r0, a.col, -dir, 0).r;
  if (isWater(r1, a.col) || (dir > 0 ? r1 <= r0 : r1 >= r0)) r1 = walk(r1, a.col, dir, 0).r;
  return dragTiles('line', r0, a.col, r1, a.col);
}

function RciBar({ label, value, color }: { label: string; value: number; color: string }) {
  const v = Math.max(-1, Math.min(1, value));
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-14 w-4 overflow-hidden rounded bg-black/40">
        <div className="absolute left-0 top-1/2 h-px w-full bg-white/25" />
        {v >= 0
          ? <div className={`absolute bottom-1/2 left-0 w-full ${color}`} style={{ height: `${v * 50}%` }} />
          : <div className="absolute left-0 top-1/2 w-full bg-rose-400" style={{ height: `${-v * 50}%` }} />}
      </div>
      <span className="text-[10px] text-[#44547c]">{label}</span>
      <span className="text-[10px] tabular-nums text-[#2c3a60]">{Math.round(v * 100)}</span>
    </div>
  );
}

/** Indicatore RCI compatto sempre visibile nella barra in basso (stile SC3000). */
function MiniRci({ rci, onOpen }: { rci: [number, number, number]; onOpen: () => void }) {
  const bars: [string, string, number][] = [['R', '#22c55e', rci[0]], ['C', '#38bdf8', rci[1]], ['I', '#f59e0b', rci[2]]];
  return (
    <button
      onClick={onOpen}
      title={`RCI demand — R ${Math.round(rci[0] * 100)} · C ${Math.round(rci[1] * 100)} · I ${Math.round(rci[2] * 100)}. Click to cycle: all areas, R, C, I, off.`}
      aria-label="RCI demand: click to cycle the area maps"
      className="flex shrink-0 items-end gap-1 rounded border border-[#4a64a8]/45 bg-white/50 px-1.5 py-0.5 transition hover:bg-white/80"
    >
      {bars.map(([label, color, value]) => {
        const v = Math.max(-1, Math.min(1, value));
        return (
          <span key={label} className="flex flex-col items-center">
            <span className="relative block h-5 w-2.5 overflow-hidden rounded-sm border border-[#4a64a8]/25 bg-[#eef2fd]">
              <span className="absolute left-0 top-1/2 h-px w-full bg-[#1b2852]/30" />
              {v >= 0
                ? <span className="absolute bottom-1/2 left-0 w-full" style={{ height: `${Math.max(2, v * 50)}%`, background: color }} />
                : <span className="absolute left-0 top-1/2 w-full bg-rose-500" style={{ height: `${Math.max(2, -v * 50)}%` }} />}
            </span>
            <span className="text-[7px] font-bold leading-none text-[#1b2852]">{label}</span>
          </span>
        );
      })}
    </button>
  );
}

function PopulationChart({ history, onClose }: { history: number[]; onClose: () => void }) {
  const vals = history.slice(-48);
  const cur = vals.length ? vals[vals.length - 1] : 0;
  const min = vals.length ? Math.min(...vals) : 0;
  const max = vals.length ? Math.max(...vals) : 0;
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const delta = vals.length > 1 ? vals[vals.length - 1] - vals[0] : 0;
  const W = 480, H = 200, padL = 46, padR = 14, padT = 14, padB = 26;
  const x0 = padL, x1 = W - padR, y0 = padT, y1 = H - padB;
  const lo = min === max ? Math.max(0, min - 10) : min - (max - min) * 0.12;
  const hi = min === max ? max + 10 : max + (max - min) * 0.12;
  const span = Math.max(1, hi - lo);
  const pts = vals.map((v, i) => {
    const x = vals.length > 1 ? x0 + ((x1 - x0) * i) / (vals.length - 1) : (x0 + x1) / 2;
    const y = y1 - ((v - lo) / span) * (y1 - y0);
    return [x, y] as [number, number];
  });
  const linePath = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const areaPath = pts.length ? `${linePath} L${pts[pts.length - 1][0].toFixed(1)} ${y1} L${pts[0][0].toFixed(1)} ${y1} Z` : '';
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div className="w-[min(96%,36rem)] rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
          <span className="text-sm font-bold text-white">📈 Population trend</span>
          <button onClick={onClose} aria-label="Close population chart" className="text-[#cfe4f6] hover:text-white">✕</button>
        </div>
        <div className="p-3 text-xs">
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-[#5a6890]">Population</div>
              <div className="text-2xl font-extrabold tabular-nums text-[#101c3d]">{Math.round(cur).toLocaleString('en-US')}</div>
            </div>
            <div className="text-[11px] text-[#2c3a60]">
              Change: <b className={delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-rose-700' : ''}>{delta > 0 ? '+' : ''}{Math.round(delta).toLocaleString('en-US')}</b>
            </div>
            <div className="text-[11px] text-[#2c3a60]">Average: <b className="tabular-nums">{Math.round(avg).toLocaleString('en-US')}</b></div>
            <div className="text-[11px] text-[#2c3a60]">Min / Max: <b className="tabular-nums">{Math.round(min).toLocaleString('en-US')} / {Math.round(max).toLocaleString('en-US')}</b></div>
          </div>
          {vals.length < 2 ? (
            <p className="mt-4 rounded-lg border border-[#9fb0e0] bg-white/60 p-4 text-center text-[11px] text-[#3a4a78]">
              Simulate a few days to see how the population changes day by day.
            </p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full rounded-lg border border-[#9fb0e0] bg-white/70" role="img" aria-label="Population chart">
              <defs>
                <linearGradient id="popAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(56, 189, 248, 0.55)" />
                  <stop offset="100%" stopColor="rgba(56, 189, 248, 0.06)" />
                </linearGradient>
              </defs>
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = y0 + (y1 - y0) * t;
                const v = hi - (hi - lo) * t;
                return (
                  <g key={t}>
                    <line x1={x0} y1={y} x2={x1} y2={y} stroke="rgba(60, 82, 140, 0.18)" strokeWidth="1" />
                    <text x={x0 - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#3a4a78">{Math.round(v).toLocaleString('en-US')}</text>
                  </g>
                );
              })}
              <path d={areaPath} fill="url(#popAreaGrad)" />
              <path d={linePath} fill="none" stroke="#1d7fd0" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3.4" fill="#1d7fd0" stroke="#ffffff" strokeWidth="1.4" />
              <text x={x0} y={H - 8} fontSize="9" fill="#3a4a78">{vals.length} days ago</text>
              <text x={x1} y={H - 8} textAnchor="end" fontSize="9" fill="#3a4a78">today</text>
            </svg>
          )}
          <p className="mt-2 text-[10px] leading-snug text-[#4a5a84]">
            Daily population recorded during the simulation (last {vals.length} of 48 days). The line rises when new residents move in and falls when people leave or homes are lost.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CityGame({ cityId, onExit, onLogout }: { cityId: string; onExit: () => void; onLogout: () => void }) {
  const [city, setCity] = useState<City | null>(null);
  const cityRef = useRef<City | null>(null);
  // anteprima e cursore si disegnano nel loop animazioni senza ridisegnare la mappa
  const uiRef = useRef<{ hover: TileCoord | null; preview: { tool: Tool; a: TileCoord; b: TileCoord } | null; tool: Tool; architectPlace: number | null; giftPlace: boolean; fusionPlace: boolean; showPipes: boolean }>(
    { hover: null, preview: null, tool: 'pan', architectPlace: null, giftPlace: false, fusionPlace: false, showPipes: false },
  );
  const rafHover = useRef<number | null>(null);
  const pendingHover = useRef<{ h: TileCoord | null } | null>(null);
  const rafCam = useRef<number | null>(null);
  const pendingCam = useRef<Camera | null>(null);
  const [meta, setMeta] = useState<{ name: string; sx: number; sy: number; region: string; regionId?: number; pw: number; ph: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    playEffect('notice');
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2600);
  }, []);

  const [pipeView, setPipeView] = useState(false);
  const [tool, setTool] = useState<Tool>('pan');
  const showPipes = pipeView || tool === 'pipe' || tool === 'subwayrail';
  useEffect(() => () => {
    if (rafHover.current !== null) cancelAnimationFrame(rafHover.current);
    if (rafCam.current !== null) cancelAnimationFrame(rafCam.current);
  }, []);
  const [hoverTool, setHoverTool] = useState<Tool | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [hoverGroup, setHoverGroup] = useState<string | null>(null);
  const [queryTile, setQueryTile] = useState<{ row: number; col: number } | null>(null);
  const previewRef = useRef<{ tool: Tool; a: TileCoord; b: TileCoord } | null>(null);
  const setPreview = useCallback((p: { tool: Tool; a: TileCoord; b: TileCoord } | null) => {
    previewRef.current = p;
    uiRef.current = { ...uiRef.current, preview: p };
  }, []);
  const [rot, setRot] = useState(0);
  const rotRef = useRef(rot);
  useEffect(() => { rotRef.current = rot; }, [rot]);
  const [overlay, setOverlay] = useState<OverlayKind>('none');
  const [speed, setSpeed] = useState<0 | 1 | 2 | 3>(1);
  const [cam, setCam] = useState<Camera>({ cx: 128, cy: 128, zoom: 1 });
  const camRef = useRef(cam);
  useEffect(() => { camRef.current = cam; }, [cam]);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const hoverRef = useRef(hover);
  useEffect(() => { hoverRef.current = hover; }, [hover]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetTab, setBudgetTab] = useState<'income' | 'expenses'>('income');
  const [tickerDialog, setTickerDialog] = useState<DialogKind | null>(null);
  const [disasterPick, setDisasterPick] = useState<DialogKind>('disaster_fire');
  const [layersOpen, setLayersOpen] = useState(false);
  const [viewLayers, setViewLayers] = useState<ViewLayers>({ transport: true, wires: true, flora: true, zoned: true, buildings: true, zones: true, subway: true, pipes: true });
  const [miniLayer, setMiniLayer] = useState<OverlayKind | 'normal'>('normal');
  // cambio di mappa dati: la mini-mappa torna normale quando la vista torna a Normal map
  const pickOverlay = useCallback((next: OverlayKind) => {
    setOverlay(next);
    setMiniLayer((m) => nextMiniLayer(m, next));
  }, []);
  const [hideUi, setHideUi] = useState(false);
  const [snapOpen, setSnapOpen] = useState(false);
  const [snapSize, setSnapSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [snapCaption, setSnapCaption] = useState('');
  const [snapshots, setSnapshots] = useState<SnapItem[]>([]);
  const [snapBusy, setSnapBusy] = useState(false);
  const [snapZoom, setSnapZoom] = useState<string | null>(null);
  const [loanAmount, setLoanAmount] = useState(10000);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [customName, setCustomName] = useState('My Scenario');
  const [customGoal, setCustomGoal] = useState<ScenarioGoal>('population');
  const [customTarget, setCustomTarget] = useState(4000);
  const [customMonths, setCustomMonths] = useState(60);
  const [customReward, setCustomReward] = useState(15000);
  const [architectOpen, setArchitectOpen] = useState(false);
  const [architectPlace, setArchitectPlace] = useState<number | null>(null);
  // regalo della Fondazione (City Arch): modalità di piazzamento a mano libera
  const [giftPlace, setGiftPlace] = useState(false);
  // regalo del benefattore (S.C. 3000 Reactor): si posa dove vuole il sindaco
  const [fusionPlace, setFusionPlace] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  // i valori correnti per il loop di disegno (nessun re-render necessario)
  useEffect(() => {
    uiRef.current = { ...uiRef.current, hover, tool, architectPlace, giftPlace, fusionPlace, showPipes };
  }, [hover, tool, architectPlace, giftPlace, fusionPlace, showPipes]);
  const cheatBufRef = useRef('');
  // sostituzione (WP-08): finestra Replace aperta dalla Query e Peek-a-boo
  const [replaceKey, setReplaceKey] = useState<Exclude<BuildingKey, ZoneType> | null>(null);
  const [peekReplace, setPeekReplace] = useState(false);
  const [shareCode, setShareCode] = useState('');
  const [newsOpen, setNewsOpen] = useState(false);
  const [advisorsOpen, setAdvisorsOpen] = useState(false);
  // WP-09: finestra Neighbors, Meet con l'advisor, Rewards & Opportunities e Impact Analysis
  const [neighborsOpen, setNeighborsOpen] = useState(false);
  const [meetOpen, setMeetOpen] = useState<{ name?: string; sx: number; sy: number; flow: CityFlows | null } | null>(null);
  const [meetRole, setMeetRole] = useState('Finance');
  const [meetTab, setMeetTab] = useState<'news' | 'brief' | 'ordinances'>('news');
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [impactOpen, setImpactOpen] = useState(false);
  const [structuresOpen, setStructuresOpen] = useState(false);
  const [popChartOpen, setPopChartOpen] = useState(false);
  const [gridLines, setGridLines] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // opzioni della città (pp. 28-30, 68-71) e preferenze locali (pp. 35-36)
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optMayor, setOptMayor] = useState('');
  const [optDiff, setOptDiff] = useState(1);
  const [optYear, setOptYear] = useState(String(YEAR_MAX));
  const [optDisasters, setOptDisasters] = useState(true);
  const [optBudget, setOptBudget] = useState(true);
  const [optLook, setOptLook] = useState(0);
  const [optError, setOptError] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(() => {
    const p = getPrefs();
    setQualityMode(p.graphics);
    return p;
  });
  const [overrideNote, setOverrideNote] = useState<string | null>(null);
  const prefsRef = useRef(prefs);
  useEffect(() => { prefsRef.current = prefs; }, [prefs]);
  // punto 6: qualità adattiva e ciclo giorno/notte facoltativo
  const [nightOn, setNightOn] = useState(false);
  const nightRef = useRef(0);
  const nightOnRef = useRef(false);
  const qualityRef = useRef(qualityLevel());
  const disasterSeenRef = useRef(0);
  const disasterCamRef = useRef<string | null>(null);
  const tipsShownRef = useRef(false);
  // preferenze salvate nel browser e audio procedurale (si sblocca al primo tocco)
  useEffect(() => {
    syncAudio(prefsRef.current);
    const unlock = () => syncAudio(getPrefs());
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      stopAudio();
    };
  }, []);
  // consiglio all'apertura della città (preferenza "Show tips at startup")
  useEffect(() => {
    if (!city || tipsShownRef.current) return;
    tipsShownRef.current = true;
    const id = setTimeout(() => {
      if (getPrefs().showTips) showNotice('Tip: drag to pan, scroll to zoom, R lays a road and O opens the Budget.');
    }, 600);
    return () => clearTimeout(id);
  }, [city, showNotice]);
  // tutorial guidato alla prima città (preferenza "Show tips at startup", tutorial non ancora finito)
  const tutorialShownRef = useRef(false);
  useEffect(() => {
    if (!city || tutorialShownRef.current) return;
    tutorialShownRef.current = true;
    const id = setTimeout(() => {
      if (getPrefs().showTips && !readTutorial().done) setTutorialOpen(true);
    }, 1400);
    return () => clearTimeout(id);
  }, [city]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [connectAsk, setConnectAsk] = useState<{
    dir: ConnectionDir;
    kind: ConnectionKind;
    neighbor: { id?: string; name?: string; sx: number; sy: number };
    tiles: { row: number; col: number }[];
    pending?: boolean;
  } | null>(null);
  // salvataggio in corso (promessa condivisa) e uscita in corso dalla città
  const savingPromiseRef = useRef<Promise<boolean> | null>(null);
  const leavingRef = useRef(false);
  const dirtyRef = useRef(false);
  // modifiche fatte e ultimo salvataggio riuscito: il pulsante Save dice
  // «Saved ✓» solo quando coincidono (nessuna modifica pendente)
  const editSeqRef = useRef(0);
  const [editSeq, setEditSeq] = useState(0);
  const [cleanSeq, setCleanSeq] = useState(0);
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    editSeqRef.current += 1;
    setEditSeq(editSeqRef.current);
  }, []);
  const neighborFlowsRef = useRef<CityFlows[]>([]);
  const neighborExportRef = useRef<NeighborFlow[]>([]);
  const neighborCitiesRef = useRef<CityNeighbor[]>([]);
  const [neighbors, setNeighbors] = useState<CityNeighbor[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRef = useRef<HTMLCanvasElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState>(null);
  const queueHover = useCallback((h: TileCoord | null) => {
    pendingHover.current = { h };
    if (rafHover.current !== null) return;
    rafHover.current = requestAnimationFrame(() => {
      rafHover.current = null;
      const p = pendingHover.current;
      pendingHover.current = null;
      if (p) setHover(p.h);
    });
  }, []);
  const queueCam = useCallback((c: Camera) => {
    pendingCam.current = c;
    if (rafCam.current !== null) return;
    rafCam.current = requestAnimationFrame(() => {
      rafCam.current = null;
      const p = pendingCam.current;
      pendingCam.current = null;
      if (p) setCam(p);
    });
  }, []);
  const spaceRef = useRef(false);

  // ------------------------------------------------------------ caricamento
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/cities/${cityId}`);
        const data = (await res.json().catch(() => ({}))) as Partial<CityPayload> & { error?: string };
        if (!res.ok || !data.id || !data.seed) throw new Error(data.error ?? 'City not found.');
        const c = data.data
          ? await decodeCitySave(data.seed, data.sector_x ?? 0, data.sector_y ?? 0, base64ToBytes(data.data))
          : new City(data.seed, data.sector_x ?? 0, data.sector_y ?? 0, undefined, undefined, data.plot_w ?? 1, data.plot_h ?? 1);
        applyState(c, data.state);
        c.rebuild();
        if (!alive) return;
        const neighbors = data.neighbors ?? [];
        neighborCitiesRef.current = neighbors;
        setNeighbors(neighbors);
        neighborFlowsRef.current = neighbors.map((n) => n.lastFlow).filter((f): f is CityFlows => !!f);
        neighborExportRef.current = neighbors.filter((n) => n.lastFlow).map((n) => ({ lastFlow: n.lastFlow as CityFlows }));
        // collega i nomi delle città vicine ai collegamenti accettati o in attesa
        let enriched = false;
        for (const cn of c.connections) {
          if (cn.incoming) continue;
          const nb = neighbors.find((n) => n.sector_x === cn.neighborX && n.sector_y === cn.neighborY);
          if (!nb) continue;
          if (cn.neighborId !== nb.id || cn.neighborName !== nb.name) {
            cn.neighborId = nb.id;
            cn.neighborName = nb.name;
            enriched = true;
          }
        }
        if (enriched) markDirty();
        // collegamenti in arrivo: entra un pezzo di rete dal confine e il cartello
        if (data.incoming && data.incoming.length > 0) {
          let got = false;
          for (const inc of data.incoming) {
            if (c.receiveConnection(inc)) got = true;
          }
          if (got) markDirty();
        }
        cityRef.current = c;
        // se un regalo è accettato ma l'opera non è ancora posata (anche dopo
        // un ricaricamento) si riprende la modalità di posa: prima il reattore
        const fp = c.fusionPending();
        setFusionPlace(fp);
        setGiftPlace(!fp && c.arcoPending());
        setMeta({
          name: data.name ?? 'City', sx: data.sector_x ?? 0, sy: data.sector_y ?? 0, region: data.region_name ?? '',
          regionId: data.region_id, pw: c.plotW, ph: c.plotH,
        });
        const water = nearestWater(c);
        setCam({ cx: water ? (water.col + c.w / 2) / 2 : c.w / 2, cy: water ? (water.row + c.h / 2) / 2 : c.h / 2, zoom: 1 });
        setCity(c);
        bump();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load the city.');
      }
    })();
    return () => { alive = false; };
  }, [cityId, bump, markDirty]);

  // ------------------------------------------------------------- dimensioni
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => {
        const w = Math.max(1, Math.round(r.width));
        const h = Math.max(1, Math.round(r.height));
        return s.w === w && s.h === h ? s : { w, h };
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [city, error]);

  // --------------------------------------------------------------- tasti
  useEffect(() => {
    const isField = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement;
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isField() || spaceForControl()) return;
      spaceRef.current = true;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ------------------------------------------------------------- simulazione
  // disastro in corso (WP-07): la simulazione va a velocità 1 finché non finisce
  const runSpeed = city?.activeDisaster && speed > 1 ? 1 : speed;
  useEffect(() => {
    if (!city || runSpeed === 0) return;
    const ms = runSpeed === 1 ? 1100 : runSpeed === 2 ? 450 : 180;
    const id = setInterval(() => {
      const c = cityRef.current;
      if (!c || leavingRef.current) return;
      c.simulate(neighborFlowsRef.current, neighborExportRef.current);
      // punto 1 gameplay: il tesoro riceve per intero il bilancio giornaliero
      c.settleDay();
      // disastri: suono per il nuovo avviso e, con la preferenza, la vista va sul disastro
      const disCount = c.dialogs.filter((d) => d.startsWith('disaster_')).length;
      if (disCount > disasterSeenRef.current) playEffect('disaster');
      disasterSeenRef.current = disCount;
      const ad = c.activeDisaster;
      if (ad && prefsRef.current.autoDisaster) {
        const key = `${ad.kind}:${ad.r}:${ad.c}`;
        if (disasterCamRef.current !== key) {
          disasterCamRef.current = key;
          setCam((cv) => clampCamera({ ...cv, cx: ad.c, cy: ad.r }));
        }
      }
      // scenario a script (WP-10): richieste di velocità, vista e suono
      const rq = c.takeScenarioRequests();
      if (rq.speed) setSpeed(rq.speed);
      const reqView = rq.view;
      if (reqView) {
        setCam((cv) => clampCamera({
          ...cv, cx: reqView.col, cy: reqView.row, ...(reqView.zoom !== undefined ? { zoom: reqView.zoom } : {}),
        }));
      }
      if (rq.sound) playEffect(rq.sound);
      if (c.generated % 4 === 0) {
        c.month = (c.month + 1) % 12;
        if (c.month === 0) {
          c.year++;
          // Auto budget (cap. 19): il consulente tiene i budget e apre il bilancio
          // solo se il tesoro è in rosso
          if (c.endYear().openBudget) {
            setBudgetOpen(true);
            showNotice('Budget review: the treasury is in the red. Adjust taxes or services.');
          }
        }
      }
      markDirty();
      setVersion((v) => v + 1);
    }, ms);
    return () => clearInterval(id);
  }, [city, runSpeed, showNotice, markDirty]);

  // ------------------------------------------------- rotazione della vista di 90°
  const rotateView = (dir: 1 | -1) => {
    const next = turnView(rot, dir);
    const [wr, wc] = unrotateTile(rot, Math.round(cam.cy), Math.round(cam.cx));
    const [R2, C2] = rotateTile(next, wr, wc);
    setCam((cv) => clampCamera({ ...cv, cx: C2, cy: R2 }));
    setRot(next);
  };

  // --------------------------------------------------------------- salvataggio
  const save = useCallback((): Promise<boolean> => {
    const c = cityRef.current;
    if (!c) return Promise.resolve(false);
    // un salvataggio già in corso: si aspetta quello e se ne riceve l'esito
    if (savingPromiseRef.current) return savingPromiseRef.current;
    const seq = editSeqRef.current;
    const run = (async (): Promise<boolean> => {
      setSaveState('saving');
      // le modifiche arrivate durante il salvataggio restano segnate da salvare
      dirtyRef.current = false;
      try {
        const bytes = await encodeCitySave(c);
        const res = await fetch(`/api/cities/${cityId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: bytesToBase64(bytes), state: stateOf(c) }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error ?? 'Save failed.');
        }
        setCleanSeq(seq);
        setSaveState('saved');
        return true;
      } catch (e) {
        markDirty();
        setSaveState('error');
        showNotice(e instanceof Error ? e.message : 'Save failed.');
        return false;
      } finally {
        savingPromiseRef.current = null;
      }
    })();
    savingPromiseRef.current = run;
    return run;
  }, [cityId, showNotice, markDirty]);

  useEffect(() => {
    if (!city) return;
    const id = setInterval(() => { if (dirtyRef.current) void save(); }, 15000);
    const onHide = () => { if (document.visibilityState === 'hidden' && dirtyRef.current) void save(); };
    // chiusura o ricarica della scheda con modifiche non salvate: avvisa il browser
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [city, save]);
  // ------------------------------------------------- album degli snapshot (cap. 63-65)
  useEffect(() => {
    if (!snapOpen) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/cities/${cityId}/snapshots`);
        if (!res.ok) throw new Error('offline');
        const j = (await res.json()) as { snapshots?: SnapItem[] };
        if (alive) setSnapshots(j.snapshots ?? []);
      } catch {
        try {
          const raw = window.localStorage.getItem(`m3k-snapshots:${cityId}`);
          const arr = raw ? (JSON.parse(raw) as SnapItem[]) : [];
          if (alive) setSnapshots(Array.isArray(arr) ? arr : []);
        } catch { /* nessun album locale */ }
      }
    };
    void load();
    return () => { alive = false; };
  }, [snapOpen, cityId]);
  const takeSnapshot = useCallback(async () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const wide = snapSize === 'small' ? 480 : snapSize === 'medium' ? 800 : 1200;
    const tall = Math.max(1, Math.round(wide * (cv.height / Math.max(1, cv.width))));
    const off = document.createElement('canvas');
    off.width = wide;
    off.height = tall;
    const g = off.getContext('2d');
    if (!g) return;
    g.drawImage(cv, 0, 0, wide, tall);
    const data = off.toDataURL('image/jpeg', 0.72);
    const c = cityRef.current;
    const caption = snapCaption.trim().slice(0, 80) || `${meta?.name ?? 'City'} — ${MONTHS[c?.month ?? 0]} ${c?.year ?? ''}`.trim();
    setSnapBusy(true);
    try {
      let item: SnapItem | null = null;
      try {
        const res = await fetch(`/api/cities/${cityId}/snapshots`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data, caption, size: snapSize }),
        });
        if (!res.ok) throw new Error('offline');
        const j = (await res.json()) as { snapshot?: SnapItem };
        item = j.snapshot ?? null;
      } catch {
        item = { id: `local-${Date.now()}`, caption, size: snapSize, created_at: new Date().toISOString(), data };
      }
      if (item) {
        const saved = item;
        setSnapshots((list) => {
          const next = [saved, ...list].slice(0, 40);
          try {
            const locals = next.filter((sn) => sn.id.startsWith('local-'));
            if (locals.length) window.localStorage.setItem(`m3k-snapshots:${cityId}`, JSON.stringify(locals));
          } catch { /* localStorage non disponibile */ }
          return next;
        });
        setSnapCaption('');
        playEffect('click');
        showNotice(`Snapshot saved: ${caption}`);
      }
    } finally {
      setSnapBusy(false);
    }
  }, [cityId, snapSize, snapCaption, meta, showNotice]);
  const deleteSnapshot = useCallback(async (id: string) => {
    if (!id.startsWith('local-')) {
      try {
        const res = await fetch(`/api/cities/${cityId}/snapshots/${id}`, { method: 'DELETE' });
        if (!res.ok && res.status !== 404) throw new Error('offline');
      } catch {
        showNotice('Could not delete the snapshot on the server.');
        return;
      }
    }
    setSnapshots((list) => {
      const next = list.filter((sn) => sn.id !== id);
      try {
        const locals = next.filter((sn) => sn.id.startsWith('local-'));
        window.localStorage.setItem(`m3k-snapshots:${cityId}`, JSON.stringify(locals));
      } catch { /* localStorage non disponibile */ }
      return next;
    });
    setSnapZoom((z) => (z === id ? null : z));
  }, [cityId, showNotice]);

  // ------------------------------------------- scorciatoie (stile SimCity 3000)
  useEffect(() => {
    if (!city) return;
    const onKey = (e: KeyboardEvent) => {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') || e.key === 'F2') {
        e.preventDefault();
        void save();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      // Trucchi e segreti (App. A): si tiene premuto Shift e si digita il codice
      if (e.shiftKey && /^[a-zA-Z]$/.test(e.key)) {
        cheatBufRef.current = (cheatBufRef.current + key).slice(-24);
        for (const code of SECRET_CODES) {
          if (cheatBufRef.current.endsWith(code)) {
            cheatBufRef.current = '';
            const c = cityRef.current;
            if (!c) return;
            const res = c.applyCheat(code);
            if (res.ok) { markDirty(); bump(); }
            showNotice(res.message);
            return;
          }
        }
        return;
      }
      if (e.shiftKey && (key === 'arrowleft' || key === 'arrowright')) {
        e.preventDefault();
        const next = turnView(rot, key === 'arrowleft' ? -1 : 1);
        const cv = camRef.current;
        const [wr, wc] = unrotateTile(rot, Math.round(cv.cy), Math.round(cv.cx));
        const [R2, C2] = rotateTile(next, wr, wc);
        setCam((c) => clampCamera({ ...c, cx: C2, cy: R2 }));
        setRot(next);
        return;
      }
      if (key === ' ' || e.code === 'Space') {
        // con il fuoco da tastiera su un pulsante o legame, Spazio lo attiva
        if (spaceForControl()) return;
        const h = hoverRef.current;
        if (h) setCam((c) => clampCamera({ ...c, cx: h.col, cy: h.row }));
        return;
      }
      if (key === '+' || key === '=' || key === '-' || key === '_') {
        setCam((c) => {
          let idx = 0;
          let bd = Infinity;
          ZOOM_STEPS.forEach((z, i) => { const d = Math.abs(z - c.zoom); if (d < bd) { bd = d; idx = i; } });
          const ni = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + (key === '+' || key === '=' ? 1 : -1)));
          return clampCamera({ ...c, zoom: ZOOM_STEPS[ni] });
        });
        return;
      }
      if (key >= '1' && key <= '5') {
        const z = ZOOM_STEPS[Number(key) - 1];
        setCam((c) => clampCamera({ ...c, zoom: z }));
        return;
      }
      const tools: Record<string, Tool> = {
        q: 'rL', w: 'rM', e: 'rH', a: 'cL', s: 'cM', d: 'cH', z: 'iL', x: 'iM', c: 'iH',
        r: 'road', l: 'wire', i: 'pipe', b: 'bulldoze', v: 'bulldoze',
        h: 'hospital', p: 'police', f: 'fire', j: 'park', k: 'school',
        t: 'rail', y: 'landfill', u: 'park', n: 'tree', '[': 'lower', ']': 'raise', '\\': 'level',
      };
      if (key in tools) { setTool(tools[key]); setGiftPlace(false); setFusionPlace(false); return; }
      if (key === 'g') { setGridLines((v) => !v); return; }
      if (key === 'o') { setBudgetOpen((v) => !v); return; }
      if (key === 'escape') {
        setBudgetOpen(false); setAdvisorsOpen(false); setStructuresOpen(false); setPopChartOpen(false); setNewsOpen(false); setHelpOpen(false); setScenarioOpen(false); setArchitectOpen(false);
        setArchitectPlace(null); setGiftPlace(false); setFusionPlace(false); setCreatorOpen(false); setExchangeOpen(false); setTutorialOpen(false);
        setOptionsOpen(false); setPrefsOpen(false);
        setLayersOpen(false); setSnapOpen(false); setTickerDialog(null); setSnapZoom(null);
        setReplaceKey(null); setPeekReplace(false);
        setNeighborsOpen(false); setMeetOpen(null); setRewardsOpen(false);
        setQueryTile(null); setConnectAsk(null);
        setOpenGroup(null); setOpenSection(null); setHoverTool(null); setTool('pan');
        return;
      }
      if (key === '?' || key === '/') { setSpeed((sp) => (sp === 0 ? 1 : 0)); return; }
      if (key === '>' || key === '.') {
        // durante un disastro la velocità resta a 1 (WP-07)
        if (cityRef.current?.activeDisaster) return;
        setSpeed((sp) => (sp < 3 ? ((sp + 1) as 1 | 2 | 3) : 3));
        return;
      }
      if (key === '<' || key === ',') { setSpeed((sp) => (sp > 1 ? ((sp - 1) as 1 | 2 | 3) : 1)); return; }
      if (key === 'm') {
        const list: OverlayKind[] = ['none', 'net', 'lv', 'pol', 'tr', 'rci', 'rciR', 'rciC', 'rciI', 'aura'];
        pickOverlay(list[(list.indexOf(overlay) + 1) % list.length]);
        return;
      }
      if (e.code === 'Space') return;
      const pan: Record<string, [number, number]> = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
      if (key in pan) {
        e.preventDefault();
        const [dx, dy] = pan[key];
        setCam((cv) => clampCamera({ ...cv, cx: cv.cx + dx * 4, cy: cv.cy + dy * 4 }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [city, save, rot, bump, showNotice, markDirty, overlay, pickOverlay]);


  const applyOps = useCallback((ops: Op[]) => {
    const c = cityRef.current;
    if (!c || !ops.length) return;
    const res = c.apply(ops);
    if (res.changed) {
      playEffect('build');
      markDirty();
      setVersion((v) => v + 1);
    }
    if (res.message) showNotice(res.message);
  }, [showNotice, markDirty]);

  /**
   * Se il tracciato appena disegnato tocca il confine dove c'è una città
   * vicina, chiede se collegarsi: strada, elettricità o acqua. Se i vicini
   * non sono aggiornati li richiede al server; se non c'è nessuna città
   * oltre il confine lo dice.
   */
  const offerConnections = useCallback((tiles: [number, number][], t: Tool) => {
    if (!isRoadTool(t) && t !== 'wire' && t !== 'pipe') return;
    const c = cityRef.current;
    if (!c || !meta) return;
    const kind: ConnectionKind = t === 'wire' ? 'wire' : t === 'pipe' ? 'pipe' : 'road';
    const borderTiles: { row: number; col: number; dir: ConnectionDir }[] = [];
    for (const [row, col] of tiles) {
      if (row < 0 || col < 0 || row >= MAP_H || col >= MAP_W) continue;
      const i = row * MAP_W + col;
      const placed = kind === 'pipe' ? c.pipes[i] === 1
        : kind === 'wire' ? c.wires[i] === 1
        : isRoadCode(c.types[i]);
      if (!placed) continue;
      const dir = borderDir(row, col);
      if (dir) borderTiles.push({ row, col, dir });
    }
    if (!borderTiles.length) return;
    type AskGroup = {
      dir: ConnectionDir;
      kind: ConnectionKind;
      neighbor: { id?: string; name?: string; sx: number; sy: number };
      tiles: { row: number; col: number }[];
      pending: boolean;
    };
    const ask = (neighbors: CityNeighbor[]) => {
      const groups = new Map<string, AskGroup>();
      for (const bt of borderTiles) {
        // settore adiacente oltre il confine del lotto della città
        const rowSector = Math.floor(bt.row / 256);
        const colSector = Math.floor(bt.col / 256);
        let nx = meta.sx;
        let ny = meta.sy;
        if (bt.dir === 'E') nx = meta.sx + meta.pw;
        else if (bt.dir === 'W') nx = meta.sx - 1;
        else if (bt.dir === 'N') ny = meta.sy - 1;
        else ny = meta.sy + meta.ph;
        if (bt.dir === 'N' || bt.dir === 'S') nx = meta.sx + colSector;
        else ny = meta.sy + rowSector;
        // la città vicina può avere un lotto più grande: si cerca quella che copre il settore
        const n = neighbors.find((nb) => nx >= nb.sector_x && nx < nb.sector_x + (nb.plot_w ?? 1) &&
          ny >= nb.sector_y && ny < nb.sector_y + (nb.plot_h ?? 1));
        const sx = n ? n.sector_x : nx;
        const sy = n ? n.sector_y : ny;
        if (c.connections.some((cn) => !cn.incoming && cn.dir === bt.dir && cn.kind === kind && cn.neighborX === sx && cn.neighborY === sy)) continue;
        const key = `${bt.dir}:${kind}:${sx}:${sy}`;
        const g = groups.get(key) ?? (n
          ? { dir: bt.dir, kind, neighbor: { id: n.id, name: n.name, sx: n.sector_x, sy: n.sector_y }, tiles: [], pending: false }
          : { dir: bt.dir, kind, neighbor: { sx, sy }, tiles: [], pending: true });
        g.tiles.push({ row: bt.row, col: bt.col });
        groups.set(key, g);
      }
      const first = Array.from(groups.values())[0];
      if (!first) return false;
      setConnectAsk(first);
      return true;
    };
    if (ask(neighborCitiesRef.current)) return;
    // i vicini possono essere cambiati dopo il caricamento: si richiedono freschi
    void (async () => {
      try {
        const res = await fetch(`/api/cities/${cityId}`);
        if (!res.ok) throw new Error('fetch failed');
        const data = (await res.json().catch(() => ({}))) as Partial<CityPayload>;
        const neighbors = data.neighbors ?? [];
        neighborCitiesRef.current = neighbors;
        setNeighbors(neighbors);
        neighborFlowsRef.current = neighbors.map((n) => n.lastFlow).filter((f): f is CityFlows => !!f);
        neighborExportRef.current = neighbors.filter((n) => n.lastFlow).map((n) => ({ lastFlow: n.lastFlow as CityFlows }));
        // senza una città oltre il confine si può collegare lo stesso, in attesa
        ask(neighbors);
      } catch {
        ask([]);
      }
    })();
  }, [meta, cityId]);

  const acceptConnection = useCallback(() => {
    const ask = connectAsk;
    const c = cityRef.current;
    setConnectAsk(null);
    if (!ask || !c) return;
    if (!c.connect(ask.dir, ask.kind, ask.neighbor, ask.tiles)) return;
    markDirty();
    bump();
    const what = connWhat(ask.kind);
    if (ask.pending) {
      showNotice(`Connection pending at sector (${ask.neighbor.sx}, ${ask.neighbor.sy}): a sign goes up at the border and your ${what} will enter the new city founded there.`);
    } else {
      const name = ask.neighbor.name ?? 'the neighboring city';
      showNotice(`Connected to ${name}: a sign with the city name goes up at the border and the ${what} now enters ${name}.`);
    }
    void save();
  }, [connectAsk, bump, showNotice, save, markDirty]);

  const resolveDialog = useCallback((kind: DialogKind, accept: boolean) => {
    const c = cityRef.current;
    if (!c) return;
    c.resolveDialog(kind, accept);
    if (kind === 'gift_arco' && accept) {
      // il City Arch si posa dove vuole il sindaco: fantasma e impronta 3×3
      setArchitectPlace(null);
      setFusionPlace(false);
      setGiftPlace(true);
      setTool('pan');
      setPreview(null);
      setOpenGroup(null);
      setHoverTool(null);
      showNotice('City Arch gift accepted: click a free 3×3 area to place it, or press Esc to cancel.');
    }
    if (kind === 'gift_fusion' && accept) {
      // il reattore a fusione si posa dove vuole il sindaco: fantasma e impronta 4×4
      setArchitectPlace(null);
      setGiftPlace(false);
      setFusionPlace(true);
      setTool('pan');
      setPreview(null);
      setOpenGroup(null);
      setHoverTool(null);
      showNotice('Fusion reactor gift accepted: click a free 4×4 area to place it, or press Esc to cancel.');
    }
    setTickerDialog((t) => (t === kind ? null : t));
    markDirty();
    bump();
  }, [bump, showNotice, setPreview, markDirty]);

  /** Cambia un regolamento di 10 punti (Meet · Ordinances, WP-09). */
  const changeKnob = useCallback((i: number, delta: number) => {
    const c = cityRef.current;
    if (!c) return;
    c.knobs[i] = Math.max(0, Math.min(100, Math.round((c.knobs[i] ?? 50) + delta)));
    markDirty();
    bump();
  }, [bump, markDirty]);

  // ------------------------------------------------- comunità (cap. 35): codici di condivisione
  const copyShare = useCallback((code: string, what: string) => {
    const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clip && clip.writeText) {
      void clip.writeText(code)
        .then(() => showNotice(`${what} share code copied to the clipboard.`))
        .catch(() => showNotice('Could not copy the share code.'));
      return;
    }
    showNotice('Clipboard not available in this browser.');
  }, [showNotice]);

  const importShare = useCallback(() => {
    const c = cityRef.current;
    if (!c) return;
    const item = decodeShare(shareCode);
    if (!item) { showNotice('Invalid share code.'); return; }
    if (item.kind === 'building') {
      const d = item.data;
      const res = c.addCustomBuilding({
        name: typeof d.name === 'string' ? d.name : '',
        size: Number(d.size ?? 1),
        height: Number(d.height ?? 60),
        color: typeof d.color === 'string' ? d.color : '#c8c0b0',
        accent: typeof d.accent === 'string' ? d.accent : '#5a6a7a',
        cost: Number(d.cost ?? 500),
        upkeep: Number(d.upkeep ?? 10),
        jobs: Number(d.jobs ?? 0),
        power: Number(d.power ?? 0),
        water: Number(d.water ?? 0),
        pollution: Number(d.pollution ?? 0),
        landmark: d.landmark === true,
        ...(typeof d.architect === 'string' ? { architect: d.architect } : {}),
        ...(typeof d.desc === 'string' ? { desc: d.desc } : {}),
        ...(d.design ? { design: d.design } : {}),
      });
      if (!res.ok) { showNotice(res.message ?? 'Could not import the building.'); return; }
      markDirty();
      setVersion((v) => v + 1);
      setShareCode('');
      showNotice(`Building imported: ${d.name}.`);
      return;
    }
    const d = item.data;
    const ok = c.startCustomScenario({
      id: 'custom',
      name: typeof d.name === 'string' ? d.name : 'Shared scenario',
      brief: typeof d.brief === 'string' ? d.brief : 'Reach the goal before the deadline.',
      goal: (typeof d.goal === 'string' ? d.goal : 'population') as ScenarioGoal,
      target: Number(d.target ?? 1000),
      months: Number(d.months ?? 60),
      reward: Number(d.reward ?? 5000),
      medal: d.medal === 'gold' || d.medal === 'silver' ? d.medal : 'bronze',
      ...(d.script ? { script: d.script } : {}),
      ...(typeof d.presenter === 'string' && d.presenter ? { presenter: d.presenter } : {}),
      ...(typeof d.resultsText === 'string' && d.resultsText ? { resultsText: d.resultsText } : {}),
    });
    if (!ok) { showNotice('Invalid scenario code.'); return; }
    markDirty();
    setVersion((v) => v + 1);
    setShareCode('');
    setArchitectOpen(false);
    showNotice(`Scenario imported and started: ${d.name ?? 'Shared scenario'}.`);
  }, [shareCode, showNotice, markDirty]);

  // uscita sicura: si esce solo se il salvataggio riesce (altrimenti si resta
  // in città con l'avviso e «Retry save»); le modifiche arrivate mentre si
  // salvava si salvano prima di uscire, con la simulazione ferma
  const leaveTo = useCallback(async (then: () => void) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    let ok = await save();
    for (let k = 0; k < 2 && ok && dirtyRef.current; k++) ok = await save();
    if (!ok) {
      leavingRef.current = false;
      return;
    }
    then();
  }, [save]);
  const leave = useCallback(() => leaveTo(onExit), [leaveTo, onExit]);

  const leaveAndLogout = useCallback(() => leaveTo(onLogout), [leaveTo, onLogout]);

  // griglia dati in cache: si ricalcola solo quando la città cambia
  const gridData = useMemo(() => {
    if (!city) return null;
    if (overlay === 'none' && miniLayer === 'normal') return null;
    void version;
    return city.overlayData();
  }, [city, overlay, miniLayer, version]);
  const overlayMaxData = useMemo<OverlayMax>(() => {
    if (!gridData) return { pol: 1, lv: 1, tr: 1, rci: 1, rciR: 1, rciC: 1, rciI: 1, aura: 1, crime: 1, dens: 1, power: 1, flam: 1, water: 1, zones: 1 };
    let mPol = 0, mLv = 0, mTr = 0, mRci = 0, mRciR = 0, mRciC = 0, mRciI = 0, mAura = 0;
    let mCrime = 0, mDens = 0, mPower = 0, mFlam = 0, mWater = 0;
    const auraArr = gridData.aura ?? [];
    const rArr = gridData.rciR ?? [];
    const cArr = gridData.rciC ?? [];
    const iArr = gridData.rciI ?? [];
    const crArr = gridData.crime ?? [];
    const dnArr = gridData.dens ?? [];
    const pwArr = gridData.power ?? [];
    const flArr = gridData.flam ?? [];
    const wtArr = gridData.water ?? [];
    for (let i = 0; i < gridData.pol.length; i++) {
      if (gridData.pol[i] > mPol) mPol = gridData.pol[i];
      if (gridData.lv[i] > mLv) mLv = gridData.lv[i];
      if (gridData.tr[i] > mTr) mTr = gridData.tr[i];
      if (gridData.rci[i] > mRci) mRci = gridData.rci[i];
      if (rArr[i] > mRciR) mRciR = rArr[i];
      if (cArr[i] > mRciC) mRciC = cArr[i];
      if (iArr[i] > mRciI) mRciI = iArr[i];
      if (auraArr[i] > mAura) mAura = auraArr[i];
      if (crArr[i] > mCrime) mCrime = crArr[i];
      if (dnArr[i] > mDens) mDens = dnArr[i];
      if (pwArr[i] > mPower) mPower = pwArr[i];
      if (flArr[i] > mFlam) mFlam = flArr[i];
      if (wtArr[i] > mWater) mWater = wtArr[i];
    }
    return {
      pol: mPol || 1, lv: mLv || 1, tr: mTr || 1, rci: mRci || 1,
      rciR: mRciR || 1, rciC: mRciC || 1, rciI: mRciI || 1, aura: mAura || 1,
      crime: mCrime || 1, dens: mDens || 1, power: mPower || 1, flam: mFlam || 1, water: mWater || 1, zones: 1,
    };
  }, [gridData]);

  // ---------------------------------------------------- scena statica + animazioni
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !city || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(size.w * dpr);
    const ph = Math.round(size.h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    let sc = staticRef.current;
    if (!sc) {
      sc = document.createElement('canvas');
      staticRef.current = sc;
    }
    if (sc.width !== pw || sc.height !== ph) {
      sc.width = pw;
      sc.height = ph;
    }
    const sctx = sc.getContext('2d');
    if (!sctx) return;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(sctx, {
      city, cam, width: size.w, height: size.h, hover: null, overlay, grid: gridData, overlayMax: overlayMaxData,
      gridLines, ghost: null, rot, showPipes, neighbors, skipPreview: true, viewLayers, peekReplacements: peekReplace,
      night: nightRef.current,
    });
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sc, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAnimations(ctx, { city, cam, width: size.w, height: size.h, rot }, performance.now() / 1000);
  }, [city, cam, size, overlay, version, gridLines, rot, showPipes, neighbors, gridData, overlayMaxData, viewLayers, peekReplace, nightOn]);

  // ------------------------------------------- loop animazioni (~30 fps)
  useEffect(() => {
    if (!city) return;
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 32) return;
      last = ts;
      const cv = canvasRef.current;
      const sc = staticRef.current;
      const c = cityRef.current;
      if (!cv || !sc || !c || sc.width === 0 || sc.height === 0) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const sz = sizeRef.current;
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(sc, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawAnimations(ctx, { city: c, cam: camRef.current, width: sz.w, height: sz.h, rot: rotRef.current }, ts / 1000);
      // punto 6: ciclo giorno/notte facoltativo (spento di default), grado di buio dall'ora reale
      let night = 0;
      if (prefsRef.current.dayNight) {
        const now = new Date();
        night = nightFactor(now.getHours() + now.getMinutes() / 60);
      }
      nightRef.current = night;
      const nOn = nightSpritesOn(night);
      if (nOn !== nightOnRef.current) {
        nightOnRef.current = nOn;
        setNightOn(nOn);
      }
      drawNightVeil(ctx, sz.w, sz.h, night);
      // punto 6: qualità adattiva — il costo del frame (ms) regola il livello
      const frameMs = t0 > 0 ? performance.now() - t0 : 0;
      noteFrameMs(frameMs);
      const ql = qualityLevel();
      if (ql !== qualityRef.current) {
        qualityRef.current = ql;
        setVersion((v) => v + 1);
      }
      (window as unknown as Record<string, unknown>).__perf = {
        ...qualityInfo(), anim: animBudgetInfo(), frameMs, night,
      };
      // anteprima (cursore, trascinamento, impronta) sopra la scena in cache
      const ui = uiRef.current;
      let ghost: TileCoord[] | null = null;
      let ghostOk: boolean | undefined;
      let ghostInfo: string | undefined;
      if (ui.preview) {
        ghost = paintPath(c, ui.preview.tool, ui.preview.a, ui.preview.b).map(([row, col]) => ({ row, col }));
        const pt = ui.preview.tool;
        if (pt === 'raise' || pt === 'lower' || pt === 'level' || pt === 'tree' || pt === 'pond') {
          // paesaggio: blu se valido (costo vivo), rosso con il motivo del divieto o fondi corti
          let bad: string | null = null;
          let cost = 0;
          let n = 0;
          for (const g of ghost) {
            if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
            const r = c.terrainCheck(pt, g.row, g.col);
            if (!r.ok) { if (!bad) bad = r.message ?? 'Cannot use this tool here'; }
            else { cost += r.cost; n++; }
          }
          const cancelling = dragRef.current?.mode === 'paint' && dragRef.current.cancel === true;
          const missing = cost - c.funds;
          ghostOk = bad === null && n > 0 && missing <= 0;
          ghostInfo = bad ?? (cancelling ? 'Release Shift to build'
            : missing > 0 ? `Not enough funds · need § ${Math.ceil(missing)} more`
              : `${n} tile${n === 1 ? '' : 's'} · § ${cost}`);
        } else if (pt === 'subwayrail') {
          let n = 0;
          let cost = 0;
          for (const g of ghost) {
            if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
            if (c.subway[g.row * MAP_W + g.col] === 1) continue;
            n++;
            cost += SUBWAY_INFO.cost;
          }
          const cancelling = dragRef.current?.mode === 'paint' && dragRef.current.cancel === true;
          const missing = cost - c.funds;
          ghostOk = n > 0 && missing <= 0;
          ghostInfo = n > 0
            ? (cancelling ? 'Release Shift to build'
              : missing > 0 ? `Not enough funds · need § ${Math.ceil(missing)} more`
                : `${n} tile${n === 1 ? '' : 's'} · § ${cost}`)
            : 'Subway rail already here';
        } else if (pt in SPECIAL_TOOLS) {
          const sp = SPECIAL_TOOLS[pt as SpecialTool];
          const plan = c.canPlaceSpecial(sp.kind, ui.preview.a.row, ui.preview.a.col, ui.preview.b.row, ui.preview.b.col);
          const cancelling = dragRef.current?.mode === 'paint' && dragRef.current.cancel === true;
          ghostOk = plan.ok;
          ghostInfo = plan.ok
            ? (cancelling ? 'Release Shift to build' : `${plan.width}×${plan.height} · § ${plan.cost.toLocaleString('en-US')}`)
            : (plan.message ?? 'Cannot build this zone here');
        } else if (pt !== 'pan' && pt !== 'query') {
          // costo vivo del trascinamento (strade, zone, reti, ruspa, de-zone):
          // giallo se si può costruire, rosso con «Not enough funds» se il tesoro non basta
          const ops: Op[] = [];
          for (const g of ghost) {
            if (g.row < 0 || g.col < 0 || g.row >= MAP_H || g.col >= MAP_W) continue;
            const op = opFor(pt, g.row, g.col);
            if (op) ops.push(op);
          }
          const cost = c.opsCost(ops);
          const n = ops.length;
          const cancelling = dragRef.current?.mode === 'paint' && dragRef.current.cancel === true;
          const missing = cost - c.funds;
          ghostOk = n > 0 && missing > 0 ? false : undefined;
          ghostInfo = n === 0 ? 'Nothing to build here'
            : cancelling ? 'Release Shift to build'
              : missing > 0 ? `Not enough funds · need § ${Math.ceil(missing)} more`
                : cost > 0 ? `${n} tile${n === 1 ? '' : 's'} · § ${cost}` : undefined;
        }
      }
      let footprint: { row: number; col: number; size: number; ok: boolean; key?: string; customId?: number } | null = null;
      if (ui.hover) {
        if (ui.architectPlace !== null) {
          const plan = c.canPlaceCustomBuilding(ui.architectPlace, ui.hover.row, ui.hover.col);
          footprint = { row: plan.origin.row, col: plan.origin.col, size: plan.size, ok: plan.ok, customId: ui.architectPlace };
        } else if (ui.fusionPlace) {
          const plan = c.canPlaceBuilding('fusion_plant', ui.hover.row, ui.hover.col, true);
          footprint = { row: plan.origin.row, col: plan.origin.col, size: plan.size, ok: plan.ok, key: 'fusion_plant' };
        } else if (ui.giftPlace) {
          const plan = c.canPlaceBuilding('arco', ui.hover.row, ui.hover.col);
          footprint = { row: plan.origin.row, col: plan.origin.col, size: plan.size, ok: plan.ok, key: 'arco' };
        } else if (isBuildingTool(ui.tool)) {
          const key = ui.tool as Exclude<BuildingKey, ZoneType>;
          const plan = c.canPlaceBuilding(key, ui.hover.row, ui.hover.col);
          footprint = { row: plan.origin.row, col: plan.origin.col, size: plan.size, ok: plan.ok, key };
        }
      }
      drawPreview(ctx, {
        city: c, cam: camRef.current, width: sz.w, height: sz.h, hover: ui.hover, ghost,
        ghostKind: ui.preview
          ? ui.preview.tool === 'pipe' ? 'pipe' : ui.preview.tool === 'wire' ? 'wire'
            : ui.preview.tool === 'subwayrail' ? 'subway' : 'other'
          : undefined,
        ghostOk, ghostInfo,
        footprint, rot: rotRef.current, showPipes: ui.showPipes,
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [city]);

  // ------------------------------------------------------------- minimappa
  useEffect(() => {
    const cv = miniRef.current;
    if (!cv || !city) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const S = 64;
    const cell = cv.width / S;
    ctx.fillStyle = MINIMAP_COLORS.background;
    ctx.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const [wr, wc] = unrotateTile(rot, Math.min(MAP_H - 1, Math.floor((y * MAP_H) / S)), Math.min(MAP_W - 1, Math.floor((x * MAP_W) / S)));
      const i = wr * MAP_W + wc;
      ctx.fillStyle = minimapTerrainColor(city.terrain.tiles[i]);
      ctx.fillRect(x * cell, y * cell, cell, cell);
      // strade, zone (anche a densità media e alta) ed edifici
      const over = minimapOverlayColor(city.types[i]);
      if (over) {
        ctx.fillStyle = over;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
      if (city.pipes[i] === 1) {
        ctx.fillStyle = MINIMAP_COLORS.pipe;
        ctx.fillRect(x * cell + cell * 0.35, y * cell + cell * 0.35, cell * 0.3, cell * 0.3);
      }
      if (city.wires[i] === 1) {
        ctx.fillStyle = MINIMAP_COLORS.wire;
        ctx.fillRect(x * cell + cell * 0.42, y * cell + cell * 0.42, cell * 0.16, cell * 0.16);
      }
      // Use as mini-map: la mappa dati scelta si sovrappone alla minimappa
      if (miniLayer !== 'normal' && gridData) {
        const gi = Math.floor(wr / (MAP_H / 64)) * 64 + Math.floor(wc / (MAP_W / 64));
        const sw = overlaySwatch(miniLayer, gridData, gi, overlayMaxData);
        if (sw) {
          ctx.fillStyle = sw;
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }
    // finestra della camera
    ctx.strokeStyle = '#ffe36a';
    ctx.lineWidth = 1.5;
    const r0 = Math.max(0, cam.cy - 24), c0 = Math.max(0, cam.cx - 24);
    ctx.strokeRect((c0 / MAP_W) * cv.width, (r0 / MAP_H) * cv.height, (48 / MAP_W) * cv.width, (48 / MAP_H) * cv.height);
  }, [city, version, cam, rot, miniLayer, gridData, overlayMaxData]);

  // ----------------------------------------------------------- interazione
  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  // il tile va cercato tenendo conto della quota (i tile in altura sono disegnati più in alto)
  const tileAt = (px: number, py: number): TileCoord => {
    const c = camRef.current;
    const cty = cityRef.current;
    if (!cty) return screenToTile(c, size.w, size.h, px, py);
    return screenToTile(c, size.w, size.h, px, py, (r, cc) => tileElevationPx(cty, r, cc, c.zoom), rot);
  };
  const inMap = (t: TileCoord) => t.row >= 0 && t.col >= 0 && t.row < MAP_H && t.col < MAP_W;

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!cityRef.current) return;
    // il click sulla mappa porta il fuoco sulla canvas: Spazio e frecce restano suoi
    e.currentTarget.focus();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* puntatore non attivo */ }
    const p = pointerPos(e);
    const placing = architectPlace !== null || giftPlace || fusionPlace;
    const panning = e.button === 1 || e.button === 2 || spaceRef.current || (tool === 'pan' && !placing);
    if (panning) {
      dragRef.current = { mode: 'pan', startX: e.clientX, startY: e.clientY, cam: camRef.current };
      return;
    }
    const t = tileAt(p.x, p.y);
    if (!inMap(t)) return;
    if (tool === 'query' || e.ctrlKey || e.metaKey) {
      const c = cityRef.current;
      if (!c) return;
      const q = describeTile(c, t.row, t.col);
      if (tool === 'query') setQueryTile({ row: t.row, col: t.col });
      else showNotice(`${q.title}: ${q.lines.join(' · ')}`);
      return;
    }
    // cliccando sulla mappa si chiude la sottopalette aperta
    setOpenGroup(null);
    setHoverTool(null);
    setHoverGroup(null);
    if (fusionPlace) {
      // regalo del benefattore: il reattore si posa gratis sul lotto 4×4 sotto il cursore
      const c = cityRef.current;
      if (!c) return;
      const res = c.placeFusionGift(t.row, t.col);
      if (res.changed) {
        playEffect('build');
        markDirty();
        bump();
        setFusionPlace(false);
        if (c.arcoPending()) setGiftPlace(true);
        showNotice('Fusion reactor placed: the benefactor gift now powers your city.');
      } else if (res.message) {
        showNotice(res.message);
      }
      return;
    }
    if (giftPlace) {
      // regalo della Fondazione: l'arco si posa sul lotto 3×3 sotto il cursore
      const c = cityRef.current;
      if (!c) return;
      const res = c.apply([{ type: 'build', key: 'arco', row: t.row, col: t.col }]);
      if (res.changed) {
        playEffect('build');
        markDirty();
        bump();
        setGiftPlace(false);
        if (c.fusionPending()) setFusionPlace(true);
        showNotice('City Arch placed: the Foundation gift now stands in your city.');
      } else if (res.message) {
        showNotice(res.message);
      }
      return;
    }
    if (architectPlace !== null) {
      const c = cityRef.current;
      if (!c) return;
      const res = c.placeCustomBuilding(architectPlace, t.row, t.col);
      if (res.changed) {
        markDirty();
        bump();
        const nm = c.customBuildings.find((b) => b.id === architectPlace)?.name ?? 'building';
        showNotice(`Placed ${nm} (−${res.cost} §). Click another tile or press Esc to stop.`);
      } else if (res.message) {
        showNotice(res.message);
      }
      return;
    }
    if (e.altKey) {
      applyOps([{ type: 'bulldoze', row: t.row, col: t.col }]);
      return;
    }
    if (DRAG_TOOLS.includes(tool)) {
      // si tiene premuto e si rilascia per disegnare un'area o una linea
      dragRef.current = { mode: 'paint', start: t, current: t, tool };
      setPreview({ tool, a: t, b: t });
      return;
    }
    const op = opFor(tool, t.row, t.col);
    if (!op) return;
    applyOps([op]);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const p = pointerPos(e);
    const t = tileAt(p.x, p.y);
    const nh = inMap(t) ? t : null;
    const prev = hoverRef.current;
    if ((nh?.row ?? -1) !== (prev?.row ?? -1) || (nh?.col ?? -1) !== (prev?.col ?? -1)) {
      hoverRef.current = nh;
      queueHover(nh);
    }
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'pan') {
      const ha = (TW / 2) * drag.cam.zoom;
      const hb = (TH / 2) * drag.cam.zoom;
      const du = (e.clientX - drag.startX) / ha;
      const dv = (e.clientY - drag.startY) / hb;
      const dc = (du + dv) / 2;
      const dr = (dv - du) / 2;
      queueCam(clampCamera({ cx: drag.cam.cx - dc, cy: drag.cam.cy - dr, zoom: drag.cam.zoom }));
      return;
    }
    if (!nh) return;
    drag.cancel = e.shiftKey;
    if (drag.current.row === nh.row && drag.current.col === nh.col) return;
    drag.current = nh;
    setPreview({ tool: drag.tool, a: drag.start, b: nh });
  }

  function onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* puntatore non attivo */ }
    const drag = dragRef.current;
    dragRef.current = null;
    setPreview(null);
    if (!drag || drag.mode !== 'paint') return;
    // Shift annulla il trascinamento in corso (niente lavori, niente costo)
    if (e.shiftKey) {
      showNotice('Cancelled');
      return;
    }
    const c = cityRef.current;
    if (!c) return;
    const tiles = paintPath(c, drag.tool, drag.start, drag.current);
    if (drag.tool in SPECIAL_TOOLS) {
      // zona speciale: si controlla l'intero rettangolo (misura minima, strada, costa)
      const sp = SPECIAL_TOOLS[drag.tool as SpecialTool];
      const plan = c.canPlaceSpecial(sp.kind, drag.start.row, drag.start.col, drag.current.row, drag.current.col);
      if (!plan.ok) {
        if (plan.message) showNotice(plan.message);
        return;
      }
      const ops: Op[] = plan.tiles.map(([row, col]) => ({ type: 'special', kind: sp.kind, row, col }));
      applyOps(ops);
      offerConnections(tiles, drag.tool);
      return;
    }
    const ops: Op[] = [];
    for (const [row, col] of tiles) {
      if (row < 0 || col < 0 || row >= MAP_H || col >= MAP_W) continue;
      const op = opFor(drag.tool, row, col);
      if (op) ops.push(op);
    }
    applyOps(ops);
    offerConnections(tiles, drag.tool);
  }

  function onPointerCancel(e: ReactPointerEvent<HTMLCanvasElement>) {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* puntatore non attivo */ }
    dragRef.current = null;
    setPreview(null);
  }

  function onWheel(e: ReactWheelEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const c = camRef.current;
    const cityNow = cityRef.current;
    const factor = Math.exp(-e.deltaY * 0.0015);
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom * factor));
    if (zoom === c.zoom) return;
    const ha0 = (TW / 2) * c.zoom, hb0 = (TH / 2) * c.zoom;
    const u0 = (px - size.w / 2) / ha0;
    const under = cityNow ? tileAt(px, py) : null;
    const elev0 = cityNow && under && inMap(under) ? tileElevationPx(cityNow, under.row, under.col, c.zoom) : 0;
    const v0 = (py + elev0 - size.h / 2) / hb0;
    // punto del terreno sotto il cursore: resta fermo mentre si zooma
    const rowF = c.cy + (v0 - u0) / 2;
    const colF = c.cx + (u0 + v0) / 2;
    const ha1 = (TW / 2) * zoom, hb1 = (TH / 2) * zoom;
    const u1 = (px - size.w / 2) / ha1;
    const v1 = (py + elev0 * (zoom / c.zoom) - size.h / 2) / hb1;
    setCam(clampCamera({ cx: colF - (u1 + v1) / 2, cy: rowF - (v1 - u1) / 2, zoom }));
  }

  // ------------------------------------------------------------------- viste
  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#080d17] p-6">
        <div className="max-w-sm rounded-2xl border border-white/10 bg-slate-900/80 p-6 text-center">
          <p className="text-sm text-rose-200">{error}</p>
          <button onClick={onExit} className="mt-4 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400">
            ← Back to region
          </button>
        </div>
      </div>
    );
  }
  if (!city) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#080d17] text-sm text-[#44547c]">
        <div className="animate-pulse">Loading city…</div>
      </div>
    );
  }

  const s = city.stats;
  // il pulsante Save dice «Saved ✓» solo se non ci sono modifiche pendenti
  const saveClean = saveState === 'saved' && editSeq === cleanSeq;
  const news = cityNews(s, city);
  const details = hoverTool
    ? toolDetails(hoverTool)
    : hoverGroup && GROUP_INFO[hoverGroup]
      ? { ...GROUP_INFO[hoverGroup], lines: [] as string[] }
      : toolDetails(tool);
  const ticker = city.newsTicker(speed === 0);
  const dialog = tickerDialog && city.dialogs.includes(tickerDialog) ? tickerDialog : city.dialogs[0];
  const scriptDialog: { title: string; body: string; accept: string; reject?: string } | null =
    dialog === 'news' && city.scenarioRuntime?.dialogText
    ? {
        title: city.scenarioRuntime.dialogPresenter ?? city.scenarioInfo()?.def.presenter ?? 'Scenario briefing',
        body: city.scenarioRuntime.dialogText,
        accept: 'Close',
      }
    : null;
  const info = scriptDialog ?? (dialog ? DIALOG_TEXT[dialog] : null);
  const fundsColor = city.funds < 0 ? 'text-rose-300' : 'text-emerald-300';
  const activeGroup = paletteOf(tool);
  const openPalette = openGroup ? PALETTE.find((g) => g.id === openGroup) ?? null : null;
  const query = queryTile ? describeTile(city, queryTile.row, queryTile.col) : null;
  const hoverPlan = (() => {
    if (!hover) return null;
    if (architectPlace !== null) {
      const cb = city.customBuildings[architectPlace];
      if (!cb) return null;
      const plan = city.canPlaceCustomBuilding(architectPlace, hover.row, hover.col);
      return { label: cb.name, size: plan.size, ok: plan.ok, message: plan.message ?? '', cost: cb.cost };
    }
    if (fusionPlace) {
      const bt = BUILDINGS.fusion_plant;
      const plan = city.canPlaceBuilding('fusion_plant', hover.row, hover.col, true);
      return { label: bt.label, size: plan.size, ok: plan.ok, message: plan.message ?? '', cost: 0 };
    }
    if (giftPlace) {
      const bt = BUILDINGS.arco;
      const plan = city.canPlaceBuilding('arco', hover.row, hover.col);
      return { label: bt.label, size: plan.size, ok: plan.ok, message: plan.message ?? '', cost: bt.cost };
    }
    if (isBuildingTool(tool)) {
      const key = tool as Exclude<BuildingKey, ZoneType>;
      const bt = BUILDINGS[key];
      const plan = city.canPlaceBuilding(key, hover.row, hover.col);
      return { label: bt.label, size: plan.size, ok: plan.ok, message: plan.message ?? '', cost: bt.cost };
    }
    if (tool in SPECIAL_TOOLS) {
      const sp = SPECIAL_TOOLS[tool as SpecialTool];
      const spec = BALANCE.zones.special[sp.kind];
      const plan = city.canPlaceSpecial(sp.kind, hover.row, hover.col, hover.row, hover.col);
      return {
        label: sp.label, size: 1, ok: plan.ok,
        message: plan.ok ? 'Drag to draw the zone' : (plan.message ?? ''), cost: spec.cost,
      };
    }
    return null;
  })();

  // dati della finestra Replace (WP-08): tipo, misura, sostituzione attuale e progetti della stessa misura
  const replaceInfo = (() => {
    if (!replaceKey) return null;
    const bt = buildingType(replaceKey);
    const n = bt.size;
    return { bt, n, cur: city.replacementFor(replaceKey), same: city.customBuildings.filter((cb) => cb.size === n) };
  })();
  const replaceBt = replaceInfo?.bt ?? null;
  const replaceN = replaceInfo?.n ?? 1;
  const replaceCur = replaceInfo?.cur ?? null;
  const replaceSame = replaceInfo?.same ?? [];
  const closeReplace = () => { setReplaceKey(null); setPeekReplace(false); };

  const zoomBy = (dir: number) => setCam((c) => {
    let idx = 0;
    let bd = Infinity;
    ZOOM_STEPS.forEach((z, i) => { const d = Math.abs(z - c.zoom); if (d < bd) { bd = d; idx = i; } });
    return clampCamera({ ...c, zoom: ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + dir))] });
  });
  const pickTool = (t: Tool) => {
    setTool(t);
    setGiftPlace(false);
    setFusionPlace(false);
    if (t !== 'query') setQueryTile(null);
  };
  const dispatchTeam = (kind: 'fire' | 'police' | 'repair') => {
    const c = cityRef.current;
    if (!c) return;
    const ok = c.dispatch(kind);
    showNotice(ok
      ? `${kind === 'fire' ? 'Fire brigade' : kind === 'police' ? 'Police' : 'Rescue teams'} dispatched`
      : kind === 'fire' && c.fires.size === 0
        ? 'No fires to put out: the fire brigade is sent to fires and fire disasters'
        : kind === 'police' && !c.activeDisaster
          ? 'No emergency for the police: dispatch them during riots, tornadoes, UFOs or space junk'
          : 'Not available or not enough funds');
    if (ok) { markDirty(); setVersion((v) => v + 1); }
  };
  /** Vista sul centro del disastro in corso (Go to Disaster). */
  const goToDisaster = () => {
    const c = cityRef.current;
    if (!c) return;
    const ad = c.activeDisaster;
    if (!ad) { showNotice('No disaster in progress'); return; }
    setCam((cv) => clampCamera({ ...cv, cx: ad.c, cy: ad.r }));
  };
  /** Sirena d'allarme: suona per qualche giorno; è un falso allarme se non ci sono incendi. */
  const warningSiren = () => {
    const c = cityRef.current;
    if (!c) return;
    const real = c.siren();
    playEffect('siren');
    showNotice(real ? 'Warning siren: fires are burning in the city' : 'Warning siren: false alarm, no fires in the city');
    markDirty();
    setVersion((v) => v + 1);
  };
  /** Crop duster: irrora il riquadro attorno al centro della vista durante le locuste. */
  const cropDust = () => {
    const c = cityRef.current;
    if (!c) return;
    const row = Math.max(0, Math.min(MAP_H - 1, Math.round(cam.cy)));
    const col = Math.max(0, Math.min(MAP_W - 1, Math.round(cam.cx)));
    const ok = c.cropDuster(row, col);
    const cd = BALANCE.rules.safety.cropDuster;
    showNotice(ok
      ? `Crop duster spraying a ${cd.radius}-tile radius (${cd.cost.toLocaleString('en-US')} §, ${c.dustersUsed} of ${cd.max} used)`
      : c.activeDisaster?.kind !== 'disaster_locusts'
        ? 'Crop dusters fly only during a plague of locusts'
        : c.dustersUsed >= cd.max
          ? `All ${cd.max} crop dusters have already flown in this swarm`
          : 'Not enough funds for a crop duster');
    if (ok) { markDirty(); setVersion((v) => v + 1); }
  };
  /** Fa partire un disastro scelto: la velocità torna a 1 e resta bloccata fino alla fine. */
  const startDisaster = (kind: DialogKind) => {
    const c = cityRef.current;
    if (!c) return;
    c.disaster(kind);
    setSpeed((sp) => (sp > 1 ? 1 : sp));
    showNotice(`${DIALOG_TEXT[kind].title} started: the simulation runs at normal speed until it is over`);
    markDirty();
    setVersion((v) => v + 1);
  };
  const clickPalette = (g: PaletteGroup) => {
    if (g.kind === 'action') {
      pickTool('bulldoze');
      setOpenGroup(null);
      setOpenSection(null);
      setHoverTool(null);
      setHoverGroup(null);
      return;
    }
    if (openGroup === g.id) {
      setOpenGroup(null);
      setOpenSection(null);
    } else {
      setOpenGroup(g.id);
      setOpenSection(g.items?.find((it) => it.section)?.section ?? null);
    }
  };
  /** Ciclo rapido dalle barre RCI: tutte le aree, R, C, I, normale. */
  const cycleDemandOverlay = () => {
    setOpenGroup(null);
    const next: OverlayKind = overlay === 'rci' ? 'rciR' : overlay === 'rciR' ? 'rciC' : overlay === 'rciC' ? 'rciI' : overlay === 'rciI' ? 'none' : 'rci';
    pickOverlay(next);
  };
  // opzioni della città: bozza del pannello, invenzioni all'anno scelto e fondi della difficoltà
  const optYearNum = Number(optYear);
  const optYearOk = Number.isFinite(optYearNum);
  const optInventions = optYearOk ? inventedBy(optYearNum) : [];
  const optNext = optYearOk ? nextInvention(optYearNum) : null;
  const optUpcoming = optYearOk
    ? (Object.keys(INVENTIONS) as (keyof typeof INVENTIONS)[])
        .filter((k) => INVENTIONS[k] > optYearNum)
        .sort((a, b) => INVENTIONS[a] - INVENTIONS[b])
        .slice(0, 4)
    : [];
  const optFunds = DIFFICULTY_INFO[DIFFICULTY_ORDER[optDiff] ?? 'normal'].funds;
  const openCityOptions = () => {
    const c = cityRef.current;
    if (!c) return;
    setOptMayor(c.options.mayor);
    setOptDiff(Math.max(0, DIFFICULTY_ORDER.indexOf(c.options.difficulty)));
    setOptYear(String(c.options.startYear));
    setOptDisasters(c.options.disasters);
    setOptBudget(c.options.autoBudget);
    setOptLook(Math.max(0, LOOK_ORDER.indexOf(c.options.look)));
    setOptError(null);
    setOptionsOpen(true);
    setOpenGroup(null);
  };
  const applyCityOptions = () => {
    const c = cityRef.current;
    if (!c) return;
    const parsed = parseCityOptions({
      mayor: optMayor,
      difficulty: optDiff,
      startYear: Number(optYear),
      disasters: optDisasters,
      autoBudget: optBudget,
      look: optLook,
    });
    if (!parsed.ok) { setOptError(parsed.error); playEffect('error'); return; }
    c.options = parsed.options;
    // l'anno iniziale cambia solo prima del primo giorno simulato
    if (c.generated === 0) c.year = parsed.options.startYear;
    markDirty();
    setVersion((v) => v + 1);
    setOptError(null);
    setOptionsOpen(false);
    showNotice('City options applied: save the city to keep them.');
  };
  const changePrefs = (next: Prefs) => {
    const saved = savePrefs(next);
    setPrefs(saved);
    // punto 6: la preferenza Graphics quality fissa il livello e ridisegna la scena
    setQualityMode(saved.graphics);
    const ql = qualityLevel();
    if (ql !== qualityRef.current) {
      qualityRef.current = ql;
      setVersion((v) => v + 1);
    }
    syncAudio(saved);
    playEffect('click');
    // spegnendo gli override locali si torna subito agli sprite procedurali
    if (!saved.assetOverrides && overrideCount() > 0) {
      clearOverrideImages();
      setOverrideNote(null);
      setVersion((v) => v + 1);
    }
  };
  // Fase 4 (opzionale): PNG di override da una cartella locale (solo sviluppo o localhost)
  const pickOverrideFolder = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const res = await loadOverrideFiles(Array.from(files));
    setOverrideNote(res.loaded > 0
      ? `${res.loaded} local PNG override${res.loaded === 1 ? '' : 's'} loaded${res.skipped ? `, ${res.skipped} skipped` : ''}.`
      : `No matching PNG overrides found${res.skipped ? ` (${res.skipped} skipped)` : ''}.`);
    setVersion((v) => v + 1);
  };
  const clearLocalOverrides = () => {
    clearOverrideImages();
    setOverrideNote(null);
    setVersion((v) => v + 1);
  };
  const projection = city.yearProjection();
  const knobRow = (i: number, label: string, opts: { optimum?: number; suffix?: string } = {}) => {
    const pct = Math.round(city.knobs[i] ?? 50);
    return (
      <label key={i} className="mb-1 block last:mb-0">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[#2c3a60]">{label}</span>
          <span className="tabular-nums text-[#44547c]">{pct}%</span>
        </div>
        <div className="relative">
          <input
            type="range"
            min={0}
            max={100}
            value={pct}
            onChange={(e) => {
              const c = cityRef.current;
              if (!c) return;
              c.knobs[i] = Number(e.target.value);
              markDirty();
              setVersion((v) => v + 1);
            }}
            className="h-1.5 w-full accent-sky-400"
          />
          {opts.optimum !== undefined && (
            <span
              title={`Optimum ${opts.optimum}%`}
              className="pointer-events-none absolute top-[-2px] h-2.5 w-0.5 rounded bg-sky-500"
              style={{ left: `calc(${Math.max(0, Math.min(100, opts.optimum))}% - 1px)` }}
            />
          )}
        </div>
        {opts.suffix && <div className="text-right text-[9px] tabular-nums leading-tight text-[#5a6890]">{opts.suffix}</div>}
      </label>
    );
  };

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#080d17] text-slate-100">
      {hideUi && (
        <button
          onClick={() => setHideUi(false)}
          title="Show toolbars"
          className="absolute right-2 top-2 z-50 rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#95a9ec] to-[#6379cb] px-2.5 py-1 text-xs font-semibold text-white shadow"
        >
          ▣ Show UI
        </button>
      )}
      <div className="relative min-h-0 flex-1">
        <div className={`absolute bottom-14 right-1 z-30 rounded-xl border-2 border-[#5f78b8] bg-gradient-to-b from-[#e3e9ff] to-[#a4b6ee] p-1 shadow-[0_4px_12px_rgba(20,30,60,0.5)] ${hideUi ? 'hidden' : ''}`}>
          <canvas
            ref={miniRef}
            width={128}
            height={96}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - r.left) / r.width) * MAP_W;
              const y = ((e.clientY - r.top) / r.height) * MAP_H;
              setCam((c) => clampCamera({ ...c, cx: x, cy: y }));
            }}
            aria-label="Minimap: click to move the view"
            className="h-20 w-28 cursor-pointer rounded-md border border-[#4a64a8]/70"
          />
          <div className="mt-1 flex justify-center gap-0.5">
            <button
              onClick={() => setCam((c) => clampCamera({ ...c, zoom: Math.max(0.65, c.zoom - 0.25) }))}
              aria-label="Zoom out"
              className="flex h-5 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              −
            </button>
            <button
              onClick={() => rotateView(-1)}
              aria-label="Rotate view left"
              className="flex h-5 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              ⟲
            </button>
            <button
              onClick={() => setCam((c) => clampCamera({ ...c, cx: city.w / 2, cy: city.h / 2 }))}
              aria-label="Center map"
              className="flex h-5 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              ◎
            </button>
            <button
              onClick={() => rotateView(1)}
              aria-label="Rotate view right"
              className="flex h-5 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              ⟳
            </button>
            <button
              onClick={() => setCam((c) => clampCamera({ ...c, zoom: Math.min(2.2, c.zoom + 0.25) }))}
              aria-label="Zoom in"
              className="flex h-5 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              +
            </button>
          </div>
        </div>
          {speed === 0 && (
            <div className="pointer-events-none absolute bottom-[5.25rem] left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#3a4880] bg-gradient-to-b from-[#10163a] to-[#1a2450] px-3 py-0.5 text-[10px] font-bold text-[#f6dc86] shadow">
              Simulation Paused
            </div>
          )}
        {city.activeDisaster && !hideUi && (
          <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded border border-rose-300/50 bg-rose-950/90 px-3 py-1 text-[10px] font-semibold text-rose-100 shadow-xl">
            <span>⚠ {DIALOG_TEXT[city.activeDisaster.kind].title} · {city.activeDisaster.days} days · speed locked</span>
            {([['fire', 'Fire'], ['police', 'Police'], ['repair', 'Rescue']] as const).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => dispatchTeam(k)}
                title={`${k === 'repair' ? 1 : city.countBuildings(k) + 1} unit(s) · ${BALANCE.rules.dispatch[k].cost.toLocaleString('en-US')} §`}
                className="rounded border border-rose-200/30 bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-50 hover:bg-rose-400/35"
              >
                {lbl} {k === 'repair' ? 1 : city.countBuildings(k) + 1}u · {BALANCE.rules.dispatch[k].cost}§
              </button>
            ))}
          </div>
        )}
        {city.rebuildQueue.length > 0 && (
          <div className="pointer-events-none absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded bg-slate-950/80 px-2 py-1 text-[10px] text-emerald-200">
            🏗️ Rebuilding: {city.rebuildQueue.length} projects
          </div>
        )}
        {showPipes && !hideUi && (
          <div className="pointer-events-none absolute left-2 top-2 z-20 flex max-w-[min(70%,34rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-sky-300/30 bg-slate-950/85 px-3 py-1.5 text-[10px] text-sky-100 shadow-lg backdrop-blur">
            <span className="font-bold uppercase tracking-wide text-sky-200">Underground view</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-cyan-300" /> Water pipe</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-cyan-400/40 ring-1 ring-cyan-300" /> Watered zone</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-400/40 ring-1 ring-rose-300" /> Dry zone</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-amber-300" /> Power line</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-[#c478ff]" /> Subway rail</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border border-cyan-200/70 bg-cyan-400/20" /> Coverage radius</span>
            {pipeView && (
              <button
                onClick={() => setPipeView(false)}
                className="pointer-events-auto ml-1 rounded border border-sky-300/40 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-50 transition hover:bg-sky-400/35"
              >
                Hide
              </button>
            )}
          </div>
        )}
        <div ref={wrapRef} className="absolute inset-0" data-tut="map">
          <canvas
            ref={canvasRef}
            tabIndex={-1}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onPointerLeave={() => { hoverRef.current = null; queueHover(null); }}
            onWheel={onWheel}
            onContextMenu={(e) => e.preventDefault()}
            className={`absolute inset-0 h-full w-full touch-none select-none ${tool === 'pan' && architectPlace === null && !giftPlace && !fusionPlace ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
          />
        </div>

        {/* Barra strumenti in stile SC3000: colonna di categorie + sottopalette */}
        <div className={`absolute bottom-[10.75rem] right-0 top-2 z-30 flex w-[4.5rem] flex-col ${hideUi ? 'hidden' : ''}`}>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden rounded-l-2xl border-2 border-r-0 border-[#5f78b8] bg-gradient-to-b from-[#dfe6ff]/95 via-[#b3c2f2]/95 to-[#879fdc]/95 p-1 shadow-[-4px_0_12px_rgba(20,30,70,0.4)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {PALETTE.map((g) => {
              const active = activeGroup === g.id;
              const open = openGroup === g.id;
              return (
                <button
                  key={g.id}
                  onClick={() => clickPalette(g)}
                  onMouseEnter={() => { setHoverGroup(g.id); setHoverTool(null); }}
                  onMouseLeave={() => setHoverGroup((h) => (h === g.id ? null : h))}
                  aria-label={g.label}
                  data-tut={g.id}
                  className={`flex w-full shrink-0 flex-col items-center rounded-xl px-0.5 py-0.5 transition ${
                    open ? 'bg-[#fff3c4]/80 ring-2 ring-[#ffd35c]'
                      : active ? 'bg-white/45 ring-2 ring-[#ffe88a]'
                        : 'hover:bg-white/35'
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#16325c] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_3px_rgba(10,20,45,0.45)] ${
                      open ? 'ring-2 ring-[#ffd35c]' : active ? 'ring-2 ring-[#ffe88a]' : ''
                    }`}
                    style={{ background: 'linear-gradient(180deg, #e2f0ff, #9fc0e8 55%, #6f97c9)' }}
                  >
                    <GameIcon name={g.id} className="h-8 w-8" />
                  </span>
                  <span className="mt-0.5 block w-full truncate text-center text-[7.5px] font-bold uppercase leading-none tracking-tight text-[#1b2852]">{g.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sottopalette dello strumento aperto */}
        {openPalette && !hideUi && (
          <div className="absolute right-[4.75rem] top-2 z-40 flex max-h-[calc(100%-14.5rem)] w-[20rem] flex-col rounded-xl border-2 border-[#4a64a8] bg-gradient-to-b from-[#f3f6ff]/97 to-[#cfd9f8]/97 text-[#17244c] shadow-[0_6px_20px_rgba(20,30,70,0.5)]">
            <div className="flex items-center justify-between rounded-t-[10px] border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-1.5">
              <span className="text-xs font-bold text-white">{openPalette.icon} {openPalette.label}</span>
              <button onClick={() => setOpenGroup(null)} aria-label="Close palette" className="text-sm leading-none text-[#cfe4f6] hover:text-white">✕</button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {openPalette.kind === 'view' && (
                <div className="grid grid-cols-2 gap-1">
                  {([
                    { icon: '🖐️', label: 'Hand (pan)', hint: '', active: tool === 'pan', run: () => pickTool('pan') },
                    { icon: '🔍', label: 'Query tile', hint: '', active: tool === 'query', run: () => pickTool('query') },
                    { icon: '➕', label: 'Zoom in', hint: '+', active: false, run: () => zoomBy(1) },
                    { icon: '➖', label: 'Zoom out', hint: '−', active: false, run: () => zoomBy(-1) },
                    { icon: '◎', label: 'Center map', hint: 'Space', active: false, run: () => setCam((c) => clampCamera({ ...c, cx: MAP_W / 2, cy: MAP_H / 2 })) },
                    { icon: '▦', label: 'Block grid', hint: 'G', active: gridLines, run: () => setGridLines((v) => !v) },
                    { icon: '⟲', label: 'Rotate left', hint: 'Shift+←', active: false, run: () => rotateView(-1) },
                    { icon: '⟳', label: 'Rotate right', hint: 'Shift+→', active: false, run: () => rotateView(1) },
                    { icon: '▤', label: 'View city layers', hint: '', active: layersOpen, run: () => { setLayersOpen(true); setSnapOpen(false); } },
                    { icon: '📷', label: 'Snapshot album', hint: '', active: snapOpen, run: () => { setSnapOpen(true); setLayersOpen(false); } },
                    { icon: '▣', label: 'Hide toolbars', hint: '', active: hideUi, run: () => setHideUi(true) },
                  ]).map((it) => (
                    <button
                      key={it.label}
                      onClick={() => { it.run(); setHoverGroup(null); }}
                      className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                        it.active ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                          : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#9a7a2a]/60 bg-gradient-to-b from-[#f6e788] to-[#c9a52e] text-[11px]">{it.icon}</span>
                      <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">{it.label}</span>
                      {it.hint && <span className="rounded bg-[#1b2852]/80 px-1 text-[8px] font-bold text-white">{it.hint}</span>}
                    </button>
                  ))}
                </div>
              )}
              {openPalette.kind === 'zones' && (
                <>
                  <div className="grid grid-cols-[auto_1fr_1fr_1fr] items-center gap-1">
                    <span />
                    {(['Low', 'Medium', 'High'] as const).map((d) => (
                      <span key={d} className="text-center text-[8px] font-bold uppercase tracking-wide text-[#3a4a78]">{d}</span>
                    ))}
                    {([
                      { zone: 'r' as ZoneType, label: 'Residential', color: 'bg-emerald-500' },
                      { zone: 'c' as ZoneType, label: 'Commercial', color: 'bg-sky-500' },
                      { zone: 'i' as ZoneType, label: 'Industrial', color: 'bg-amber-500' },
                    ]).map((row) => (
                      <Fragment key={row.zone}>
                        <span className="flex items-center gap-1 pr-1 text-[10px] font-bold text-[#1b2852]">
                          <span className={`h-3 w-2.5 rounded-sm ${row.color}`} />{row.label}
                        </span>
                        {ZONE_TOOL_KEYS.filter((k) => ZONE_TOOLS[k].zone === row.zone).map((tk) => (
                          <button
                            key={tk}
                            onClick={() => pickTool(tk)}
                            onMouseEnter={() => setHoverTool(tk)}
                            onMouseLeave={() => setHoverTool((h) => (h === tk ? null : h))}
                            className={`flex flex-col items-center rounded-lg border px-1 py-1 transition ${
                              tool === tk ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                                : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                            }`}
                          >
                            <span className="text-base leading-none">{TOOL_ICON(tk)}</span>
                            <span className="mt-0.5 text-[8px] font-bold">{ZONE_TOOLS[tk].density === 0 ? 'Low' : ZONE_TOOLS[tk].density === 1 ? 'Med' : 'High'}</span>
                          </button>
                        ))}
                      </Fragment>
                    ))}
                  </div>
                  <div className="mb-1 mt-2 border-b border-[#9fb0e0] pb-0.5 text-[9px] font-bold uppercase tracking-wide text-[#3a4a78]">Special zones</div>
                  <div className="grid grid-cols-3 gap-1">
                    {SPECIAL_TOOL_KEYS.map((tk) => (
                      <button
                        key={tk}
                        onClick={() => pickTool(tk)}
                        onMouseEnter={() => setHoverTool(tk)}
                        onMouseLeave={() => setHoverTool((h) => (h === tk ? null : h))}
                        className={`flex flex-col items-center rounded-lg border px-1 py-1 transition ${
                          tool === tk ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                            : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                        }`}
                      >
                        <span className="text-base leading-none">{TOOL_ICON(tk)}</span>
                        <span className="mt-0.5 text-[8px] font-bold">{SPECIAL_TOOLS[tk].short}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1">
                    <button
                      onClick={() => pickTool('dezone')}
                      className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition ${
                        tool === 'dezone' ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                          : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                      }`}
                    >
                      🧽 De-zone
                    </button>
                    <button
                      onClick={() => pickTool('bulldoze')}
                      className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition ${
                        tool === 'bulldoze' ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                          : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                      }`}
                    >
                      🚜 Demolish <span className="rounded bg-[#1b2852]/80 px-1 text-[8px] font-bold text-white">B</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug text-[#4a5a84]">Density decides what can grow: low = houses and small shops, medium = apartments and offices (needs land value), high = towers and big business (needs high land value).</p>
                  <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">Special zones are drawn by dragging: Landfill 2×2+, Airport 5×3+ (invented 1915, power and water), Seaport 6×2+ with water to the map edge. A landfill that holds trash cannot be bulldozed or de-zoned.</p>
                </>
              )}
              {(openPalette.kind === 'tools' || openPalette.kind === 'land') && openPalette.items && (() => {
                const items = openPalette.items ?? [];
                const hasSections = items.some((it) => it.section);
                const renderTool = (it: PaletteItem) => (
                  <button
                    key={it.tool}
                    onClick={() => pickTool(it.tool)}
                    onMouseEnter={() => setHoverTool(it.tool)}
                    onMouseLeave={() => setHoverTool((h) => (h === it.tool ? null : h))}
                    className={`flex items-center gap-1.5 rounded-xl border px-1.5 py-1.5 text-left transition ${
                      tool === it.tool ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808] shadow-inner'
                        : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white/95'
                    }`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-base shadow-inner ${
                      tool === it.tool ? 'border-[#9a7a2a]/60 bg-white/50' : 'border-[#15305a]/40 bg-gradient-to-b from-[#dcecff] to-[#9fbde6]'
                    }`}>{TOOL_ICON(it.tool)}</span>
                    <span className="min-w-0 flex-1 text-[10px] font-semibold leading-tight">{it.label}</span>
                    {toolSizeTag(it.tool) && (
                      <span className="shrink-0 rounded border border-[#1b2852]/25 bg-[#1b2852]/10 px-1 py-0.5 text-[8px] font-bold tabular-nums text-[#1b2852]" title="Footprint size">
                        {toolSizeTag(it.tool)}
                      </span>
                    )}
                    {it.key && <span className="shrink-0 rounded bg-[#1b2852]/80 px-1 py-0.5 text-[8px] font-bold text-white">{it.key}</span>}
                  </button>
                );
                if (!hasSections) {
                  return (
                    <div className={`grid gap-1 ${openPalette.columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {items.map(renderTool)}
                    </div>
                  );
                }
                const sections: { name: string; items: PaletteItem[] }[] = [];
                for (const it of items) {
                  if (!sections.length || it.section) sections.push({ name: it.section ?? '', items: [] });
                  sections[sections.length - 1].items.push(it);
                }
                return sections.map((sec) => {
                  const open = openSection === sec.name;
                  return (
                    <div key={sec.name} className="mb-1.5 overflow-hidden rounded-xl border border-[#7f95d4]/70 bg-white/35 last:mb-0">
                      <button
                        onClick={() => setOpenSection((s) => (s === sec.name ? null : sec.name))}
                        aria-expanded={open}
                        className={`flex w-full items-center gap-2 px-2 py-1.5 text-left transition ${
                          open ? 'bg-gradient-to-b from-[#2b5f8f] to-[#204b74] text-white'
                            : 'bg-gradient-to-b from-[#eef3ff] to-[#c9d6f6] text-[#1b2852] hover:from-white'
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#15305a]/50 bg-gradient-to-b from-[#dcecff] to-[#9fbde6] shadow-inner">
                          <GameIcon name={SECTION_ICON[sec.name] ?? 'zones'} className="h-7 w-7" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-wide">{sec.name}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${open ? 'bg-white/20 text-white' : 'bg-[#1b2852]/15 text-[#1b2852]'}`}>{sec.items.length}</span>
                        <span className="text-[10px] leading-none">{open ? '▾' : '▸'}</span>
                      </button>
                      {open && (
                        <div className={`grid gap-1 p-1.5 ${openPalette.columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                          {sec.items.map(renderTool)}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
              {openPalette.id === 'utilities' && (
                <div className="mt-1 border-t border-[#9fb0e0] pt-2">
                  <button
                    onClick={() => setPipeView((v) => !v)}
                    aria-pressed={pipeView}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                      pipeView ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]'
                        : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white/90'
                    }`}
                  >
                    <span>🕳️ Underground pipe view</span>
                    <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${pipeView ? 'bg-[#3a2808]/80 text-[#ffe58a]' : 'bg-[#1b2852]/80 text-white'}`}>{showPipes ? 'ON' : 'OFF'}</span>
                  </button>
                  <p className="mt-1.5 text-[10px] leading-snug text-[#4a5a84]">
                    While the water pipe tool is active the underground view turns on by itself: cyan lines and halos are pipes and their coverage, blue tiles are zones reached by water, red tiles are dry zones, yellow lines and halos are the power grid. Big halos show the coverage radius of towers and plants.
                  </p>
                </div>
              )}
              {openPalette.kind === 'land' && (
                <p className="mt-2 text-[10px] leading-snug text-[#4a5a84]">
                  Drag on the map to sculpt the land one contour step at a time. Level land smooths toward its neighbours; planted trees stay on empty grass until a road, a zone or the bulldozer clears them.
                </p>
              )}
              {openPalette.kind === 'dispatch' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={goToDisaster}
                      className="flex w-full items-center gap-1.5 rounded-lg border border-[#9a6ab0] bg-gradient-to-b from-[#f0e0ff] to-[#d3b0ee] px-2 py-1.5 text-left text-[11px] font-bold text-[#3a1e5a] transition hover:from-[#f8ecff]"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#7a4a9a]/60 bg-white/60 text-[11px]">🎯</span>
                      <span className="min-w-0 flex-1 truncate">Go to Disaster</span>
                    </button>
                    <button
                      onClick={warningSiren}
                      className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold transition ${
                        city.sirenActive() ? 'border-[#c08a2a] bg-gradient-to-b from-[#fff0b8] to-[#f0cc68] text-[#5a3a08]'
                          : 'border-[#c09a5a] bg-gradient-to-b from-[#fff6da] to-[#efd49a] text-[#5a3a08] hover:from-[#fffbe8]'
                      }`}
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#a07a3a]/60 bg-white/60 text-[11px]">📢</span>
                      <span className="min-w-0 flex-1 truncate">Warning Siren</span>
                    </button>
                  </div>
                  {([
                    ['fire', '🚒', 'Fire brigade', `${BALANCE.rules.dispatch.fire.cost.toLocaleString('en-US')} §`],
                    ['police', '🚓', 'Police', `${BALANCE.rules.dispatch.police.cost.toLocaleString('en-US')} §`],
                    ['repair', '🛠️', 'Rescue teams', `${BALANCE.rules.dispatch.repair.cost.toLocaleString('en-US')} §`],
                  ] as const).map(([kind, icon, label, cost]) => (
                    <button
                      key={kind}
                      onClick={() => dispatchTeam(kind)}
                      className="flex w-full items-center gap-1.5 rounded-lg border border-[#c07a7a] bg-gradient-to-b from-[#ffe2e2] to-[#f3b8b8] px-2 py-1.5 text-left text-[11px] font-bold text-[#6a1e1e] transition hover:from-[#ffd0d0]"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#a04a4a]/60 bg-white/60 text-[11px]">{icon}</span>
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <span className="rounded bg-[#6a1e1e]/80 px-1 text-[8px] text-white">{cost}</span>
                    </button>
                  ))}
                  <button
                    onClick={cropDust}
                    className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold transition ${
                      city.activeDisaster?.kind === 'disaster_locusts'
                        ? 'border-[#8aa04a] bg-gradient-to-b from-[#eef8c8] to-[#cfe08a] text-[#33420c] hover:from-[#f6ffd8]'
                        : 'border-[#a0a890] bg-gradient-to-b from-[#f0f2e6] to-[#d4d8c4] text-[#3a4030]'
                    }`}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#7a8450]/60 bg-white/60 text-[11px]">🌾</span>
                    <span className="min-w-0 flex-1 truncate">Crop Dusters</span>
                    <span className="rounded bg-[#33420c]/80 px-1 text-[8px] text-white">{city.dustersUsed}/{BALANCE.rules.safety.cropDuster.max} · {BALANCE.rules.safety.cropDuster.cost.toLocaleString('en-US')} §</span>
                  </button>
                  <div className="rounded-lg border border-[#a08aa8] bg-white/60 p-1.5">
                    <div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-[#4a3a5a]">Start Disaster</div>
                    <div className="flex gap-1">
                      <select
                        value={disasterPick}
                        onChange={(e) => setDisasterPick(e.target.value as DialogKind)}
                        className="min-w-0 flex-1 rounded border border-[#7f95d4] bg-white/80 px-1.5 py-1 text-[10px] text-[#17244c] outline-none focus:border-sky-500"
                      >
                        {DISASTER_KINDS.map((k) => (
                          <option key={k} value={k}>{DIALOG_TEXT[k].title}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => startDisaster(disasterPick)}
                        className="shrink-0 rounded border border-[#7a4a5a] bg-gradient-to-b from-[#e88a8a] to-[#c85a5a] px-2 py-1 text-[10px] font-bold text-white transition hover:from-[#f09a9a]"
                      >
                        Start
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    {city.activeDisaster
                      ? `Emergency in progress: ${DIALOG_TEXT[city.activeDisaster.kind].title} · ${city.activeDisaster.days} days. Speed is locked at 1 until it ends.`
                      : 'No emergency in progress.'}
                    {city.fires.size > 0 ? ` ${city.fires.size} tiles on fire.` : ''}
                    {' '}Dispatch sends one unit per station plus one: the fire brigade goes to fires and fire disasters, the police to riots, tornadoes, UFOs and space junk, the rescue teams to a rebuild queue.
                  </p>
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    A Police or Fire budget below 20% puts the service on strike (Budget window). A false-alarm siren costs 1 approval; crop dusters fly only during a plague of locusts and protect the fields around the camera for 3 days.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Info dello strumento attivo o sotto il cursore: a sinistra della barra, dentro lo schermo */}
        <div className={`pointer-events-none absolute bottom-14 right-[9.5rem] z-30 w-60 rounded-lg border-2 border-[#5f78b8] bg-gradient-to-b from-[#f5f8ff]/96 to-[#d3dcfa]/96 p-2 text-[10px] text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.45)] ${hideUi ? 'hidden' : ''}`}>
          <div className="flex items-center justify-between gap-1 border-b border-[#9fb0e0] pb-1">
            <span className="truncate text-xs font-bold text-[#1b2852]">
              {hoverTool ? TOOL_ICON(hoverTool) : hoverGroup ? PALETTE.find((g) => g.id === hoverGroup)?.icon ?? TOOL_ICON(tool) : TOOL_ICON(tool)} {details.title}
            </span>
            <span className="shrink-0 rounded bg-[#1b2852]/80 px-1 text-[8px] font-bold uppercase text-white">{hoverTool || hoverGroup ? 'palette' : 'active'}</span>
          </div>
          <p className="mt-1 leading-snug text-[#3a4a78]">{details.desc}</p>
          {details.lines.length > 0 && (
            <div className="mt-1 space-y-0.5 font-semibold text-[#23305a]">
              {details.lines.map((l) => <div key={l}>{l}</div>)}
            </div>
          )}
        </div>

        {/* Finestra Query (cap. 37-40): dati del tile, Make Historical e Replace */}
        {query && queryTile && !hideUi && (
          <div className="absolute bottom-14 left-2 z-30 w-80 rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f3f6ff]/97 to-[#cfd9f8]/97 text-[10px] text-[#17244c] shadow-[0_6px_20px_rgba(20,30,70,0.55)]">
            <div className="flex items-center justify-between border-b border-[#7fb2d8]/25 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-1.5">
              <span className="truncate text-xs font-semibold text-white">🔍 Query · {query.title}</span>
              <button onClick={() => setQueryTile(null)} aria-label="Close query" className="text-[#cfe4f6] hover:text-white">✕</button>
            </div>
            <div className="max-h-56 space-y-0.5 overflow-y-auto px-3 py-2 font-semibold text-[#23305a]">
              {query.lines.map((l) => <div key={l}>{l}</div>)}
            </div>
            {(() => {
              const qd = city.queryDetails(queryTile.row, queryTile.col);
              const b = qd.building;
              if (!b) return null;
              return (
                <div className="flex flex-wrap gap-1 border-t border-[#9fb0e0] px-3 py-1.5">
                  {!b.historical && (
                    <button
                      onClick={() => {
                        const c = cityRef.current;
                        if (!c) return;
                        if (c.makeHistorical(queryTile.row, queryTile.col)) {
                          playEffect('build');
                          markDirty();
                          setVersion((v) => v + 1);
                          showNotice(`${b.label} is now historical: the bulldozer will not remove it.`);
                        }
                      }}
                      className="rounded border border-[#5f78b8]/50 bg-[#8ea5e8] px-1.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-[#a7baf2]"
                    >
                      Make Historical
                    </button>
                  )}
                  {b.key !== 'custom' && (
                    <button
                      onClick={() => {
                        setReplaceKey(b.key as Exclude<BuildingKey, ZoneType>);
                        setPeekReplace(false);
                        showNotice('Replace: pick a design of the same tile size, Revert or Peek-a-boo.');
                      }}
                      className="rounded border border-[#5f78b8]/50 bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
                    >
                      Replace…
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Sostituzione (WP-08): progetti della stessa misura, Revert e Peek-a-boo */}
        {replaceKey && replaceBt && !hideUi && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/35 p-4" onClick={closeReplace}>
              <div className="flex max-h-[80%] w-[min(94%,27rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                  <span className="text-sm font-bold text-white">🔄 Replace · {replaceBt.label} ({replaceN}×{replaceN})</span>
                  <button onClick={closeReplace} aria-label="Close replace" className="text-[#cfe4f6] hover:text-white">✕</button>
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[11px]">
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    A design replaces only buildings of the same tile size: a {replaceN}×{replaceN} design takes the place of every {replaceN}×{replaceN} building of this type in this city.
                    The replacement changes the look only: capacity, jobs, power, water and pollution stay those of the original building.
                  </p>
                  {replaceCur && (
                    <div className="flex items-center justify-between gap-2 rounded border border-[#9fb0e0] bg-white/70 px-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-[#23305a]">Now replaced by: {replaceCur.name} (#{replaceCur.id})</span>
                      <button
                        onClick={() => {
                          const c = cityRef.current;
                          if (!c) return;
                          const ok = c.revertReplacement(replaceKey);
                          markDirty();
                          bump();
                          showNotice(ok ? `${replaceBt.label} is back to its original look.` : 'Nothing to revert.');
                        }}
                        className="shrink-0 rounded border border-[#c08a8a] bg-white/70 px-1.5 py-1 text-[10px] font-semibold text-[#6a2a2a] transition hover:bg-white"
                      >
                        Revert
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => setPeekReplace((v) => !v)}
                    aria-pressed={peekReplace}
                    className={`w-full rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition ${peekReplace ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]' : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'}`}
                  >
                    👀 Peek-a-boo: {peekReplace ? 'showing the original buildings' : 'show the original buildings'}
                  </button>
                  {replaceSame.length === 0 ? (
                    <p className="text-[10px] leading-snug text-[#4a5a84]">
                      No {replaceN}×{replaceN} designs yet: make one in 🏗️ Architect with tile size {replaceN}×{replaceN}, then come back here.
                    </p>
                  ) : replaceSame.map((cb) => {
                    const active = city.customActive(cb.id);
                    const chosen = replaceCur?.id === cb.id;
                    return (
                      <div key={cb.id} className={`flex items-center gap-2 rounded border px-2 py-1.5 ${chosen ? 'border-[#5f78b8] bg-white/85' : 'border-[#9fb0e0] bg-white/60'}`}>
                        <span className="inline-block h-5 w-5 shrink-0 rounded border border-white/40" style={{ background: `linear-gradient(135deg, ${cb.color} 55%, ${cb.accent} 55%)` }} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-bold text-[#23305a]">
                            {cb.name} <span className="font-normal text-[#5a6890]">#{cb.id}</span>{chosen ? ' · current' : ''}
                          </div>
                          <div className="truncate text-[9px] text-[#5a6890]">
                            {cb.size}×{cb.size}{cb.architect ? ` · ${cb.architect}` : ''}{active ? '' : ' · not active (City options)'}
                          </div>
                        </div>
                        <button
                          disabled={!active}
                          onClick={() => {
                            const c = cityRef.current;
                            if (!c) return;
                            const res = c.replaceBuilding(replaceKey, cb.id);
                            if (!res.ok) { showNotice(res.message ?? 'Could not replace the building.'); return; }
                            markDirty();
                            bump();
                            showNotice(`${replaceBt.label} now looks like ${cb.name}.`);
                          }}
                          className={`shrink-0 rounded border px-2 py-1 text-[10px] font-bold transition ${active ? 'border-[#7f95d4] bg-gradient-to-b from-[#dfe8ff] to-[#a9bbf2] text-[#1b2852] hover:from-[#eef3ff]' : 'cursor-not-allowed border-[#a0a8b8] bg-white/40 text-[#6a7488]'}`}
                        >
                          Replace
                        </button>
                        <button
                          disabled={!active}
                          onClick={() => {
                            const c = cityRef.current;
                            if (!c) return;
                            const count = c.replaceAllOfSize(cb.id);
                            if (!count) { showNotice('Not available: the design is not active.'); return; }
                            markDirty();
                            bump();
                            showNotice(`${cb.name} now replaces ${count} building types of ${cb.size}×${cb.size}.`);
                          }}
                          title={`Replace every ${cb.size}×${cb.size} building type with this design`}
                          className={`shrink-0 rounded border px-1.5 py-1 text-[10px] font-semibold transition ${active ? 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white' : 'cursor-not-allowed border-[#a0a8b8] bg-white/40 text-[#6a7488]'}`}
                        >
                          All {cb.size}×{cb.size}
                        </button>
                      </div>
                    );
                  })}
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    Revert restores the original look; Peek-a-boo shows the originals on the map while it is on; “All n×n” swaps every building type of that size at once.
                  </p>
                </div>
              </div>
            </div>
        )}

        {/* Pannello dati / bilancio (nascosto mentre e' aperta una sottopalette) */}
        {!openPalette && !hideUi && (
        <div className="absolute right-[5.5rem] top-2 z-20 max-h-[calc(100%-12rem)] w-72 overflow-y-auto">
          {budgetOpen ? (
            <div className="flex max-h-[calc(100vh-9rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f2f5ff]/96 to-[#cfd9f8]/96 text-xs text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.5)]">
              <div className="flex items-center justify-between border-b border-[#7fb2d8]/25 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="font-semibold text-white">Budget &amp; ordinances</span>
                <button onClick={() => setBudgetOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-[#6aa87a] bg-emerald-50 px-2 py-1.5">
                    <div className="text-[#3a5a44]">Income</div>
                    <div className="font-bold text-emerald-700">+{s.income} §</div>
                  </div>
                  <div className="rounded-lg border border-[#c08080] bg-rose-50 px-2 py-1.5">
                    <div className="text-[#6a3a3a]">Expenses</div>
                    <div className="font-bold text-rose-700">−{s.expenses} §</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 overflow-hidden rounded border border-[#5f78b8]/50 text-[10px] font-semibold">
                  <button
                    onClick={() => setBudgetTab('income')}
                    className={`py-1 ${budgetTab === 'income' ? 'bg-[#f3c75b] text-[#1c3046]' : 'bg-white/55 text-[#2c3a60] hover:bg-white/85'}`}
                  >
                    Income
                  </button>
                  <button
                    onClick={() => setBudgetTab('expenses')}
                    className={`py-1 ${budgetTab === 'expenses' ? 'bg-[#f3c75b] text-[#1c3046]' : 'bg-white/55 text-[#2c3a60] hover:bg-white/85'}`}
                  >
                    Expenditures
                  </button>
                </div>
                {budgetTab === 'income' ? (
                  <>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-0.5 flex items-center justify-between">
                        <span className="font-bold text-[#4a3410]">End-of-year projection</span>
                        <span className={`font-bold tabular-nums ${projection >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {projection >= 0 ? '+' : '−'}{Math.abs(projection).toLocaleString('en-US')} §
                        </span>
                      </div>
                      <p className="text-[10px] leading-snug text-[#4a5a84]">(Income − expenses) × 4 days a month × months left in the year.</p>
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Taxes</div>
                      {[0, 1, 2].map((i) => knobRow(i, KNOB_NAMES[i][0]))}
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Subsidies</div>
                      {[10, 11, 12].map((i) => knobRow(i, KNOB_NAMES[i][0]))}
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Neighbor deals</div>
                      {([['power', 'Power'], ['water', 'Water'], ['garbage', 'Garbage']] as const).map(([k, label]) => (
                        <div key={k} className="mb-1 flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#23305a]">{label}</span>
                          <div className="flex overflow-hidden rounded border border-[#7fb2d8]/30 text-[10px]">
                            {([[-1, 'Sell'], [0, '—'], [1, 'Buy']] as const).map(([v, lbl]) => (
                              <button
                                key={lbl}
                                onClick={() => {
                                  const c = cityRef.current;
                                  if (!c) return;
                                  c.deals[k] = v;
                                  c.dealsSince = c.generated;
                                  markDirty();
                                  setVersion((x) => x + 1);
                                }}
                                className={`px-1.5 py-0.5 ${city.deals[k] === v ? 'bg-[#f3c75b] font-semibold text-[#1c3046]' : 'bg-[#8ea5e8] text-white hover:bg-[#a7baf2]'}`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <p className="text-[10px] text-[#4a5a84]">Active only with neighboring cities in the region.</p>
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Business deals with neighbors</div>
                      {neighbors.length === 0 ? (
                        <p className="text-[10px] text-[#4a5a84]">Found a city in a neighboring sector to sign trade contracts.</p>
                      ) : (
                        neighbors.map((nb) => (
                          <div key={`${nb.sector_x}:${nb.sector_y}`} className="mb-1.5 rounded border border-[#9fb0e0] bg-white/55 p-1.5 last:mb-0">
                            <div className="text-[10px] font-bold text-[#23305a]">
                              {nb.name ?? 'Neighbor'} <span className="font-normal text-[#5a6890]">({nb.sector_x},{nb.sector_y})</span>
                            </div>
                            {([['power', 'Power'], ['water', 'Water'], ['garbage', 'Garbage']] as const).map(([res, label]) => {
                              const dl = city.contracts.find((d) => d.neighborX === nb.sector_x && d.neighborY === nb.sector_y && d.resource === res);
                              return (
                                <div key={res} className="mt-0.5 flex items-center justify-between gap-1">
                                  <span className="text-[10px] text-[#2c3a60]">
                                    {label}{dl ? ` · ${Math.max(1, Math.ceil(dl.daysLeft / 4))} mo` : ''}
                                  </span>
                                  <div className="flex overflow-hidden rounded border border-[#7fb2d8]/30 text-[9px]">
                                    {([['sell', 'Sell'], ['buy', 'Buy']] as const).map(([m, lbl]) => {
                                      const active = dl?.mode === m;
                                      return (
                                        <button
                                          key={m}
                                          onClick={() => {
                                            const c = cityRef.current;
                                            if (!c) return;
                                            const ref = { id: nb.id, name: nb.name, sx: nb.sector_x, sy: nb.sector_y, plotW: nb.plot_w, plotH: nb.plot_h };
                                            if (active) {
                                              c.cancelDeal(nb.sector_x, nb.sector_y, res);
                                              showNotice(`Deal cancelled with ${nb.name ?? 'the neighbor'} (−${BALANCE.finance.cancelDealFee} § fee).`);
                                            } else if (!c.connectionFor(res, ref)) {
                                              showNotice(`Needs a ${DEAL_CONNECTION_LABEL[res]} connection with ${nb.name ?? 'the neighbor'} for ${DEAL_LABEL[res].toLowerCase()}.`);
                                              return;
                                            } else if (!c.signDeal(ref, res, m)) {
                                              showNotice('At most 6 business deals can be active: cancel one first.');
                                              return;
                                            }
                                            markDirty();
                                            setVersion((v) => v + 1);
                                          }}
                                          className={`px-1.5 py-0.5 transition ${active ? 'bg-[#f3c75b] font-semibold text-[#1c3046]' : 'bg-[#8ea5e8] text-white hover:bg-[#a7baf2]'}`}
                                        >
                                          {lbl}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))
                      )}
                      <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
                        Contracts last 2 years (24 months). Selling earns from your surplus (power and water) or takes a neighbor&apos;s trash for a fee;
                        buying adds capacity (power +200, water +160) or sends your trash away for a daily fee. Max 6 active deals.
                        Each resource needs its border connection: a power line, a water pipe or a road. Open 🤝 Neighbors for terms and Meet.
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Loans</div>
                      {city.loans.length === 0 ? (
                        <p className="mb-1 text-[10px] text-[#4a5a84]">No active loans.</p>
                      ) : (
                        city.loans.map((ln, i) => (
                          <div key={i} className="mb-1 flex items-center justify-between gap-1 rounded border border-[#9fb0e0] bg-white/55 px-1.5 py-1">
                            <span className="text-[10px] leading-tight text-[#23305a]">
                              <span className="font-bold tabular-nums">{Math.round(ln.principal).toLocaleString('en-US')} §</span>
                              <span className="block text-[#5a6890]">{ln.payment} §/mo · {ln.monthsLeft} mo</span>
                            </span>
                            <button
                              onClick={() => {
                                const c = cityRef.current;
                                if (!c) return;
                                if (c.repayLoan(i)) {
                                  playEffect('click');
                                  showNotice(`Loan repaid: ${Math.round(ln.principal).toLocaleString('en-US')} §`);
                                } else showNotice('Not enough funds to repay the loan.');
                                markDirty();
                                setVersion((v) => v + 1);
                              }}
                              className="rounded border border-[#5f78b8]/50 bg-[#8ea5e8] px-1.5 py-0.5 text-[10px] text-white transition hover:bg-[#a7baf2]"
                            >
                              Repay
                            </button>
                          </div>
                        ))
                      )}
                      <div className="mt-1 flex items-center gap-1">
                        <input
                          type="number"
                          min={BALANCE.finance.loans.min}
                          max={BALANCE.finance.loans.max}
                          step={1000}
                          value={loanAmount}
                          onChange={(e) => setLoanAmount(Number(e.target.value))}
                          className="w-full rounded border border-[#7fb2d8]/50 bg-white/70 px-1.5 py-0.5 text-[10px] text-[#18264f] outline-none"
                        />
                        <button
                          onClick={() => {
                            const c = cityRef.current;
                            if (!c) return;
                            const r = c.takeLoan(loanAmount);
                            if (r.ok) {
                              playEffect('click');
                              showNotice(`Loan taken: +${loanAmount.toLocaleString('en-US')} § at ${Math.round(BALANCE.finance.loans.rateAnnual * 100)}% a year.`);
                            } else showNotice(r.message ?? 'The loan was refused.');
                            markDirty();
                            setVersion((v) => v + 1);
                          }}
                          className="shrink-0 rounded border border-[#5f78b8]/50 bg-[#8ea5e8] px-1.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-[#a7baf2]"
                        >
                          Take loan
                        </button>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
                        {BALANCE.finance.loans.min.toLocaleString('en-US')}–{BALANCE.finance.loans.max.toLocaleString('en-US')} §, {Math.round(BALANCE.finance.loans.rateAnnual * 100)}% a year,
                        {BALANCE.finance.loans.months} months, payment up to {Math.round(BALANCE.finance.loans.maxShareOfIncome * 100)}% of income, max {BALANCE.finance.loans.maxLoans} loans.
                        The monthly payment is charged every 4 days.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Services</div>
                      {([3, 4, 5, 6, 7, 8] as const).map((i) => knobRow(i, KNOB_NAMES[i][0], { optimum: SERVICE_OPTIMUM[i] }))}
                      <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">The blue marker shows the optimum level of each department budget (50%). Every budget multiplies cost and effectiveness: 40% at 0%, full at 50% and up to 160% at 100% (coverage stops at 100%). Police and Fire also set their station radius and strength; below 20% the service goes on strike.</p>
                      {(city.serviceStrike('police') || city.serviceStrike('fire')) && (
                        <p className="mt-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-1 text-[10px] font-bold text-rose-700">
                          Strike: {city.serviceStrike('police') && city.serviceStrike('fire') ? 'police and firefighters are off duty' : city.serviceStrike('police') ? 'police officers are off duty' : 'firefighters are off duty'}. Raise the budget above 20%.
                        </p>
                      )}
                    </div>
                    <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                      <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Ordinances</div>
                      {Array.from({ length: KNOB_NAMES.length - 13 }, (_, j) => 13 + j).map((i) => {
                        const o = BALANCE.finance.ordinances[i];
                        const pct = Math.round(city.knobs[i] ?? 0);
                        // costo e incasso dell'anno di gioco (48 giorni, non 365)
                        const annual = ordinanceYearly(o?.cost ?? 0, pct);
                        const yearly = ordinanceYearly(o?.income ?? 0, pct);
                        return knobRow(i, KNOB_NAMES[i][0], {
                          suffix: annual > 0 ? `−${annual.toLocaleString('en-US')} §/yr${yearly > 0 ? ` +${yearly.toLocaleString('en-US')} §/yr` : ''}` : '',
                        });
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border-2 border-[#4a64a8] border-t-[6px] bg-gradient-to-b from-[#f3f6ff]/97 to-[#cfd9f8]/97 p-3 text-xs text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.5)]" data-tut="data">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-[#5b3f1c]">City data</span>
                <select
                  value={overlay}
                  onChange={(e) => pickOverlay(e.target.value as OverlayKind)}
                  className="rounded border border-[#5f78b8]/45 bg-white/60 px-1.5 py-0.5 text-[11px] text-[#18264f] outline-none"
                >
                  <option value="none">Normal map</option>
                  <option value="pol">Pollution</option>
                  <option value="lv">Land value</option>
                  <option value="tr">Traffic</option>
                  <option value="rci">RCI demand (all areas)</option>
                  <option value="rciR">Residential demand (R)</option>
                  <option value="rciC">Commercial demand (C)</option>
                  <option value="rciI">Industrial demand (I)</option>
                  <option value="aura">Neighborhood aura</option>
                  <option value="crime">Crime</option>
                  <option value="dens">Density</option>
                  <option value="power">Electric power</option>
                  <option value="flam">Flammability</option>
                  <option value="water">Water pollution</option>
                  <option value="zones">Zones</option>
                  <option value="net">Networks (water & power)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <button
                  onClick={() => setPopChartOpen(true)}
                  title="Population trend"
                  className="rounded-lg border border-[#9fb0e0] bg-white/60 px-1 py-1.5 transition hover:border-sky-500/60 hover:bg-white/90"
                >
                  <div className="text-[10px] text-[#5a6890]">Population 📈</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.population).toLocaleString('en-US')}</div>
                </button>
                <div className="rounded-lg bg-white/60 px-1 py-1.5 border border-[#9fb0e0]">
                  <div className="text-[10px] text-[#5a6890]">Jobs</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.jobs).toLocaleString('en-US')}</div>
                </div>
                <div className="rounded-lg bg-white/60 px-1 py-1.5 border border-[#9fb0e0]">
                  <div className="text-[10px] text-[#5a6890]">Employed</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.employed).toLocaleString('en-US')}</div>
                </div>
              </div>

              <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/60 px-2 py-2">
                <div className="mb-1 text-center text-[9px] font-bold uppercase tracking-wide text-[#3a4a78]">RCI demand — what the city wants</div>
                <div className="flex items-end justify-around">
                  <RciBar label="R" value={city.rci[0]} color="bg-emerald-400" />
                  <RciBar label="C" value={city.rci[1]} color="bg-sky-400" />
                  <RciBar label="I" value={city.rci[2]} color="bg-amber-400" />
                </div>
                <p className="mt-1 text-center text-[9px] leading-snug text-[#4a5a84]">
                  Positive = citizens want more of that land; negative = there is too much. Click the RCI bars in the bottom bar to cycle the demand maps.
                </p>
              </div>

              <dl className="mt-2 space-y-1 text-[11px]">
                <div className="flex justify-between"><dt className="text-[#5a6890]">Approval</dt><dd className="tabular-nums text-[#1a274a]">{s.approval}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Power</dt><dd className="tabular-nums text-[#1a274a]">{s.power.supplied}/{s.power.demand} · {s.powered}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Water</dt><dd className="tabular-nums text-[#1a274a]">{s.water.supplied}/{s.water.demand} · {s.watered}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Traffic</dt><dd className="tabular-nums text-[#1a274a]">{s.traffic}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Pollution</dt><dd className="tabular-nums text-[#1a274a]">{s.pollution}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Land value</dt><dd className="tabular-nums text-[#1a274a]">{s.landValue}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Aura</dt><dd className="tabular-nums text-[#1a274a]">{s.aura}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Clean industry</dt><dd className="tabular-nums text-[#1a274a]">{s.clean}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Crime</dt><dd className="tabular-nums text-[#1a274a]">{s.crime}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Fires</dt><dd className={`tabular-nums ${s.fires > 0 ? 'font-bold text-rose-700' : 'text-[#1a274a]'}`}>{s.fires}</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Criminals in jail</dt><dd className="tabular-nums text-[#1a274a]">{s.criminals}</dd></div>
                {(city.serviceStrike('police') || city.serviceStrike('fire')) && (
                  <div className="mt-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-1 text-[10px] font-bold text-rose-700">
                    🚨 {city.serviceStrike('police') && city.serviceStrike('fire') ? 'Police and firefighters are on strike' : city.serviceStrike('police') ? 'Police on strike' : 'Firefighters on strike'}: budget below 20%
                  </div>
                )}
                <div className="flex justify-between"><dt className="text-[#5a6890]">Education</dt><dd className="tabular-nums text-[#1a274a]">{s.education}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Life expectancy</dt><dd className="tabular-nums text-[#1a274a]">{s.lifeExpectancy} yrs</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">EQ young · adult · old</dt><dd className="tabular-nums text-[#1a274a]">{s.eqYoung}/{s.eqAdult}/{s.eqOld}</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Workforce</dt><dd className="tabular-nums text-[#1a274a]">{s.workforcePct}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Desirability</dt><dd className="tabular-nums text-[#1a274a]">{s.desirability}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Garbage</dt><dd className={`tabular-nums ${s.garbage > 60 ? 'font-bold text-rose-700' : 'text-[#1a274a]'}`}>{s.garbage}%</dd></div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded bg-[#c9d3ee]"><div className="h-full bg-[#c77a4a]" style={{ width: `${Math.max(0, Math.min(100, s.garbage))}%` }} /></div>
                <div className="mt-1 flex justify-between"><dt className="text-[#5a6890]">Landfill</dt><dd className="tabular-nums text-[#1a274a]">{s.garbageStored}%</dd></div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded bg-[#c9d3ee]"><div className="h-full bg-[#7a6a58]" style={{ width: `${Math.max(0, Math.min(100, s.garbageStored))}%` }} /></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Water pollution</dt><dd className={`tabular-nums ${s.waterPollution > 55 ? 'font-bold text-rose-700' : 'text-[#1a274a]'}`}>{s.waterPollution}%</dd></div>
                {s.blackout && (
                  <div className="mt-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-1 text-[10px] font-bold text-rose-700">⚡ Blackout: power demand above capacity</div>
                )}
                <div className="flex justify-between"><dt className="text-[#5a6890]">Season</dt><dd className="text-[#1a274a]">{s.season}</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Buildings & zones</dt><dd className="tabular-nums text-[#1a274a]">{s.buildings}</dd></div>
              </dl>
              <button
                onClick={() => setStructuresOpen(true)}
                className="mt-2 w-full rounded-lg border border-[#5f78b8]/50 bg-white/60 px-2 py-1.5 text-[11px] font-semibold text-[#1b2852] transition hover:bg-white/90"
              >
                🏢 Structures & costs
              </button>
              <button
                onClick={() => setRewardsOpen(true)}
                className="mt-1 w-full rounded-lg border border-[#5f78b8]/50 bg-white/60 px-2 py-1.5 text-[11px] font-semibold text-[#1b2852] transition hover:bg-white/90"
              >
                🏆 Rewards &amp; opportunities
              </button>
            </div>
          )}
        </div>
        )}

        {/* Anteprima dell'edificio: misura e validità del piazzamento */}
        {hoverPlan && !hideUi && (
          <div className={`pointer-events-none absolute bottom-28 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1 text-[11px] font-semibold shadow-lg backdrop-blur ${hoverPlan.ok ? 'border-emerald-300/50 bg-emerald-950/80 text-emerald-50' : 'border-rose-300/60 bg-rose-950/85 text-rose-50'}`}>
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">{hoverPlan.size}×{hoverPlan.size}</span>
            <span>{hoverPlan.label}</span>
            <span className="opacity-80">{hoverPlan.ok ? `${tool in SPECIAL_TOOLS ? 'Drag' : 'Click to place'} — § ${hoverPlan.cost.toLocaleString('en-US')}` : hoverPlan.message}</span>
          </div>
        )}
        {/* Coordinate del cursore */}
        {hover && !hideUi && (
          <div className="pointer-events-none absolute bottom-20 left-1/2 z-20 -translate-x-1/2 rounded bg-slate-950/80 px-2 py-1 text-[11px] font-semibold tabular-nums text-[#e6edff]">
            tile ({hover.row}, {hover.col})
          </div>
        )}

        {/* News ticker (cap. 37-40): arancione informazione, verde advisor, giallo stato, rosso emergenza */}
        {!hideUi && (
        <div className="pointer-events-none absolute bottom-12 left-2 right-[23.75rem] z-20 flex justify-center px-2">
          <button
            onClick={() => {
              playEffect('click');
              if (ticker.row !== undefined && ticker.col !== undefined) {
                setCam((cv) => clampCamera({ ...cv, cx: ticker.col ?? cv.cx, cy: ticker.row ?? cv.cy }));
              }
              if (ticker.dialog && city.dialogs.includes(ticker.dialog)) setTickerDialog(ticker.dialog);
              else setNewsOpen(true);
            }}
            title="News ticker: orange information, green advisor, yellow status, red emergency"
            className={`pointer-events-auto max-w-full overflow-hidden rounded border px-3 py-1.5 text-[11px] shadow-[0_3px_10px_rgba(0,0,0,0.5)] backdrop-blur transition ${
              ticker.kind === 'emergency' ? 'border-rose-300/60 bg-gradient-to-b from-[#8a1f1f] to-[#651414] text-[#ffe0e0] underline decoration-rose-300'
                : ticker.kind === 'advisor' ? 'border-emerald-300/50 bg-gradient-to-b from-[#1f6a3c] to-[#154d2b] text-[#dcffe8] underline decoration-emerald-300'
                  : ticker.kind === 'status' ? 'border-amber-300/50 bg-gradient-to-b from-[#8a6a10] to-[#6a5008] text-[#fff3b8]'
                    : 'border-orange-300/50 bg-gradient-to-b from-[#a85f1e] to-[#7c4212] text-[#ffe9cc]'
            }`}
          >
            <span className="ticker-track">
              {[0, 1].map((k) => (
                <span key={k} className="px-6">
                  {ticker.kind === 'emergency' ? '🚨 ' : ticker.kind === 'advisor' ? '🟢 ' : ticker.kind === 'status' ? '⏸ ' : '📰 '}
                  {ticker.text}{ticker.dialog ? ' (click to open)' : ticker.row !== undefined ? ' (click to view)' : ''}
                </span>
              ))}
            </span>
          </button>
        </div>
        )}

        {/* Avviso temporaneo */}
        {notice && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-50 -translate-x-1/2 rounded-lg border border-amber-300/30 bg-slate-900/95 px-4 py-2 text-sm text-amber-100 shadow-2xl">
            {notice}
          </div>
        )}

        {/* Comandi stile SimCity 3000 */}
        {helpOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setHelpOpen(false)}>
            <div className="flex max-h-[86%] w-[min(92%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
                <span className="text-sm font-semibold text-white">Help · controls, glossary and FAQ</span>
                <button onClick={() => setHelpOpen(false)} aria-label="Close help" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col p-3">
                <HelpPanel onStartTutorial={() => { writeTutorial(restartTutorial()); setHelpOpen(false); setTutorialOpen(true); }} />
              </div>
            </div>
          </div>
        )}

        {/* Notizia cliccabile (stile news ticker SC3000) */}
        {newsOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setNewsOpen(false)}>
            <div className="w-[min(92%,28rem)] rounded-lg border-2 border-[#8a6a3a] bg-[#f7eed8] p-5 text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8a6a3a]">Metropolis News · {news.advisor}</div>
              <h3 className="mt-1 text-lg font-bold leading-snug text-[#4a3214]">{news.headline}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4a3a26]">{news.body}</p>
              <div className="mt-4 flex justify-end">
                <button onClick={() => setNewsOpen(false)} className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-4 py-1.5 text-xs font-semibold text-[#2a1e10]">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {popChartOpen && <PopulationChart history={s.history ?? []} onClose={() => setPopChartOpen(false)} />}

        {/* Pannello delle strutture: quantità, costi e benefici */}
        {structuresOpen && (() => {
          const counts = new Map<string, number>();
          let built = 0, totalUpkeep = 0, totalJobs = 0, powPlus = 0, powMinus = 0, watPlus = 0, watMinus = 0, totalPoll = 0;
          let customBuilt = 0, landmarksBuilt = 0;
          for (const b of city.buildings.values()) {
            built++;
            counts.set(b.key, (counts.get(b.key) ?? 0) + 1);
            totalUpkeep += b.bt.upkeep;
            totalJobs += b.bt.jobs ?? 0;
            if (b.bt.power > 0) powPlus += b.bt.power; else powMinus += -b.bt.power;
            if (b.bt.water > 0) watPlus += b.bt.water; else watMinus += -b.bt.water;
            totalPoll += b.bt.pollution;
            if (b.customId !== undefined) customBuilt++;
            if (b.bt.landmark) landmarksBuilt++;
          }
          const zoneCount = (z: ZoneType) => city.zoneTiles.reduce((a, i) => a + (city.zoneOf(i) === z ? 1 : 0), 0);
          const zr = zoneCount('r'), zc = zoneCount('c'), zi = zoneCount('i');
          const cats: [string, BuildingType['category']][] = [
            ['Power', 'power'], ['Water', 'water'], ['Waste & utilities', 'utility'],
            ['Transport', 'transport'], ['Civic services', 'civic'], ['Landmarks & gifts', 'gift'],
          ];
          return (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setStructuresOpen(false)}>
              <div className="flex max-h-[90%] w-[min(96%,52rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                  <span className="text-sm font-bold text-white">🏢 Structures — quantity, cost and benefit</span>
                  <button onClick={() => setStructuresOpen(false)} aria-label="Close structures" className="text-[#cfe4f6] hover:text-white">✕</button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#9fb0e0] bg-white/65 px-2 py-1.5">
                      <div className="text-[10px] text-[#5a6890]">Structures built</div>
                      <div className="font-bold tabular-nums text-[#101c3d]">{built}</div>
                    </div>
                    <div className="rounded-lg border border-[#9fb0e0] bg-white/65 px-2 py-1.5">
                      <div className="text-[10px] text-[#5a6890]">Landmarks</div>
                      <div className="font-bold tabular-nums text-[#101c3d]">{landmarksBuilt} / 10</div>
                    </div>
                    <div className="rounded-lg border border-[#9fb0e0] bg-white/65 px-2 py-1.5">
                      <div className="text-[10px] text-[#5a6890]">Architect buildings</div>
                      <div className="font-bold tabular-nums text-[#101c3d]">{customBuilt}</div>
                    </div>
                    <div className="rounded-lg border border-[#9fb0e0] bg-white/65 px-2 py-1.5">
                      <div className="text-[10px] text-[#5a6890]">Zones R / C / I</div>
                      <div className="font-bold tabular-nums text-[#101c3d]">{zr} / {zc} / {zi}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-[#9fb0e0] bg-white/55 px-2 py-1.5 text-[11px] text-[#2c3a60]">
                    <span>Catalog upkeep: <b className="tabular-nums">{totalUpkeep} §/month</b></span>
                    <span>Jobs: <b className="tabular-nums">+{totalJobs}</b></span>
                    <span>Power: <b className="tabular-nums">+{powPlus} / −{powMinus}</b></span>
                    <span>Water: <b className="tabular-nums">+{watPlus} / −{watMinus}</b></span>
                    <span>Pollution load: <b className="tabular-nums">{Math.round(totalPoll * 10) / 10}</b></span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
                    Catalog values (before taxes, ordinances and network costs). Each structure occupies its footprint n×n and
                    needs empty, buildable tiles: hover the map to see the footprint and whether it can be placed before clicking.
                  </p>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[42rem] border-collapse text-[10px]">
                      <thead>
                        <tr className="text-left text-[9px] uppercase tracking-wide text-[#3a4a78]">
                          <th className="px-1 py-1">Structure</th>
                          <th className="px-1 py-1 text-right">Size</th>
                          <th className="px-1 py-1 text-right">Built</th>
                          <th className="px-1 py-1 text-right">Cost §</th>
                          <th className="px-1 py-1 text-right">Upkeep §</th>
                          <th className="px-1 py-1 text-right">Power</th>
                          <th className="px-1 py-1 text-right">Water</th>
                          <th className="px-1 py-1 text-right">Jobs</th>
                          <th className="px-1 py-1 text-right">Poll.</th>
                          <th className="px-1 py-1 text-right">Radius</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cats.map(([label, cat]) => {
                          const list = BUILDING_KEYS.filter((k) => BUILDINGS[k].category === cat);
                          if (!list.length) return null;
                          return (
                            <Fragment key={cat}>
                              <tr>
                                <td colSpan={10} className="bg-[#2b5f8f]/12 px-1 pt-2 pb-0.5 text-[9px] font-bold uppercase tracking-wide text-[#1b4a72]">{label} · {list.length}</td>
                              </tr>
                              {list.map((k) => {
                                const bt = BUILDINGS[k];
                                const n = counts.get(k) ?? 0;
                                return (
                                  <tr key={k} className={`border-b border-[#9fb0e0]/40 ${n > 0 ? 'bg-white/45' : ''}`}>
                                    <td className="px-1 py-1">
                                      <div className="font-semibold text-[#142040]">{bt.label}{n > 0 ? ` ×${n}` : ''}</div>
                                      <div className="text-[9px] leading-tight text-[#4a5a84]">{bt.desc}</div>
                                    </td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.size}×{bt.size}</td>
                                    <td className="px-1 py-1 text-right font-bold tabular-nums">{n}</td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.cost.toLocaleString('en-US')}</td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.upkeep}</td>
                                    <td className={`px-1 py-1 text-right tabular-nums ${bt.power > 0 ? 'text-emerald-700' : bt.power < 0 ? 'text-rose-700' : 'text-[#5a6890]'}`}>{bt.power > 0 ? `+${bt.power}` : bt.power}</td>
                                    <td className={`px-1 py-1 text-right tabular-nums ${bt.water > 0 ? 'text-emerald-700' : bt.water < 0 ? 'text-rose-700' : 'text-[#5a6890]'}`}>{bt.water > 0 ? `+${bt.water}` : bt.water}</td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.jobs ? `+${bt.jobs}` : '—'}</td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.pollution ? `${Math.round(bt.pollution * 100)}%` : '—'}</td>
                                    <td className="px-1 py-1 text-right tabular-nums">{bt.radius ? `${bt.radius}` : '—'}</td>
                                  </tr>
                                );
                              })}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Neighbors (WP-09): collegamenti per risorsa, termini degli accordi, contratti e Meet */}
        {neighborsOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setNeighborsOpen(false)}>
            <div className="flex max-h-[88%] w-[min(94%,36rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">🤝 Neighbors</span>
                <button onClick={() => setNeighborsOpen(false)} aria-label="Close neighbors" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[11px]">
                {neighbors.length === 0 ? (
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    No neighboring cities in the region yet. Found a city in a sector beside this one, connect a power line, a water pipe or a road at the border, then sign deals here.
                  </p>
                ) : neighbors.map((nb) => {
                  const ref = { id: nb.id, name: nb.name, sx: nb.sector_x, sy: nb.sector_y, plotW: nb.plot_w, plotH: nb.plot_h };
                  const conn = {
                    power: city.connectionFor('power', ref),
                    water: city.connectionFor('water', ref),
                    garbage: city.connectionFor('garbage', ref),
                  };
                  const deals = city.contracts.filter((d) => d.neighborX === nb.sector_x && d.neighborY === nb.sector_y);
                  return (
                    <div key={`${nb.sector_x}:${nb.sector_y}`} className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#142040]">{nb.name ?? 'Neighbor'}</div>
                          <div className="text-[10px] text-[#5a6890]">
                            Sector ({nb.sector_x},{nb.sector_y}) · {nb.plot_w ?? 1}×{nb.plot_h ?? 1} · population {Math.round(nb.lastFlow?.pop ?? 0).toLocaleString('en-US')} · jobs {Math.round(nb.lastFlow?.jobs ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setNeighborsOpen(false);
                            setMeetOpen({ name: nb.name, sx: nb.sector_x, sy: nb.sector_y, flow: nb.lastFlow });
                            setMeetTab('news');
                          }}
                          className="shrink-0 rounded border border-[#7f95d4] bg-gradient-to-b from-[#dfe8ff] to-[#a9bbf2] px-2 py-1 text-[10px] font-bold text-[#1b2852] transition hover:from-[#eef3ff]"
                        >
                          Meet with neighbor
                        </button>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 text-[9px] font-semibold">
                        {(['power', 'water', 'garbage'] as const).map((r) => (
                          <span key={r} className={`rounded border px-1.5 py-0.5 ${conn[r] ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : 'border-[#c0c8d8] bg-white/60 text-[#6a7488]'}`}>
                            {conn[r] ? '✓' : '—'} {DEAL_LABEL[r]}
                          </span>
                        ))}
                      </div>
                      {(['power', 'water', 'garbage'] as const).map((res) => {
                        const dl = deals.find((d) => d.resource === res);
                        const terms = city.dealTerms(res, nb.lastFlow);
                        return (
                          <div key={res} className="mt-1 flex flex-wrap items-center justify-between gap-1 rounded border border-[#9fb0e0] bg-white/55 px-1.5 py-1">
                            <span className="min-w-0 text-[10px] text-[#23305a]">
                              <span className="font-bold">{DEAL_LABEL[res]}</span>{' '}
                              {terms.mode === 'none'
                                ? 'no surplus or shortage'
                                : `${terms.mode === 'sell' ? 'sell' : 'buy'} ${terms.amount} · ${terms.price >= 0 ? '+' : '−'}${Math.abs(terms.price)} §/day`}
                              {dl ? ` · ${dl.mode} · ${Math.max(1, Math.ceil(dl.daysLeft / 4))} mo` : ''}
                            </span>
                            {dl ? (
                              <button
                                onClick={() => {
                                  const c = cityRef.current;
                                  if (!c) return;
                                  if (!c.cancelDeal(nb.sector_x, nb.sector_y, res)) return;
                                  markDirty();
                                  bump();
                                  showNotice(`Deal terminated with ${nb.name ?? 'the neighbor'} (−${BALANCE.finance.cancelDealFee} § fee).`);
                                }}
                                className="shrink-0 rounded border border-[#c08a8a] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#6a2a2a] transition hover:bg-white"
                              >
                                Terminate (−{BALANCE.finance.cancelDealFee} §)
                              </button>
                            ) : (
                              <span className="flex gap-1">
                                {(['sell', 'buy'] as const).map((m) => (
                                  <button
                                    key={m}
                                    disabled={!conn[res]}
                                    onClick={() => {
                                      const c = cityRef.current;
                                      if (!c) return;
                                      if (!c.connectionFor(res, ref)) {
                                        showNotice(`Needs a ${DEAL_CONNECTION_LABEL[res]} connection with ${nb.name ?? 'the neighbor'}.`);
                                        return;
                                      }
                                      if (!c.signDeal(ref, res, m)) {
                                        showNotice('At most 6 business deals can be active: terminate one first.');
                                        return;
                                      }
                                      markDirty();
                                      bump();
                                      showNotice(`${DEAL_LABEL[res]} deal (${m}) signed with ${nb.name ?? 'the neighbor'}.`);
                                    }}
                                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize transition ${conn[res] ? 'border-[#7f95d4] bg-gradient-to-b from-[#dfe8ff] to-[#a9bbf2] text-[#1b2852] hover:from-[#eef3ff]' : 'cursor-not-allowed border-[#a0a8b8] bg-white/40 text-[#6a7488]'}`}
                                  >
                                    {m}
                                  </button>
                                ))}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
                <p className="text-[10px] leading-snug text-[#4a5a84]">
                  Deals need a border connection: a power line for power, a water pipe for water and a road, highway, rail or a seaport/airport for garbage.
                  Contracts last 2 years (24 months); terminating one costs {BALANCE.finance.cancelDealFee} §. Terms refresh every {BALANCE.finance.neighborTerms.refreshDays} days.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Meet with neighbor (WP-09): News Topics, Briefings e Ordinances per ogni advisor */}
        {meetOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setMeetOpen(null)}>
            <div className="flex max-h-[88%] w-[min(94%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
                <span className="text-sm font-semibold text-white">🤝 Meet with {meetOpen.name ?? 'neighbor'}</span>
                <button onClick={() => setMeetOpen(null)} aria-label="Close meet" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="px-3 pt-2">
                <div className="flex flex-wrap gap-1">
                  {ADVISORS.map((a) => (
                    <button
                      key={a.role}
                      onClick={() => setMeetRole(a.role)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${meetRole === a.role ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]' : 'border-[#8a6a3a]/50 bg-[#fbf4e2] text-[#4a3a26] hover:bg-white'}`}
                    >
                      {a.role}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 flex overflow-hidden rounded border border-[#8a6a3a]/50 text-[10px] font-semibold">
                  {([['news', 'News Topics'], ['brief', 'Briefings'], ['ordinances', 'Ordinances']] as const).map(([t, lbl]) => (
                    <button
                      key={t}
                      onClick={() => setMeetTab(t)}
                      className={`flex-1 py-1 transition ${meetTab === t ? 'bg-[#e3b64f] text-[#2a1e10]' : 'bg-[#fbf4e2] text-[#4a3a26] hover:bg-white'}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
                {meetTab === 'news' && (
                  <ul className="space-y-1">
                    {advisorTopics(meetRole, s, city).map((t) => (
                      <li key={t} className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1 text-[11px] text-[#3a2c1c]">{t}</li>
                    ))}
                  </ul>
                )}
                {meetTab === 'brief' && (
                  <div className="space-y-1.5">
                    {advisorBriefing(meetRole, s, city).map((t) => (
                      <p key={t} className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1 text-[11px] leading-snug text-[#4a3a26]">{t}</p>
                    ))}
                    <p className="text-[10px] leading-snug text-[#6a5a3a]">
                      Neighbor {meetOpen.name ?? 'city'}: sector ({meetOpen.sx},{meetOpen.sy}) · population {Math.round(meetOpen.flow?.pop ?? 0).toLocaleString('en-US')}.
                    </p>
                  </div>
                )}
                {meetTab === 'ordinances' && (
                  <div className="space-y-1">
                    {(ORDINANCE_ROLES[meetRole] ?? []).map((i) => (
                      <div key={i} className="flex items-center justify-between gap-2 rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1">
                        <span className="min-w-0 truncate text-[11px] font-semibold text-[#4a3410]">{KNOB_NAMES[i][0]}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <button onClick={() => changeKnob(i, -10)} aria-label={`Lower ${KNOB_NAMES[i][0]}`} className="rounded border border-[#8a6a3a]/50 bg-white/70 px-1.5 text-[11px] font-bold text-[#4a3a26]">−</button>
                          <span className="w-9 text-center text-[11px] tabular-nums">{Math.round(city.knobs[i] ?? 0)}%</span>
                          <button onClick={() => changeKnob(i, 10)} aria-label={`Raise ${KNOB_NAMES[i][0]}`} className="rounded border border-[#8a6a3a]/50 bg-white/70 px-1.5 text-[11px] font-bold text-[#4a3a26]">+</button>
                        </span>
                      </div>
                    ))}
                    <p className="text-[10px] leading-snug text-[#6a5a3a]">Ordinances for {meetRole}: adjust them here or in the Budget panel.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Rewards & Opportunities (WP-09): premi e proposte, disponibili o in attesa */}
        {rewardsOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setRewardsOpen(false)}>
            <div className="flex max-h-[88%] w-[min(94%,34rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">🏆 Rewards &amp; opportunities</span>
                <button onClick={() => setRewardsOpen(false)} aria-label="Close rewards" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3 text-[11px]">
                {city.rewards().map((r) => (
                  <div key={r.id} className={`rounded border px-2 py-1.5 ${r.pending ? 'border-[#d8a52a] bg-[#fff4c8]' : r.available ? 'border-emerald-300 bg-emerald-50' : 'border-[#9fb0e0] bg-white/60'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#142040]">{r.title}</span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${r.pending ? 'bg-[#d8a52a] text-[#3a2808]' : r.available ? 'bg-emerald-600 text-white' : 'bg-[#a0a8b8] text-white'}`}>
                        {r.pending ? 'Waiting' : r.available ? 'Available' : 'Locked'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">{r.desc}</p>
                    {r.dialog && r.pending && (
                      <button
                        onClick={() => {
                          setTickerDialog(r.dialog ?? null);
                          setRewardsOpen(false);
                        }}
                        className="mt-1 rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2 py-0.5 text-[10px] font-bold text-[#3a2808]"
                      >
                        Open
                      </button>
                    )}
                  </div>
                ))}
                <p className="text-[10px] leading-snug text-[#4a5a84]">
                  Available = the city meets the conditions now; Waiting = a proposal is open for an answer in the dialog at the top of the map; Locked = not yet.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Pannello dei 7 advisor */}
        {advisorsOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setAdvisorsOpen(false)}>
            <div className="flex max-h-[86%] w-[min(92%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
                <span className="text-sm font-semibold text-white">The mayor&apos;s advisors</span>
                <button onClick={() => setAdvisorsOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
                {ADVISORS.map((a) => (
                  <div key={a.role} className="flex gap-3 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] p-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#8a6a3a] bg-gradient-to-b from-[#d8c49a] to-[#b39a6a] text-sm font-bold text-[#3a2c1c]">
                      {a.name.split(' ').map((w) => w[0]).join('')}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#5b3f1c]">{a.name} <span className="font-normal text-[#8a6a3a]">· {a.role}</span></div>
                      <p className="mt-0.5 text-xs leading-snug text-[#4a3a26]">{advisorText(a.role, s, city)}</p>
                      {advisorQaFor(a.role).map((qa) => (
                        <details key={qa.question} className="mt-1 rounded border border-[#c8b58a]/70 bg-white/40 px-2 py-1">
                          <summary className="cursor-pointer text-[11px] font-semibold text-[#5b3f1c]">{qa.question}</summary>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#4a3a26]">{qa.answer}</p>
                        </details>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Building Architect Plus (cap. 34): progetta e piazza edifici personalizzati */}
        {/* Opzioni della città (pp. 28-30, 68-71): difficoltà, anno, disastri, auto budget, grafica */}
        {optionsOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setOptionsOpen(false)}>
            <div className="flex max-h-[88%] w-[min(94%,32rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">⚙️ City options</span>
                <button onClick={() => setOptionsOpen(false)} aria-label="Close city options" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-[11px]">
                <div className="rounded-lg border border-[#9fb0e0] bg-white/65 px-2.5 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-[#3a4a78]">City</div>
                  <div className="text-sm font-bold text-[#142040]">{meta?.name ?? 'City'}</div>
                  <div className="text-[10px] text-[#4a5a84]">
                    Sector ({meta?.sx},{meta?.sy}) · lot {meta?.pw ?? 1}×{meta?.ph ?? 1} sectors{city.scenario?.status === 'active' ? ' · scenario in progress' : ''}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Mayor name (1–{MAYOR_MAX} characters)</span>
                  <input value={optMayor} onChange={(e) => setOptMayor(e.target.value)} maxLength={MAYOR_MAX} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
                </label>
                <div>
                  <div className="mb-1 text-[10px] text-[#3a4a78]">Difficulty</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DIFFICULTY_ORDER.map((d, i) => {
                      const info = DIFFICULTY_INFO[d];
                      return (
                        <button key={d} onClick={() => setOptDiff(i)} className={`rounded-lg border px-2 py-1.5 text-left transition ${optDiff === i ? 'border-sky-500 bg-sky-100' : 'border-[#9fb0e0] bg-white/60 hover:bg-white/90'}`}>
                          <div className="text-[11px] font-bold text-[#142040]">{info.label}</div>
                          <div className="text-[9px] leading-tight text-[#4a5a84]">§ {info.funds.toLocaleString('en-US')} at the start</div>
                          <div className="text-[9px] leading-tight text-[#4a5a84]">Demand ×{info.demandMul.toFixed(2)} · events ×{info.eventRate.toFixed(1)}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Start year ({YEAR_MIN}–{YEAR_MAX})</span>
                  <span className="flex items-center gap-2">
                    <input type="number" min={YEAR_MIN} max={YEAR_MAX} value={optYear} onChange={(e) => setOptYear(e.target.value)} disabled={city.generated > 0} className="w-24 rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500 disabled:opacity-50" />
                    <span className="text-[10px] text-[#4a5a84]">{city.generated > 0 ? 'The city has started: the start year is fixed.' : 'Sets the year of the city when it starts.'}</span>
                  </span>
                </label>
                <p className="rounded-lg border border-[#9fb0e0] bg-white/50 px-2 py-1 text-[10px] leading-snug text-[#3a4a78]">
                  Inventions available: {optInventions.length} of {Object.keys(INVENTIONS).length}
                  {optNext ? ` · next: ${optNext.key.replace(/_/g, ' ')} in ${optNext.year}` : ' · every invention is available'}
                  {optUpcoming.length > 0 ? ` · later: ${optUpcoming.map((k) => `${k.replace(/_/g, ' ')} ${INVENTIONS[k]}`).join(', ')}` : ''}
                </p>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/50 px-2 py-1.5">
                  <input type="checkbox" checked={optDisasters} onChange={(e) => setOptDisasters(e.target.checked)} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Random disasters</span>
                    <span className="block text-[10px] text-[#4a5a84]">Tornadoes, fires, earthquakes, riots, UFOs and meltdowns. Disasters started by scenarios still run.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/50 px-2 py-1.5">
                  <input type="checkbox" checked={optBudget} onChange={(e) => setOptBudget(e.target.checked)} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Auto budget</span>
                    <span className="block text-[10px] text-[#4a5a84]">The financial advisor keeps the budgets and opens the Budget at the end of a year only when the treasury is in the red.</span>
                  </span>
                </label>
                <div>
                  <div className="mb-1 text-[10px] text-[#3a4a78]">Graphics look</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LOOK_ORDER.map((l, i) => {
                      const info = LOOKS[l];
                      const sw = `rgb(${Math.max(0, Math.min(255, 120 + info.tint[0]))}, ${Math.max(0, Math.min(255, 176 + info.tint[1]))}, ${Math.max(0, Math.min(255, 116 + info.tint[2]))})`;
                      return (
                        <button key={l} onClick={() => setOptLook(i)} className={`rounded-lg border px-2 py-1.5 text-left transition ${optLook === i ? 'border-sky-500 bg-sky-100' : 'border-[#9fb0e0] bg-white/60 hover:bg-white/90'}`}>
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/20" style={{ backgroundColor: sw }} />
                            <span className="text-[11px] font-bold text-[#142040]">{info.label}</span>
                          </span>
                          <span className="mt-0.5 block text-[9px] leading-tight text-[#4a5a84]">{info.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[10px] leading-snug text-[#4a5a84]">
                  A new city at this difficulty starts with § {optFunds.toLocaleString('en-US')}. Difficulty changes demand, approval and random events from the next simulated day; look, disasters and auto budget apply right away. Save the city to keep the new options.
                </p>
                <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                  <div className="mb-1 flex items-center justify-between border-b border-[#9fb0e0] pb-0.5">
                    <span className="text-xs font-bold text-[#142040]">User-Made Buildings</span>
                    {city.activeCustom !== null && (
                      <button
                        onClick={() => {
                          city.activateAllCustom();
                          markDirty();
                          bump();
                        }}
                        className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
                      >
                        Use all
                      </button>
                    )}
                  </div>
                  {city.customBuildings.length === 0 ? (
                    <p className="text-[10px] leading-snug text-[#4a5a84]">
                      No user-made buildings yet: design them in 🏗️ Architect, then choose here which ones this city can use.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {city.customBuildings.map((cb) => {
                          const on = city.customActive(cb.id);
                          return (
                            <label key={cb.id} className="flex items-center gap-2 rounded border border-[#9fb0e0] bg-white/60 px-1.5 py-1 text-[10px] text-[#23305a]">
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={(e) => {
                                  const cur = city.customBuildings.filter((b) => city.customActive(b.id)).map((b) => b.id);
                                  const next = e.target.checked ? [...cur, cb.id] : cur.filter((id) => id !== cb.id);
                                  city.setActiveCustom(next);
                                  markDirty();
                                  bump();
                                }}
                                className="accent-sky-500"
                              />
                              <span className="inline-block h-4 w-4 rounded border border-white/50" style={{ background: `linear-gradient(135deg, ${cb.color} 55%, ${cb.accent} 55%)` }} />
                              <span className="min-w-0 flex-1 truncate font-semibold">{cb.name}</span>
                              <span className="text-[9px] text-[#5a6890]">{cb.size}×{cb.size}</span>
                            </label>
                          );
                        })}
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
                        Active designs can be placed and can replace existing buildings of the same tile size (Query → Replace); unticked designs stay saved but are not offered in this city.
                      </p>
                    </>
                  )}
                </div>
                {optError && (
                  <div className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-700">{optError}</div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-[#9fb0e0] px-3 py-2">
                <button onClick={() => setOptionsOpen(false)} className="rounded-lg border border-[#7f95d4] bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#17244c] transition hover:bg-white">Cancel</button>
                <button onClick={applyCityOptions} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500">Apply options</button>
              </div>
            </div>
          </div>
        )}

        {/* Preferenze del giocatore (pp. 35-36): performance, generali, suono */}
        {prefsOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setPrefsOpen(false)}>
            <div className="flex max-h-[88%] w-[min(94%,32rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">⚙️ Preferences</span>
                <button onClick={() => setPrefsOpen(false)} aria-label="Close preferences" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-[11px]">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Performance</div>
                <label className="block rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <span className="flex items-center justify-between text-[11px] font-semibold text-[#142040]">
                    <span>Traffic visible at zoom</span>
                    <span className="tabular-nums text-[#3a4a78]">{Math.round(prefs.trafficZoom * 100)}%</span>
                  </span>
                  <input type="range" min={ZOOM_MIN_PREF} max={ZOOM_MAX_PREF} step={0.05} value={prefs.trafficZoom} onChange={(e) => changePrefs({ ...prefs, trafficZoom: Number(e.target.value) })} className="mt-1 w-full accent-sky-600" />
                  <span className="mt-0.5 block text-[10px] text-[#4a5a84]">Cars are drawn at this zoom or closer (50%–220%).</span>
                </label>
                <label className="block rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <span className="flex items-center justify-between text-[11px] font-semibold text-[#142040]">
                    <span>Citizens visible at zoom</span>
                    <span className="tabular-nums text-[#3a4a78]">{Math.round(prefs.pedZoom * 100)}%</span>
                  </span>
                  <input type="range" min={ZOOM_MIN_PREF} max={ZOOM_MAX_PREF} step={0.05} value={prefs.pedZoom} onChange={(e) => changePrefs({ ...prefs, pedZoom: Number(e.target.value) })} className="mt-1 w-full accent-sky-600" />
                  <span className="mt-0.5 block text-[10px] text-[#4a5a84]">Pedestrians are drawn at this zoom or closer (50%–220%).</span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <input type="checkbox" checked={prefs.animations} onChange={(e) => changePrefs({ ...prefs, animations: e.target.checked })} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Other animations</span>
                    <span className="block text-[10px] text-[#4a5a84]">Cloud shadows, birds, smoke, construction dust and the blimp.</span>
                  </span>
                </label>
                <label className="block rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <span className="block text-[11px] font-semibold text-[#142040]">Graphics quality</span>
                  <select value={prefs.graphics} onChange={(e) => changePrefs({ ...prefs, graphics: e.target.value as Prefs['graphics'] })} className="mt-1 w-full rounded border border-[#9fb0e0] bg-white px-1.5 py-1 text-[11px] text-[#142040]">
                    <option value="auto">Auto (follow frame times)</option>
                    <option value="high">High (full detail)</option>
                    <option value="performance">Performance (essential)</option>
                  </select>
                  <span className="mt-0.5 block text-[10px] text-[#4a5a84]">Auto drops detail on slow frames and adds it back on fast ones. High adds extra street lamps; Performance draws ground and roads as vectors. The game result never changes.</span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <input type="checkbox" checked={prefs.dayNight} onChange={(e) => changePrefs({ ...prefs, dayNight: e.target.checked })} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Day/night cycle</span>
                    <span className="block text-[10px] text-[#4a5a84]">Optional and off by default: follows the real clock with a night veil and lit windows baked into the sprites.</span>
                  </span>
                </label>
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">General</div>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <input type="checkbox" checked={prefs.showTips} onChange={(e) => changePrefs({ ...prefs, showTips: e.target.checked })} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Show tips at startup</span>
                    <span className="block text-[10px] text-[#4a5a84]">A short controls tip when the city opens.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <input type="checkbox" checked={prefs.autoDisaster} onChange={(e) => changePrefs({ ...prefs, autoDisaster: e.target.checked })} className="mt-0.5 accent-sky-600" />
                  <span>
                    <span className="block font-semibold text-[#142040]">Go to the disaster</span>
                    <span className="block text-[10px] text-[#4a5a84]">The view moves to the emergency as soon as it starts.</span>
                  </span>
                </label>
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Sound</div>
                <div className="rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {(['music', 'ambient', 'effects'] as const).map((k) => (
                      <label key={k} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={prefs.sound[k]} onChange={(e) => changePrefs({ ...prefs, sound: { ...prefs.sound, [k]: e.target.checked } })} className="accent-sky-600" />
                        <span className="font-semibold text-[#142040]">{k === 'music' ? 'Music' : k === 'ambient' ? 'Ambience' : 'Effects'}</span>
                      </label>
                    ))}
                  </div>
                  <label className="mt-1.5 block">
                    <span className="flex items-center justify-between text-[10px] text-[#3a4a78]">
                      <span>Volume</span><span className="tabular-nums">{prefs.sound.volume}%</span>
                    </span>
                    <input type="range" min={0} max={100} step={5} value={prefs.sound.volume} onChange={(e) => changePrefs({ ...prefs, sound: { ...prefs.sound, volume: Number(e.target.value) } })} className="mt-1 w-full accent-sky-600" />
                  </label>
                  <span className="mt-0.5 block text-[10px] text-[#4a5a84]">Procedural audio: music, air and effects are generated in the browser, no audio files.</span>
                </div>
                {localOverrideAvailable() && (
                  <>
                    <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Local asset overrides (dev)</div>
                    <div className="rounded-lg border border-[#9fb0e0] bg-white/60 px-2.5 py-2">
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={prefs.assetOverrides} onChange={(e) => changePrefs({ ...prefs, assetOverrides: e.target.checked })} className="mt-0.5 accent-sky-600" />
                        <span>
                          <span className="block font-semibold text-[#142040]">Use local PNG overrides</span>
                          <span className="block text-[10px] text-[#4a5a84]">Only in development or on localhost: your own PNG files replace the procedural sprites for matching keys (zone.r.1.0.png, building.coal.2.png, farm.1.0.png, lot.r.2.2x2.0.png, or a manifest.json). Files stay in this browser; you are responsible for having the right to use them.</span>
                        </span>
                      </label>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <label className="cursor-pointer rounded border border-[#7f95d4] bg-white/70 px-2 py-1 text-[10px] font-semibold text-[#17244c] hover:bg-white">
                          Load folder…
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => { void pickOverrideFolder(e.target.files); e.target.value = ''; }}
                            {...{ webkitdirectory: '', directory: '' }}
                          />
                        </label>
                        <button onClick={clearLocalOverrides} className="rounded border border-[#7f95d4] bg-white/70 px-2 py-1 text-[10px] font-semibold text-[#17244c] hover:bg-white">Clear overrides</button>
                        <span className="text-[10px] text-[#4a5a84]">{overrideCount()} loaded</span>
                      </div>
                      {overrideNote && <div className="mt-1 text-[10px] font-semibold text-[#17244c]">{overrideNote}</div>}
                    </div>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#9fb0e0] px-3 py-2">
                <button onClick={() => changePrefs(resetPrefs())} className="rounded-lg border border-[#7f95d4] bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#17244c] transition hover:bg-white">Reset to defaults</button>
                <button onClick={() => setPrefsOpen(false)} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500">Done</button>
              </div>
              <div className="px-3 pb-2 text-[10px] text-[#4a5a84]">Preferences stay in this browser, not in the city save.</div>
            </div>
          </div>
        )}

        {architectOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setArchitectOpen(false)}>
            <div className="flex max-h-[90%] w-[min(96%,48rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">🏗️ Building Architect Plus</span>
                <button onClick={() => setArchitectOpen(false)} aria-label="Close architect" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <Architect
                  city={city}
                  onNotice={showNotice}
                  onPlace={(id) => { setArchitectOpen(false); setGiftPlace(false); setArchitectPlace(id); }}
                  onShare={copyShare}
                  onChange={() => { markDirty(); setVersion((v) => v + 1); }}
                />
                <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                  <div className="mb-1 text-xs font-bold text-[#142040]">Community share codes</div>
                  <p className="text-[10px] leading-snug text-[#4a5a84]">
                    Share a building design (M3K1-B2-… for block designs, M3K1-B-… for simple ones) or a scenario (M3K1-S-…) with other mayors: copy a code and send it, then paste it here to import it.
                  </p>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      value={shareCode}
                      onChange={(e) => setShareCode(e.target.value)}
                      placeholder="M3K1-B2-…, M3K1-B-… or M3K1-S-…"
                      className="min-w-0 flex-1 rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[11px] text-[#17244c] outline-none focus:border-sky-500"
                    />
                    <button
                      onClick={importShare}
                      className="shrink-0 rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2.5 py-1 text-[10px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]"
                    >
                      Import code
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}


        {/* Scenari (cap. 32): obiettivi a tempo con medaglia e premio */}
        {scenarioOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setScenarioOpen(false)}>
            <div className="flex max-h-[86%] w-[min(94%,30rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">🎯 Scenarios</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setScenarioOpen(false); setCreatorOpen(true); }}
                    className="rounded border border-[#f3c75b]/60 bg-[#f3c75b]/25 px-2 py-0.5 text-[10px] font-bold text-[#ffe9b0] transition hover:bg-[#f3c75b]/40"
                  >
                    ✎ Scenario Creator
                  </button>
                  <button onClick={() => setScenarioOpen(false)} aria-label="Close scenarios" className="text-[#cfe4f6] hover:text-white">✕</button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {(() => {
                  const info = city.scenarioInfo();
                  if (city.scenario && info) {
                    const sc = city.scenario;
                    const won = sc.status === 'won';
                    const lost = sc.status === 'lost';
                    const monthsLeft = Math.ceil(info.daysLeft / DAYS_PER_MONTH);
                    return (
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-bold text-[#142040]">{info.def.name}</h3>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase text-white ${won ? 'bg-emerald-600' : lost ? 'bg-rose-600' : 'bg-[#2b5f8f]'}`}>
                            {won ? 'Won' : lost ? 'Failed' : 'Active'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-snug text-[#3a4a78]">{info.def.brief}</p>
                        {info.def.presenter && (
                          <p className="mt-0.5 text-[10px] text-[#4a5a84]">Presenter: {info.def.presenter} · {info.def.script ? 'script scenario' : 'simple goal'}</p>
                        )}
                        <div className="mt-3 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#23305a]">
                            <span>{info.current.toLocaleString('en-US')} / {info.target.toLocaleString('en-US')}</span>
                            <span>{Math.round(info.ratio * 100)}%</span>
                          </div>
                          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#9fb0e0]/40">
                            <div
                              className={`h-full rounded-full ${won ? 'bg-emerald-500' : lost ? 'bg-rose-500' : 'bg-gradient-to-r from-sky-400 to-sky-600'}`}
                              style={{ width: `${Math.round(info.ratio * 100)}%` }}
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#4a5a84]">
                            <span>{won ? 'Objective reached' : lost ? 'Deadline passed' : `Deadline in ${Math.max(0, monthsLeft)} months`}</span>
                            <span>Reward § {info.def.reward.toLocaleString('en-US')} · {info.def.medal}</span>
                          </div>
                        </div>
                        {info.goals && info.goals.length > 0 && (
                          <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Goals</div>
                            <ul className="mt-1 space-y-1">
                              {info.goals.map((g) => (
                                <li key={g.id} className="flex items-start gap-1.5 text-[11px] leading-snug text-[#17244c]">
                                  <span className={`mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-sm border ${g.done ? 'border-emerald-600 bg-emerald-500' : 'border-[#7f95d4] bg-white'}`} />
                                  <span className={g.done ? 'font-semibold text-emerald-800' : ''}>{g.text}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {(info.result ?? info.def.resultsText) && (
                          <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Results</div>
                            <p className="mt-1 text-[11px] leading-snug text-[#17244c]">{info.result ?? info.def.resultsText}</p>
                          </div>
                        )}
                        <button
                          onClick={() => {
                            city.stopScenario();
                            markDirty();
                            setVersion((v) => v + 1);
                            showNotice(sc.status === 'active' ? 'Scenario abandoned.' : 'Scenario cleared.');
                          }}
                          className={`mt-3 w-full rounded-lg border py-1.5 text-xs font-semibold transition ${
                            sc.status === 'active'
                              ? 'border-[#c07a7a] bg-gradient-to-b from-[#ffe2e2] to-[#f3b8b8] text-[#6a1e1e] hover:from-[#ffd0d0]'
                              : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'
                          }`}
                        >
                          {sc.status === 'active' ? 'Give up scenario' : 'Clear scenario'}
                        </button>
                        <button
                          onClick={() => copyShare(encodeScenarioShare(info.def), 'Scenario')}
                          className="mt-1.5 w-full rounded-lg border border-[#7f95d4] bg-white/70 py-1.5 text-xs font-semibold text-[#1b2852] transition hover:bg-white"
                        >
                          🔗 Copy scenario share code
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-2">
                      <p className="text-xs leading-snug text-[#3a4a78]">
                        Pick a scenario for this city: reach the goal before the deadline to win the reward and the medal.
                        Deadlines count in game months ({DAYS_PER_MONTH} days each). Script scenarios run their
                        commands every day; simple ones count their goal. Build your own in ✎ Scenario Creator.
                      </p>
                      {city.scenarioLibrary.length > 0 && (
                        <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                          <div className="text-sm font-bold text-[#142040]">Your scenarios</div>
                          <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
                            Scenarios saved in this city from the Scenario Creator: they stay in the city save file.
                          </p>
                          <div className="mt-1.5 space-y-1">
                            {city.scenarioLibrary.map((def) => (
                              <div key={def.id} className="flex items-center justify-between gap-2 rounded bg-white/70 px-2 py-1">
                                <div className="min-w-0">
                                  <div className="truncate text-[11px] font-bold text-[#17244c]">
                                    {def.name}
                                    {def.script ? <span className="ml-1 rounded bg-[#2b5f8f] px-1 text-[9px] font-bold uppercase text-white">Script</span> : null}
                                  </div>
                                  <div className="truncate text-[10px] text-[#4a5a84]">
                                    {def.months} months · reward § {def.reward.toLocaleString('en-US')}
                                  </div>
                                </div>
                                <div className="flex shrink-0 gap-1">
                                  <button
                                    onClick={() => {
                                      city.startLibraryScenario(def.id);
                                      markDirty();
                                      setVersion((v) => v + 1);
                                      showNotice(`Scenario started: ${def.name}`);
                                    }}
                                    className="rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2 py-1 text-[10px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]"
                                  >
                                    Start
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (!city.removeScenarioFromLibrary(def.id)) return;
                                      markDirty();
                                      setVersion((v) => v + 1);
                                      showNotice(`Removed from the city library: ${def.name}.`);
                                    }}
                                    className="rounded border border-[#c07a7a] bg-[#ffe2e2] px-2 py-1 text-[10px] font-semibold text-[#6a1e1e] transition hover:bg-[#ffd0d0]"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {SCENARIOS.map((def) => (
                        <div key={def.id} className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#142040]">
                              {def.name}
                              {def.script ? <span className="ml-1 rounded bg-[#2b5f8f] px-1 align-middle text-[9px] font-bold uppercase text-white">Script</span> : null}
                            </span>
                            <span className="rounded bg-[#1b2852]/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">{def.medal}</span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-[#3a4a78]">{def.brief}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-[#4a5a84]">
                            <span>{def.months} months · reward § {def.reward.toLocaleString('en-US')}</span>
                            <button
                              onClick={() => {
                                city.startScenario(def.id);
                                markDirty();
                                setVersion((v) => v + 1);
                                showNotice(`Scenario started: ${def.name}`);
                              }}
                              className="rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2 py-1 text-[10px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]"
                            >
                              Start scenario
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="rounded-lg border border-dashed border-[#7f95d4] bg-white/50 p-2.5">
                        <div className="text-sm font-bold text-[#142040]">Build your own scenario</div>
                        <p className="mt-0.5 text-[10px] leading-snug text-[#4a5a84]">
                          Choose a goal, a target, a deadline and a reward: the city keeps its rules, you set the challenge.
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                          <label className="col-span-2 block">
                            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Name</span>
                            <input
                              value={customName}
                              onChange={(e) => setCustomName(e.target.value)}
                              maxLength={40}
                              className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Goal</span>
                            <select
                              value={customGoal}
                              onChange={(e) => setCustomGoal(e.target.value as ScenarioGoal)}
                              className="w-full rounded border border-[#7f95d4] bg-white/80 px-1.5 py-1 text-[#17244c] outline-none focus:border-sky-500"
                            >
                              <option value="population">Population</option>
                              <option value="jobs">Jobs</option>
                              <option value="approval">Approval</option>
                              <option value="funds">Funds (§)</option>
                              <option value="clean">Clean and green (approval, pollution ≤ 30%)</option>
                              <option value="landvalue">Land value</option>
                              <option value="education">Education</option>
                              <option value="health">Life expectancy</option>
                              <option value="aura">Neighborhood aura</option>
                            </select>
                          </label>
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Target</span>
                            <input
                              type="number"
                              min={1}
                              value={customTarget}
                              onChange={(e) => setCustomTarget(Number(e.target.value))}
                              className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Months</span>
                            <input
                              type="number"
                              min={1}
                              max={240}
                              value={customMonths}
                              onChange={(e) => setCustomMonths(Number(e.target.value))}
                              className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Reward (§)</span>
                            <input
                              type="number"
                              min={0}
                              max={100000}
                              value={customReward}
                              onChange={(e) => setCustomReward(Number(e.target.value))}
                              className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500"
                            />
                          </label>
                        </div>
                        <button
                          onClick={() => {
                            const c = cityRef.current;
                            if (!c) return;
                            const def = {
                              id: 'custom',
                              name: customName.trim() || 'Custom scenario',
                              brief: `Reach ${Math.max(1, Math.round(customTarget))} before the deadline.`,
                              goal: customGoal,
                              target: customTarget,
                              months: customMonths,
                              reward: customReward,
                              medal: 'bronze' as const,
                            };
                            if (!c.startCustomScenario(def)) {
                              showNotice('Check the scenario values: target, months and reward must be valid.');
                              return;
                            }
                            markDirty();
                            setVersion((v) => v + 1);
                            showNotice(`Custom scenario started: ${def.name}`);
                          }}
                          className="mt-2 w-full rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] py-1.5 text-[11px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]"
                        >
                          Start custom scenario
                        </button>
                        <button
                          onClick={() => copyShare(encodeScenarioShare({
                            id: 'custom', name: customName.trim() || 'Custom scenario',
                            brief: `Reach ${Math.max(1, Math.round(customTarget))} before the deadline.`,
                            goal: customGoal, target: Math.max(1, Math.round(customTarget)),
                            months: Math.max(1, Math.min(240, Math.round(customMonths))),
                            reward: Math.max(0, Math.min(100000, Math.round(customReward))), medal: 'bronze',
                          }), 'Scenario')}
                          className="mt-1 w-full rounded border border-[#7f95d4] bg-white/70 py-1 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
                        >
                          🔗 Copy scenario code
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Scenario Creator (cap. 33, WP-10): script a comandi, libreria e condivisione */}
        {creatorOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setCreatorOpen(false)}>
            <div className="flex max-h-[90%] w-[min(96%,44rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">✎ Scenario Creator</span>
                <button onClick={() => setCreatorOpen(false)} aria-label="Close scenario creator" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <ScenarioCreator
                  city={city}
                  onNotice={showNotice}
                  onShare={copyShare}
                  onStarted={() => {
                    setCreatorOpen(false);
                    setScenarioOpen(true);
                    markDirty();
                    setVersion((v) => v + 1);
                  }}
                  onChange={() => { markDirty(); setVersion((v) => v + 1); }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Exchange (cap. 30, WP-11): condivisione di città, scenari ed edifici */}
        {exchangeOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setExchangeOpen(false)}>
            <div className="flex max-h-[90%] w-[min(96%,46rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between rounded-t-md border-b border-[#7fb2d8]/40 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="text-sm font-bold text-white">🌐 Exchange</span>
                <button onClick={() => setExchangeOpen(false)} aria-label="Close exchange" className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <Exchange
                  onClose={() => setExchangeOpen(false)}
                  onNotice={showNotice}
                  city={city}
                  cityName={meta?.name}
                  regionId={meta?.regionId}
                  onChanged={() => { markDirty(); bump(); }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Collegamento alla città vicina al confine */}
        {architectPlace !== null && (() => {
          const cb = city.customBuildings.find((b) => b.id === architectPlace);
          return (
            <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#f3c75b]/50 bg-slate-950/90 px-3 py-1.5 text-[11px] text-amber-100 shadow-xl">
              <span>🏗️ Placing <b>{cb?.name ?? 'custom building'}</b> ({cb ? `${cb.size}×${cb.size}` : ''}) · § {cb?.cost ?? 0} — click a free tile</span>
              <button
                onClick={() => { setArchitectPlace(null); setArchitectOpen(true); }}
                className="rounded border border-amber-200/30 bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-50 hover:bg-amber-400/35"
              >
                Done
              </button>
            </div>
          );
        })()}
        {fusionPlace && (
          <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#f3c75b]/50 bg-slate-950/90 px-3 py-1.5 text-[11px] text-amber-100 shadow-xl">
            <span>⚛️ Placing <b>S.C. 3000 Reactor</b> (4×4, free gift) — click a free 4×4 area</span>
            <button
              onClick={() => {
                setFusionPlace(false);
                showNotice('Fusion reactor placement stopped: reload the city to place the gift later.');
              }}
              className="rounded border border-amber-200/30 bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-50 hover:bg-amber-400/35"
            >
              Done
            </button>
          </div>
        )}
        {giftPlace && (
          <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#f3c75b]/50 bg-slate-950/90 px-3 py-1.5 text-[11px] text-amber-100 shadow-xl">
            <span>🏆 Placing <b>City Arch</b> (3×3) — click a free 3×3 area</span>
            <button
              onClick={() => {
                setGiftPlace(false);
                showNotice('City Arch placement stopped: pick City Arch from Specials → Landmarks to place it later.');
              }}
              className="rounded border border-amber-200/30 bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-50 hover:bg-amber-400/35"
            >
              Done
            </button>
          </div>
        )}
        {connectAsk && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setConnectAsk(null)}>
            <div className="w-[min(92%,25rem)] rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f7f9ff] to-[#d8e2fb] p-4 text-[#17244c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2 border-b border-[#9fb0e0] pb-2 text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">
                <span>{connectAsk.kind === 'road' ? '🛣️ Road connection' : connectAsk.kind === 'wire' ? '⚡ Power connection' : '💧 Water connection'}</span>
                <span className="ml-auto rounded bg-[#1b2852]/80 px-1.5 py-0.5 text-[9px] text-white">
                  {connectAsk.dir === 'N' ? 'North border' : connectAsk.dir === 'S' ? 'South border' : connectAsk.dir === 'E' ? 'East border' : 'West border'}
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-[#142040]">
                {connectAsk.pending
                  ? <>Connect to sector ({connectAsk.neighbor.sx}, {connectAsk.neighbor.sy})?</>
                  : <>Connect to {connectAsk.neighbor.name ?? 'the neighboring city'}?</>}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#3a4a78]">
                Your {connWhat(connectAsk.kind)} reaches the border of sector ({connectAsk.neighbor.sx}, {connectAsk.neighbor.sy}).
                {connectAsk.pending
                  ? ` No city has been founded there yet: if you connect, a sign goes up at the border and the ${connWhat(connectAsk.kind)} will enter the new city as soon as it is founded.`
                  : ` If you connect, a sign with the city name goes up here and ${connectAsk.neighbor.name ?? 'the neighboring city'} sees the ${connWhat(connectAsk.kind)} enter its city from this border.`}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => setConnectAsk(null)}
                  className="rounded-lg border border-[#7f95d4] bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#1b2852] transition hover:bg-white"
                >
                  Not now
                </button>
                <button
                  onClick={acceptConnection}
                  className="max-w-[60%] truncate rounded-lg border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-3 py-1.5 text-xs font-bold text-[#3a2808] shadow transition hover:from-[#ffec9e]"
                >
                  {connectAsk.pending ? 'Connect anyway' : `Connect to ${connectAsk.neighbor.name ?? 'city'}`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* View City Layers (cap. 40-43): layer sopra/sotto terra, mappe dati, griglia, mini-mappa */}
        {layersOpen && !hideUi && (
          <div className="absolute right-[18rem] top-2 z-30 w-64 rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f2f5ff]/97 to-[#cfd9f8]/97 text-[11px] text-[#17244c] shadow-[0_6px_20px_rgba(20,30,70,0.5)]">
            <div className="flex items-center justify-between border-b border-[#7fb2d8]/25 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
              <span className="font-semibold text-white">View City Layers</span>
              <button onClick={() => setLayersOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
            </div>
            <div className="max-h-[calc(100vh-12rem)] space-y-2 overflow-y-auto p-2">
              <div>
                <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 text-[9px] font-bold uppercase tracking-wide text-[#3a4a78]">Above ground</div>
                {([['transport', 'Transportation'], ['wires', 'Power lines'], ['flora', 'Flora (trees)'], ['zoned', 'Zoned buildings'], ['buildings', 'Other buildings'], ['zones', 'Zones']] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between py-0.5">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={viewLayers[k]}
                      onChange={(e) => setViewLayers((v) => ({ ...v, [k]: e.target.checked }))}
                      className="accent-sky-600"
                    />
                  </label>
                ))}
              </div>
              <div>
                <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 text-[9px] font-bold uppercase tracking-wide text-[#3a4a78]">Underground</div>
                <label className="flex items-center justify-between py-0.5">
                  <span>Subways</span>
                  <input type="checkbox" checked={viewLayers.subway} onChange={(e) => setViewLayers((v) => ({ ...v, subway: e.target.checked }))} className="accent-sky-600" />
                </label>
                <label className="flex items-center justify-between py-0.5">
                  <span>Water pipes</span>
                  <input type="checkbox" checked={viewLayers.pipes} onChange={(e) => setViewLayers((v) => ({ ...v, pipes: e.target.checked }))} className="accent-sky-600" />
                </label>
              </div>
              <div>
                <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 text-[9px] font-bold uppercase tracking-wide text-[#3a4a78]">City data views</div>
                <div className="grid grid-cols-2 gap-1">
                  {([
                    ['aura', 'Aura'], ['crime', 'Crime'], ['dens', 'Density'], ['power', 'Electric Power'],
                    ['flam', 'Flammability'], ['lv', 'Land Value'], ['pol', 'Pollution'], ['tr', 'Traffic'],
                    ['water', 'Water pollution'], ['zones', 'Zones'], ['rci', 'RCI demand'], ['net', 'Networks'],
                  ] as const).map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => {
                        pickOverlay(k as OverlayKind);
                      }}
                      className={`rounded border px-1 py-0.5 text-[10px] ${
                        overlay === k ? 'border-[#d8a52a] bg-[#f3c75b] font-semibold text-[#1c3046]' : 'border-[#7f95d4] bg-white/65 text-[#1b2852] hover:bg-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between">
                <span>Terrain Grid (G)</span>
                <input type="checkbox" checked={gridLines} onChange={(e) => setGridLines(e.target.checked)} className="accent-sky-600" />
              </label>
              <label className="flex items-center justify-between">
                <span>Use as mini-map</span>
                <input
                  type="checkbox"
                  checked={miniLayer !== 'normal' && miniLayer === overlay}
                  disabled={overlay === 'none'}
                  onChange={(e) => setMiniLayer(e.target.checked && overlay !== 'none' ? overlay : 'normal')}
                  className="accent-sky-600"
                />
              </label>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    setOverlay('none');
                    setViewLayers({ transport: true, wires: true, flora: true, zoned: true, buildings: true, zones: true, subway: true, pipes: true });
                    setMiniLayer('normal');
                  }}
                  className="flex-1 rounded border border-[#5f78b8]/50 bg-white/65 px-2 py-1 text-[10px] font-semibold hover:bg-white"
                >
                  Default View
                </button>
                <button
                  onClick={() => setLayersOpen(false)}
                  className="flex-1 rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-2 py-1 text-[10px] font-semibold text-[#2a1e10]"
                >
                  Apply
                </button>
              </div>
              <p className="text-[10px] leading-snug text-[#4a5a84]">
                Layers change what the city view draws; city data views paint the 64×64 overlay. Use as mini-map shows the same view in the minimap.
              </p>
            </div>
          </div>
        )}

        {/* Snapshot album (cap. 63-65): misura, didascalia, scatto, cronologia, elimina */}
        {snapOpen && !hideUi && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setSnapOpen(false)}>
            <div
              className="max-h-[90vh] w-[min(94%,36rem)] overflow-y-auto rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f3f6ff] to-[#cfd9f8] p-3 text-xs text-[#17244c] shadow-2xl"
              onClick={(ev) => ev.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between border-b border-[#7fb2d8]/25 pb-1">
                <span className="text-sm font-bold text-[#1b2852]">📷 Snapshot album</span>
                <button onClick={() => setSnapOpen(false)} className="text-[#2b5f8f] hover:text-[#17244c]">✕</button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['small', 'medium', 'large'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSnapSize(s)}
                    className={`rounded border px-2 py-1 text-[10px] font-semibold uppercase ${
                      snapSize === s ? 'border-[#d8a52a] bg-[#f3c75b] text-[#1c3046]' : 'border-[#7f95d4] bg-white/65 hover:bg-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
                <input
                  value={snapCaption}
                  onChange={(e) => setSnapCaption(e.target.value)}
                  maxLength={80}
                  placeholder="Caption"
                  className="min-w-0 flex-1 rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[11px] outline-none focus:border-sky-500"
                />
                <button
                  onClick={() => void takeSnapshot()}
                  disabled={snapBusy}
                  className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-3 py-1 text-[11px] font-semibold text-[#2a1e10] disabled:opacity-60"
                >
                  {snapBusy ? 'Saving…' : 'Take snapshot'}
                </button>
              </div>
              <p className="mt-1 text-[10px] text-[#4a5a84]">
                Small 480px, medium 800px, large 1200px wide. Captures the city view; the album is saved in the database (or in this browser when offline). Click a picture to zoom.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {snapshots.length === 0 && (
                  <p className="col-span-2 text-[11px] text-[#4a5a84]">No snapshots yet: choose a size, write a caption and take one.</p>
                )}
                {snapshots.map((sn) => (
                  <figure key={sn.id} className="overflow-hidden rounded-lg border border-[#7f95d4] bg-white/70 p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sn.data}
                      alt={sn.caption || 'City snapshot'}
                      onClick={() => setSnapZoom((z) => (z === sn.id ? null : sn.id))}
                      className={`w-full cursor-zoom-in rounded ${snapZoom === sn.id ? 'max-h-96 object-contain' : ''}`}
                    />
                    <figcaption className="mt-1 text-[10px] leading-tight text-[#23305a]">
                      <span className="font-semibold">{sn.caption || 'Snapshot'}</span>
                      <span className="ml-1 text-[#5a6890]">{sn.size} · {new Date(sn.created_at).toLocaleString()}</span>
                    </figcaption>
                    <button
                      onClick={() => void deleteSnapshot(sn.id)}
                      className="mt-1 rounded border border-[#c08080] bg-rose-50 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Delete
                    </button>
                  </figure>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tutorial guidato (WP-11): undici passi che evidenziano i controlli veri */}
        {tutorialOpen && (
          <TutorialGuide
            onClose={() => setTutorialOpen(false)}
            onStartScenario={(id) => {
              const c = cityRef.current;
              if (!c) return;
              const def = id;
              if (!c.startScenario(def)) { showNotice('Scenario not found.'); return; }
              markDirty();
              bump();
              setScenarioOpen(true);
              showNotice(`Scenario started: ${def === 'firststeps' ? 'First Steps' : def}`);
            }}
          />
        )}

        {/* Dialogo advisor / evento */}
        {dialog && info && (
          <div className="absolute left-1/2 top-14 z-30 w-[min(92%,26rem)] -translate-x-1/2 rounded-lg border-2 border-[#8a6a3a] bg-[#f7eed8] p-4 text-[#3a2c1c] shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
            <div className="text-sm font-semibold text-[#5b3f1c]">{info.title}</div>
            <p className="mt-1 text-sm leading-snug text-[#4a3a26]">{info.body}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                onClick={() => setImpactOpen((v) => !v)}
                aria-pressed={impactOpen}
                className={`rounded border px-2 py-1 text-[10px] font-semibold transition ${impactOpen ? 'border-[#a27a30] bg-[#e3b64f] text-[#2a1e10]' : 'border-[#8a6a3a]/60 bg-[#e9dcc0] text-[#4a3a26] hover:bg-[#dccaa8]'}`}
              >
                📊 Impact Analysis
              </button>
              {dialog === 'petition' && (
                <button
                  onClick={() => {
                    const c = cityRef.current;
                    if (!c) return;
                    const ok = c.dismissPetitioner();
                    setTickerDialog((t) => (t === 'petition' ? null : t));
                    markDirty();
                    bump();
                    showNotice(ok ? 'Petitioner dismissed: no answer and no effect.' : 'No petitioner to dismiss.');
                  }}
                  className="rounded border border-[#8a6a3a]/60 bg-[#e9dcc0] px-2 py-1 text-[10px] text-[#4a3a26] transition hover:bg-[#dccaa8]"
                >
                  Dismiss
                </button>
              )}
            </div>
            {impactOpen && (
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded border border-[#c8b58a] bg-[#fbf4e2] p-1.5">
                {city.impactAnalysis(dialog).map((l) => (
                  <div key={l.role} className="text-[10px] leading-snug text-[#4a3a26]">
                    <span className="font-bold text-[#5b3f1c]">{l.role}</span> · {l.metric} {fmtImpact(l.before, l.unit)} → {fmtImpact(l.after, l.unit)}
                    <span className={`ml-1 font-bold ${l.delta > 0 ? 'text-emerald-700' : l.delta < 0 ? 'text-rose-700' : 'text-[#6a5a3a]'}`}>({l.delta > 0 ? '+' : ''}{l.delta})</span>
                    <span className="block text-[#6a5a3a]">{l.text}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex justify-end gap-2">
              {info.reject && (
                <button
                  onClick={() => resolveDialog(dialog, false)}
                  className="rounded border border-[#8a6a3a]/60 bg-[#e9dcc0] px-3 py-1.5 text-xs text-[#4a3a26] transition hover:bg-[#dccaa8]"
                >
                  {info.reject}
                </button>
              )}
              <button
                onClick={() => resolveDialog(dialog, true)}
                className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-3 py-1.5 text-xs font-semibold text-[#2a1e10] shadow transition hover:from-[#eec464]"
              >
                {info.accept}
              </button>
            </div>
          </div>
        )}
      </div>
      <footer className={`relative z-30 flex shrink-0 flex-col gap-1.5 border-t-2 border-[#4a64a8] bg-gradient-to-b from-[#eef2ff] via-[#c3cff5] to-[#93a8e2] px-2.5 py-2 text-[#0f1b3d] shadow-[0_-3px_10px_rgba(20,30,70,0.45)] ${hideUi ? 'hidden' : ''}`}>
        {/* Riga 1: stato della città, fondi e simulazione */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 shrink items-center gap-2">
            <span className="shrink-0 text-base drop-shadow">🏙️</span>
            <span className="max-w-[12rem] truncate text-sm font-bold tracking-tight text-[#0f1b3d]" title={meta?.name ?? 'City'}>{meta?.name ?? 'City'}</span>
            <span className="hidden shrink-0 whitespace-nowrap rounded border border-[#5f78b8]/45 bg-white/55 px-1.5 py-0.5 text-[10px] font-semibold text-[#253a6a] lg:inline">
              sector ({meta?.sx},{meta?.sy}) · {meta?.region}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <button
              onClick={() => setPopChartOpen(true)}
              title="Residents living in the city — click for the population trend"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#4a64a8]/45 bg-white/75 px-2 py-1 text-[11px] font-extrabold leading-none text-[#14224c] transition hover:bg-white"
            >
              📈 Pop: {Math.round(s.population).toLocaleString('en-US')}
            </button>
            <span className="rounded-md border border-[#4a64a8]/45 bg-white/65 px-2 py-1 text-[11px] font-semibold leading-none tabular-nums text-[#18264f]">{MONTHS[city.month]} {city.year}</span>
            <span className={`rounded-md border border-[#b8862a]/55 bg-[#fff4c8]/90 px-2 py-1 text-[11px] font-extrabold leading-none tabular-nums ${fundsColor === 'text-rose-300' ? 'text-rose-700' : 'text-[#6a4a10]'}`}>§ {Math.round(city.funds).toLocaleString('en-US')}</span>
            <span className="hidden rounded-md border border-emerald-700/25 bg-emerald-50/80 px-1.5 py-1 text-[10px] font-bold leading-none tabular-nums text-emerald-800 sm:inline">+{s.income}</span>
            <span className="hidden rounded-md border border-rose-700/25 bg-rose-50/80 px-1.5 py-1 text-[10px] font-bold leading-none tabular-nums text-rose-800 sm:inline">−{s.expenses}</span>
            <MiniRci rci={city.rci} onOpen={cycleDemandOverlay} />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <div className="flex shrink-0 overflow-hidden rounded-md border border-[#4a64a8]/55 bg-white/40" data-tut="speed">
              {([0, 1, 2, 3] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSpeed(sp)}
                  disabled={!!city.activeDisaster && sp > 1}
                  title={sp === 0 ? 'Pause' : city.activeDisaster && sp > 1 ? 'Speed is locked during a disaster' : `Speed ${sp}`}
                  className={`inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap px-2 text-[11px] leading-none transition ${runSpeed === sp ? 'bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] font-bold text-[#3a2808]' : 'text-[#14224c] hover:bg-white/70'} ${city.activeDisaster && sp > 1 ? 'cursor-not-allowed opacity-40' : ''}`}
                >
                  {sp === 0 ? '❚❚' : '▶'.repeat(sp)}
                </button>
              ))}
            </div>
            <button
              onClick={() => void save()}
              className={`inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] font-semibold leading-none transition ${
                saveState === 'error' ? 'border-rose-400 bg-rose-100 text-rose-800'
                  : saveClean ? 'border-emerald-500/60 bg-emerald-100 text-emerald-800'
                    : 'border-[#4a64a8]/55 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'
              }`}
            >
              {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Retry save' : saveClean ? 'Saved ✓' : '💾 Save'}
            </button>
          </div>
        </div>
        {/* Riga 2: menu e finestre */}
        <div className="flex flex-wrap items-center gap-1 border-t border-[#5f78b8]/35 pt-1.5">
          <button
            onClick={() => setHelpOpen(true)}
            title="Game controls (SimCity 3000 style)"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] px-2 py-1 text-[11px] font-semibold leading-none text-[#14224c] shadow-sm transition hover:from-white hover:to-[#cbd7fa]"
          >
            ❔ Controls
          </button>
          <button
            onClick={() => setAdvisorsOpen((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${advisorsOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🧑‍💼 Advisors
          </button>
          <button
            onClick={() => setNeighborsOpen((v) => !v)}
            title="Neighbors: connections, deals and Meet with neighbor"
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${neighborsOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🤝 Neighbors
          </button>
          <button
            onClick={() => setArchitectOpen(true)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${architectOpen || architectPlace !== null ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🏗️ Architect
          </button>
          <button
            onClick={() => setExchangeOpen(true)}
            title="Exchange: share and download cities, scenarios and buildings"
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${exchangeOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🌐 Exchange
          </button>
          <button
            onClick={() => setScenarioOpen(true)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${scenarioOpen || city.scenario?.status === 'active' ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🎯 Scenario{city.scenario ? (city.scenario.status === 'won' ? ' ✓' : city.scenario.status === 'lost' ? ' ✕' : ' ●') : ''}
          </button>
          <button
            data-tut="budget"
            onClick={() => setBudgetOpen((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${budgetOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            💰 Budget
          </button>
          <button
            onClick={() => openCityOptions()}
            title="City options: mayor, difficulty, start year, disasters, auto budget and graphics"
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${optionsOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            ⚙️ City options
          </button>
          <button
            onClick={() => setPrefsOpen(true)}
            title="Preferences: performance, general, sound"
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${prefsOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🎛️ Preferences
          </button>
          <button
            data-tut="layers"
            onClick={() => { setLayersOpen((v) => !v); setSnapOpen(false); }}
            title="View City Layers: above ground, underground, data views, terrain grid, use as mini-map"
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold leading-none shadow-sm transition ${layersOpen ? 'border-[#c99424] bg-gradient-to-b from-[#ffe98f] to-[#f0c24e] text-[#3a2808]' : 'border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] text-[#14224c] hover:from-white hover:to-[#cbd7fa]'}`}
          >
            🗂️ Layers
          </button>
          <button
            onClick={() => { setSnapOpen(true); setLayersOpen(false); }}
            title="Snapshot album: capture the city view, caption and keep it"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] px-2 py-1 text-[11px] font-semibold leading-none text-[#14224c] shadow-sm transition hover:from-white hover:to-[#cbd7fa]"
          >
            📷 Snapshot
          </button>
          <button
            onClick={() => setHideUi(true)}
            title="Hide toolbars"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] px-2 py-1 text-[11px] font-semibold leading-none text-[#14224c] shadow-sm transition hover:from-white hover:to-[#cbd7fa]"
          >
            ▣ Hide UI
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              onClick={() => void leave()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] px-2 py-1 text-[11px] font-semibold leading-none text-[#14224c] shadow-sm transition hover:from-white hover:to-[#cbd7fa]"
            >
              ← Region
            </button>
            <button
              onClick={() => void leaveAndLogout()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#5f78b8]/60 bg-gradient-to-b from-[#f2f6ff] to-[#b3c3f0] px-2 py-1 text-[11px] font-semibold leading-none text-[#14224c] shadow-sm transition hover:from-white hover:to-[#cbd7fa]"
            >
              🚪 Exit
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
