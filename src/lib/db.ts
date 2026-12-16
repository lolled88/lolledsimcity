import { Pool, type QueryResult, type QueryResultRow } from 'pg';

// ---------------------------------------------------------------------------
// Postgres (Neon / Supabase / Vercel Marketplace). Il pool è riusato tra le
// richieste dello stesso processo serverless; lo schema viene creato al primo
// uso, così il deploy non richiede migrazioni esterne.
// ---------------------------------------------------------------------------

interface GlobalWithDb {
  __scPool?: Pool;
  __scSchema?: Promise<void>;
}

const g = globalThis as unknown as GlobalWithDb;

export function hasDb(): boolean {
  return !!process.env.DATABASE_URL;
}

function getPool(): Pool {
  if (g.__scPool) return g.__scPool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Database non configurato (DATABASE_URL mancante)');
  const local = /@(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
  const ssl = local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: false };
  g.__scPool = new Pool({
    connectionString: url,
    ssl,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  return g.__scPool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE TABLE IF NOT EXISTS regions (
  id serial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  seed text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS regions_user_idx ON regions(user_id);
CREATE TABLE IF NOT EXISTS cities (
  id uuid PRIMARY KEY,
  region_id integer NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  sector_x smallint NOT NULL CHECK (sector_x >= 0 AND sector_x < 16),
  sector_y smallint NOT NULL CHECK (sector_y >= 0 AND sector_y < 16),
  name text NOT NULL,
  data bytea,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (region_id, sector_x, sector_y)
);
CREATE INDEX IF NOT EXISTS cities_region_idx ON cities(region_id);
`;

async function createSchema() {
  await getPool().query(SCHEMA);
}

export function ready(): Promise<void> {
  if (!g.__scSchema) {
    g.__scSchema = createSchema().catch((e) => {
      g.__scSchema = undefined;
      throw e;
    });
  }
  return g.__scSchema;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
  await ready();
  return getPool().query<T>(text, params);
}

export function dbErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || code === '28P01' || code === '3D000') {
    return 'Database non raggiungibile: controlla DATABASE_URL.';
  }
  return 'Errore del database. Riprova più tardi.';
}
