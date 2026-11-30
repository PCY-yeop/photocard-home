// Pure notification logic shared by the Edge Function (index.ts) and the local test (scripts/test-sms-flow.ts).
// No Deno/Node APIs here so both runtimes can import it.

export const VISIT_SMS_TEXT = '[내집쇼츠] 새 방문예약이 접수됐어요. 관리자 접수함에서 확인해 주세요.';

export interface ClaimedNotification {
  id: string;
  request_id: string;
}

export interface NotificationStore {
  /** Atomically moves sendable rows to 'sending' (njs_claim_notifications). */
  claim(batchSize: number): Promise<ClaimedNotification[]>;
  /** Marks a claimed row 'sent' or 'failed' (njs_finish_notification). */
  finish(id: string, ok: boolean, error?: string, messageId?: string): Promise<void>;
}

export interface SmsSender {
  send(to: string, text: string): Promise<{ messageId: string }>;
}

/**
 * Sends one SMS per claimed notification. The text never contains customer data (name, phone, note);
 * the operator reads those in the logged-in inbox. A failed send only marks the notification failed —
 * the request row itself is never touched, so it stays visible in the inbox.
 */
export async function processNotifications(store: NotificationStore, sender: SmsSender, adminPhone: string, batchSize = 10) {
  const claimed = await store.claim(batchSize);
  const result = { claimed: claimed.length, sent: 0, failed: 0 };
  for (const n of claimed) {
    try {
      const { messageId } = await sender.send(adminPhone, VISIT_SMS_TEXT);
      await store.finish(n.id, true, '', messageId);
      result.sent++;
    } catch (e) {
      await store.finish(n.id, false, e instanceof Error ? e.message : String(e));
      result.failed++;
    }
  }
  return result;
}

/** Test sender: records messages instead of sending. Used while the provider is not confirmed. */
export function createTestSender(log: (line: string) => void = console.log): SmsSender & { sent: { to: string; text: string }[] } {
  const sent: { to: string; text: string }[] = [];
  return {
    sent,
    async send(to, text) {
      sent.push({ to, text });
      log(`[test-sms] to=${to.replace(/\d(?=\d{4})/g, '*')} text=${text}`);
      return { messageId: `test-${sent.length}` };
    },
  };
}
