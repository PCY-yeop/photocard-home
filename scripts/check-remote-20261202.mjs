// Read-only check of the production Supabase API before/after applying 20261202 (visitor = publishable key).
// Sends GET requests only. Run: node scripts/check-remote-20261202.mjs   (needs .env.local)
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('.env.local needs VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY');

const checks = [
  ['공개 현장 뷰는 열림', 'njs_public_sites?select=id&limit=1', [200]],
  ['공개 평형 뷰는 열림', 'njs_public_site_types?select=id&limit=1', [200]],
  ['원본 현장 테이블은 막힘', 'njs_sites?select=id&limit=1', [401, 403]],
  ['고객 접수는 막힘', 'njs_requests?select=id&limit=1', [401, 403]],
  ['접수 삭제 열도 막힘 (적용 전이면 400)', 'njs_requests?select=deleted_at&limit=1', [401, 403, 400]],
  ['알림 대기열은 막힘', 'njs_notifications?select=id&limit=1', [401, 403]],
  ['푸시 구독은 막힘 (적용 전이면 404)', 'njs_push_subscriptions?select=endpoint&limit=1', [401, 403, 404]],
];

let bad = 0;
for (const [name, path, ok] of checks) {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  const body = await res.text();
  const pass = ok.includes(res.status);
  if (!pass) bad++;
  const note = res.status === 404 ? ' (테이블 없음 = 20261202 미적용)' : res.status === 400 ? ' (열 없음 = 20261202 미적용)' : '';
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${res.status} ${name}${note}${pass ? '' : ` — ${body.slice(0, 120)}`}`);
}
const pushTable = await fetch(`${url}/rest/v1/njs_push_subscriptions?select=endpoint&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
console.log(`\n20261202 적용 여부(추정): ${pushTable.status === 404 ? '미적용' : '적용됨'}`);
process.exit(bad ? 1 : 0);
