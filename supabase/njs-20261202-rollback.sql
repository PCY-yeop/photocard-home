-- 20261202_njs_soft_delete_push.sql 되돌리기 (문제가 있을 때만, 사용자 확인 후 실행).
-- 주의: 삭제 표시(deleted_at)한 접수가 있으면 그 표시가 사라져 다시 접수함에 보여요.
--       등록된 푸시 구독도 모두 지워져요. 접수 자체는 지워지지 않아요.
begin;

drop trigger if exists njs_requests_cancel_alerts on public.njs_requests;
drop trigger if exists njs_requests_stamp_deleted on public.njs_requests;
drop function if exists public.njs_requests_cancel_alerts();
drop function if exists public.njs_requests_stamp_deleted();
drop index if exists public.njs_requests_active_date_idx;

revoke update (deleted_at) on public.njs_requests from authenticated;
alter table public.njs_requests drop column if exists deleted_by;
alter table public.njs_requests drop column if exists deleted_at;

-- 알림 꺼내기 함수를 20261130 원래 버전으로 되돌려요.
create or replace function public.njs_claim_notifications(batch_size integer default 10, max_attempts integer default 3)
returns setof public.njs_notifications
language sql security definer set search_path = '' as $$
  update public.njs_notifications n
     set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
   where n.id in (
     select id from public.njs_notifications
      where status in ('pending', 'failed') and attempts < max_attempts
      order by created_at
      limit batch_size
      for update skip locked
   )
  returning n.*;
$$;

drop table if exists public.njs_push_subscriptions;

commit;
