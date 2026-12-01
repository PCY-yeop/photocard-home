// Runs supabase/naejipshorts-bootstrap.sql + supabase/migrations/*.sql on an in-process Postgres (PGlite)
// and checks what each role can read or write. Nothing touches the remote Supabase project.
// Run: npm run test:db
//
// Supabase pieces are stubbed: roles anon / authenticated / service_role, auth.users, auth.uid()
// (from request.jwt.claim.sub), storage.buckets / storage.objects, and Supabase's default privileges
// (new tables, views and functions in public are granted to anon/authenticated automatically).
// PostgREST itself is not run: a visitor calling the REST API is the `anon` role running the same SQL,
// so "permission denied" here is what the API returns as 401/403.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const db = new PGlite();
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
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
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  -- Stubs for Supabase Vault and pg_net (used by 20261203). net.http_post records calls instead of sending.
  create schema vault;
  create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
  create schema net;
  create table net.calls (id bigserial primary key, url text, headers jsonb, body jsonb);
  create table net.settings (fail boolean not null default false);
  insert into net.settings values (false);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language plpgsql as $$
  declare new_id bigint;
  begin
    if (select fail from net.settings limit 1) then raise exception 'pg_net unavailable (test)'; end if;
    insert into net.calls (url, headers, body) values (url, headers, body) returning id into new_id;
    return new_id;
  end $$;
`);

await db.exec(read('supabase/naejipshorts-bootstrap.sql'));
// NJS_CONTROL=1 drops section 6 (price guard) to prove the tests catch the leak: they must FAIL then.
const control = process.env.NJS_CONTROL === '1';
// NJS_SKIP=20261201 skips migrations whose file name starts with a listed prefix (production has not applied 20261201).
const skip = [...(process.env.NJS_SKIP ?? '').split(','), ...(process.argv.includes('--prod') ? ['20261201'] : [])].map((x) => x.trim()).filter(Boolean);
const applied = [];
for (const f of readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort()) {
  if (skip.some((prefix) => f.startsWith(prefix))) continue;
  applied.push(f);
  let sql = read(`supabase/migrations/${f}`);
  if (control) sql = sql.replace(/-- 6\. Price guard[\s\S]*?(?=\ncommit;)/, '');
  sql = sql.replace(/^create extension if not exists pg_net.*$/m, '-- (pg_net is stubbed in this test)');
  await db.exec(sql);
}
if (control) console.log('CONTROL RUN: price guard removed — failures below are expected');
console.log('migrations:', applied.join(', '));
console.log('ok - bootstrap + migrations applied on Postgres', (await db.query('show server_version')).rows[0].server_version);

// ---- seed (as owner) ------------------------------------------------------------------
const ADMIN = 'aaaaaaaa-0000-4000-8000-000000000001';
const USER = 'bbbbbbbb-0000-4000-8000-000000000002';
const S_PUBLIC = '10000000-0000-4000-8000-000000000001'; // price_public = true
const S_HIDDEN = '10000000-0000-4000-8000-000000000002'; // price_public = false
const S_DRAFT = '10000000-0000-4000-8000-000000000003'; // unpublished
const T_PUBLIC = '20000000-0000-4000-8000-000000000001';
const T_HIDDEN = '20000000-0000-4000-8000-000000000002';
const T_INACTIVE = '20000000-0000-4000-8000-000000000003';
const SECRETS = ['비밀분양가', '비밀타입가', '초안가격'];
await db.exec(`
  insert into auth.users values ('${ADMIN}'), ('${USER}');
  insert into public.njs_admins values ('${ADMIN}');
  insert into public.njs_sites (id, name, region, published, price, price_public) values
    ('${S_PUBLIC}', '공개가격 현장', '경기', true, '5억대', true),
    ('${S_HIDDEN}', '가격비공개 현장', '인천', true, '비밀분양가', false),
    ('${S_DRAFT}', '비공개 현장', '서울', false, '초안가격', true);
  insert into public.njs_site_types (id, site_id, label, price, active) values
    ('${T_PUBLIC}', '${S_PUBLIC}', '84A', '5억 2천', true),
    ('${T_HIDDEN}', '${S_HIDDEN}', '59A', '비밀타입가', true),
    ('${T_INACTIVE}', '${S_PUBLIC}', '99Z', '비활성가격', false);
