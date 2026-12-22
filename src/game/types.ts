export type ZoneType = 'r' | 'c' | 'i';
/** Le 51 famiglie di edifici del catalogo (stile 0, codici e salvataggi storici). */
export type BaseBuildingKey =
  | 'coal'
  | 'gas'
  | 'fusion'
  | 'tower'
  | 'water'
  | 'pump'
  | 'police'
  | 'fire'
  | 'hospital'
  | 'school'
  | 'university'
  | 'park'
  | 'landfill'
  | 'seaport'
  | 'airport'
  | 'rail'
  | 'subway'
  | 'arco'
  | 'fusion_plant'
  | 'stadium'
  | 'cathedral'
  | 'museum'
  | 'theater'
  | 'library'
  | 'wind'
  | 'solar'
  | 'incinerator'
  | 'tv_tower'
  | 'plaza'
  | 'nuclear'
  | 'oil'
  | 'recycling'
  | 'ferris'
  | 'pyramid'
  | 'busstop'
  | 'subway_rail'
  | 'onramp'
  | 'microwave'
  | 'desalination'
  | 'treatment'
  | 'wte'
  | 'jail'
  | 'college'
  | 'small_park'
  | 'large_park'
  | 'fountain'
  | 'park_pond'
  | 'playground'
  | 'marina'
  | 'zoo'
  | 'sports_park'
  | 'piazza_small' | 'piazza_obelisk' | 'piazza_fountain' | 'piazza_market' | 'plaza_belvedere' | 'plaza_amphitheater' | 'plaza_garden' | 'plaza_orchard' | 'plaza_skate' | 'city_hall' | 'courthouse' | 'post_office' | 'community_center' | 'cinema' | 'auditorium' | 'clinic' | 'research_center' | 'academy' | 'lighthouse' | 'castle' | 'clock_tower' | 'carousel' | 'monument' | 'parking_garage' | 'rail_freight' | 'bus_terminal' | 'heliport' | 'monorail_station' | 'geothermal' | 'hydro' | 'biogas' | 'solar_tower';
/** Dieci stili d'epoca per famiglia (piano catalogo edifici): chiave `<famiglia>_<stile>`. */
export type StyleIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type StyleBuildingKey = `${BaseBuildingKey}_${StyleIndex}`;
export type BuildingKey = ZoneType | BaseBuildingKey | StyleBuildingKey;

export interface RegionMeta {
  id: number;
  name: string;
  seed: string;
  code: string;
}

export interface CityRow {
  id: string;
  region_id: number;
  name: string;
  sector_x: number;
  sector_y: number;
  data: Uint8Array;
  stats: CityStats | null;
  updated_at: string;
}

export interface CityStats {
  population: number;
  rci: [number, number, number];
  funds: number;
  date: { year: number; month: number };
  power: { supplied: number; demand: number; cap: number };
  water: { supplied: number; demand: number; cap: number };
  employed: number;
  jobs: number;
  traffic: number;
  pollution: number;
  landValue: number;
  approval: number;
  powered: number;
  watered: number;
  buildings: number;
  income: number;
  expenses: number;
  history: number[];
  grid: GridSnapshot | null;
  season: string;
  crime: number;
  education: number;
  garbage: number;
  /** aura del quartiere 0..100 (parchi, cultura, inquinamento e criminalità) */
  aura: number;
  /** quota di industria pulita 0..100 (rinnovabili, riciclaggio, poca aria sporca) */
  clean: number;
  /** inquinamento dell'acqua 0..100 (industrie, inceneritori e discariche; lo abbassa il trattamento) */
  waterPollution: number;
  /** riempimento delle discariche 0..100 del totale della capacità */
  garbageStored: number;
  /** blackout elettrico in corso (domanda sopra capacità per troppi giorni) */
  blackout: boolean;
  /** vita media attesa 59..90 (dipende dalla salute) */
  lifeExpectancy: number;
  /** istruzione EQ dei giovani, degli adulti e degli anziani 0..100 */
  eqYoung: number;
  eqAdult: number;
  eqOld: number;
  /** quota di popolazione qualificata per il lavoro 0..100 */
  workforcePct: number;
  /** attrattiva complessiva della città 0..100 */
  desirability: number;
  /** incendi in corso: quanti tile stanno bruciando (WP-07) */
  fires: number;
  /** criminali rinchiusi nelle carceri (WP-07) */
  criminals: number;
}

export interface BuildingMeta {
  key: string;
  label: string;
}

export interface GridSnapshot {
  solar: number[];
  rci: number[];
  /** domanda delle tre aree (R residenziale, C commerciale, I industriale) */
  rciR?: number[];
  rciC?: number[];
  rciI?: number[];
  pol: number[];
  lv: number[];
  tr: number[];
  /** aura dei quartieri per blocchi 64×64 (opzionale per i salvataggi vecchi) */
  aura?: number[];
  /** mappe dati (WP-06): criminalità, densità, corrente, infiammabilità, inquinamento acqua, zone */
  crime?: number[];
  dens?: number[];
  power?: number[];
  flam?: number[];
  water?: number[];
  zones?: number[];
}
