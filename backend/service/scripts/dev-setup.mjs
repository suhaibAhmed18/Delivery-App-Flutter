// Local development only. Creates the service's login role on local Supabase
// with a fresh random password, and writes it into .env.
//   cd backend/service && node scripts/dev-setup.mjs
// Run it after `supabase start`, and again after `supabase db reset`.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const ROLE = 'delivery_service';
const ADMIN_URL =
  process.env.SUPABASE_DB_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

const admin = new URL(ADMIN_URL);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(admin.hostname)) {
  console.error('dev-setup only runs against a local Supabase.');
  process.exit(1);
}

// base64url only, so it can be quoted in DDL, which takes no bind parameters.
const password = randomBytes(24).toString('base64url');

const client = new pg.Client({ connectionString: ADMIN_URL });
await client.connect();
try {
  const { rowCount } = await client.query(
    'select 1 from pg_roles where rolname = $1',
    [ROLE],
  );
  await client.query(
    `${rowCount ? 'alter' : 'create'} role ${ROLE} login password '${password}'`,
  );
  // Members of service_api get its grants and its row-level security
  // policies, and nothing else.
  await client.query(`grant service_api to ${ROLE}`);
  // Set on the role: connection poolers refuse it as a connection parameter.
  await client.query(`alter role ${ROLE} set statement_timeout = '5s'`);
} finally {
  await client.end();
}

const serviceUrl = new URL(ADMIN_URL);
serviceUrl.username = ROLE;
serviceUrl.password = password;
const databaseLine = `DATABASE_URL=${serviceUrl.href}`;

const dir = join(import.meta.dirname, '..');
const envPath = join(dir, '.env');
const current = existsSync(envPath)
  ? readFileSync(envPath, 'utf8')
  : readFileSync(join(dir, '.env.example'), 'utf8');
const next = /^DATABASE_URL=.*$/m.test(current)
  ? current.replace(/^DATABASE_URL=.*$/m, databaseLine)
  : `${current.trimEnd()}\n${databaseLine}\n`;
writeFileSync(envPath, next, { mode: 0o600 });

console.log(`Role ${ROLE} is ready; its password is in backend/service/.env.`);
