// Dry run of the 20261202 apply procedure on an in-process Postgres (PGlite), production-like:
// bootstrap + 20261130 only (20261201 is not applied in production).
// Order: preflight → migration → verify → rollback → preflight → migration again.
// Run: node scripts/dryrun-20261202.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);
await db.exec(read('supabase/naejipshorts-bootstrap.sql'));
await db.exec(read('supabase/migrations/20261130_njs_details_notifications.sql'));

async function report(label, file) {
  const results = await db.exec(read(file));
  const table = results.find((r) => r.fields?.some((f) => f.name === '항목'));
  const failed = table.rows.filter((r) => !r.ok);
  console.log(`\n[${label}] ${file}: ${table.rows.length - failed.length}/${table.rows.length} ok`);
  failed.forEach((r) => console.log(`   not ok: ${r.항목} (기대 ${r.기대값}, 실제 ${r.실제값})`));
  return failed.length;
}

let problems = 0;
problems += await report('1. 적용 전 점검', 'supabase/njs-20261202-preflight.sql');
await db.exec(read('supabase/migrations/20261202_njs_soft_delete_push.sql'));
console.log('\n[2. 마이그레이션] 20261202 적용 완료');
problems += await report('3. 적용 후 확인', 'supabase/njs-20261202-verify.sql');
const rerun = await db.exec(read('supabase/migrations/20261202_njs_soft_delete_push.sql')).then(
  () => 'applied twice (unexpected)',
  async (e) => {
    await db.exec('rollback'); // the SQL Editor rolls the failed run back the same way
    return `rejected as expected: ${e.message.split('\n')[0]}`;
  },
);
if (rerun.startsWith('applied')) problems++;
console.log(`\n[3b. 두 번 실행 방지] ${rerun}`);
const preAfter = await report('3c. 적용 후 다시 점검 (적용됨을 알아봐야 함)', 'supabase/njs-20261202-preflight.sql');
if (preAfter === 0) problems++;
await db.exec(read('supabase/njs-20261202-rollback.sql'));
console.log('\n[4. 되돌리기] 완료');
problems += await report('5. 되돌린 뒤 점검 (다시 적용 가능해야 함)', 'supabase/njs-20261202-preflight.sql');
await db.exec(read('supabase/migrations/20261202_njs_soft_delete_push.sql'));
problems += await report('6. 다시 적용 후 확인', 'supabase/njs-20261202-verify.sql');
console.log(problems ? `\nFAILED (${problems})` : '\nALL GOOD');
process.exit(problems ? 1 : 0);
