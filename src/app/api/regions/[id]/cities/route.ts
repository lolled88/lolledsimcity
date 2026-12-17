import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { freshCityState } from '@/game/persist';
import { parseCityOptions, type CityOptions } from '@/game/balance';
import { MAX_LOT_AREA, MAX_PLOT, REGION_SECTORS } from '@/game/constants';
import { lotAt, regionLots } from '@/game/regionLots';
import { plotOf, plotsOverlap } from '@/lib/plots';


export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const regionId = Number((await params).id);
    if (!Number.isInteger(regionId) || regionId <= 0) return Response.json({ error: 'Invalid region.' }, { status: 400 });
    const reg = await query<{ id: number; seed: string }>('SELECT id, seed FROM regions WHERE id = $1 AND user_id = $2', [regionId, user.id]);
    if (!reg.rows.length) return Response.json({ error: 'Region not found.' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as {
      name?: unknown; sector_x?: unknown; sector_y?: unknown; plot_w?: unknown; plot_h?: unknown; options?: unknown;
    } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const reqX = Number(body?.sector_x);
    const reqY = Number(body?.sector_y);
    if (name.length < 1 || name.length > 40) return Response.json({ error: 'City name must be 1-40 characters.' }, { status: 400 });
    if (!Number.isInteger(reqX) || !Number.isInteger(reqY) || reqX < 0 || reqY < 0 || reqX >= REGION_SECTORS || reqY >= REGION_SECTORS) {
      return Response.json({ error: 'Invalid sector.' }, { status: 400 });
    }
    // il lotto è già disegnato sulla regione: si fonda la città dentro quel lotto, non si sceglie la misura
    const lot = lotAt(regionLots(reg.rows[0].seed), reqX, reqY);
    if (!lot) return Response.json({ error: 'This sector is not part of any city lot.' }, { status: 400 });
    if (body?.plot_w !== undefined || body?.plot_h !== undefined) {
      const pw = Number(body?.plot_w);
      const ph = Number(body?.plot_h);
      if (!Number.isInteger(pw) || !Number.isInteger(ph)) {
        return Response.json({ error: 'Invalid city plot size.' }, { status: 400 });
      }
      if (pw !== lot.w || ph !== lot.h) {
        return Response.json({ error: 'The city lot size comes from the region layout.' }, { status: 400 });
      }
    }
    const sx = lot.x;
    const sy = lot.y;
    const pw = lot.w;
    const ph = lot.h;
    if (!Number.isInteger(pw) || !Number.isInteger(ph) || pw < 1 || ph < 1 || pw > MAX_PLOT || ph > MAX_PLOT || pw * ph > MAX_LOT_AREA) {
      return Response.json({ error: 'Invalid city plot size.' }, { status: 400 });
    }
    if (sx + pw > REGION_SECTORS || sy + ph > REGION_SECTORS) {
      return Response.json({ error: 'The city lot does not fit in the region.' }, { status: 400 });
    }
    // opzioni della nuova città (sindaco, difficoltà, anno, disastri, auto budget, grafica)
    let options: CityOptions | undefined;
    if (body?.options !== undefined) {
      const parsed = parseCityOptions(body.options);
      if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
      options = parsed.options;
    }
    // il lotto non deve sovrapporsi ad altre città (anche se il settore iniziale è libero)
    // il lotto non deve sovrapporsi ad altre città (anche se il settore iniziale è libero)
    const existing = await query<{ sector_x: number; sector_y: number; plot_w: number; plot_h: number }>(
      'SELECT sector_x, sector_y, plot_w, plot_h FROM cities WHERE region_id = $1', [regionId],
    );
    const mine = { x: sx, y: sy, w: pw, h: ph };
    if (existing.rows.some((r) => plotsOverlap(mine, plotOf(r)))) {
      return Response.json({ error: 'This area of the region already has a city.' }, { status: 409 });
    }
    const id = randomUUID();
    const state = freshCityState(options);
    try {
      await query(
        'INSERT INTO cities (id, region_id, sector_x, sector_y, plot_w, plot_h, name, data, state) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8::jsonb)',
        [id, regionId, sx, sy, pw, ph, name, JSON.stringify(state)],
      );
    } catch (e) {
      if ((e as { code?: string }).code === '23505') return Response.json({ error: 'This sector already has a city.' }, { status: 409 });
      throw e;
    }
    return Response.json({ city: { id, name, sector_x: sx, sector_y: sy, plot_w: pw, plot_h: ph, options: state.options } });
  } catch (e) {
    console.error('city create', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
