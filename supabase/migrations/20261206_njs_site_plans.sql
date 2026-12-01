-- 단지배치도 여러 장 (multi-image site plans), linked directly to the site.
--
-- What it changes:
--   1. njs_sites.site_plans jsonb: ordered array of { id, image, title } (title optional, may be '').
--   2. Backfill: a site that already has the single site_plan_image gets it as its first (only) entry,
--      so nothing needs to be uploaded again.
--   3. njs_public_sites view: same columns as before, plus site_plans appended at the end.
--      Grants are re-asserted as SELECT-only for anon / authenticated (same as 20261130).
--
-- What it does NOT change: site_plan_image stays (the app keeps it equal to the first image, so older
-- app builds and the legacy fallback still work), storage buckets/policies, prices, requests, RLS.
-- Images stay in the existing public bucket njs-site-images; only their URLs are stored here.
-- Safe to re-run: the column add and backfill are guarded.
begin;

alter table public.njs_sites
  add column if not exists site_plans jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'njs_sites_site_plans_is_array') then
    alter table public.njs_sites
      add constraint njs_sites_site_plans_is_array check (jsonb_typeof(site_plans) = 'array');
  end if;
end $$;

update public.njs_sites
   set site_plans = jsonb_build_array(jsonb_build_object('id', 'legacy-site-plan', 'image', site_plan_image, 'title', ''))
 where site_plans = '[]'::jsonb
   and coalesce(btrim(site_plan_image), '') <> '';

-- Appending a column at the end is allowed by CREATE OR REPLACE VIEW; every existing column keeps its
-- name, type and position, so current app builds keep working.
create or replace view public.njs_public_sites with (security_barrier = true) as
select s.id, s.name, s.region, s.address, s.sale_type, s.status, s.hero_image, s.blog_url, s.summary,
       s.overview, s.location, s.location_images, s.site_plan_image,
       case when s.price_public then s.price else '' end as price,
       s.price_public, s.benefits, s.shorts, s.published, s.sort_order, s.created_at,
       s.site_plans
  from public.njs_sites s
 where s.published;

revoke all on public.njs_public_sites from public, anon, authenticated;
grant select on public.njs_public_sites to anon, authenticated;

commit;
