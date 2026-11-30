// Local test of the admin Web Push flow without a database or a push service.
// Run: node --experimental-strip-types scripts/test-push-flow.ts   (npm run test:push)
// The DB rules (claim skips deleted / handled / stale requests) are tested in scripts/test-db-policies.mjs.
import assert from 'node:assert/strict';
import { ADMIN_PUSH_PAYLOAD, processAdminPush, type AlertStore, type PushSender, type PushSubscriptionRow } from '../supabase/functions/njs-admin-push/core.ts';

function createStore(alerts: string[], subs: PushSubscriptionRow[]) {
  const state = { pending: [...alerts], finished: new Map<string, { ok: boolean; error: string }>(), subs: [...subs] };
  const store: AlertStore = {
    async claim(n) {
      return state.pending.splice(0, n).map((id) => ({ id, request_id: `req-${id}` }));
    },
    async finish(id, ok, error = '') {
      state.finished.set(id, { ok, error });
    },
    async subscriptions() {
      return [...state.subs];
    },
    async removeSubscription(endpoint) {
      state.subs = state.subs.filter((s) => s.endpoint !== endpoint);
    },
  };
  return { store, state };
}

const sub = (n: number): PushSubscriptionRow => ({ endpoint: `https://push.example/${n}`, p256dh: 'k', auth: 'a' });
let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

await test('새 방문예약 1건 → 등록된 기기마다 푸시 1회, 알림은 sent', async () => {
  const { store, state } = createStore(['n1'], [sub(1), sub(2)]);
  const sent: string[] = [];
  const sender: PushSender = { async send(s) { sent.push(s.endpoint); } };
  const r = await processAdminPush(store, sender);
  assert.deepEqual(sent, ['https://push.example/1', 'https://push.example/2']);
  assert.deepEqual(r, { claimed: 1, sent: 1, failed: 0, removedSubscriptions: 0 });
  assert.equal(state.finished.get('n1')?.ok, true);
  const again = await processAdminPush(store, sender);
  assert.equal(again.claimed, 0, 'no second send for the same alert');
});

await test('푸시 내용에는 고객 이름·연락처·문의 내용이 없고, 누르면 접수함으로 간다', async () => {
  const { store } = createStore(['n1'], [sub(1)]);
  let payload = '';
  await processAdminPush(store, { async send(_s, p) { payload = p; } });
  const body = JSON.parse(payload);
  assert.deepEqual(body, ADMIN_PUSH_PAYLOAD);
  assert.equal(body.body, '새 방문예약이 접수됐어요');
  assert.equal(body.url, '/admin/requests');
  assert.deepEqual(Object.keys(body).sort(), ['body', 'tag', 'title', 'url']);
});

await test('만료된 구독(410)은 지우고, 다른 기기로는 계속 보낸다', async () => {
  const { store, state } = createStore(['n1', 'n2'], [sub(1), sub(2)]);
  const calls: string[] = [];
  const sender: PushSender = {
    async send(s) {
      calls.push(s.endpoint);
      if (s.endpoint.endsWith('/1')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    },
  };
  const r = await processAdminPush(store, sender);
  assert.equal(r.removedSubscriptions, 1);
  assert.deepEqual(state.subs.map((s) => s.endpoint), ['https://push.example/2']);
  assert.deepEqual(calls, ['https://push.example/1', 'https://push.example/2', 'https://push.example/2']);
  assert.equal(r.sent, 2);
});

await test('알림 받는 기기가 없으면 failed로 남기고 접수는 건드리지 않는다', async () => {
  const { store, state } = createStore(['n1'], []);
  const r = await processAdminPush(store, { async send() { throw new Error('should not send'); } });
  assert.equal(r.failed, 1);
  assert.equal(state.finished.get('n1')?.error, '알림 받는 기기 없음');
});

await test('모든 기기 전송 실패 → failed와 오류 기록', async () => {
  const { store, state } = createStore(['n1'], [sub(1)]);
  await processAdminPush(store, { async send() { throw Object.assign(new Error('x'), { statusCode: 500 }); } });
  assert.deepEqual(state.finished.get('n1'), { ok: false, error: 'HTTP 500' });
});

console.log(`\n${passed} passed`);