`);

async function as(role, sub, sql, params = []) {
  await db.exec('begin');
  try {
    await db.query(`set local role ${role}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub ?? '']);
    const r = await db.query(sql, params);
    await db.exec('commit');
    return { rows: r.rows, affected: r.affectedRows };
  } catch (e) {
    await db.exec('rollback');
    return { error: e.message };
  }
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}
const noSecrets = (rows) => {
  const json = JSON.stringify(rows);
  for (const s of SECRETS) assert.ok(!json.includes(s), `leaked "${s}" in ${json}`);
};
const future = new Date(Date.now() + 86400000).toISOString();

// ---- visitors (anon = REST API without login) ---------------------------------------
await test('비로그인: njs_sites 원본 테이블 조회 거부 (가격 열 포함)', async () => {
  for (const sql of ['select price from public.njs_sites', 'select * from public.njs_sites', 'select id from public.njs_sites']) {
    const r = await as('anon', null, sql);
    assert.match(r.error ?? '', /permission denied/, sql);
  }
});
await test('비로그인: njs_site_types 원본 테이블 조회 거부', async () => {
  const r = await as('anon', null, 'select price from public.njs_site_types');
  assert.match(r.error ?? '', /permission denied/);
});
await test('비로그인: 공개 뷰는 price_public = false 현장의 분양가를 빈 값으로 준다', async () => {
  const r = await as('anon', null, 'select * from public.njs_public_sites order by sort_order, name');
  const byId = Object.fromEntries(r.rows.map((x) => [x.id, x]));
  assert.equal(byId[S_PUBLIC].price, '5억대');
  assert.equal(byId[S_HIDDEN].price, '');
  assert.equal(byId[S_HIDDEN].price_public, false);
  assert.ok(!byId[S_DRAFT], 'unpublished site must not appear');
  noSecrets(r.rows);
});
await test('비로그인: 공개 타입 뷰는 가격 비공개 현장의 타입별 가격을 빈 값으로, 비활성 타입은 제외', async () => {
  const r = await as('anon', null, 'select * from public.njs_public_site_types');
  const byId = Object.fromEntries(r.rows.map((x) => [x.id, x]));
  assert.equal(byId[T_PUBLIC].price, '5억 2천');
  assert.equal(byId[T_HIDDEN].price, '');
  assert.ok(!byId[T_INACTIVE], 'inactive type must not appear');
  noSecrets(r.rows);
});
await test('비로그인: 필터·검색으로도 숨긴 가격을 알아낼 수 없다', async () => {
  const r1 = await as('anon', null, `select id from public.njs_public_sites where price = '비밀분양가'`);
  assert.equal(r1.rows.length, 0);
  const r2 = await as('anon', null, `select id from public.njs_public_site_types where price like '비밀%'`);
  assert.equal(r2.rows.length, 0);
});
await test('비로그인: 공개 뷰를 통한 쓰기 거부', async () => {
  for (const sql of [`update public.njs_public_sites set name = 'x'`, `delete from public.njs_public_sites`, `insert into public.njs_public_sites (id, name) values (gen_random_uuid(), 'x')`]) {
    const r = await as('anon', null, sql);
    assert.match(r.error ?? '', /permission denied/, sql);
  }
});
await test('비로그인: 접수 INSERT는 공개 현장·활성 타입만 허용 (RETURNING 없이)', async () => {
  const ok = await as('anon', null, `insert into public.njs_requests (site_id, type_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, $2, 'consultation', '테스트', '010-1234-5678', true)`, [S_HIDDEN, T_HIDDEN]);
  assert.ok(!ok.error, ok.error);
  const visit = await as('anon', null, `insert into public.njs_requests (site_id, type_id, request_kind, customer_name, customer_phone, preferred_at, contact_consent) values ($1, null, 'visit', '테스트', '010-1234-5678', $2, true)`, [S_PUBLIC, future]);
  assert.ok(!visit.error, visit.error);
  for (const [site, type] of [[S_DRAFT, null], [S_PUBLIC, T_INACTIVE], [S_PUBLIC, T_HIDDEN]]) {
    const bad = await as('anon', null, `insert into public.njs_requests (site_id, type_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, $2, 'consultation', '테스트', '010-1234-5678', true)`, [site, type]);
    assert.ok(bad.error, `should reject site=${site} type=${type}`);
  }
  const past = await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, preferred_at, contact_consent) values ($1, 'visit', '테스트', '010-1234-5678', now() - interval '1 hour', true)`, [S_PUBLIC]);
  assert.ok(past.error, 'past visit time must be rejected');
  const returning = await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, 'consultation', '테스트', '010-1234-5678', true) returning id`, [S_PUBLIC]);
  assert.match(returning.error ?? '', /permission denied|row-level security/, 'RETURNING must not work for anon');
});
await test('비로그인: 고객 접수·알림 조회와 알림 함수 실행 거부', async () => {
  assert.match((await as('anon', null, 'select * from public.njs_requests')).error ?? '', /permission denied/);
  assert.match((await as('anon', null, 'select * from public.njs_notifications')).error ?? '', /permission denied/);
  assert.match((await as('anon', null, 'select * from public.njs_claim_notifications()')).error ?? '', /permission denied/);
});
await test('방문예약에만 알림 1건이 생긴다 (트리거)', async () => {
  const r = await db.query(`select r.request_kind, count(n.id)::int as n from public.njs_requests r left join public.njs_notifications n on n.request_id = r.id group by 1 order by 1`);
  assert.deepEqual(r.rows, [{ request_kind: 'consultation', n: 0 }, { request_kind: 'visit', n: 1 }]);
});

