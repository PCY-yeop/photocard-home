// Supabase Edge Function: Web Push to admin devices for each new web visit request (NOT DEPLOYED YET).
//
// Trigger: Database Webhook on INSERT into public.njs_notifications → POST this function with header
//          `x-njs-webhook-secret: <NJS_WEBHOOK_SECRET>`. (A cron call also works; it drains pending alerts.)
// Requires migration 20261202_njs_soft_delete_push.sql (njs_push_subscriptions, updated claim function).
// Secrets (Edge Function env only — never in the frontend):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   provided by Supabase
//   NJS_WEBHOOK_SECRET                         shared secret for the webhook header
//   NJS_VAPID_PUBLIC_KEY, NJS_VAPID_PRIVATE_KEY Web Push key pair (`npx web-push generate-vapid-keys`)
//   NJS_VAPID_SUBJECT                          contact URL or mailto: for push services (operator's choice)
// The frontend needs the same public key as VITE_NJS_VAPID_PUBLIC_KEY (Vercel Production env).
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { processAdminPush, type AlertStore, type PushSender } from './core.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('NJS_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-njs-webhook-secret') !== secret) return new Response('forbidden', { status: 403 });

  const pub = Deno.env.get('NJS_VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('NJS_VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('NJS_VAPID_SUBJECT');
  if (!pub || !priv || !subject) return new Response('VAPID settings are missing', { status: 500 });
  webpush.setVapidDetails(subject, pub, priv);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const store: AlertStore = {
    async claim(batchSize) {
      const { data, error } = await sb.rpc('njs_claim_notifications', { batch_size: batchSize });
      if (error) throw error;
      return data ?? [];
    },
    async finish(id, ok, errorText = '') {
      const { error } = await sb.rpc('njs_finish_notification', { notification_id: id, ok, error_text: errorText, message_id: '' });
      if (error) throw error;
    },
    async subscriptions() {
      const { data, error } = await sb.from('njs_push_subscriptions').select('endpoint, p256dh, auth').eq('enabled', true);
      if (error) throw error;
      return data ?? [];
    },
    async removeSubscription(endpoint) {
      await sb.from('njs_push_subscriptions').delete().eq('endpoint', endpoint);
    },
  };
  const sender: PushSender = {
    async send(sub, payload) {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600, urgency: 'high' });
    },
  };

  try {
    return Response.json(await processAdminPush(store, sender));
  } catch (e) {
    console.error(e);
    return new Response('push processing failed', { status: 500 });
  }
});
