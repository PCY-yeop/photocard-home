// Supabase Edge Function: sends the admin an SMS for each new visit request (NOT DEPLOYED YET).
//
// Trigger: Database Webhook on INSERT into public.njs_notifications → POST this function
//          with header `x-njs-webhook-secret: <NJS_WEBHOOK_SECRET>`. A cron call works too (it drains pending rows).
// Secrets (Edge Function env only — never in the frontend):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (provided by Supabase)
//   NJS_WEBHOOK_SECRET                        shared secret for the webhook header
//   NJS_ADMIN_SMS_TO                          관리자 업무용 휴대폰 (수신)
//   NJS_SMS_PROVIDER                          'test' (default; logs only). Real providers are added once chosen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createTestSender, processNotifications, type NotificationStore, type SmsSender } from './core.ts';

function senderFromEnv(): SmsSender {
  const provider = Deno.env.get('NJS_SMS_PROVIDER') ?? 'test';
  if (provider === 'test') return createTestSender();
  // Add the confirmed provider here (credentials from Deno.env only), e.g. case 'solapi': return createSolapiSender(...)
  throw new Error(`SMS provider '${provider}' is not implemented`);
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NJS_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-njs-webhook-secret') !== secret) return new Response('forbidden', { status: 403 });

  const adminPhone = Deno.env.get('NJS_ADMIN_SMS_TO');
  if (!adminPhone) return new Response('NJS_ADMIN_SMS_TO is not set', { status: 500 });

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const store: NotificationStore = {
    async claim(batchSize) {
      const { data, error } = await sb.rpc('njs_claim_notifications', { batch_size: batchSize });
      if (error) throw error;
      return data ?? [];
    },
    async finish(id, ok, errorText = '', messageId = '') {
      const { error } = await sb.rpc('njs_finish_notification', { notification_id: id, ok, error_text: errorText, message_id: messageId });
      if (error) throw error;
    },
  };

  try {
    const result = await processNotifications(store, senderFromEnv(), adminPhone);
    return Response.json(result);
  } catch (e) {
    console.error(e);
    return new Response('notification processing failed', { status: 500 });
  }
});
