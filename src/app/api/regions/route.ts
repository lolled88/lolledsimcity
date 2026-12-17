import { connection } from 'next/server';
import { randomBytes } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { RegionSummary } from '@/lib/apiTypes';
import { DEFAULT_REGION_OPTIONS, encodeRegionSeed, type RegionOptions } from '@/game/terrain';

const OPTION_KEYS = ['relief', 'water', 'river', 'trees', 'snow'] as const;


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
    const body = (await request.json().catch(() => null)) as { name?: unknown; options?: unknown } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 50) return Response.json({ error: 'Region name must be 2-50 characters.' }, { status: 400 });
    // wizard di creazione (stile SimCity 3000): rilievo, acqua, fiume, alberi e neve
    let options: RegionOptions | undefined;
    if (body?.options !== undefined && body?.options !== null) {
      if (typeof body.options !== 'object' || Array.isArray(body.options)) {
        return Response.json({ error: 'Invalid region options.' }, { status: 400 });
      }
      const raw = body.options as Record<string, unknown>;
      const opts: RegionOptions = { ...DEFAULT_REGION_OPTIONS };
      for (const k of OPTION_KEYS) {
        const v = raw[k];
        if (v === undefined) continue;
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
          return Response.json({ error: 'Region options must be numbers between 0 and 1.' }, { status: 400 });
        }
        opts[k] = v;
      }
      options = opts;
    }
    // seed più lungo (64 bit): nuova randomizzazione di terreno e lotti a ogni regione;
    // le opzioni del wizard sono codificate nel seed, così il terreno le rilegge
    const base = randomBytes(8).toString('hex');
    const seed = options ? encodeRegionSeed(base, options) : base;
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
