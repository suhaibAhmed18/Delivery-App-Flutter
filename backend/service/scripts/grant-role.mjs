// Local development only. Gives a signed-up user a role on local Supabase.
//   cd backend/service
//   node scripts/grant-role.mjs <email> <role> [storeId]
// Merchant roles need the store; other roles take none. The seed's demo
// restaurant is 5eed0000-0000-4000-8000-000000000201.
import pg from 'pg';

const ROLES = [
  'customer',
  'courier',
  'merchant_owner',
  'merchant_staff',
  'support',
  'admin',
];
const [email, role, storeId = null] = process.argv.slice(2);
if (!email || !ROLES.includes(role)) {
  console.error(
    `Usage: node scripts/grant-role.mjs <email> <${ROLES.join('|')}> [storeId]`,
  );
  process.exit(1);
}

const ADMIN_URL =
  process.env.SUPABASE_DB_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(ADMIN_URL).hostname)
) {
  console.error('grant-role only runs against a local Supabase.');
  process.exit(1);
}

const client = new pg.Client({ connectionString: ADMIN_URL });
await client.connect();
try {
  const { rows } = await client.query(
    `insert into public.role_assignments (user_id, role, store_id)
     select id, $2, $3 from auth.users where lower(email) = lower($1)
     on conflict on constraint role_assignments_unique do nothing
     returning id`,
    [email, role, storeId],
  );
  const { rowCount: found } = await client.query(
    'select 1 from auth.users where lower(email) = lower($1)',
    [email],
  );
  if (!found) {
    console.error('No user with that email. Sign up in an app first.');
    process.exitCode = 1;
  } else {
    console.log(rows.length ? `Granted ${role}.` : `Already had ${role}.`);
  }
} finally {
  await client.end();
}