// ---- logged in but not an admin -----------------------------------------------------
await test('권한 없는 로그인 사용자: 원본 테이블 가격 0행, 공개 뷰는 가려진 가격', async () => {
  assert.equal((await as('authenticated', USER, 'select price from public.njs_sites')).rows.length, 0);
  assert.equal((await as('authenticated', USER, 'select price from public.njs_site_types')).rows.length, 0);
  const v = await as('authenticated', USER, 'select price from public.njs_public_sites');
  noSecrets(v.rows);
  const t = await as('authenticated', USER, 'select price from public.njs_public_site_types');
  noSecrets(t.rows);
});
await test('권한 없는 로그인 사용자: 가격 수정·접수 조회 불가', async () => {
  const u = await as('authenticated', USER, `update public.njs_sites set price = 'hack' where id = $1`, [S_HIDDEN]);
  assert.equal(u.affected ?? 0, 0);
  assert.equal((await db.query(`select price from public.njs_sites where id = $1`, [S_HIDDEN])).rows[0].price, '비밀분양가');
  assert.equal((await as('authenticated', USER, 'select * from public.njs_requests')).rows.length, 0);
});

// ---- admin ---------------------------------------------------------------------------
await test('관리자: 원본 테이블에서 비공개 가격·타입별 가격을 그대로 조회', async () => {
  const s = await as('authenticated', ADMIN, 'select id, price, price_public from public.njs_sites order by name');
  assert.equal(s.rows.length, 3);
  assert.equal(s.rows.find((x) => x.id === S_HIDDEN).price, '비밀분양가');
  const t = await as('authenticated', ADMIN, 'select id, price from public.njs_site_types');
  assert.equal(t.rows.find((x) => x.id === T_HIDDEN).price, '비밀타입가');
  assert.equal(t.rows.length, 3, 'admin sees inactive types too');
});
await test('관리자: 가격과 공개 여부 수정, 결과가 공개 뷰에 반영', async () => {
  const u = await as('authenticated', ADMIN, `update public.njs_sites set price = '새 비밀가', price_public = false where id = $1`, [S_HIDDEN]);
  assert.equal(u.affected, 1);
  const ut = await as('authenticated', ADMIN, `update public.njs_site_types set price = '새 타입가' where id = $1`, [T_HIDDEN]);
  assert.equal(ut.affected, 1);
  const hidden = await as('anon', null, `select price from public.njs_public_sites where id = $1`, [S_HIDDEN]);
  assert.equal(hidden.rows[0].price, '');
  await as('authenticated', ADMIN, `update public.njs_sites set price_public = true where id = $1`, [S_HIDDEN]);
  const shown = await as('anon', null, `select price from public.njs_public_sites where id = $1`, [S_HIDDEN]);
  assert.equal(shown.rows[0].price, '새 비밀가');
  const shownType = await as('anon', null, `select price from public.njs_public_site_types where id = $1`, [T_HIDDEN]);
  assert.equal(shownType.rows[0].price, '새 타입가');
  await as('authenticated', ADMIN, `update public.njs_sites set price_public = false where id = $1`, [S_HIDDEN]);
});
await test('관리자: 접수 조회·상태 변경, service_role만 알림을 꺼낼 수 있음', async () => {
  const r = await as('authenticated', ADMIN, 'select id, request_kind from public.njs_requests');
  assert.equal(r.rows.length, 2);
  const visitId = r.rows.find((x) => x.request_kind === 'visit').id;
  // Claim while the request is still 'new' (20261202: handled requests are no longer alerted).
  assert.match((await as('authenticated', ADMIN, 'select * from public.njs_claim_notifications()')).error ?? '', /permission denied/);
  const claimed = await as('service_role', null, 'select * from public.njs_claim_notifications()');
  assert.equal(claimed.rows.length, 1);
  assert.equal((await as('service_role', null, 'select * from public.njs_claim_notifications()')).rows.length, 0, 'no second claim');
  assert.equal((await as('authenticated', ADMIN, `update public.njs_requests set status = 'confirmed' where id = $1`, [visitId])).affected, 1);
});

