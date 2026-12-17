import { connection } from 'next/server';
import { randomBytes } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { RegionSummary } from '@/lib/apiTypes';


export async function GET() {
  await connection();
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const r = await query<RegionSummary>(
      `SELECT r.id, r.name, r.seed, r.created_at,
              COUNT(c.id)::int AS cities,
              COALESCE(SUM((c.state->'stats'->>'population')::int), 0)::int AS population
       FROM regions r LEFT JOIN cities c ON c.region_id = r.id
       WHERE r.user_id = $1
       GROUP BY r.id
       ORDER BY r.created_at DESC`,
      [user.id],
    );
    return Response.json({ regions: r.rows });
  } catch (e) {
    console.error('regions list', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 50) return Response.json({ error: 'Region name must be 2-50 characters.' }, { status: 400 });
    // seed più lungo (64 bit): nuova randomizzazione di terreno e lotti a ogni regione
    const seed = randomBytes(8).toString('hex');
    const r = await query<RegionSummary>(
      'INSERT INTO regions (user_id, name, seed) VALUES ($1, $2, $3) RETURNING id, name, seed, created_at',
      [user.id, name, seed],
    );
    const region = r.rows[0];
    return Response.json({ region: { ...region, cities: 0, population: 0 } });
  } catch (e) {
    console.error('regions create', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
