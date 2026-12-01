-- 내집쇼츠 5차 마이그레이션: 알림 대기열 → njs-admin-push Edge Function 호출 (Database Webhook 역할).
-- Prerequisite: bootstrap, 20261130, 20261202 applied; Edge Function njs-admin-push deployed with
--               --no-verify-jwt; Vault secret 'njs_webhook_secret' created (same value as the function's
--               NJS_WEBHOOK_SECRET). The secret is NOT in this file: it is read from Vault at call time.
-- Scope: pg_net extension + one njs_* trigger function + one trigger on njs_notifications. Run once.
--
-- Why not the dashboard "Database Webhooks" UI: it stores header values in plain text inside the trigger
-- definition. This trigger does the same HTTP call (pg_net) but reads the header secret from Vault.
--
-- Behaviour:
--   - Fires AFTER INSERT on njs_notifications. Rows are only created for new *web* visit requests
--     (njs_enqueue_visit_notification), so consultations never call the function.
--   - The function itself decides what to send (njs_claim_notifications skips deleted / handled / stale).
--   - Never blocks the customer's request: if the secret is missing or the HTTP call cannot be queued,
--     the insert still succeeds and the alert simply stays in the queue.
begin;

create extension if not exists pg_net with schema extensions;

create function public.njs_call_admin_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hook_secret text;
begin
  select decrypted_secret into hook_secret
    from vault.decrypted_secrets
   where name = 'njs_webhook_secret'
   limit 1;
  if hook_secret is null or hook_secret = '' then
    return new; -- not configured yet: keep the alert queued, do nothing
  end if;
  perform net.http_post(
    url := 'https://rqlvyeuctwnmqtesmjpj.supabase.co/functions/v1/njs-admin-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-njs-webhook-secret', hook_secret),
    body := jsonb_build_object('notification_id', new.id),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'njs_call_admin_push: %', sqlerrm; -- never block the customer's request
  return new;
end;
$$;
revoke all on function public.njs_call_admin_push() from public, anon, authenticated;

create trigger njs_notifications_call_admin_push after insert on public.njs_notifications
  for each row execute function public.njs_call_admin_push();

commit;
