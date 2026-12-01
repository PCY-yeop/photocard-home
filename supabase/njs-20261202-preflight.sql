-- 20261202_njs_soft_delete_push.sql 적용 전 읽기 전용 점검 (관리자앱 프로젝트 SQL Editor에서 실행).
-- 아무것도 바꾸지 않아요. 결과 표의 ok 열이 모두 true면 적용해도 돼요.
-- false가 하나라도 있으면 적용하지 말고 그 행을 알려 주세요.
begin read only;

with checks(item, expected, actual) as (
  values
    -- 이미 적용된 것이 없어야 해요 (두 번 실행 방지)
    ('njs_requests.deleted_at 열 없음', 'false',
      (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'deleted_at'))::text),
    ('njs_requests.deleted_by 열 없음', 'false',
      (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'deleted_by'))::text),
    ('njs_push_subscriptions 테이블 없음', 'true',
      (to_regclass('public.njs_push_subscriptions') is null)::text),
    ('njs_requests_stamp_deleted 함수 없음', 'true',
      (to_regprocedure('public.njs_requests_stamp_deleted()') is null)::text),
    ('njs_requests_cancel_alerts 함수 없음', 'true',
      (to_regprocedure('public.njs_requests_cancel_alerts()') is null)::text),
    ('njs_requests_active_date_idx 인덱스 없음', 'true',
      (to_regclass('public.njs_requests_active_date_idx') is null)::text),
    ('njs_admin_own_push_subscriptions 정책 없음', 'false',
      (exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'njs_admin_own_push_subscriptions'))::text),

    -- 선행 조건 (bootstrap + 20261130)이 있어야 해요
    ('njs_is_admin() 함수 있음', 'true',
      (to_regprocedure('public.njs_is_admin()') is not null)::text),
    ('njs_notifications 테이블 있음 (20261130)', 'true',
      (to_regclass('public.njs_notifications') is not null)::text),
    ('njs_claim_notifications(integer,integer) 있음 (20261130)', 'true',
      (to_regprocedure('public.njs_claim_notifications(integer,integer)') is not null)::text),
    ('njs_finish_notification 있음 (20261130)', 'true',
      (to_regprocedure('public.njs_finish_notification(uuid,boolean,text,text)') is not null)::text),
    ('njs_notifications.status 에 failed 허용', 'true',
      (exists (select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid
               where t.relname = 'njs_notifications' and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%failed%'))::text),
    ('관리자 접수 수정 정책 njs_admin_update_request_status 있음', 'true',
      (exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'njs_requests' and policyname = 'njs_admin_update_request_status'))::text),
    ('authenticated 의 njs_requests.status 수정 권한 있음', 'true',
      has_column_privilege('authenticated', 'public.njs_requests', 'status', 'UPDATE')::text),
    ('authenticated 의 njs_requests.deleted_at 권한은 아직 없음(열 없음)', 'true',
      (not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'deleted_at'))::text),

    -- 참고: 20261201(직접 추가)은 적용되지 않은 상태가 맞아요. 적용돼 있어도 20261202에는 문제없어요.
    ('참고: 20261201 미적용 (njs_requests.source 열 없음)', 'false',
      (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'source'))::text)
)
select item as 항목, expected as 기대값, actual as 실제값, (expected = actual) as ok
from checks;

-- 참고 정보: 현재 접수와 알림 대기열 상태 (적용 후 비교용)
select count(*) as 전체_접수,
       count(*) filter (where status = 'new') as 새_요청,
       count(*) filter (where request_kind = 'visit') as 방문예약
from public.njs_requests;

select status, count(*) as 건수
from public.njs_notifications
group by status
order by status;

commit;
