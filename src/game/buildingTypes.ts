import { BALANCE, type BuildingBalanceKey, type StructureBalance } from './balance';
import { BASE_BUILDING_KEYS, STYLE_IDS, eraOf, mixHex, styleKey } from './buildingStyles';
import type { BuildingKey, ZoneType } from './types';

export interface BuildingType {
  key: BuildingKey;
  label: string;
  short: string;
  category: 'zone' | 'power' | 'water' | 'civic' | 'transport' | 'utility' | 'gift';
  size: number;
  cost: number;
  upkeep: number;
  power: number;
  water: number;
  pollution: number;
  radius: number;
  capacity?: number;
  jobs?: number;
  needsWater?: boolean;
  color: string;
  accent: string;
  roof?: string;
  desc: string;
  landmark?: boolean;
  /** anno di invenzione: prima di quell'anno l'edificio non si costruisce */
  year?: number;
}

// I numeri (costi, uscite, produzione, inquinamento, raggi, capacità, anni)
// stanno in src/game/balance.ts: qui restano etichette, colori, misure e testi.
const mk = (t: Partial<BuildingType> & Pick<BuildingType, 'key' | 'label' | 'category' | 'size' | 'desc'>): BuildingType => {
  const b: StructureBalance | undefined =
    (BALANCE.buildings as Record<string, StructureBalance | undefined>)[t.key as BuildingBalanceKey];
  return {
    short: t.label.slice(0, 5).toUpperCase(),
    cost: b?.cost ?? 0,
    upkeep: b?.upkeep ?? 0,
    power: b?.power ?? 0,
    water: b?.water ?? 0,
    pollution: b?.pollution ?? 0,
    radius: b?.radius ?? 0,
    ...(b?.jobs !== undefined ? { jobs: b.jobs } : {}),
    ...(b?.capacity !== undefined ? { capacity: b.capacity } : {}),
    ...(b?.year !== undefined ? { year: b.year } : {}),
    color: '#888',
    accent: '#555',
    ...t,
  };
};