// ---- manual requests (20261201_njs_manual_requests.sql) ------------------------------
const hasManual = applied.some((f) => f.startsWith('20261201'));
const testManual = hasManual ? test : async (name) => console.log(`skip - ${name} (20261201 not applied)`);
const insertManual = `insert into public.njs_requests (site_id, type_id, request_kind, customer_name, customer_phone, preferred_at, contact_consent, source, status)
  values ($1, $2, $3, '전화고객', '010-5555-6666', $4, true, $5, $6) returning id`;
await testManual('관리자: 전화·문자 접수를 직접 추가 (비공개 현장·지난 시각·바로 예약 확정 가능)', async () => {
  const past = new Date(Date.now() - 3600000).toISOString();
  const a = await as('authenticated', ADMIN, insertManual, [S_DRAFT, null, 'visit', past, 'phone', 'confirmed']);
  assert.ok(!a.error, a.error);
  const b = await as('authenticated', ADMIN, insertManual, [S_HIDDEN, T_HIDDEN, 'consultation', null, 'sms', 'contacted']);
  assert.ok(!b.error, b.error);
  const bad = await as('authenticated', ADMIN, insertManual, [S_PUBLIC, null, 'consultation', null, 'phone', 'confirmed']);
  assert.ok(bad.error, "'confirmed' must stay visit-only");
  const wrongType = await as('authenticated', ADMIN, insertManual, [S_PUBLIC, T_HIDDEN, 'consultation', null, 'phone', 'new']);
  assert.ok(wrongType.error, 'type must belong to the site');
});
await testManual('직접 추가한 방문예약은 SMS 알림을 만들지 않고, 웹 방문예약은 계속 만든다', async () => {
  const r = await db.query(`select r.source, r.request_kind, count(n.id)::int as n from public.njs_requests r left join public.njs_notifications n on n.request_id = r.id group by 1, 2 order by 1, 2`);
  assert.deepEqual(r.rows, [
    { source: 'phone', request_kind: 'visit', n: 0 },
    { source: 'sms', request_kind: 'consultation', n: 0 },
    { source: 'web', request_kind: 'consultation', n: 0 },
    { source: 'web', request_kind: 'visit', n: 1 },
  ]);
});
await testManual('비로그인·권한 없는 로그인 사용자는 직접 추가(source/status 지정)를 할 수 없다', async () => {
  const anon = await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent, source) values ($1, 'consultation', 'x', '010-1234-5678', true, 'phone')`, [S_PUBLIC]);
  assert.match(anon.error ?? '', /permission denied/);
  const anonStatus = await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent, status) values ($1, 'consultation', 'x', '010-1234-5678', true, 'contacted')`, [S_PUBLIC]);
  assert.match(anonStatus.error ?? '', /permission denied/);
  const user = await as('authenticated', USER, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent, source) values ($1, 'consultation', 'x', '010-1234-5678', true, 'phone')`, [S_PUBLIC]);
  assert.match(user.error ?? '', /row-level security/);
  const userWeb = await as('authenticated', USER, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, 'consultation', 'x', '010-1234-5678', true)`, [S_PUBLIC]);
  assert.ok(!userWeb.error, 'a signed-in customer can still use the normal web form');
});

// ---- soft delete + push subscriptions (20261202_njs_soft_delete_push.sql) -------------
const webVisit = `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, preferred_at, contact_consent) values ($1, 'visit', $2, '010-2222-3333', $3, true)`;
const idOf = async (name) => (await db.query(`select id from public.njs_requests where customer_name = $1`, [name])).rows[0].id;
const alertOf = async (id) => (await db.query(`select status, last_error from public.njs_notifications where request_id = $1`, [id])).rows[0];

