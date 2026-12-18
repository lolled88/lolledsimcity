import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import type { ExchangeItem, ExchangeKind, ExchangePayload, ExchangeSummary } from '@/game/exchange';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ExchangeFullRow {
  id: string;
  kind: ExchangeKind;
  name: string;
  description: string;
  payload: ExchangePayload;
  summary: ExchangeSummary;
  downloads: number;
  created_at: Date;
  author: string;
  mine: boolean;
}

/**
 * Dettaglio di un elemento di Exchange con il contenuto da scaricare; con
 * `?count=1` aumenta il contatore dei download.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid item.' }, { status: 400 });
    const r = await query<ExchangeFullRow>(
      `SELECT e.id, e.kind, e.name, e.description, e.payload, e.summary, e.downloads, e.created_at,
              u.name AS author, (e.user_id = $2) AS mine
       FROM exchange e JOIN users u ON u.id = e.user_id
       WHERE e.id = $1`,
      [id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'Item not found.' }, { status: 404 });
    const row = r.rows[0];
    let downloads = row.downloads;
    if (new URL(request.url).searchParams.get('count') === '1') {
      const upd = await query<{ downloads: number }>(
        'UPDATE exchange SET downloads = downloads + 1 WHERE id = $1 RETURNING downloads',
        [id],
      );
      if (upd.rows.length) downloads = upd.rows[0].downloads;
    }
    const item: ExchangeItem & { payload: ExchangePayload } = {
      id: row.id,
      kind: row.kind,
      name: row.name,
      description: row.description,
      summary: row.summary ?? { detail: '' },
      downloads,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      author: row.author,
      mine: row.mine,
      payload: row.payload ?? {},
    };
    return Response.json({ item });
  } catch (e) {
    console.error('exchange get', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

/** Elimina un elemento di Exchange (solo chi lo ha caricato). */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const id = (await params).id;
    if (!UUID_RE.test(id)) return Response.json({ error: 'Invalid item.' }, { status: 400 });
    const r = await query<{ id: string }>(
      'DELETE FROM exchange WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, user.id],
    );
    if (!r.rows.length) return Response.json({ error: 'Item not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('exchange delete', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