const EXTRA_TYPES: Record<string, BuildingType> = {
  piazza_small: mk({ key: 'piazza_small', label: 'Small Square', category: 'civic', size: 1, color: '#c8b89c', accent: '#8a7a5e', desc: 'Paved square for the neighbourhood.' }),
  piazza_obelisk: mk({ key: 'piazza_obelisk', label: 'Obelisk Square', category: 'civic', size: 2, color: '#c8b89c', accent: '#8a7a5e', desc: 'Square with an obelisk in the middle, a proud landmark.' }),
  piazza_fountain: mk({ key: 'piazza_fountain', label: 'Fountain Square', category: 'civic', size: 3, color: '#cfc2a8', accent: '#8a7a5e', desc: 'Large square with a fountain: water and cool air for the block.' }),
  piazza_market: mk({ key: 'piazza_market', label: 'Market Square', category: 'civic', size: 2, color: '#d2b890', accent: '#8a6a3e', desc: 'Open air market: shops, stalls and jobs.' }),
  plaza_belvedere: mk({ key: 'plaza_belvedere', label: 'Belvedere', category: 'civic', size: 2, color: '#c0c4b0', accent: '#5a6a4a', desc: 'Lookout terrace on the edge of the city.' }),
  plaza_amphitheater: mk({ key: 'plaza_amphitheater', label: 'Open Amphitheatre', category: 'civic', size: 2, color: '#c4b8a0', accent: '#6a5a4a', desc: 'Open theatre in the park: shows and jobs on summer nights.' }),
  plaza_garden: mk({ key: 'plaza_garden', label: 'Formal Garden', category: 'civic', size: 3, color: '#a8c49a', accent: '#3e7a4a', desc: 'Formal garden with paths, hedges and flower beds.' }),
  plaza_orchard: mk({ key: 'plaza_orchard', label: 'City Orchard', category: 'civic', size: 2, color: '#a8c88a', accent: '#4e7a3a', desc: 'Community orchard: trees, vegetables and a little work.' }),
  plaza_skate: mk({ key: 'plaza_skate', label: 'Skate Park', category: 'civic', size: 2, color: '#b8b8b8', accent: '#4a4a5a', desc: 'Concrete bowl and rails for skaters.' }),
  city_hall: mk({ key: 'city_hall', label: 'City Hall', category: 'civic', size: 3, color: '#c8c0b0', accent: '#5a6a7a', desc: 'Seat of the city government: approval and many jobs.' }),
  courthouse: mk({ key: 'courthouse', label: 'Courthouse', category: 'civic', size: 3, color: '#c0b8a8', accent: '#5a5a6a', desc: 'Court of law: order and jobs for the district.' }),
  post_office: mk({ key: 'post_office', label: 'Post Office', category: 'civic', size: 2, color: '#c8c4ba', accent: '#4a6a8a', desc: 'Mail and parcels: small service and jobs.' }),
  community_center: mk({ key: 'community_center', label: 'Community Center', category: 'civic', size: 2, color: '#c4c0b0', accent: '#5a7a6a', desc: 'Meeting rooms and classes for the neighbourhood.' }),
  cinema: mk({ key: 'cinema', label: 'Cinema', category: 'civic', size: 2, color: '#b8b0a4', accent: '#8a4a5a', desc: 'Film theatre with a lit marquee: approval and jobs.' }),
  auditorium: mk({ key: 'auditorium', label: 'Auditorium', category: 'civic', size: 3, color: '#c0b8b0', accent: '#6a5a8a', desc: 'Concert hall: culture, approval and jobs.' }),
  clinic: mk({ key: 'clinic', label: 'Clinic', category: 'civic', size: 2, color: '#d8e2e4', accent: '#4a8a7a', desc: 'Small health centre for the nearby blocks.' }),
  research_center: mk({ key: 'research_center', label: 'Research Center', category: 'civic', size: 3, color: '#c8d2dc', accent: '#3a6a9a', desc: 'Laboratories and studies: education, jobs and value.' }),
  academy: mk({ key: 'academy', label: 'Academy', category: 'civic', size: 2, color: '#c8c0b4', accent: '#5a6a8a', desc: 'Higher school of arts and sciences: education and jobs.' }),
  lighthouse: mk({ key: 'lighthouse', label: 'Lighthouse', category: 'gift', size: 1, color: '#d8d2c4', accent: '#8a5a3a', desc: 'Beacon on the coast: only on the shore, a proud landmark.' }),
  castle: mk({ key: 'castle', label: 'Castle', category: 'gift', size: 3, color: '#c4bca8', accent: '#6a6a7a', desc: 'Old walls and towers: landmark with big aura.' }),
  clock_tower: mk({ key: 'clock_tower', label: 'Clock Tower', category: 'gift', size: 1, color: '#c8c0b0', accent: '#5a5a6a', desc: 'Tall tower with a clock face: landmark for the square.' }),
  carousel: mk({ key: 'carousel', label: 'Carousel', category: 'gift', size: 1, color: '#d8c8b0', accent: '#b2483c', desc: 'Merry-go-round with painted horses: fun for the block.' }),
  monument: mk({ key: 'monument', label: 'Monument', category: 'gift', size: 1, color: '#ccc4b4', accent: '#7a6a4e', desc: 'Statue on a pedestal: landmark with aura and approval.' }),
  parking_garage: mk({ key: 'parking_garage', label: 'Parking Garage', category: 'transport', size: 2, color: '#b0b4bc', accent: '#4a5666', desc: 'Multi-storey parking: takes cars off the nearby streets.' }),
  rail_freight: mk({ key: 'rail_freight', label: 'Freight Depot', category: 'transport', size: 3, color: '#a8a8a0', accent: '#5a4a3a', desc: 'Freight yard by the rail: jobs and traffic.' }),
  bus_terminal: mk({ key: 'bus_terminal', label: 'Bus Terminal', category: 'transport', size: 2, color: '#b0bcc8', accent: '#3a6a9a', desc: 'Terminal for buses and regional lines: jobs and less traffic.' }),
  heliport: mk({ key: 'heliport', label: 'Heliport', category: 'transport', size: 2, color: '#b8c0c8', accent: '#4a5a7a', desc: 'Landing pad and small hangar: jobs for the district.' }),
  monorail_station: mk({ key: 'monorail_station', label: 'Transit Station', category: 'transport', size: 2, color: '#b8c0cc', accent: '#4a6a8a', desc: 'Modern transit hall on the avenue: jobs and less traffic.' }),
  geothermal: mk({ key: 'geothermal', label: 'Geothermal Plant', category: 'power', size: 3, color: '#c8b8a4', accent: '#8a5a3a', desc: 'Steam from the ground: steady power with low pollution.' }),
  hydro: mk({ key: 'hydro', label: 'Hydro Plant', category: 'power', size: 3, color: '#b8c4cc', accent: '#3a6a9a', desc: 'Dam and turbines on the river: clean power.' }),
  biogas: mk({ key: 'biogas', label: 'Biogas Plant', category: 'power', size: 3, color: '#b8c0a4', accent: '#6a7a3a', desc: 'Runs on garbage and makes power for the grid.' }),
  solar_tower: mk({ key: 'solar_tower', label: 'Solar Tower', category: 'power', size: 3, color: '#d0ccc0', accent: '#c08a3a', desc: 'Mirrors and a tower: strong power by day, a little at night.' }),
};