await test('관리자: 접수 삭제는 복구 가능한 방식(deleted_at), 미처리 알림은 취소되고 다시 꺼내지지 않는다', async () => {
  assert.ok(!(await as('anon', null, webVisit, [S_PUBLIC, '삭제대상', future])).error);
  const id = await idOf('삭제대상');
  assert.equal((await alertOf(id)).status, 'pending');
  const del = await as('authenticated', ADMIN, `update public.njs_requests set deleted_at = now() where id = $1`, [id]);
  assert.equal(del.affected, 1, del.error);
  const row = (await db.query(`select deleted_at, deleted_by from public.njs_requests where id = $1`, [id])).rows[0];
  assert.ok(row.deleted_at, 'row is kept (restorable)');
  assert.equal(row.deleted_by, ADMIN, 'deleted_by is stamped by trigger');
  assert.deepEqual(await alertOf(id), { status: 'failed', last_error: '접수 삭제' });
  assert.equal((await as('service_role', null, 'select * from public.njs_claim_notifications()')).rows.length, 0);
  // Restore
  assert.equal((await as('authenticated', ADMIN, `update public.njs_requests set deleted_at = null where id = $1`, [id])).affected, 1);
  assert.equal((await db.query(`select deleted_by from public.njs_requests where id = $1`, [id])).rows[0].deleted_by, null);
  await as('authenticated', ADMIN, `update public.njs_requests set deleted_at = now() where id = $1`, [id]);
});
await test('비로그인·권한 없는 사용자는 접수를 삭제할 수 없고, 관리자도 연락처 등 다른 열은 못 바꾼다', async () => {
  assert.ok(!(await as('anon', null, webVisit, [S_PUBLIC, '보호대상', future])).error);
  const id = await idOf('보호대상');
  assert.match((await as('anon', null, `update public.njs_requests set deleted_at = now() where id = $1`, [id])).error ?? '', /permission denied/);
  assert.equal((await as('authenticated', USER, `update public.njs_requests set deleted_at = now() where id = $1`, [id])).affected ?? 0, 0);
  assert.equal((await db.query(`select deleted_at from public.njs_requests where id = $1`, [id])).rows[0].deleted_at, null);
  assert.match((await as('authenticated', ADMIN, `update public.njs_requests set customer_phone = '010-9999-9999' where id = $1`, [id])).error ?? '', /permission denied/);
});
await test('알림 꺼내기는 처리된 접수와 하루 지난 알림을 건너뛴다', async () => {
  const id = await idOf('보호대상'); // still 'new', alert pending → claimable
  await as('authenticated', ADMIN, `update public.njs_requests set status = 'contacted' where id = $1`, [id]);
  assert.equal((await as('service_role', null, 'select * from public.njs_claim_notifications()')).rows.length, 0, 'handled request is not alerted');
  await as('authenticated', ADMIN, `update public.njs_requests set status = 'new' where id = $1`, [id]);
  await db.query(`update public.njs_notifications set created_at = now() - interval '2 days' where request_id = $1`, [id]);
  assert.equal((await as('service_role', null, 'select * from public.njs_claim_notifications()')).rows.length, 0, 'stale alert is not sent');
  await db.query(`update public.njs_notifications set created_at = now() where request_id = $1`, [id]);
  assert.equal((await as('service_role', null, 'select * from public.njs_claim_notifications()')).rows.length, 1, 'fresh alert for a new request is sent');
});
await test('푸시 구독: 관리자만 자기 기기를 등록·수정·삭제하고, 서버(service_role)는 전체를 읽는다', async () => {
  const ins = `insert into public.njs_push_subscriptions (endpoint, p256dh, auth, device_label) values ($1, 'p', 'a', '휴대폰') on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, device_label = excluded.device_label, enabled = true`;
  assert.ok(!(await as('authenticated', ADMIN, ins, ['https://push.example/admin-phone'])).error);
  assert.ok(!(await as('authenticated', ADMIN, ins, ['https://push.example/admin-phone'])).error, 'upsert again (same device)');
  assert.equal((await db.query(`select user_id from public.njs_push_subscriptions`)).rows[0].user_id, ADMIN);
  assert.match((await as('authenticated', USER, ins, ['https://push.example/user'])).error ?? '', /row-level security/);
  assert.match((await as('anon', null, ins, ['https://push.example/anon'])).error ?? '', /permission denied/);
  assert.equal((await as('authenticated', USER, 'select * from public.njs_push_subscriptions')).rows.length, 0);
  assert.match((await as('anon', null, 'select * from public.njs_push_subscriptions')).error ?? '', /permission denied/);
  assert.equal((await as('service_role', null, 'select endpoint from public.njs_push_subscriptions')).rows.length, 1);
  assert.equal((await as('authenticated', ADMIN, `delete from public.njs_push_subscriptions where endpoint = $1`, ['https://push.example/admin-phone'])).affected, 1);
});

