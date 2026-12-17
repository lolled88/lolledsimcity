import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import { freshCityState } from '@/game/persist';
import type { CityOptions } from '@/game/balance';


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Azzera una città: mappa e stato ripartono da zero (nome, settore e lotto restano). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    // le opzioni della città (sindaco, difficoltà, anno, grafica) restano dopo il reset
    const cur = await query<{ options: unknown }>(
      `SELECT c.state->'options' AS options FROM cities c JOIN regions r ON r.id = c.region_id
       WHERE c.id = $1 AND r.user_id = $2`,
      [id, user.id],
    );
    if (!cur.rows.length) return Response.json({ error: 'City not found.' }, { status: 404 });
    const prev = cur.rows[0].options;
    const state = freshCityState(prev && typeof prev === 'object' ? (prev as Partial<CityOptions>) : undefined);
    const r = await query<{ id: string }>(
      `UPDATE cities c SET data = NULL, state = $1::jsonb, updated_at = now()
       FROM regions r
       WHERE r.id = c.region_id AND c.id = $2 AND r.user_id = $3
       RETURNING c.id`,
      [JSON.stringify(state), id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'City not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('city reset', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
