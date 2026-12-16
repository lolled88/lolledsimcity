import type { CityConnection, CityFlows } from '@/game/city';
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
}

export interface CityNeighbor {
  id?: string;
  name?: string;
  sector_x: number;
  sector_y: number;
  lastFlow: CityFlows | null;
}

export interface CityPayload {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  region_id: number;
  region_name: string;
  seed: string;
  data: string | null;
  state: Partial<CityState>;
  neighbors: CityNeighbor[];
  /** collegamenti in arrivo dalle città vicine: pezzo di rete e cartello */
  incoming?: CityConnection[];
}
