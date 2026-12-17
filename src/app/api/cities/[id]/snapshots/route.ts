import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const SIZES = ['small', 'medium', 'large'] as const;
const MAX_DATA = 900_000;
const MAX_CAPTION = 80;
const MAX_SNAP = 40;

interface SnapRow {
  id: string;
  caption: string;
  size: string;
  created_at: Date;
  data?: Buffer;
}

async function ownsCity(cityId: string, userId: string): Promise<boolean> {
  const r = await query<{ id: string }>(
    `SELECT c.id FROM cities c JOIN regions r ON r.id = c.region_id WHERE c.id = $1 AND r.user_id = $2`,
    [cityId, userId],
  );
  return r.rows.length > 0;
}

/** Album degli snapshot della città (cap. 63-65): elenco cronologico, dal più recente. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    if (!(await ownsCity(id, user.id))) return Response.json({ error: 'City not found.' }, { status: 404 });
    const r = await query<SnapRow>(
      `SELECT id, caption, size, created_at, data FROM snapshots WHERE city_id = $1 AND user_id = $2
       ORDER BY created_at DESC LIMIT ${MAX_SNAP}`,
      [id, user.id],
    );
    return Response.json({
      snapshots: r.rows.map((s) => ({
        id: s.id,
        caption: s.caption,
        size: s.size,
        created_at: s.created_at,
        data: s.data ? Buffer.from(s.data).toString('base64') : '',
      })),
    });
  } catch (e) {
    console.error('snapshots list', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

/** Salva uno snapshot (immagine JPEG/PNG in base64) con didascalia e misura. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid city.' }, { status: 400 });
    const body = (await request.json().catch(() => null)) as { data?: unknown; caption?: unknown; size?: unknown } | null;
    if (!body || typeof body.data !== 'string' || !BASE64_RE.test(body.data)) {
      return Response.json({ error: 'Snapshot image is missing or invalid.' }, { status: 400 });
    }
    if (body.data.length > MAX_DATA) return Response.json({ error: 'Snapshot is too large.' }, { status: 413 });
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, MAX_CAPTION) : '';
    const size = typeof body.size === 'string' && (SIZES as readonly string[]).includes(body.size) ? body.size : 'medium';
    if (!(await ownsCity(id, user.id))) return Response.json({ error: 'City not found.' }, { status: 404 });
    const snapId = randomUUID();
    const buf = Buffer.from(body.data, 'base64');
    if (buf.length === 0 || buf.length > MAX_DATA) {
      return Response.json({ error: 'Snapshot is too large.' }, { status: 413 });
    }
    const r = await query<SnapRow>(
      `INSERT INTO snapshots (id, city_id, user_id, data, caption, size) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, caption, size, created_at`,
      [snapId, id, user.id, buf, caption, size],
    );
    return Response.json({
      snapshot: {
        id: r.rows[0].id,
        caption: r.rows[0].caption,
        size: r.rows[0].size,
        created_at: r.rows[0].created_at,
        data: body.data,
      },
    });
  } catch (e) {
    console.error('snapshot save', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
