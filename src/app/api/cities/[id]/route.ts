import { connection } from 'next/server';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { CityNeighbor, CityPayload } from '@/lib/apiTypes';
import type { CityState } from '@/game/persist';


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface CityFullRow {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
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
  if (!hasDb()) return Response.json({ error: 'Database non configurato (DATABASE_URL mancante).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Città non valida.' }, { status: 400 });
    const r = await query<CityFullRow>(
      `SELECT c.id, c.name, c.sector_x, c.sector_y, c.data, c.state, c.updated_at,
              r.id AS region_id, r.name AS region_name, r.seed, r.user_id
       FROM cities c JOIN regions r ON r.id = c.region_id
       WHERE c.id = $1`,
      [id],
    );
    const row = r.rows[0];
    if (!row || row.user_id !== user.id) return Response.json({ error: 'Città non trovata.' }, { status: 404 });

    const near = await query<{ sector_x: number; sector_y: number; last_flow: unknown }>(
      `SELECT sector_x, sector_y, state->'lastFlow' AS last_flow
       FROM cities WHERE region_id = $1 AND id <> $2`,
      [row.region_id, row.id],
    );
    const neighbors: CityNeighbor[] = near.rows
      .filter((n) => Math.abs(n.sector_x - row.sector_x) + Math.abs(n.sector_y - row.sector_y) === 1)
      .map((n) => ({ sector_x: n.sector_x, sector_y: n.sector_y, lastFlow: (n.last_flow as CityNeighbor['lastFlow']) ?? null }));

    const payload: CityPayload = {
      id: row.id,
      name: row.name,
      sector_x: row.sector_x,
      sector_y: row.sector_y,
      region_id: row.region_id,
      region_name: row.region_name,
      seed: row.seed,
      data: row.data ? Buffer.from(row.data).toString('base64') : null,
      state: row.state ?? {},
      neighbors,
    };
    return Response.json(payload);
  } catch (e) {
    console.error('city get', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database non configurato (DATABASE_URL mancante).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Città non valida.' }, { status: 400 });
    const body = (await request.json().catch(() => null)) as { data?: unknown; state?: unknown } | null;
    if (!body || typeof body.data !== 'string' || !body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
      return Response.json({ error: 'Salvataggio non valido.' }, { status: 400 });
    }
    if (body.data.length > 4_000_000) return Response.json({ error: 'Salvataggio troppo grande.' }, { status: 413 });
    const buf = Buffer.from(body.data, 'base64');
    if (buf.length === 0 || buf.length > 3_000_000) return Response.json({ error: 'Salvataggio non valido.' }, { status: 400 });
    const stateJson = JSON.stringify(body.state);
    if (stateJson.length > 200_000) return Response.json({ error: 'Stato città troppo grande.' }, { status: 413 });
    const r = await query<{ updated_at: Date }>(
      `UPDATE cities c SET data = $1, state = $2::jsonb, updated_at = now()
       FROM regions r
       WHERE r.id = c.region_id AND c.id = $3 AND r.user_id = $4
       RETURNING c.updated_at`,
      [buf, stateJson, id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'Città non trovata.' }, { status: 404 });
    return Response.json({ ok: true, updated_at: new Date(r.rows[0].updated_at).toISOString() });
  } catch (e) {
    console.error('city save', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
