import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import { MAX_PLOT, REGION_SECTORS } from '@/game/constants';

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
  sector_x smallint NOT NULL CHECK (sector_x >= 0 AND sector_x < ${REGION_SECTORS}),
  sector_y smallint NOT NULL CHECK (sector_y >= 0 AND sector_y < ${REGION_SECTORS}),
  plot_w smallint NOT NULL DEFAULT 1 CHECK (plot_w >= 1 AND plot_w <= ${MAX_PLOT}),
  plot_h smallint NOT NULL DEFAULT 1 CHECK (plot_h >= 1 AND plot_h <= ${MAX_PLOT}),
  name text NOT NULL,
  data bytea,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (region_id, sector_x, sector_y)
);
CREATE INDEX IF NOT EXISTS cities_region_idx ON cities(region_id);
CREATE TABLE IF NOT EXISTS snapshots (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data bytea NOT NULL,
  caption text NOT NULL DEFAULT '',
  size text NOT NULL DEFAULT 'medium',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS snapshots_city_idx ON snapshots(city_id);
CREATE TABLE IF NOT EXISTS exchange (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('city', 'scenario', 'building')),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  payload jsonb NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  downloads integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exchange_kind_idx ON exchange(kind, created_at DESC);
CREATE INDEX IF NOT EXISTS exchange_user_idx ON exchange(user_id);
CREATE INDEX IF NOT EXISTS exchange_created_idx ON exchange(created_at DESC);
DO $$
BEGIN
  ALTER TABLE cities ADD COLUMN IF NOT EXISTS plot_w smallint NOT NULL DEFAULT 1;
  ALTER TABLE cities ADD COLUMN IF NOT EXISTS plot_h smallint NOT NULL DEFAULT 1;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cities_sector_x_check' AND pg_get_constraintdef(oid) LIKE '%< ${REGION_SECTORS}%') THEN
    ALTER TABLE cities DROP CONSTRAINT IF EXISTS cities_sector_x_check;
    ALTER TABLE cities ADD CONSTRAINT cities_sector_x_check CHECK (sector_x >= 0 AND sector_x < ${REGION_SECTORS});
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cities_sector_y_check' AND pg_get_constraintdef(oid) LIKE '%< ${REGION_SECTORS}%') THEN
    ALTER TABLE cities DROP CONSTRAINT IF EXISTS cities_sector_y_check;
    ALTER TABLE cities ADD CONSTRAINT cities_sector_y_check CHECK (sector_y >= 0 AND sector_y < ${REGION_SECTORS});
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cities_plot_w_check' AND pg_get_constraintdef(oid) LIKE '%<= ${MAX_PLOT}%') THEN
    ALTER TABLE cities DROP CONSTRAINT IF EXISTS cities_plot_w_check;
    ALTER TABLE cities ADD CONSTRAINT cities_plot_w_check CHECK (plot_w >= 1 AND plot_w <= ${MAX_PLOT});
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cities_plot_h_check' AND pg_get_constraintdef(oid) LIKE '%<= ${MAX_PLOT}%') THEN
    ALTER TABLE cities DROP CONSTRAINT IF EXISTS cities_plot_h_check;
    ALTER TABLE cities ADD CONSTRAINT cities_plot_h_check CHECK (plot_h >= 1 AND plot_h <= ${MAX_PLOT});
  END IF;
END $$;
`;

async function createSchema() {
  await getPool().query(SCHEMA);
}

/**
 * Frammento SQL idempotente per aggiungere una colonna se manca: serve ai WP
 * successivi (exchange, snapshot, salvataggi) e allo schema già creato.
 */
export function addColumnIfMissing(table: string, column: string, type: string): string {
  return `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type};`;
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
    return 'Database unreachable: check DATABASE_URL.';
  }
  return 'Database error. Try again later.';
}
