import type { CityConnection, CityFlows, DealMode, DealResource } from '@/game/city';
import type { CityState } from '@/game/persist';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface RegionSummary {
  id: number;
  name: string;
  seed: string;
  created_at: string;
  cities: number;
  population: number;
}

export interface RegionCitySummary {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  /** lotto della città in settori (1x1, 2x1, 1x2, 2x2) */
  plot_w?: number;
  plot_h?: number;
  updated_at: string;
  population: number;
  funds: number;
  year: number;
  month: number;
  lastFlow: CityFlows | null;
}

export interface RegionDetail {
  region: { id: number; name: string; seed: string };
  cities: RegionCitySummary[];
  /** lotti di città già disegnati sulla regione (deterministici dal seed) */
  lots?: { x: number; y: number; w: number; h: number }[];
}

export interface CityNeighbor {
  id?: string;
  name?: string;
  sector_x: number;
  sector_y: number;
  plot_w?: number;
  plot_h?: number;
  lastFlow: CityFlows | null;
  /** collegamento al confine per risorsa con questo vicino (WP-09) */
  connections?: { power: boolean; water: boolean; garbage: boolean };
  /** contratti attivi con questo vicino (WP-09) */
  deals?: { resource: DealResource; mode: DealMode; daysLeft: number }[];
}

export interface CityPayload {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  plot_w?: number;
  plot_h?: number;
  region_id: number;
  region_name: string;
  seed: string;
  data: string | null;
  state: Partial<CityState>;
  neighbors: CityNeighbor[];
  /** collegamenti in arrivo dalle città vicine: pezzo di rete e cartello */
  incoming?: CityConnection[];
}
