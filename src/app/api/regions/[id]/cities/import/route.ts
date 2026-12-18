import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { MAX_PLOT, REGION_SECTORS, SECTOR_H, SECTOR_W } from '@/game/constants';
import { lotAt, regionLots } from '@/game/regionLots';
import { plotOf, plotsOverlap } from '@/lib/plots';
import { cleanSharedCityState, cityShareSize, type ExchangePayload } from '@/game/exchange';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Importa una città condivisa su Exchange in un lotto libero della regione
 * (cap. 30, WP-11): la mappa e lo stato arrivano dall'elemento condiviso, i
 * legami con i vicini della regione di origine vengono azzerati.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const regionId = Number((await params).id);
    if (!Number.isInteger(regionId) || regionId <= 0) return Response.json({ error: 'Invalid region.' }, { status: 400 });
    const reg = await query<{ id: number; seed: string }>('SELECT id, seed FROM regions WHERE id = $1 AND user_id = $2', [regionId, user.id]);
    if (!reg.rows.length) return Response.json({ error: 'Region not found.' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as { exchangeId?: unknown; sector_x?: unknown; sector_y?: unknown } | null;
    const exchangeId = typeof body?.exchangeId === 'string' ? body.exchangeId : '';
    if (!UUID_RE.test(exchangeId)) return Response.json({ error: 'Invalid shared city.' }, { status: 400 });
    const reqX = Number(body?.sector_x);
    const reqY = Number(body?.sector_y);
    if (!Number.isInteger(reqX) || !Number.isInteger(reqY) || reqX < 0 || reqY < 0 || reqX >= REGION_SECTORS || reqY >= REGION_SECTORS) {
      return Response.json({ error: 'Invalid sector.' }, { status: 400 });
    }
    const item = await query<{ id: string; name: string; payload: ExchangePayload }>(
      `SELECT id, name, payload FROM exchange WHERE id = $1 AND kind = 'city'`,
      [exchangeId],
    );
    if (!item.rows.length) return Response.json({ error: 'Shared city not found.' }, { status: 404 });
    const shared = item.rows[0];
    const payload = shared.payload ?? {};
    const lot = lotAt(regionLots(reg.rows[0].seed), reqX, reqY);
    if (!lot) return Response.json({ error: 'This sector is not part of any city lot.' }, { status: 400 });
    const plotW = Number(payload.plotW);
    const plotH = Number(payload.plotH);
    if (!Number.isInteger(plotW) || !Number.isInteger(plotH) || plotW !== lot.w || plotH !== lot.h ||
        plotW < 1 || plotH < 1 || plotW > MAX_PLOT || plotH > MAX_PLOT) {
      return Response.json({ error: `The shared city needs a lot of ${plotW}×${plotH} sectors.` }, { status: 400 });
    }
    const blob = typeof payload.blob === 'string' ? payload.blob : '';
    if (!blob) return Response.json({ error: 'Shared city data is invalid.' }, { status: 400 });
    const size = await cityShareSize(blob);
    if (!size || size.width !== plotW * SECTOR_W || size.height !== plotH * SECTOR_H) {
      return Response.json({ error: 'Shared city data is invalid.' }, { status: 400 });
    }
    const existing = await query<{ sector_x: number; sector_y: number; plot_w: number; plot_h: number }>(
      'SELECT sector_x, sector_y, plot_w, plot_h FROM cities WHERE region_id = $1', [regionId],
    );
    const mine = { x: lot.x, y: lot.y, w: lot.w, h: lot.h };
    if (existing.rows.some((r) => plotsOverlap(mine, plotOf(r)))) {
      return Response.json({ error: 'This area of the region already has a city.' }, { status: 409 });
    }
    const id = randomUUID();
    const name = shared.name.trim().slice(0, 40) || 'Shared city';
    const state = cleanSharedCityState(payload.state);
    const buf = Buffer.from(blob, 'base64');
    try {
      await query(
        'INSERT INTO cities (id, region_id, sector_x, sector_y, plot_w, plot_h, name, data, state) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)',
        [id, regionId, lot.x, lot.y, plotW, plotH, name, buf, JSON.stringify(state)],
      );
    } catch (e) {
      if ((e as { code?: string }).code === '23505') return Response.json({ error: 'This sector already has a city.' }, { status: 409 });
      throw e;
    }
    await query('UPDATE exchange SET downloads = downloads + 1 WHERE id = $1', [exchangeId]);
    return Response.json({ city: { id, name, sector_x: lot.x, sector_y: lot.y, plot_w: plotW, plot_h: plotH } });
  } catch (e) {
    console.error('city import', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
