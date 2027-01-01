import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'

export const SCHEMA_SQL = fs.readFileSync(
  path.resolve(__dirname, '../../supabase/schema.sql'),
  'utf8'
)

export const USER_A = '00000000-0000-0000-0000-00000000000a'
export const USER_B = '00000000-0000-0000-0000-00000000000b'
export const USER_X = '00000000-0000-0000-0000-0000000000cc'
export const USER_NO_PROFILE = '00000000-0000-0000-0000-0000000000dd'

interface QueryOutcome<T = Record<string, unknown>> {
  ok: true
  rows: T[]
  affected: number
}

interface QueryFailure {
  ok: false
  error: string
}

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { uuid_ossp } })
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id UUID PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.uid', true), '')::UUID
    $$;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    CREATE PUBLICATION supabase_realtime;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    INSERT INTO auth.users VALUES ('${USER_A}'), ('${USER_B}'), ('${USER_X}'), ('${USER_NO_PROFILE}');
  `)
  return db
}

export async function runAs<T = Record<string, unknown>>(
  db: PGlite,
  uid: string | null,
  query: string,
  role: 'authenticated' | 'anon' = 'authenticated'
): Promise<QueryOutcome<T> | QueryFailure> {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.uid', '${uid ?? ''}', false);`)
  try {
    const result = await db.query<T>(query)
    return {
      ok: true,
      rows: result.rows,
      affected: result.affectedRows ?? 0,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.uid', '', false);`)
  }
}
