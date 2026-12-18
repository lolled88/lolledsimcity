import { connection } from 'next/server';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { CityNeighbor, CityPayload } from '@/lib/apiTypes';
import type { CityState } from '@/game/persist';
import type { CityConnection, ConnectionDir, DealMode, DealResource } from '@/game/city';
import { hasConnection } from '@/game/neighbors';
import { SECTOR_W, SECTOR_H } from '@/game/constants';
import { plotOf, plotsAdjacent } from '@/lib/plots';


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface CityFullRow {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  plot_w: number;
  plot_h: number;
  data: Buffer | null;
  state: Partial<CityState> | null;
  updated_at: Date;
  region_id: number;
  region_name: string;
  seed: string;
  user_id: string;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    const r = await query<CityFullRow>(
      `SELECT c.id, c.name, c.sector_x, c.sector_y, c.plot_w, c.plot_h, c.data, c.state, c.updated_at,
              r.id AS region_id, r.name AS region_name, r.seed, r.user_id
       FROM cities c JOIN regions r ON r.id = c.region_id
       WHERE c.id = $1`,
      [id],
    );
    const row = r.rows[0];
    if (!row || row.user_id !== user.id) return Response.json({ error: 'City not found.' }, { status: 404 });

    const near = await query<{
      id: string; name: string; sector_x: number; sector_y: number; plot_w: number; plot_h: number;
      last_flow: unknown; connections: unknown;
    }>(
      `SELECT id, name, sector_x, sector_y, plot_w, plot_h, state->'lastFlow' AS last_flow,
              state->'connections' AS connections
       FROM cities WHERE region_id = $1 AND id <> $2`,
      [row.region_id, row.id],
    );
    const mine = plotOf(row);
    const nearPlots = near.rows.map((n) => ({ ...n, plot: plotOf(n) }));
    // vicini di lato: i lotti (anche grandi o rettangolari) che condividono il confine
    const adjacent = nearPlots.filter((n) => plotsAdjacent(mine, n.plot));
    // WP-09: collegamenti al confine per risorsa e contratti attivi di ogni vicino
    const myConns: Pick<CityConnection, 'kind' | 'neighborX' | 'neighborY'>[] = [];
    if (Array.isArray(row.state?.connections)) {
      for (const c of row.state.connections as Partial<CityConnection>[]) {
        if (!c || typeof c !== 'object') continue;
        if (c.kind !== 'road' && c.kind !== 'wire' && c.kind !== 'pipe') continue;
        if (!Number.isFinite(c.neighborX) || !Number.isFinite(c.neighborY)) continue;
        myConns.push({ kind: c.kind, neighborX: Number(c.neighborX), neighborY: Number(c.neighborY) });
      }
    }
    const myContracts = Array.isArray(row.state?.contracts) ? (row.state.contracts as Partial<{
      neighborX: number; neighborY: number; resource: DealResource; mode: DealMode; daysLeft: number;
    }>[]) : [];
    const neighbors: CityNeighbor[] = adjacent.map((n) => {
      const ref = { sx: n.sector_x, sy: n.sector_y, plotW: n.plot.w, plotH: n.plot.h };
      const deals = myContracts
        .filter((d) => d && Number(d.neighborX) === n.sector_x && Number(d.neighborY) === n.sector_y &&
          (d.resource === 'power' || d.resource === 'water' || d.resource === 'garbage') &&
          (d.mode === 'sell' || d.mode === 'buy'))
        .map((d) => ({
          resource: d.resource as DealResource, mode: d.mode as DealMode, daysLeft: Math.max(1, Math.round(Number(d.daysLeft ?? 1))),
        }));
      return {
        id: n.id,
        name: n.name,
        sector_x: n.sector_x,
        sector_y: n.sector_y,
        plot_w: n.plot.w,
        plot_h: n.plot.h,
        lastFlow: (n.last_flow as CityNeighbor['lastFlow']) ?? null,
        connections: {
          power: hasConnection(myConns, 'power', ref, false),
          water: hasConnection(myConns, 'water', ref, false),
          garbage: hasConnection(myConns, 'garbage', ref, false),
        },
        deals,
      };
    });

    // collegamenti in arrivo: le città vicine che hanno accettato un collegamento
    // verso questo lotto. Il pezzo di rete entra dal confine e prende il nome.
    const localW = mine.w * SECTOR_W;
    const localH = mine.h * SECTOR_H;
    const incoming: CityConnection[] = [];
    for (const n of adjacent) {
      const conns = Array.isArray(n.connections) ? (n.connections as Partial<CityConnection>[]) : [];
      for (const cn of conns) {
        if (!cn || cn.incoming) continue;
        if (!Number.isFinite(cn.neighborX) || !Number.isFinite(cn.neighborY)) continue;
        const nx = Number(cn.neighborX);
        const ny = Number(cn.neighborY);
        // il collegamento punta a un settore del nostro lotto (o al lotto intero)
        if (nx < mine.x || nx >= mine.x + mine.w || ny < mine.y || ny >= mine.y + mine.h) continue;
        if (cn.kind !== 'road' && cn.kind !== 'wire' && cn.kind !== 'pipe') continue;
        if (cn.dir !== 'N' && cn.dir !== 'E' && cn.dir !== 'S' && cn.dir !== 'W') continue;
        // direzione della città vicina vista da qui (opposta a quella del vicino)
        const dir: ConnectionDir = cn.dir === 'N' ? 'S' : cn.dir === 'S' ? 'N' : cn.dir === 'E' ? 'W' : 'E';
        const tiles: { row: number; col: number }[] = [];
        const seen = new Set<number>();
        for (const t of Array.isArray(cn.tiles) ? cn.tiles : []) {
          if (!t || !Number.isFinite(t.row) || !Number.isFinite(t.col)) continue;
          // tile del mondo del vicino → coordinate locali del nostro lotto
          const wrow = n.plot.y * SECTOR_H + Math.round(t.row);
          const wcol = n.plot.x * SECTOR_W + Math.round(t.col);
          const lrow = wrow - mine.y * SECTOR_H;
          const lcol = wcol - mine.x * SECTOR_W;
          let row = 0;
          let col = 0;
          if (dir === 'E' || dir === 'W') {
            if (lrow < 0 || lrow >= localH) continue;
            row = lrow;
            col = dir === 'E' ? localW - 1 : 0;
          } else {
            if (lcol < 0 || lcol >= localW) continue;
            row = dir === 'S' ? localH - 1 : 0;
            col = lcol;
          }
          const key = row * localW + col;
          if (seen.has(key)) continue;
          seen.add(key);
          tiles.push({ row, col });
        }
        if (!tiles.length) continue;
        incoming.push({
          dir,
          kind: cn.kind,
          neighborX: n.sector_x,
          neighborY: n.sector_y,
          neighborId: n.id,
          neighborName: n.name,
          tiles,
        });
      }
    }

    const payload: CityPayload = {
      id: row.id,
      name: row.name,
      sector_x: row.sector_x,
      sector_y: row.sector_y,
      plot_w: row.plot_w,
      plot_h: row.plot_h,
      region_id: row.region_id,
      region_name: row.region_name,
      seed: row.seed,
      data: row.data ? Buffer.from(row.data).toString('base64') : null,
      state: row.state ?? {},
      neighbors,
      incoming,
    };
    return Response.json(payload);
  } catch (e) {
    console.error('city get', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    const body = (await request.json().catch(() => null)) as { data?: unknown; state?: unknown } | null;
    if (!body || typeof body.data !== 'string' || !body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
      return Response.json({ error: 'Invalid save.' }, { status: 400 });
    }
    if (body.data.length > 4_000_000) return Response.json({ error: 'Save too large.' }, { status: 413 });
    const buf = Buffer.from(body.data, 'base64');
    if (buf.length === 0 || buf.length > 3_000_000) return Response.json({ error: 'Invalid save.' }, { status: 400 });
    const stateJson = JSON.stringify(body.state);
    if (stateJson.length > 200_000) return Response.json({ error: 'City state too large.' }, { status: 413 });
    const r = await query<{ updated_at: Date }>(
      `UPDATE cities c SET data = $1, state = $2::jsonb, updated_at = now()
       FROM regions r
       WHERE r.id = c.region_id AND c.id = $3 AND r.user_id = $4
       RETURNING c.updated_at`,
      [buf, stateJson, id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'City not found.' }, { status: 404 });
    return Response.json({ ok: true, updated_at: new Date(r.rows[0].updated_at).toISOString() });
  } catch (e) {
    console.error('city save', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    const r = await query<{ id: string }>(
      `DELETE FROM cities c USING regions r
       WHERE r.id = c.region_id AND c.id = $1 AND r.user_id = $2
       RETURNING c.id`,
      [id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'City not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('city delete', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
