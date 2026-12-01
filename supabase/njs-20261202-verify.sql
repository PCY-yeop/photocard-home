-- 20261202_njs_soft_delete_push.sql 적용 직후 읽기 전용 확인 (관리자앱 프로젝트 SQL Editor에서 실행).
-- 아무것도 바꾸지 않아요. ok 열이 모두 true면 적용이 끝난 거예요.
begin read only;

with checks(item, expected, actual) as (
  values
    ('njs_requests.deleted_at 열 있음', 'true',
      (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'deleted_at'))::text),
    ('njs_requests.deleted_by 열 있음', 'true',
      (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'njs_requests' and column_name = 'deleted_by'))::text),
    ('기존 접수는 모두 삭제 안 된 상태', '0',
      (select count(*) from public.njs_requests where deleted_at is not null)::text),
    ('authenticated 가 deleted_at 수정 가능 (정책이 관리자만 허용)', 'true',
      has_column_privilege('authenticated', 'public.njs_requests', 'deleted_at', 'UPDATE')::text),
    ('anon 은 deleted_at 수정 불가', 'false',
      has_column_privilege('anon', 'public.njs_requests', 'deleted_at', 'UPDATE')::text),
    ('authenticated 는 연락처 수정 불가', 'false',
      has_column_privilege('authenticated', 'public.njs_requests', 'customer_phone', 'UPDATE')::text),
    ('삭제 표시 트리거 2개 있음', '2',
      (select count(*) from information_schema.triggers where event_object_schema = 'public' and event_object_table = 'njs_requests'
         and trigger_name in ('njs_requests_stamp_deleted', 'njs_requests_cancel_alerts'))::text),
    ('알림 꺼내기 함수가 삭제된 접수를 건너뜀', 'true',
      (pg_get_functiondef('public.njs_claim_notifications(integer,integer)'::regprocedure) like '%deleted_at is null%')::text),
    ('알림 꺼내기 함수는 service_role 만 실행', 'false',
      has_function_privilege('authenticated', 'public.njs_claim_notifications(integer,integer)', 'EXECUTE')::text),
    ('njs_push_subscriptions 테이블 있음', 'true',
      (to_regclass('public.njs_push_subscriptions') is not null)::text),
    ('njs_push_subscriptions RLS 켜짐', 'true',
      (select relrowsecurity from pg_class where oid = 'public.njs_push_subscriptions'::regclass)::text),
    ('anon 은 푸시 구독 조회 불가', 'false',
      has_table_privilege('anon', 'public.njs_push_subscriptions', 'SELECT')::text),
    ('관리자 본인 구독 정책 있음', 'true',
      (exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'njs_push_subscriptions' and policyname = 'njs_admin_own_push_subscriptions'))::text)
)
select item as 항목, expected as 기대값, actual as 실제값, (expected = actual) as ok
from checks;

commit;
