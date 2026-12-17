import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Elimina uno snapshot dell'album della città (cap. 63-65). */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; snapId: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const { id, snapId } = await params;
    if (!UUID_RE.test(id) || !UUID_RE.test(snapId)) {
      return Response.json({ error: 'Invalid snapshot.' }, { status: 400 });
    }
    const r = await query<{ id: string }>(
      `DELETE FROM snapshots s USING cities c, regions r
       WHERE s.city_id = c.id AND c.region_id = r.id AND s.id = $1 AND s.city_id = $2 AND r.user_id = $3
       RETURNING s.id`,
      [snapId, id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'Snapshot not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('snapshot delete', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
