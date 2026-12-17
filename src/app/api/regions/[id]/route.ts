import { connection } from 'next/server';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { RegionCitySummary, RegionDetail } from '@/lib/apiTypes';
import type { CityState } from '@/game/persist';
import { regionLots } from '@/game/regionLots';


interface CityRow {
  id: string;
  name: string;
  sector_x: number;
  sector_y: number;
  plot_w: number;
  plot_h: number;
  updated_at: Date;
  state: Partial<CityState> | null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ error: 'Invalid region.' }, { status: 400 });
    const reg = await query<{ id: number; name: string; seed: string }>(
      'SELECT id, name, seed FROM regions WHERE id = $1 AND user_id = $2',
      [id, user.id],
    );
    if (!reg.rows.length) return Response.json({ error: 'Region not found.' }, { status: 404 });
    const rows = await query<CityRow>(
      'SELECT id, name, sector_x, sector_y, plot_w, plot_h, updated_at, state FROM cities WHERE region_id = $1 ORDER BY sector_y, sector_x',
      [id],
    );
    const cities: RegionCitySummary[] = rows.rows.map((c) => {
      const st = c.state ?? {};
      const stats = st.stats;
      return {
        id: c.id,
        name: c.name,
        sector_x: c.sector_x,
        sector_y: c.sector_y,
        plot_w: c.plot_w,
        plot_h: c.plot_h,
        updated_at: new Date(c.updated_at).toISOString(),
        population: Number(stats?.population ?? 0),
        funds: Number(st.funds ?? 0),
        year: Number(st.year ?? 3000),
        month: Number(st.month ?? 0),
        lastFlow: st.lastFlow ?? null,
      };
    });
    const detail: RegionDetail = { region: reg.rows[0], cities, lots: regionLots(reg.rows[0].seed) };
    return Response.json(detail);
  } catch (e) {
    console.error('region detail', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ error: 'Invalid region.' }, { status: 400 });
    const r = await query<{ id: number }>('DELETE FROM regions WHERE id = $1 AND user_id = $2 RETURNING id', [id, user.id]);
    if (!r.rows.length) return Response.json({ error: 'Region not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('region delete', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
