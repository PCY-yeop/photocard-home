-- 관리자앱 프로젝트에서 실행하는 읽기 전용 사전 점검.
begin read only;

select table_name, column_name, column_default
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'njs_sites' and column_name in ('site_plan_image', 'location_images', 'price_public', 'updated_at'))
    or (table_name = 'njs_site_types' and column_name in ('area', 'plan_image', 'description', 'price'))
  )
order by table_name, column_name;

select
  to_regclass('public.njs_notifications') as notifications_table,
  to_regclass('public.njs_site_types_site_idx') as types_index,
  to_regclass('public.njs_notifications_status_idx') as notifications_index,
  to_regprocedure('public.njs_touch_updated_at()') as touch_function,
  to_regprocedure('public.njs_enqueue_visit_notification()') as enqueue_function,
  to_regprocedure('public.njs_claim_notifications(integer,integer)') as claim_function,
  to_regprocedure('public.njs_finish_notification(uuid,boolean,text,text)') as finish_function;

select event_object_table, trigger_name
from information_schema.triggers
where event_object_schema = 'public'
  and trigger_name in ('njs_sites_touch', 'njs_requests_enqueue_notification');

-- Existing Storage policies can also apply to a newly created bucket.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where (schemaname = 'storage' and tablename = 'objects')
   or (schemaname = 'public' and tablename in ('njs_sites', 'njs_site_types', 'njs_requests', 'njs_notifications'))
order by schemaname, tablename, policyname;

select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'njs-site-images' or name = 'njs-site-images';

select count(*) as total_sites,
       count(*) filter (where published) as published_sites,
       count(*) filter (where published and btrim(price) <> '') as published_sites_with_price,
       count(*) filter (where not published and btrim(price) <> '') as unpublished_sites_with_price
from public.njs_sites;

commit;