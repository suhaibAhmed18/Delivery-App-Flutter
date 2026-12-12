import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const MIGRATIONS_DIR = join(
  import.meta.dirname,
  '../../../supabase/migrations',
);
const SHIM = join(import.meta.dirname, 'supabase-shim.sql');

function serverUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Run scripts/test-db-local.sh, or point it at a disposable Postgres 17+ server where this user can create databases and roles.',
    );
  }
  return url;
}

async function withClient<T>(
  url: string,
  fn: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface TestDatabase {
  readonly url: string;
  drop(): Promise<void>;
}

// Roles belong to the whole server, not one database, so two test files
// setting up at once would both see a role missing and both create it. They
// take turns under this lock, held on the server's own database.
const SETUP_LOCK = 70_420_001;

/** A fresh database with the shim and every migration applied, in order. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const url = new URL(serverUrl());
  url.pathname = `/${name}`;

  // The lock is released when the admin connection closes.
  await withClient(serverUrl(), async (admin) => {
    await admin.query('select pg_advisory_lock($1)', [SETUP_LOCK]);
    await admin.query(`create database ${name}`);
    await withClient(url.toString(), async (client) => {
      await client.query(readFileSync(SHIM, 'utf8'));
      const migrations = readdirSync(MIGRATIONS_DIR)
        .filter((f) => f.endsWith('.sql'))
        .sort();
      for (const file of migrations) {
        await client.query(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
      }
    });
  });

  return {
    url: url.toString(),
    drop: () =>
      withClient(serverUrl(), async (admin) => {
        await admin.query(`drop database if exists ${name} with (force)`);
      }),
  };
}

/**
 * Runs `fn` inside a transaction as a client role, the way the Supabase API
 * would, then rolls back.
 */
export async function asClient<T>(
  client: pg.Client,
  role: 'anon' | 'authenticated',
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query('begin');
  try {
    await client.query(`set local role ${role}`);
    const claims = userId ? { sub: userId, role } : { role };
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(claims),
    ]);
    return await fn();
  } finally {
    await client.query('rollback');
  }
}

/** The SQLSTATE of a failed query, or null if it succeeded. */
export async function sqlState(
  promise: Promise<unknown>,
): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'unknown';
  }
}
