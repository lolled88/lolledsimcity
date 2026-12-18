import { randomUUID } from 'node:crypto';
import { query, dbErrorMessage, hasDb } from '@/lib/db';
import { getCurrentUser, unauthorized } from '@/lib/auth';
import {
  EXCHANGE_LIMITS, cleanExchangeQuery, likePattern, validateExchangeUpload,
  type ExchangeItem, type ExchangeKind, type ExchangeSummary,
} from '@/game/exchange';

interface ExchangeRow {
  id: string;
  kind: ExchangeKind;
  name: string;
  description: string;
  summary: ExchangeSummary;
  downloads: number;
  created_at: Date;
  author: string;
  mine: boolean;
  total?: string | number;
}

/**
 * Exchange (cap. 30, WP-11): elenco degli elementi condivisi con ricerca,
 * filtro per tipo e pagina. Visibile a ogni sindaco che ha fatto l'accesso.
 */
export async function GET(request: Request) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const url = new URL(request.url);
    const { kind, q, page } = cleanExchangeQuery({
      kind: url.searchParams.get('kind'),
      q: url.searchParams.get('q'),
      page: url.searchParams.get('page'),
    });
    const limit = EXCHANGE_LIMITS.pageSize;
    const offset = (page - 1) * limit;
    const pattern = likePattern(q);
    const r = await query<ExchangeRow>(
      `SELECT e.id, e.kind, e.name, e.description, e.summary, e.downloads, e.created_at,
              u.name AS author, (e.user_id = $1) AS mine, COUNT(*) OVER() AS total
       FROM exchange e JOIN users u ON u.id = e.user_id
       WHERE ($2::text IS NULL OR e.kind = $2)
         AND ($3::text = '' OR e.name ILIKE $5 OR e.description ILIKE $5)
       ORDER BY e.created_at DESC
       LIMIT $4 OFFSET $6`,
      [user.id, kind, q, limit, pattern, offset],
    );
    const total = r.rows.length ? Number(r.rows[0].total ?? 0) : 0;
    const items: ExchangeItem[] = r.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      description: row.description,
      summary: row.summary ?? { detail: '' },
      downloads: row.downloads,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      author: row.author,
      mine: row.mine,
    }));
    return Response.json({ items, page, pageSize: limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) {
    console.error('exchange list', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}

/** Carica un elemento su Exchange (città, scenario o edificio) con nome e descrizione. */
export async function POST(request: Request) {
  if (!hasDb()) return Response.json({ error: 'Database not configured (DATABASE_URL missing).' }, { status: 503 });
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const body = (await request.json().catch(() => null)) as unknown;
    const checked = await validateExchangeUpload(body);
    if (!checked.ok || !checked.item) return Response.json({ error: checked.message ?? 'Invalid upload.' }, { status: 400 });
    // limite di caricamenti per utente nelle ultime ore
    const recent = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM exchange WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
      [user.id],
    );
    if (recent.rows[0].n >= EXCHANGE_LIMITS.uploadsPerHour) {
      return Response.json({ error: 'Too many uploads this hour: try again later.' }, { status: 429 });
    }
    const id = randomUUID();
    const item = checked.item;
    const r = await query<{ created_at: Date }>(
      `INSERT INTO exchange (id, user_id, kind, name, description, payload, summary)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
       RETURNING created_at`,
      [id, user.id, item.kind, item.name, item.description, JSON.stringify(item.payload), JSON.stringify(item.summary)],
    );
    return Response.json({
      item: {
        id, kind: item.kind, name: item.name, description: item.description, summary: item.summary,
        downloads: 0,
        created_at: r.rows[0].created_at instanceof Date ? r.rows[0].created_at.toISOString() : String(r.rows[0].created_at),
        author: user.name, mine: true,
      },
    });
  } catch (e) {
    console.error('exchange upload', e);
    return Response.json({ error: dbErrorMessage(e) }, { status: 500 });
  }
}
