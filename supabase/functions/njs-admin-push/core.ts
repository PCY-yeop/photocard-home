// Pure Web Push alert logic shared by the Edge Function (index.ts) and the local test (scripts/test-push-flow.ts).
// No Deno/Node APIs here so both runtimes can import it.

/** What the admin's phone shows. Never contains customer name, phone or message. */
export const ADMIN_PUSH_PAYLOAD = {
  title: '내집쇼츠 Studio',
  body: '새 방문예약이 접수됐어요',
  url: '/admin/requests',
  tag: 'njs-new-visit',
};

export interface ClaimedAlert {
  id: string;
  request_id: string;
}

export interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface AlertStore {
  /** Atomically claims sendable alerts (njs_claim_notifications: skips deleted / handled / stale requests). */
  claim(batchSize: number): Promise<ClaimedAlert[]>;
  /** Marks a claimed alert sent or failed (njs_finish_notification). */
  finish(id: string, ok: boolean, error?: string): Promise<void>;
  /** Enabled admin device subscriptions (njs_push_subscriptions, read with service_role). */
  subscriptions(): Promise<PushSubscriptionRow[]>;
  /** Drops a subscription the push service says is gone (HTTP 404/410). */
  removeSubscription(endpoint: string): Promise<void>;
}

export interface PushSender {
  /** Throws an error with `statusCode` on failure (web-push style). */
  send(sub: PushSubscriptionRow, payload: string): Promise<void>;
}

/**
 * For each claimed alert, sends one push to every subscribed admin device. An alert counts as sent when at
 * least one device accepted it. Expired subscriptions are removed. The request itself is never touched.
 */
export async function processAdminPush(store: AlertStore, sender: PushSender, batchSize = 10) {
  const claimed = await store.claim(batchSize);
  const result = { claimed: claimed.length, sent: 0, failed: 0, removedSubscriptions: 0 };
  if (!claimed.length) return result;
  let subs = await store.subscriptions();
  const payload = JSON.stringify(ADMIN_PUSH_PAYLOAD);
  for (const alert of claimed) {
    if (!subs.length) {
      await store.finish(alert.id, false, '알림 받는 기기 없음');
      result.failed++;
      continue;
    }
    let delivered = 0;
    const errors: string[] = [];
    for (const sub of subs) {
      try {
        await sender.send(sub, payload);
        delivered++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await store.removeSubscription(sub.endpoint);
          subs = subs.filter((s) => s.endpoint !== sub.endpoint);
          result.removedSubscriptions++;
        }
        errors.push(status ? `HTTP ${status}` : e instanceof Error ? e.message : String(e));
      }
    }
    await store.finish(alert.id, delivered > 0, delivered > 0 ? '' : errors.join(', ').slice(0, 300));
    if (delivered > 0) result.sent++;
    else result.failed++;
  }
  return result;
}
