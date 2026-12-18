// ---------------------------------------------------------------------------
// Vicini, collegamenti e accordi (WP-09, cap. 25): regole pure condivise dal
// motore (City) e dalle route API. Ogni risorsa vuole il suo collegamento al
// confine: energia → linea elettrica, acqua → tubo, rifiuti → strada (anche
// superstrada, rotaia o porto). Un porto o un aeroporto attivo rende la strada
// al confine un collegamento globale per tutte le risorse.
// ---------------------------------------------------------------------------
import { BALANCE } from './balance';
import type { CityConnection, DealMode, DealResource } from './city';

/** Risorsa → tipo di collegamento al confine richiesto. */
export const DEAL_CONNECTION: Record<DealResource, 'wire' | 'pipe' | 'road'> = {
  power: 'wire', water: 'pipe', garbage: 'road',
};
/** Nome leggibile del collegamento richiesto da una risorsa. */
export const DEAL_CONNECTION_LABEL: Record<DealResource, string> = {
  power: 'power line', water: 'water pipe', garbage: 'road, highway, rail or seaport',
};
/** Etichetta breve della risorsa. */
export const DEAL_LABEL: Record<DealResource, string> = { power: 'Power', water: 'Water', garbage: 'Garbage' };

export interface NeighborRef {
  id?: string;
  name?: string;
  sx: number;
  sy: number;
  /** lotto del vicino in settori (assente = 1×1) */
  plotW?: number;
  plotH?: number;
}

/** Vero se il lotto del vicino copre il settore (x, y). */
export function neighborCovers(n: NeighborRef, x: number, y: number): boolean {
  return x >= n.sx && x < n.sx + Math.max(1, Math.round(n.plotW ?? 1)) &&
    y >= n.sy && y < n.sy + Math.max(1, Math.round(n.plotH ?? 1));
}

/**
 * Vero se c'è un collegamento al confine di quel tipo verso il vicino.
 * Con `port` (porto o aeroporto attivo) basta una strada al confine.
 */
export function hasConnection(
  connections: Pick<CityConnection, 'kind' | 'neighborX' | 'neighborY'>[],
  resource: DealResource, neighbor: NeighborRef, port = false,
): boolean {
  const need = DEAL_CONNECTION[resource];
  return connections.some((c) => {
    if (!Number.isFinite(c.neighborX) || !Number.isFinite(c.neighborY)) return false;
    if (!neighborCovers(neighbor, c.neighborX, c.neighborY)) return false;
    if (c.kind === need) return true;
    return port && c.kind === 'road';
  });
}

export interface DealTerms {
  resource: DealResource;
  mode: DealMode | 'none';
  /** unità scambiate al giorno (capacità per energia e acqua, unità per i rifiuti) */
  amount: number;
  /** prezzo giornaliero in § (positivo = incasso, negativo = costo) */
  price: number;
  /** giorni al prossimo aggiornamento dei termini */
  refreshIn: number;
  note: string;
}

export interface FlowLike { power: number; water: number }

/**
 * Termini dell'accordo per una risorsa: si vende l'eccedenza, si compra la
 * carenza; i rifiuti si vendono (si accolgono quelli del vicino) sotto la
 * soglia bassa e si comprano sopra quella alta. Se il vicino ha need opposto
 * (gli serve ciò che vendiamo o ha ciò che compriamo) quantità e prezzo salgono.
 */
export function dealTermsFrom(
  resource: DealResource,
  flow: FlowLike | null,
  garbage: number,
  neighborFlow: FlowLike | null,
  generated: number,
  since: number,
): DealTerms {
  const fin = BALANCE.finance;
  const nt = fin.neighborTerms;
  const period = Math.max(1, nt.refreshDays);
  const refreshIn = period - ((((Math.round(generated) - Math.round(since)) % period) + period) % period);
  const base: DealTerms = { resource, mode: 'none', amount: 0, price: 0, refreshIn, note: 'No surplus or shortage right now.' };
  if (resource === 'power' || resource === 'water') {
    const net = flow ? (resource === 'power' ? flow.power : flow.water) : 0;
    const their = neighborFlow ? (resource === 'power' ? neighborFlow.power : neighborFlow.water) : 0;
    const label = DEAL_LABEL[resource].toLowerCase();
    if (net > 0.5) {
      const cap = resource === 'power' ? fin.contractSell.power.cap : fin.contractSell.water.cap;
      const rate = resource === 'power' ? fin.contractSell.power.rate : fin.contractSell.water.rate;
      const needed = their < -0.5;
      const amount = Math.max(1, Math.min(cap, Math.round(Math.min(cap, net) * (needed ? 1 + nt.neighborShare : 1))));
      const price = Math.max(1, Math.round(amount * rate * (needed ? 1 + nt.neighborShare / 2 : 1)));
      return {
        ...base, mode: 'sell', amount, price,
        note: needed ? `A neighbor needs ${label}: good time to sell the surplus.` : `Surplus ${label}: sell it to the neighbor.`,
      };
    }
    if (net < -0.5) {
      const cost = resource === 'power' ? fin.contractBuy.power : fin.contractBuy.water;
      const amount = resource === 'power' ? 200 : 160;
      const needed = their > 0.5;
      return {
        ...base, mode: 'buy', amount, price: -Math.round(cost * (needed ? 1 - nt.neighborShare / 2 : 1)),
        note: needed ? `A neighbor has spare ${label}: good time to buy.` : `Shortage of ${label}: buy it from the neighbor.`,
      };
    }
    return base;
  }
  // rifiuti: sotto la soglia bassa si accolgono i rifiuti del vicino, sopra quella alta si mandano via
  if (garbage < nt.garbageSellBelow) {
    return {
      ...base, mode: 'sell', amount: 12, price: fin.contractSell.garbage,
      note: 'Landfill space to spare: take the neighbor\'s trash for a fee.',
    };
  }
  if (garbage > nt.garbageBuyAbove) {
    return {
      ...base, mode: 'buy', amount: 12, price: -fin.contractBuy.garbage,
      note: 'Trash is piling up: pay the neighbor to take it.',
    };
  }
  return base;
}
