import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { freshCityState } from '@/game/persist';
import { MAX_PLOT, REGION_SECTORS } from '@/game/constants';
import { plotOf, plotsOverlap } from '@/lib/plots';


export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const regionId = Number((await params).id);
    if (!Number.isInteger(regionId) || regionId <= 0) return Response.json({ error: 'Invalid region.' }, { status: 400 });
    const reg = await query<{ id: number }>('SELECT id FROM regions WHERE id = $1 AND user_id = $2', [regionId, user.id]);
    if (!reg.rows.length) return Response.json({ error: 'Region not found.' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as {
      name?: unknown; sector_x?: unknown; sector_y?: unknown; plot_w?: unknown; plot_h?: unknown;
    } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const sx = Number(body?.sector_x);
    const sy = Number(body?.sector_y);
    const pw = body?.plot_w === undefined ? 1 : Number(body.plot_w);
    const ph = body?.plot_h === undefined ? 1 : Number(body.plot_h);
    if (name.length < 1 || name.length > 40) return Response.json({ error: 'City name must be 1-40 characters.' }, { status: 400 });
    if (!Number.isInteger(sx) || !Number.isInteger(sy) || sx < 0 || sy < 0 || sx >= REGION_SECTORS || sy >= REGION_SECTORS) {
      return Response.json({ error: 'Invalid sector.' }, { status: 400 });
    }
    if (!Number.isInteger(pw) || !Number.isInteger(ph) || pw < 1 || ph < 1 || pw > MAX_PLOT || ph > MAX_PLOT) {
      return Response.json({ error: 'Invalid city plot size.' }, { status: 400 });
    }
    if (sx + pw > REGION_SECTORS || sy + ph > REGION_SECTORS) {
      return Response.json({ error: 'The city lot does not fit in the region.' }, { status: 400 });
    }
    // il lotto non deve sovrapporsi ad altre città (anche se il settore iniziale è libero)
    const existing = await query<{ sector_x: number; sector_y: number; plot_w: number; plot_h: number }>(
      'SELECT sector_x, sector_y, plot_w, plot_h FROM cities WHERE region_id = $1', [regionId],
    );
    const mine = { x: sx, y: sy, w: pw, h: ph };
    if (existing.rows.some((r) => plotsOverlap(mine, plotOf(r)))) {
      return Response.json({ error: 'This area of the region already has a city.' }, { status: 409 });
    }
    const id = randomUUID();
    const state = freshCityState();
    try {
      await query(
        'INSERT INTO cities (id, region_id, sector_x, sector_y, plot_w, plot_h, name, data, state) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8::jsonb)',
        [id, regionId, sx, sy, pw, ph, name, JSON.stringify(state)],
      );
    } catch (e) {
      if ((e as { code?: string }).code === '23505') return Response.json({ error: 'This sector already has a city.' }, { status: 409 });
      throw e;
    }
    return Response.json({ city: { id, name, sector_x: sx, sector_y: sy, plot_w: pw, plot_h: ph } });
  } catch (e) {
    console.error('city create', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
