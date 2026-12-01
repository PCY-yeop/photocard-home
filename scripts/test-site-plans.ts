// 단지배치도 여러 장 (migration 20261206_njs_site_plans.sql + sitePlansOf in src/types.ts), on in-process Postgres (PGlite).
// Nothing touches the remote Supabase project.
// Run: node --experimental-strip-types --no-warnings scripts/test-site-plans.ts   (npm run test:siteplans)
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { sitePlansOf } from '../src/types.ts';

let passed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

// ---- app-side normalization ---------------------------------------------------------------
await test('기존 단일 이미지만 있는 현장은 그 이미지를 첫 번째 배치도로 읽는다', () => {
  assert.deepEqual(sitePlansOf({ sitePlanImage: ' /a.jpg ' }), [{ id: 'legacy-site-plan', image: '/a.jpg', title: '' }]);
  assert.deepEqual(sitePlansOf({ sitePlans: [], sitePlanImage: '/a.jpg' }).map((p) => p.image), ['/a.jpg']);
  assert.deepEqual(sitePlansOf({ sitePlans: null, sitePlanImage: '' }), []);
});
await test('여러 장은 등록 순서 유지, 제목은 선택, 빈 이미지는 제외', () => {
  const plans = sitePlansOf({
    sitePlans: [{ id: 'b', image: '/2.jpg', title: ' 동별 배치도 ' }, { id: 'x', image: '', title: '빈칸' }, { id: 'a', image: '/1.jpg' }, null],
    sitePlanImage: '/legacy.jpg',
  });
  assert.deepEqual(plans, [
    { id: 'b', image: '/2.jpg', title: '동별 배치도' },
    { id: 'a', image: '/1.jpg', title: '' },
  ]);
});

// ---- database ---------------------------------------------------------------------------
const db = new PGlite();
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema vault; create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
  create schema net;
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
`);
await db.exec(read('supabase/naejipshorts-bootstrap.sql'));
const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort();
const TARGET = '20261206_njs_site_plans.sql';
// Production state: everything applied except 20261201 (manual requests).
const before = files.filter((f) => f < TARGET && !f.startsWith('20261201'));
const apply = async (f: string) => db.exec(read(`supabase/migrations/${f}`).replace(/^create extension if not exists pg_net.*$/m, '-- (pg_net stubbed)'));
for (const f of before) await apply(f);

const ADMIN = 'aaaaaaaa-0000-4000-8000-000000000001';
const S_LEGACY = '10000000-0000-4000-8000-000000000001';
const S_EMPTY = '10000000-0000-4000-8000-000000000002';
const S_DRAFT = '10000000-0000-4000-8000-000000000003';
await db.exec(`
  insert into auth.users values ('${ADMIN}');
  insert into public.njs_admins values ('${ADMIN}');
  insert into public.njs_sites (id, name, region, published, site_plan_image) values
    ('${S_LEGACY}', '기존 배치도 현장', '경기', true, 'https://example.test/legacy.jpg'),
    ('${S_EMPTY}', '배치도 없는 현장', '인천', true, ''),
    ('${S_DRAFT}', '비공개 현장', '서울', false, 'https://example.test/draft.jpg');
`);
const viewColsBefore = (await db.query<{ column_name: string }>(
  `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'njs_public_sites' order by ordinal_position`,
)).rows.map((r) => r.column_name);

await apply(TARGET);
await test('20261206은 운영과 같은 순서(20261201 제외)로 적용되고, 다시 실행해도 안전하다', async () => {
  await apply(TARGET);
  console.log('   applied before:', before.join(', '));
});

async function as(role: string, sub: string | null, sql: string, params: unknown[] = []) {
  await db.exec('begin');
  try {
    await db.query(`set local role ${role}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub ?? '']);
    const r = await db.query<Record<string, unknown>>(sql, params);
    await db.exec('commit');
    return { rows: r.rows, error: undefined as string | undefined };
  } catch (e) {
    await db.exec('rollback');
    return { rows: [] as Record<string, unknown>[], error: (e as Error).message };
  }
}

