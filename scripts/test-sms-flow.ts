// Local test of the visit-SMS flow without a database or a real SMS provider.
// Run: node --experimental-strip-types scripts/test-sms-flow.ts   (npm run test:sms)
//
// The in-memory store below copies the rules of supabase/migrations/20261130_njs_details_notifications.sql:
//   - trigger: only request_kind = 'visit' enqueues, request_id is unique (on conflict do nothing)
//   - njs_claim_notifications: pending/failed with attempts < max → 'sending', attempts + 1
//   - njs_finish_notification: only rows in 'sending' change
// It checks the Edge Function logic (core.ts) against those rules; it does not run the SQL itself.
import assert from 'node:assert/strict';
import { createTestSender, processNotifications, VISIT_SMS_TEXT, type NotificationStore, type SmsSender } from '../supabase/functions/njs-visit-sms/core.ts';

type Kind = 'visit' | 'consultation' | 'price';
interface Req { id: string; kind: Kind; name: string; phone: string; note: string }
interface Notif { id: string; request_id: string; status: 'pending' | 'sending' | 'sent' | 'failed'; attempts: number; last_error: string }

function createDb(maxAttempts = 3) {
  const requests: Req[] = [];
  const notifications: Notif[] = [];
  let seq = 0;
  const enqueue = (requestId: string) => {
    if (notifications.some((n) => n.request_id === requestId)) return; // unique (request_id)
    notifications.push({ id: `n${++seq}`, request_id: requestId, status: 'pending', attempts: 0, last_error: '' });
  };
  return {
    requests,
    notifications,
    insertRequest(r: Req) {
      requests.push(r);
      if (r.kind === 'visit') enqueue(r.id); // after-insert trigger
    },
    enqueue,
    store: {
      async claim(batch) {
        const rows = notifications.filter((n) => (n.status === 'pending' || n.status === 'failed') && n.attempts < maxAttempts).slice(0, batch);
        rows.forEach((n) => {
          n.status = 'sending';
          n.attempts++;
        });
        return rows.map((n) => ({ id: n.id, request_id: n.request_id }));
      },
      async finish(id, ok, error = '') {
        const n = notifications.find((x) => x.id === id && x.status === 'sending');
        if (!n) return;
        n.status = ok ? 'sent' : 'failed';
        n.last_error = ok ? '' : error;
      },
    } satisfies NotificationStore,
  };
}

const ADMIN = '010-0000-0000'; // test value only
const quiet = () => undefined;
let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

await test('방문 문의(consultation)와 분양가 문의(price)는 알림을 만들지 않는다', async () => {
  const db = createDb();
  db.insertRequest({ id: 'r1', kind: 'consultation', name: '홍길동', phone: '010-1111-2222', note: '' });
  db.insertRequest({ id: 'r2', kind: 'price', name: '홍길동', phone: '010-1111-2222', note: '' });
  const sender = createTestSender(quiet);
  const res = await processNotifications(db.store, sender, ADMIN);
  assert.equal(db.notifications.length, 0);
  assert.equal(res.sent, 0);
  assert.equal(sender.sent.length, 0);
});

await test('새 방문예약 1건 → SMS 정확히 1회, 다시 처리해도 재발송 없음', async () => {
  const db = createDb();
  db.insertRequest({ id: 'r1', kind: 'visit', name: '김고객', phone: '010-9876-5432', note: '주차 가능한가요?' });
  db.enqueue('r1'); // 같은 접수로 다시 큐에 넣어도 unique 로 무시
  const sender = createTestSender(quiet);
  const first = await processNotifications(db.store, sender, ADMIN);
  const second = await processNotifications(db.store, sender, ADMIN);
  assert.equal(db.notifications.length, 1);
  assert.deepEqual([first.sent, second.claimed], [1, 0]);
  assert.equal(sender.sent.length, 1);
  assert.equal(db.notifications[0].status, 'sent');
});

await test('SMS 본문에는 고객 이름·전화번호·문의 내용이 없다', async () => {
  const db = createDb();
  db.insertRequest({ id: 'r1', kind: 'visit', name: '김고객', phone: '010-9876-5432', note: '주차 가능한가요?' });
  const sender = createTestSender(quiet);
  await processNotifications(db.store, sender, ADMIN);
  const text = sender.sent[0].text;
  assert.equal(text, VISIT_SMS_TEXT);
  for (const secret of ['김고객', '010-9876-5432', '9876', '주차']) assert.ok(!text.includes(secret), `SMS must not contain ${secret}`);
  assert.equal(sender.sent[0].to, ADMIN);
});

await test('발송 실패 → 접수는 그대로 남고 알림만 failed, 최대 3회 후 재시도 중단', async () => {
  const db = createDb(3);
  db.insertRequest({ id: 'r1', kind: 'visit', name: '김고객', phone: '010-9876-5432', note: '' });
  let calls = 0;
  const failing: SmsSender = {
    async send() {
      calls++;
      throw new Error('provider timeout');
    },
  };
  for (let i = 0; i < 5; i++) await processNotifications(db.store, failing, ADMIN);
  assert.equal(calls, 3);
  assert.equal(db.requests.length, 1, 'request row must survive');
  assert.equal(db.notifications[0].status, 'failed');
  assert.equal(db.notifications[0].attempts, 3);
  assert.equal(db.notifications[0].last_error, 'provider timeout');
});

await test('실패 후 재시도가 성공하면 sent 로 바뀌고 이후 추가 발송 없음', async () => {
  const db = createDb(3);
  db.insertRequest({ id: 'r1', kind: 'visit', name: '김고객', phone: '010-9876-5432', note: '' });
  let n = 0;
  const flaky: SmsSender = {
    async send() {
      n++;
      if (n === 1) throw new Error('temporary');
      return { messageId: 'm1' };
    },
  };
  await processNotifications(db.store, flaky, ADMIN);
  await processNotifications(db.store, flaky, ADMIN);
  await processNotifications(db.store, flaky, ADMIN);
  assert.equal(n, 2);
  assert.equal(db.notifications[0].status, 'sent');
});

await test("'sending'에 멈춘 알림(전송 중 중단)은 자동으로 다시 보내지 않는다", async () => {
  const db = createDb();
  db.insertRequest({ id: 'r1', kind: 'visit', name: '김고객', phone: '010-9876-5432', note: '' });
  await db.store.claim(10); // claimed but the function crashed before finish()
  const sender = createTestSender(quiet);
  const res = await processNotifications(db.store, sender, ADMIN);
  assert.equal(res.claimed, 0);
  assert.equal(sender.sent.length, 0);
});

console.log(`\n${passed} passed`);
