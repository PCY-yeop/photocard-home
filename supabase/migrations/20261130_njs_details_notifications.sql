-- 내집쇼츠 2차 마이그레이션 (NOT APPLIED YET — run once in the 관리자앱 project SQL editor after review).
-- Prerequisite: supabase/naejipshorts-bootstrap.sql is already applied (njs_sites, njs_site_types, njs_requests, njs_admins, njs_is_admin()).
-- Scope: only njs_* objects and the njs-site-images storage bucket. Nothing of the existing 방문예약 앱 is touched.
--
-- Adds:
--   1. njs_sites: 단지배치도, 입지 이미지, 가격 공개 여부, updated_at
--   2. njs_site_types: 평면도·면적·설명·타입별 분양가 (types are registered once and reused everywhere)
--   3. njs_notifications: one SMS notification row per new visit request (unique → no duplicate sends)
--   4. njs_claim_notifications(): atomic claim for the Edge Function (service_role only)
--   5. storage bucket njs-site-images (public read, admin-only write)
--   6. price guard: visitors read only njs_public_sites / njs_public_site_types views, which blank `price`
--      when price_public = false. The base tables become admin-only for SELECT (RLS cannot hide columns).
--      The request INSERT policy is rewritten to check site/type through a security-definer function.
begin;

-- 1. Site details ------------------------------------------------------------
alter table public.njs_sites
  add column site_plan_image text not null default '',
  add column location_images jsonb not null default '[]' check (jsonb_typeof(location_images) = 'array'),
  add column price_public boolean not null default true,
  add column updated_at timestamptz not null default now();

create function public.njs_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.njs_touch_updated_at() from public, anon, authenticated;
create trigger njs_sites_touch before update on public.njs_sites
  for each row execute function public.njs_touch_updated_at();

-- 2. Type details ------------------------------------------------------------
alter table public.njs_site_types
  add column area text not null default '' check (char_length(area) <= 60),
  add column plan_image text not null default '',
  add column description text not null default '' check (char_length(description) <= 500),
  add column price text not null default '' check (char_length(price) <= 200);
create index njs_site_types_site_idx on public.njs_site_types (site_id, sort_order);
-- The legacy njs_sites.floor_plans column stays (unused by the app) so nothing existing breaks.

-- 3. SMS notifications -------------------------------------------------------
create table public.njs_notifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.njs_requests(id),
  channel text not null default 'sms' check (channel = 'sms'),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text not null default '',
  provider_message_id text not null default '',
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);
create index njs_notifications_status_idx on public.njs_notifications (status, created_at);
alter table public.njs_notifications enable row level security;
revoke all on public.njs_notifications from public, anon, authenticated;
grant select on public.njs_notifications to authenticated;
create policy njs_admin_read_notifications on public.njs_notifications
  for select to authenticated using ((select public.njs_is_admin()));
-- No insert/update policy: rows are created by the trigger below and updated by the Edge Function (service_role).

-- Runs as the table owner so an anonymous visitor's INSERT can enqueue without seeing the queue.
create function public.njs_enqueue_visit_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.request_kind = 'visit' then
    insert into public.njs_notifications (request_id) values (new.id)
    on conflict (request_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.njs_enqueue_visit_notification() from public, anon, authenticated;
create trigger njs_requests_enqueue_notification after insert on public.njs_requests
  for each row execute function public.njs_enqueue_visit_notification();

-- 4. Atomic claim: moves up to `batch_size` sendable rows to 'sending' and returns them.
-- 'sending' rows are never re-claimed automatically (a crash mid-send must not cause a second SMS);
-- 'failed' rows are retried until `max_attempts`.
create function public.njs_claim_notifications(batch_size integer default 10, max_attempts integer default 3)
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
revoke all on function public.njs_claim_notifications(integer, integer) from public, anon, authenticated;
grant execute on function public.njs_claim_notifications(integer, integer) to service_role;

create function public.njs_finish_notification(notification_id uuid, ok boolean, error_text text default '', message_id text default '')
returns void
language sql security definer set search_path = '' as $$
  update public.njs_notifications
     set status = case when ok then 'sent' else 'failed' end,
         sent_at = case when ok then now() else sent_at end,
         last_error = case when ok then '' else left(coalesce(error_text, ''), 300) end,
         provider_message_id = coalesce(message_id, '')
   where id = notification_id and status = 'sending';
$$;
revoke all on function public.njs_finish_notification(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.njs_finish_notification(uuid, boolean, text, text) to service_role;

-- 5. Image storage -----------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('njs-site-images', 'njs-site-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy njs_images_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'njs-site-images' and (select public.njs_is_admin()));
create policy njs_images_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'njs-site-images' and (select public.njs_is_admin()));
create policy njs_images_admin_delete on storage.objects
  for delete to authenticated using (bucket_id = 'njs-site-images' and (select public.njs_is_admin()));
-- Public bucket: files are readable by URL without a SELECT policy.

-- 6. Price guard -------------------------------------------------------------
-- RLS filters rows, not columns: any visitor who may read a published njs_sites row also gets `price`.
-- So visitors lose direct SELECT on the base tables and read these views instead. The views run with the
-- owner's rights (that is how they see rows without the dropped policies), expose only public columns,
-- and blank prices unless price_public. Admins keep full access to the base tables via njs_admin_manage_*.
create view public.njs_public_sites with (security_barrier = true) as
select s.id, s.name, s.region, s.address, s.sale_type, s.status, s.hero_image, s.blog_url, s.summary,
       s.overview, s.location, s.location_images, s.site_plan_image,
       case when s.price_public then s.price else '' end as price,
       s.price_public, s.benefits, s.shorts, s.published, s.sort_order, s.created_at
  from public.njs_sites s
 where s.published;

create view public.njs_public_site_types with (security_barrier = true) as
select t.id, t.site_id, t.label, t.active, t.sort_order, t.area, t.plan_image, t.description,
       case when s.price_public then t.price else '' end as price
  from public.njs_site_types t
  join public.njs_sites s on s.id = t.site_id
 where t.active and s.published;

-- Explicit grants: Supabase's default privileges would otherwise give anon INSERT/UPDATE/DELETE on new views,
-- and njs_public_sites is auto-updatable (writes would run with the owner's rights).
revoke all on public.njs_public_sites, public.njs_public_site_types from public, anon, authenticated;
grant select on public.njs_public_sites, public.njs_public_site_types to anon, authenticated;

drop policy njs_read_published_sites on public.njs_sites;
drop policy njs_read_active_types on public.njs_site_types;
revoke select on public.njs_sites, public.njs_site_types from anon;
-- authenticated keeps the SELECT grant; only njs_admin_manage_* policies (njs_is_admin()) let rows through.

-- The old INSERT policy read njs_sites/njs_site_types as the visitor, which no longer works without SELECT.
create function public.njs_request_target_ok(p_site_id uuid, p_type_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.njs_sites s where s.id = p_site_id and s.published)
     and (p_type_id is null or exists (
       select 1 from public.njs_site_types t where t.id = p_type_id and t.site_id = p_site_id and t.active
     ));
$$;
revoke all on function public.njs_request_target_ok(uuid, uuid) from public, anon, authenticated;
grant execute on function public.njs_request_target_ok(uuid, uuid) to anon, authenticated;

drop policy njs_submit_request on public.njs_requests;
create policy njs_submit_request on public.njs_requests
  for insert to anon, authenticated with check (
    status = 'new'
    and (preferred_at is null or preferred_at > now())
    and public.njs_request_target_ok(site_id, type_id)
  );

commit;