await test('기존 단일 이미지는 재업로드 없이 첫 번째 배치도로 옮겨지고, 없는 현장은 빈 배열', async () => {
  const r = await db.query<{ id: string; site_plans: unknown; site_plan_image: string }>('select id, site_plans, site_plan_image from public.njs_sites');
  const byId = Object.fromEntries(r.rows.map((x) => [x.id, x]));
  assert.deepEqual(byId[S_LEGACY].site_plans, [{ id: 'legacy-site-plan', image: 'https://example.test/legacy.jpg', title: '' }]);
  assert.equal(byId[S_LEGACY].site_plan_image, 'https://example.test/legacy.jpg', 'legacy column is kept');
  assert.deepEqual(byId[S_EMPTY].site_plans, []);
});

await test('공개 뷰: 기존 열은 그대로, site_plans만 맨 뒤에 추가', async () => {
  const after = (await db.query<{ column_name: string }>(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'njs_public_sites' order by ordinal_position`,
  )).rows.map((r) => r.column_name);
  assert.deepEqual(after, [...viewColsBefore, 'site_plans']);
});

await test('관리자: 여러 장 저장 → 순서와 제목 유지, 하나만 교체·삭제해도 나머지는 그대로', async () => {
  const plans = [
    { id: 'p1', image: 'https://example.test/1.jpg', title: '전체 배치도' },
    { id: 'p2', image: 'https://example.test/2.jpg', title: '' },
    { id: 'p3', image: 'https://example.test/3.jpg', title: '조경 배치도' },
  ];
  const save = (list: typeof plans) =>
    as('authenticated', ADMIN, 'update public.njs_sites set site_plans = $1::jsonb, site_plan_image = $2 where id = $3 returning id', [JSON.stringify(list), list[0]?.image ?? '', S_EMPTY]);
  assert.equal((await save(plans)).rows.length, 1);
  const read1 = await as('anon', null, 'select site_plans, site_plan_image from public.njs_public_sites where id = $1', [S_EMPTY]);
  assert.deepEqual(read1.rows[0].site_plans, plans);
  assert.equal(read1.rows[0].site_plan_image, 'https://example.test/1.jpg');

  const replaced = plans.map((p) => (p.id === 'p2' ? { ...p, image: 'https://example.test/2b.jpg' } : p)).filter((p) => p.id !== 'p1');
  await save(replaced);
  const read2 = await as('anon', null, 'select site_plans, site_plan_image from public.njs_public_sites where id = $1', [S_EMPTY]);
  assert.deepEqual(read2.rows[0].site_plans, [
    { id: 'p2', image: 'https://example.test/2b.jpg', title: '' },
    { id: 'p3', image: 'https://example.test/3.jpg', title: '조경 배치도' },
  ]);
  assert.equal(read2.rows[0].site_plan_image, 'https://example.test/2b.jpg', 'legacy column mirrors the first image');
});

await test('배열이 아닌 값은 저장 거부', async () => {
  const r = await as('authenticated', ADMIN, `update public.njs_sites set site_plans = '{"image":"x"}'::jsonb where id = $1`, [S_LEGACY]);
  assert.match(r.error ?? '', /njs_sites_site_plans_is_array/);
});

await test('비로그인: 공개 뷰는 SELECT만, 비공개 현장의 배치도는 보이지 않고 원본 테이블은 거부', async () => {
  const r = await as('anon', null, 'select id, site_plans from public.njs_public_sites');
  assert.ok(!r.rows.some((x) => x.id === S_DRAFT));
  assert.match((await as('anon', null, 'select site_plans from public.njs_sites')).error ?? '', /permission denied/);
  assert.match((await as('anon', null, `update public.njs_public_sites set site_plans = '[]'::jsonb`)).error ?? '', /permission denied/);
  assert.match((await as('authenticated', null, `update public.njs_public_sites set site_plans = '[]'::jsonb`)).error ?? '', /permission denied/);
});

await test('로그인했지만 관리자가 아닌 사용자는 배치도를 바꿀 수 없다', async () => {
  const USER = 'bbbbbbbb-0000-4000-8000-000000000002';
  await db.exec(`insert into auth.users values ('${USER}')`);
  const r = await as('authenticated', USER, `update public.njs_sites set site_plans = '[]'::jsonb where id = $1 returning id`, [S_LEGACY]);
  assert.ok(r.error || r.rows.length === 0, 'non-admin update must not change rows');
});

console.log(`\n${passed} passed`);
