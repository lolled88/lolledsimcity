import { connection } from 'next/server';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { CityConnection, CityDeal, DealMode, DealResource } from '@/game/city';
import { DEAL_DAYS, MAX_DEALS } from '@/game/city';
import { DEAL_CONNECTION_LABEL, DEAL_LABEL, hasConnection } from '@/game/neighbors';
import { BALANCE } from '@/game/balance';
import type { CityState } from '@/game/persist';
import { plotOf, plotsAdjacent } from '@/lib/plots';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESOURCES: DealResource[] = ['power', 'water', 'garbage'];
const MODES: (DealMode | 'terminate')[] = ['sell', 'buy', 'terminate'];

interface CityRow {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  plot_w: number;
  plot_h: number;
  state: Partial<CityState> | null;
  region_id: number;
  user_id: string;
}

interface NeighborRow {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  plot_w: number;
  plot_h: number;
}

function cleanConnections(raw: unknown): Pick<CityConnection, 'kind' | 'neighborX' | 'neighborY'>[] {
  if (!Array.isArray(raw)) return [];
  const out: Pick<CityConnection, 'kind' | 'neighborX' | 'neighborY'>[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const cn = c as Partial<CityConnection>;
    if (cn.kind !== 'road' && cn.kind !== 'wire' && cn.kind !== 'pipe') continue;
    if (!Number.isFinite(cn.neighborX) || !Number.isFinite(cn.neighborY)) continue;
    out.push({ kind: cn.kind, neighborX: Number(cn.neighborX), neighborY: Number(cn.neighborY) });
  }
  return out;
}

function cleanContracts(raw: unknown): CityDeal[] {
  if (!Array.isArray(raw)) return [];
  const out: CityDeal[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const d = c as Partial<CityDeal>;
    if (d.resource !== 'power' && d.resource !== 'water' && d.resource !== 'garbage') continue;
    if (d.mode !== 'sell' && d.mode !== 'buy') continue;
    if (!Number.isFinite(d.neighborX) || !Number.isFinite(d.neighborY)) continue;
    out.push({
      neighborX: Number(d.neighborX),
      neighborY: Number(d.neighborY),
      neighborId: typeof d.neighborId === 'string' ? d.neighborId : undefined,
      neighborName: typeof d.neighborName === 'string' ? d.neighborName : undefined,
      resource: d.resource,
      mode: d.mode,
      daysLeft: Math.max(1, Math.round(Number.isFinite(d.daysLeft) ? Number(d.daysLeft) : DEAL_DAYS)),
      rate: Number.isFinite(d.rate) ? Number(d.rate) : 1,
    });
  }
  return out;
}

/**
 * Firmare o chiudere un accordo con un vicino (WP-09, cap. 25): controlla dal
 * salvataggio che ci sia il collegamento al confine per la risorsa (linea
 * elettrica per l'energia, tubo per l'acqua, strada/superstrada/rotaia per i
 * rifiuti) e aggiorna i contratti nello stato della città.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    const body = (await request.json().catch(() => null)) as
      { neighborId?: unknown; neighborX?: unknown; neighborY?: unknown; resource?: unknown; mode?: unknown } | null;
    if (!body) return Response.json({ error: 'Invalid deal.' }, { status: 400 });
    const resource = body.resource as DealResource;
    const mode = body.mode as DealMode | 'terminate';
    if (!RESOURCES.includes(resource) || !MODES.includes(mode)) {
      return Response.json({ error: 'Invalid deal: resource and mode are required.' }, { status: 400 });
    }
    const r = await query<CityRow>(
      `SELECT c.id, c.name, c.sector_x, c.sector_y, c.plot_w, c.plot_h, c.state, c.region_id, r.user_id
       FROM cities c JOIN regions r ON r.id = c.region_id WHERE c.id = $1`,
      [id],
    );
    const row = r.rows[0];
    if (!row || row.user_id !== user.id) return Response.json({ error: 'City not found.' }, { status: 404 });

    // il vicino deve essere una città del bordo nello stesso lotto/regione
    const near = await query<NeighborRow>(
      `SELECT id, name, sector_x, sector_y, plot_w, plot_h FROM cities WHERE region_id = $1 AND id <> $2`,
      [row.region_id, row.id],
    );
    const mine = plotOf(row);
    const neighbors = near.rows.map((n) => ({ ...n, plot: plotOf(n) }));
    const nb = neighbors.find((n) => {
      if (typeof body.neighborId === 'string' && body.neighborId && n.id === body.neighborId) return true;
      return n.sector_x === body.neighborX && n.sector_y === body.neighborY;
    });
    if (!nb || !plotsAdjacent(mine, nb.plot)) {
      return Response.json({ error: 'Neighbor not found beside this city.' }, { status: 404 });
    }

    const state: Partial<CityState> = row.state && typeof row.state === 'object' ? { ...row.state } : {};
    const conns = cleanConnections(state.connections);
    const contracts = cleanContracts(state.contracts);
    const ref = { sx: nb.sector_x, sy: nb.sector_y, plotW: nb.plot_w, plotH: nb.plot_h, name: nb.name, id: nb.id };
    if (!hasConnection(conns, resource, ref, false)) {
      return Response.json({
        error: `A ${DEAL_CONNECTION_LABEL[resource]} connection with ${nb.name} is needed for ${DEAL_LABEL[resource].toLowerCase()}.`,
      }, { status: 400 });
    }

    const idx = contracts.findIndex((d) =>
      d.resource === resource && d.neighborX === nb.sector_x && d.neighborY === nb.sector_y);
    if (mode === 'terminate') {
      if (idx < 0) return Response.json({ error: 'No deal with this neighbor for this resource.' }, { status: 404 });
      const [removed] = contracts.splice(idx, 1);
      const fee = BALANCE.finance.cancelDealFee;
      state.contracts = contracts;
      state.funds = Math.max(0, Number(state.funds ?? 0) - fee);
      const saved = await saveState(id, user.id, state);
      if (!saved) return Response.json({ error: 'City not found.' }, { status: 404 });
      return Response.json({ ok: true, fee, terminated: removed, contracts });
    }

    let deal: CityDeal;
    if (idx >= 0) {
      const existing = contracts[idx];
      deal = {
        ...existing,
        mode,
        daysLeft: DEAL_DAYS,
        neighborId: nb.id,
        neighborName: nb.name,
        rate: mode === 'sell' ? 1 : 0,
      };
      contracts[idx] = deal;
    } else {
      if (contracts.length >= MAX_DEALS) {
        return Response.json({ error: 'At most 6 business deals can be active: terminate one first.' }, { status: 400 });
      }
      deal = {
        neighborX: nb.sector_x, neighborY: nb.sector_y, neighborId: nb.id, neighborName: nb.name,
        resource, mode, daysLeft: DEAL_DAYS, rate: mode === 'sell' ? 1 : 0,
      };
      contracts.push(deal);
    }
    state.contracts = contracts;
    const saved = await saveState(id, user.id, state);
    if (!saved) return Response.json({ error: 'City not found.' }, { status: 404 });
    return Response.json({ ok: true, deal, contracts });
  } catch (e) {
    console.error('city deal', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

async function saveState(cityId: string, userId: string, state: Partial<CityState>): Promise<boolean> {
  const json = JSON.stringify(state);
  if (json.length > 200_000) return false;
  const r = await query<{ id: string }>(
    `UPDATE cities c SET state = $1::jsonb, updated_at = now()
     FROM regions r WHERE r.id = c.region_id AND c.id = $2 AND r.user_id = $3
     RETURNING c.id`,
    [json, cityId, userId],
  );
  return r.rows.length > 0;
}
