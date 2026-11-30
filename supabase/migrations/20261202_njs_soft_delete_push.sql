-- 내집쇼츠 4차 마이그레이션: 접수 삭제(복구 가능) + 관리자 웹 푸시 구독 (NOT APPLIED YET).
-- Prerequisite: naejipshorts-bootstrap.sql and 20261130_njs_details_notifications.sql are applied.
-- Independent of 20261201_njs_manual_requests.sql (which is NOT applied and may never be). Run once.
-- Scope: njs_* objects only.
--
-- Adds:
--   1. Soft delete on njs_requests: deleted_at / deleted_by. Only admins can set it (existing admin UPDATE policy).
--      Restore: update public.njs_requests set deleted_at = null where id = '<id>';
--   2. Deleting a request cancels its pending admin alert, and the alert claim skips deleted requests.
--      The claim also skips requests that are no longer 'new' or older than 1 day (no stale alert flood
--      when push is switched on for the first time).
--   3. njs_push_subscriptions: one row per admin device that pressed '알림 받기' (Web Push).
--      Only the owning admin can read/write their rows; the Edge Function reads them with service_role.
begin;

-- 1. Soft delete -------------------------------------------------------------
alter table public.njs_requests
  add column deleted_at timestamptz,
  add column deleted_by uuid;

-- Bootstrap granted UPDATE (status) only. Admins may now also set deleted_at; RLS policy
-- njs_admin_update_request_status (njs_is_admin()) still decides who can update at all.
grant update (deleted_at) on public.njs_requests to authenticated;

create function public.njs_requests_stamp_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := case when new.deleted_at is null then null else auth.uid() end;
  end if;
  return new;
end;
$$;
revoke all on function public.njs_requests_stamp_deleted() from public, anon, authenticated;
create trigger njs_requests_stamp_deleted before update of deleted_at on public.njs_requests
  for each row execute function public.njs_requests_stamp_deleted();

create function public.njs_requests_cancel_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.njs_notifications
     set status = 'failed', last_error = '접수 삭제'
   where request_id = new.id and status in ('pending', 'failed');
  return new;
end;
$$;
revoke all on function public.njs_requests_cancel_alerts() from public, anon, authenticated;
create trigger njs_requests_cancel_alerts after update of deleted_at on public.njs_requests
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.njs_requests_cancel_alerts();

create index njs_requests_active_date_idx on public.njs_requests (created_at desc) where deleted_at is null;

-- 2. Alert claim: skip deleted / handled / stale requests -------------------
-- (create or replace keeps the existing grant: execute to service_role only.)
create or replace function public.njs_claim_notifications(batch_size integer default 10, max_attempts integer default 3)
returns setof public.njs_notifications
language sql security definer set search_path = '' as $$
  update public.njs_notifications n
     set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
   where n.id in (
     select q.id
       from public.njs_notifications q
       join public.njs_requests r on r.id = q.request_id
      where q.status in ('pending', 'failed')
        and q.attempts < max_attempts
        and r.deleted_at is null
        and r.status = 'new'
        and q.created_at > now() - interval '1 day'
      order by q.created_at
      limit batch_size
      for update of q skip locked
   )
  returning n.*;
$$;

-- 3. Web Push subscriptions --------------------------------------------------
create table public.njs_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  device_label text not null default '' check (char_length(device_label) <= 120),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.njs_push_subscriptions enable row level security;
revoke all on public.njs_push_subscriptions from public, anon, authenticated;
grant select, insert, delete on public.njs_push_subscriptions to authenticated;
-- Upsert (on conflict endpoint) updates these columns.
grant update (endpoint, p256dh, auth, device_label, enabled) on public.njs_push_subscriptions to authenticated;

create policy njs_admin_own_push_subscriptions on public.njs_push_subscriptions
  for all to authenticated
  using ((select public.njs_is_admin()) and user_id = (select auth.uid()))
  with check ((select public.njs_is_admin()) and user_id = (select auth.uid()));

commit;