// ---- push webhook trigger (20261203_njs_push_webhook.sql) -----------------------------
const hasHook = applied.some((f) => f.startsWith('20261203'));
const testHook = hasHook ? test : async (name) => console.log(`skip - ${name} (20261203 not applied)`);
const callCount = async () => (await db.query('select count(*)::int as n from net.calls')).rows[0].n;

await testHook('Webhook: Vault 비밀값이 없으면 함수를 부르지 않고 접수는 그대로 저장된다', async () => {
  const before = await callCount();
  assert.ok(!(await as('anon', null, webVisit, [S_PUBLIC, '훅전', future])).error);
  assert.equal(await callCount(), before);
  assert.equal((await alertOf(await idOf('훅전'))).status, 'pending');
});
await testHook('Webhook: 새 웹 방문예약 1건 → njs-admin-push 1회 호출 (비밀 헤더, 고객 정보 없음)', async () => {
  await db.query(`insert into vault.decrypted_secrets values ('njs_webhook_secret', 'test-secret-value')`);
  const before = await callCount();
  assert.ok(!(await as('anon', null, webVisit, [S_PUBLIC, '훅고객', future])).error);
  const calls = (await db.query('select url, headers, body from net.calls order by id desc limit 1')).rows;
  assert.equal(await callCount(), before + 1);
  assert.equal(calls[0].url, 'https://rqlvyeuctwnmqtesmjpj.supabase.co/functions/v1/njs-admin-push');
  assert.equal(calls[0].headers['x-njs-webhook-secret'], 'test-secret-value');
  const body = JSON.stringify(calls[0].body);
  for (const s of ['훅고객', '010-2222-3333']) assert.ok(!body.includes(s), 'no customer data in the webhook body');
});
await testHook('Webhook: 방문 문의는 알림도 호출도 만들지 않는다', async () => {
  const before = await callCount();
  assert.ok(!(await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, 'consultation', '문의만', '010-1234-5678', true)`, [S_PUBLIC])).error);
  assert.equal(await callCount(), before);
});
await testHook('Webhook: 호출이 실패해도 고객 접수는 막히지 않고 알림은 대기열에 남는다', async () => {
  await db.query('update net.settings set fail = true');
  const r = await as('anon', null, webVisit, [S_PUBLIC, '호출실패', future]);
  await db.query('update net.settings set fail = false');
  assert.ok(!r.error, r.error);
  assert.equal((await alertOf(await idOf('호출실패'))).status, 'pending');
});
await testHook('Webhook: 방문자와 로그인 사용자는 트리거 함수를 직접 실행할 수 없다', async () => {
  assert.match((await as('anon', null, 'select public.njs_call_admin_push()')).error ?? '', /permission denied|trigger functions can only be called as triggers/);
});

await test('Opening a request records its first view and preserves its workflow status', async () => {
  const inserted = await as('anon', null, `insert into public.njs_requests (site_id, request_kind, customer_name, customer_phone, contact_consent) values ($1, 'consultation', 'read-check', '010-1234-5678', true)`, [S_PUBLIC]);
  assert.ok(!inserted.error, inserted.error);
  const id = (await db.query("select id from public.njs_requests where customer_name = 'read-check'")).rows[0].id;
  const mark = "update public.njs_requests set viewed_at = now() where id = $1 and status = 'new' and deleted_at is null and viewed_at is null returning status, viewed_at";
  assert.match((await as('anon', null, mark, [id])).error ?? '', /permission denied/);
  const first = await as('authenticated', ADMIN, mark, [id]);
  assert.ok(!first.error, first.error);
  assert.equal(first.rows[0].status, 'new');
  assert.ok(first.rows[0].viewed_at);
  assert.equal((await as('authenticated', ADMIN, mark, [id])).rows.length, 0);
});

console.log(`\n${passed} passed`);
await db.close();
