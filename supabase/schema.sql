-- SUPERSEDED — do not run. The applied schema is supabase/naejipshorts-bootstrap.sql (njs_* tables),
-- followed by supabase/migrations/*. Kept only as the first-round draft for reference.
-- 내집쇼츠 Supabase schema DRAFT. Not applied anywhere yet — review before running.
-- Mirrors src/types.ts (camelCase in TS ↔ snake_case here).

create table if not exists public.sites (
  id            text primary key,
  name          text not null,
  status        text not null default '분양중' check (status in ('분양중','분양예정','분양완료')),
  sale_type     text not null default '아파트' check (sale_type in ('아파트','오피스텔','민간임대','도시형생활주택')),
  region        text not null,
  address       text not null,
  hero_image    text not null default '',          -- Supabase Storage public URL
  summary       text not null default '',
  overview      jsonb not null default '[]'::jsonb, -- [{label, value}]
  location      text not null default '',
  floor_plans   jsonb not null default '[]'::jsonb, -- [{id, type, area, image, description}]
  price         text not null default '',
  benefits      text not null default '',
  shorts        jsonb not null default '[]'::jsonb, -- [{id, title, url, thumbnail}]
  contact_phone text not null default '',
  published     boolean not null default false,
  featured      boolean not null default false,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.sites add column if not exists blog_url text not null default '';

-- 방문예약 수신번호 is admin-only, so it lives in a separate table the public can never read.
create table if not exists public.site_private (
  site_id     text primary key references public.sites(id) on delete cascade,
  visit_phone text not null default ''
);

create table if not exists public.site_settings (
  id                 int primary key default 1 check (id = 1), -- single row
  brand_name         text not null default '내집쇼츠',
  youtube_url        text not null default '',
  instagram_url      text not null default '',
  default_phone      text not null default ''
);

-- Admins: rows here mark which auth users may write. Add the operator's auth.users id after signup.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table public.sites enable row level security;
alter table public.site_private enable row level security;
alter table public.site_settings enable row level security;
alter table public.admins enable row level security;

-- Public (anon) can read only published sites and settings.
create policy "public read published sites" on public.sites for select using (published or public.is_admin());
create policy "admin write sites" on public.sites for all using (public.is_admin()) with check (public.is_admin());
create policy "admin only site_private" on public.site_private for all using (public.is_admin()) with check (public.is_admin());
create policy "public read settings" on public.site_settings for select using (true);
create policy "admin write settings" on public.site_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admin read admins" on public.admins for select using (public.is_admin());

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger sites_touch before update on public.sites for each row execute function public.touch_updated_at();

-- Storage: create a public bucket 'site-images' (hero images, floor plans).
-- Policies: anyone can read; only is_admin() can insert/update/delete objects.
