import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { freshCityState } from '@/game/persist';


export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database non configurato (DATABASE_URL mancante).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const regionId = Number((await params).id);
    if (!Number.isInteger(regionId) || regionId <= 0) return Response.json({ error: 'Regione non valida.' }, { status: 400 });
    const reg = await query<{ id: number }>('SELECT id FROM regions WHERE id = $1 AND user_id = $2', [regionId, user.id]);
    if (!reg.rows.length) return Response.json({ error: 'Regione non trovata.' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as { name?: unknown; sector_x?: unknown; sector_y?: unknown } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const sx = Number(body?.sector_x);
    const sy = Number(body?.sector_y);
    if (name.length < 1 || name.length > 40) return Response.json({ error: 'Il nome della città deve avere 1-40 caratteri.' }, { status: 400 });
    if (!Number.isInteger(sx) || !Number.isInteger(sy) || sx < 0 || sy < 0 || sx >= 16 || sy >= 16) {
      return Response.json({ error: 'Settore non valido.' }, { status: 400 });
    }
    const id = randomUUID();
    const state = freshCityState();
    try {
      await query(
        'INSERT INTO cities (id, region_id, sector_x, sector_y, name, data, state) VALUES ($1, $2, $3, $4, $5, NULL, $6::jsonb)',
        [id, regionId, sx, sy, name, JSON.stringify(state)],
      );
    } catch (e) {
      if ((e as { code?: string }).code === '23505') return Response.json({ error: 'Questo settore ha già una città.' }, { status: 409 });
      throw e;
    }
    return Response.json({ city: { id, name, sector_x: sx, sector_y: sy } });
  } catch (e) {
    console.error('city create', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