const BASE_BUILDINGS: Record<string, BuildingType> = {
  coal: mk({ key: 'coal', label: 'Coal Power Plant', category: 'power', size: 3, color: '#6b5b4b', accent: '#2b2b2b', desc: 'Cheap and reliable, but polluting. Needed to grow the city.' }),
  gas: mk({ key: 'gas', label: 'Gas Power Plant', category: 'power', size: 2, color: '#7c8a96', accent: '#3d4a55', desc: 'Cleaner than coal, medium cost.' }),
  fusion: mk({ key: 'fusion', label: 'Nuclear Fusion Plant', category: 'power', size: 4, color: '#c9d6e3', accent: '#4a90d9', desc: 'Huge, clean power (the technological gift that came to the region).' }),
  tower: mk({ key: 'tower', label: 'Power Tower', category: 'power', size: 1, color: '#b9894b', accent: '#6d4b22', desc: 'Extends the coverage radius of the power grid.' }),
  water: mk({ key: 'water', label: 'Water Tower', category: 'water', size: 1, color: '#64b5f6', accent: '#1e6fa8', desc: 'Supplies water; must be connected to the network.' }),
  pump: mk({ key: 'pump', label: 'Pumping Station', category: 'water', size: 2, needsWater: false, color: '#90caf9', accent: '#0d47a1', desc: 'Huge water capacity near a river or the lake (fresh water). Uses 25 power.' }),
  desalination: mk({ key: 'desalination', label: 'Desalination Plant', category: 'water', size: 3, needsWater: false, color: '#b3e5fc', accent: '#0277bd', desc: 'Turns sea water into drinking water: huge capacity on the sea shore. Uses 60 power.' }),
  treatment: mk({ key: 'treatment', label: 'Water Treatment Plant', category: 'water', size: 2, color: '#b2dfdb', accent: '#00695c', desc: 'Cleans waste water: cuts water pollution and keeps pumping stations efficient.' }),
  police: mk({ key: 'police', label: 'Police Station', category: 'civic', size: 2, color: '#5c6bc0', accent: '#283593', desc: 'Reduces crime and raises land value.' }),
  fire: mk({ key: 'fire', label: 'Fire Station', category: 'civic', size: 2, color: '#ef5350', accent: '#b71c1c', desc: 'Prevents and puts out fires.' }),
  hospital: mk({ key: 'hospital', label: 'Hospital', category: 'civic', size: 3, color: '#fafafa', accent: '#e53935', desc: 'Improves health and approval.' }),
  school: mk({ key: 'school', label: 'School', category: 'civic', size: 2, color: '#fff176', accent: '#f9a825', desc: 'Educates the qualified workforce for offices.' }),
  university: mk({ key: 'university', label: 'University', category: 'civic', size: 4, color: '#d7ccc8', accent: '#6d4c41', desc: 'Unlocks residential towers and large offices.' }),
  park: mk({ key: 'park', label: 'Park', category: 'civic', size: 2, color: '#81c784', accent: '#2e7d32', desc: 'Raises land value and approval.' }),
  landfill: mk({ key: 'landfill', label: 'Landfill', category: 'utility', size: 2, color: '#8d6e63', accent: '#4e342e', desc: 'Handles garbage: without landfills trash lowers approval.' }),
  seaport: mk({ key: 'seaport', label: 'Seaport', category: 'transport', size: 3, needsWater: false, color: '#546e7a', accent: '#263238', desc: 'Freight for factories: boosts industrial demand. Must be built on water.' }),
  airport: mk({ key: 'airport', label: 'Airport', category: 'transport', size: 4, color: '#b0bec5', accent: '#37474f', desc: 'Attracts tourism and trade: boosts commercial demand, but makes noise.' }),
  rail: mk({ key: 'rail', label: 'Train Station', category: 'transport', size: 2, color: '#a1887f', accent: '#3e2723', desc: 'Connects the city to the regional network: brings commuter jobs into the city and raises residential demand.' }),
  subway: mk({ key: 'subway', label: 'Subway Station', category: 'transport', size: 2, color: '#78909c', accent: '#212121', desc: 'Relieves traffic: +capacity, -car pollution.' }),
  arco: mk({ key: 'arco', label: 'City Arch', category: 'gift', size: 3, landmark: true, color: '#b0bec5', accent: '#607d8b', desc: 'Media icon of the city: big approval bonus.' }),
  fusion_plant: mk({ key: 'fusion_plant', label: 'S.C. 3000 Reactor', category: 'gift', size: 4, color: '#e1f5fe', accent: '#00b8d4', desc: 'The foundation gift: nearly endless clean power.' }),
  wind: mk({ key: 'wind', label: 'Wind Turbine', category: 'power', size: 2, color: '#d9e8f2', accent: '#5f8fae', desc: 'Clean power from the wind: cheap and non-polluting.' }),
  solar: mk({ key: 'solar', label: 'Solar Plant', category: 'power', size: 3, color: '#2f4f7a', accent: '#e8c85a', desc: 'Fields of photovoltaic panels: clean power in abundance.' }),
  microwave: mk({ key: 'microwave', label: 'Microwave Power Plant', category: 'power', size: 3, color: '#dfe7ef', accent: '#7a8aa0', desc: 'Beamed power from orbit: huge clean output, very expensive.' }),
  incinerator: mk({ key: 'incinerator', label: 'Incinerator', category: 'utility', size: 3, color: '#8a7a6a', accent: '#c25a3a', desc: 'Burns garbage into power, but emits smoke.' }),
  stadium: mk({ key: 'stadium', label: 'Stadium', category: 'civic', size: 4, color: '#c8ccd0', accent: '#3f8f5a', desc: 'Big sports venue: jobs, tourism and approval.' }),
  cathedral: mk({ key: 'cathedral', label: 'Cathedral', category: 'civic', size: 3, landmark: true, color: '#d9d0be', accent: '#7a6a56', desc: 'Historic monument: raises land value and approval.' }),
  museum: mk({ key: 'museum', label: 'Museum', category: 'civic', size: 3, landmark: true, color: '#e6dcc8', accent: '#8a5a3c', desc: 'Culture and tourism: education and approval.' }),
  theater: mk({ key: 'theater', label: 'Theater', category: 'civic', size: 2, color: '#d8c9b0', accent: '#9a3a4e', desc: 'Shows and entertainment: brings life to the neighborhood.' }),
  library: mk({ key: 'library', label: 'Library', category: 'civic', size: 2, color: '#e2d8c4', accent: '#3f6f8f', desc: 'Education for all citizens.' }),
  plaza: mk({ key: 'plaza', label: 'Plaza with Fountain', category: 'civic', size: 2, color: '#d6cab4', accent: '#5fa8d0', desc: 'Urban living: raises land value and approval.' }),
  tv_tower: mk({ key: 'tv_tower', label: 'TV Tower', category: 'civic', size: 2, landmark: true, color: '#c9d2dc', accent: '#d86a3a', desc: 'Landmark of the city: visibility, land value and approval.' }),
  nuclear: mk({ key: 'nuclear', label: 'Nuclear Power Plant', category: 'power', size: 4, color: '#b7bec6', accent: '#e0c85a', desc: 'Lots of power and little CO2, but accident and waste risks.' }),
  oil: mk({ key: 'oil', label: 'Oil Power Plant', category: 'power', size: 2, color: '#6f7a86', accent: '#3f4852', desc: 'Stronger than coal, but expensive and polluting.' }),
  recycling: mk({ key: 'recycling', label: 'Recycling Center', category: 'utility', size: 2, color: '#3f8f6a', accent: '#2a6648', desc: 'Recovers part of the garbage and reduces the load on landfills and incinerators.' }),
  wte: mk({ key: 'wte', label: 'Waste-to-Energy Plant', category: 'utility', size: 3, color: '#90a4ae', accent: '#f9a825', desc: 'Burns garbage for power instead of piling it in landfills.' }),
  ferris: mk({ key: 'ferris', label: 'Ferris Wheel', category: 'gift', size: 3, landmark: true, color: '#c9cdd2', accent: '#d86a5a', desc: 'Original landmark: attraction and tourism (max 10 landmarks per city).' }),
  pyramid: mk({ key: 'pyramid', label: 'Crystal Pyramid', category: 'gift', size: 3, landmark: true, color: '#bfe0e8', accent: '#7fb6c8', desc: 'Original landmark: glass architecture, raises land value and approval.' }),
  busstop: mk({ key: 'busstop', label: 'Bus Stop', category: 'transport', size: 1, color: '#e0a23a', accent: '#8a5a1a', desc: 'Needs a street, road or avenue beside it: buses cut traffic and pollution around the stop.' }),
  subway_rail: mk({ key: 'subway_rail', label: 'Subway-to-Rail', category: 'transport', size: 1, color: '#7a6aa8', accent: '#3a2a5a', desc: 'Links an underground subway rail with a rail track beside it: commuters change between train and subway.' }),
  onramp: mk({ key: 'onramp', label: 'On-Ramp', category: 'transport', size: 1, color: '#6a7078', accent: '#e8c84a', desc: 'Corner between a highway and a road (or two highways): cars and trucks climb onto the highway here.' }),
  jail: mk({ key: 'jail', label: 'Jail', category: 'civic', size: 2, color: '#8c8f96', accent: '#3f4450', desc: 'Holds criminals so they stay off the streets: lowers crime (NIMBY: neighbors do not like it).' }),
  college: mk({ key: 'college', label: 'College', category: 'civic', size: 3, color: '#c9d6e8', accent: '#36558f', desc: 'Higher education for adults: raises the education quotient and the qualified workforce.' }),
  small_park: mk({ key: 'small_park', label: 'Small Park', category: 'civic', size: 1, color: '#8fd18a', accent: '#2e7d32', desc: 'A neighborhood garden: small but cheap, it raises land value and aura.' }),
  large_park: mk({ key: 'large_park', label: 'Large Park', category: 'civic', size: 3, color: '#6fbf73', accent: '#1b5e20', desc: 'Big green space with paths and a pond: raises land value, aura and desirability.' }),
  fountain: mk({ key: 'fountain', label: 'Fountain', category: 'civic', size: 1, color: '#d6cab4', accent: '#5fa8d0', desc: 'A plaza fountain: attracts visitors and raises the neighborhood aura.' }),
  park_pond: mk({ key: 'park_pond', label: 'Park Pond', category: 'civic', size: 1, color: '#78c6d8', accent: '#2a7a8f', desc: 'A small park pond: a quiet green corner that lifts the aura and the parks.' }),
  playground: mk({ key: 'playground', label: 'Playground', category: 'civic', size: 2, color: '#e8c27a', accent: '#c25a3a', desc: 'Swings and slides for the youngest: raises EQ for young citizens and aura.' }),
  marina: mk({ key: 'marina', label: 'Marina', category: 'civic', size: 2, needsWater: false, color: '#8fc8d8', accent: '#2f6f8f', desc: 'Small boat harbor on the shore: jobs, tourism and neighborhood aura.' }),
  zoo: mk({ key: 'zoo', label: 'Zoo', category: 'civic', size: 4, color: '#9cc48a', accent: '#5a7a3a', desc: 'Animals and gardens for families: big culture and aura boost.' }),
  sports_park: mk({ key: 'sports_park', label: 'Sports Park', category: 'civic', size: 3, color: '#7fbf8a', accent: '#3a8a4a', desc: 'Fields and courts for the whole city: jobs, culture and aura.' }),
  ...EXTRA_TYPES,
};


const rgbToHex = (c: [number, number, number]): string =>
  `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** Nota dello stile d'epoca: materiale, copertura, vetrate, verde. */
export function styleNote(style: number): string {
  const e = eraOf(Math.max(1, Math.min(10, Math.round(style))) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10);
  const roof = e.roof === 'gable' ? 'gabled roof' : e.roof === 'hip' ? 'hipped roof'
    : e.roof === 'green' ? 'green roof' : e.roof === 'dome' ? 'domed roof' : 'flat roof';
  return `${e.name} look: ${e.material} walls, ${roof}${e.glass ? ', glass curtain wall' : ''}${e.eco ? ', solar panels and roof gardens' : ''}.`;
}

/**
 * Catalogo completo (piano catalogo edifici): le 51 famiglie più i dieci stili
 * d'epoca di ognuna (561 tipi). Etichetta, colori e testo dello stile vengono
 * dalla famiglia e dall'epoca (materiale, anno, tinta); i numeri da
 * `BALANCE.buildings` (riga `mk`).
 */
export const BUILDINGS = (() => {
  const out: Record<string, BuildingType> = { ...BASE_BUILDINGS };
  for (const base of BASE_BUILDING_KEYS) {
    const b = BASE_BUILDINGS[base];
    if (!b) continue;
    for (const st of STYLE_IDS) {
      const e = eraOf(st);
      out[styleKey(base, st)] = mk({
        key: styleKey(base, st) as BuildingKey,
        label: `${e.name} ${b.label}`,
        category: b.category,
        size: b.size,
        color: mixHex(b.color, rgbToHex(e.tint), e.tintMix),
        accent: mixHex(b.accent, rgbToHex(e.accentTint), e.accentMix),
        desc: `${b.desc} ${styleNote(st)}`,
        ...(b.needsWater ? { needsWater: true } : {}),
        ...(b.landmark ? { landmark: true } : {}),
      });
    }
  }
  return out as Record<Exclude<BuildingKey, ZoneType>, BuildingType>;
})();


export const ZONE_TYPES: Record<ZoneType, BuildingType> = {
  r: mk({ key: 'r', label: 'Residential', short: 'R', category: 'zone', size: 1, cost: BALANCE.zones.cost, color: '#8dd35f', accent: '#4e9a2a', desc: 'Where people live. Near jobs, shops and services it grows taller.' }),
  c: mk({ key: 'c', label: 'Commercial', short: 'C', category: 'zone', size: 1, cost: BALANCE.zones.cost, color: '#6fb8e3', accent: '#2a7fb8', desc: 'Shops and offices. Sells to residents and creates many jobs.' }),
  i: mk({ key: 'i', label: 'Industrial', short: 'I', category: 'zone', size: 1, cost: BALANCE.zones.cost, color: '#e6c84a', accent: '#a88312', desc: 'Factories and warehouses. Plenty of jobs but pollution and heavy traffic.' }),
};

export function buildingType(key: BuildingKey): BuildingType {
  if (key === 'r' || key === 'c' || key === 'i') return ZONE_TYPES[key];
  return BUILDINGS[key];
}
