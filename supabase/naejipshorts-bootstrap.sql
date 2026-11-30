-- 내집쇼츠 전용 초기 스키마. 대상 프로젝트를 확인한 뒤 한 번 실행합니다.
-- 같은 이름의 객체가 이미 있으면 트랜잭션 전체가 취소됩니다.
begin;

create table public.njs_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.njs_admins enable row level security;
revoke all on public.njs_admins from public, anon, authenticated;

create function public.njs_is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.njs_admins where user_id = auth.uid());
$$;
revoke all on function public.njs_is_admin() from public, anon, authenticated;
grant execute on function public.njs_is_admin() to authenticated;

create table public.njs_sites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  region text not null check (char_length(btrim(region)) between 1 and 40),
  address text not null default '',
  sale_type text not null default '아파트',
  status text not null default '분양중' check (status in ('분양중', '분양예정', '분양완료')),
  hero_image text not null default '',
  blog_url text not null default '' check (blog_url = '' or blog_url ~* '^https?://[^[:space:]]+$'),
  summary text not null default '',
  overview jsonb not null default '[]' check (jsonb_typeof(overview) = 'array'),
  location text not null default '',
  floor_plans jsonb not null default '[]' check (jsonb_typeof(floor_plans) = 'array'),
  price text not null default '',
  benefits text not null default '',
  shorts jsonb not null default '[]' check (jsonb_typeof(shorts) = 'array'),
  contact_phone text not null default '',
  published boolean not null default false,
  featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.njs_site_types (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.njs_sites(id),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  active boolean not null default true,
  sort_order integer not null default 0,
  unique (site_id, id)
);

create table public.njs_requests (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.njs_sites(id),
  type_id uuid,
  request_kind text not null check (request_kind in ('price', 'visit', 'consultation')),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 80),
  customer_phone text not null check (customer_phone ~ '^[0-9+() -]{8,24}$' and char_length(regexp_replace(customer_phone, '[^0-9]', '', 'g')) between 8 and 15),
  preferred_at timestamptz,
  note text not null default '' check (char_length(note) <= 1000),
  contact_consent boolean not null check (contact_consent),
  status text not null default 'new' check (status in ('new', 'contacted', 'confirmed', 'closed')),
  created_at timestamptz not null default now(),
  foreign key (site_id, type_id) references public.njs_site_types(site_id, id),
  check (
    (request_kind = 'visit' and preferred_at is not null) or
    (request_kind <> 'visit' and preferred_at is null)
  ),
  check (status <> 'confirmed' or request_kind = 'visit')
);

create index njs_requests_status_date_idx on public.njs_requests (status, created_at desc);
create index njs_requests_site_date_idx on public.njs_requests (site_id, created_at desc);

alter table public.njs_sites enable row level security;
alter table public.njs_site_types enable row level security;
alter table public.njs_requests enable row level security;
revoke all on public.njs_sites, public.njs_site_types, public.njs_requests from public, anon, authenticated;

grant select on public.njs_sites, public.njs_site_types to anon, authenticated;
grant insert, update, delete on public.njs_sites, public.njs_site_types to authenticated;
grant insert (site_id, type_id, request_kind, customer_name, customer_phone, preferred_at, note, contact_consent)
  on public.njs_requests to anon, authenticated;
grant select, update (status) on public.njs_requests to authenticated;

create policy njs_read_published_sites on public.njs_sites
  for select to anon, authenticated using (published);
create policy njs_admin_manage_sites on public.njs_sites
  for all to authenticated using ((select public.njs_is_admin())) with check ((select public.njs_is_admin()));

create policy njs_read_active_types on public.njs_site_types
  for select to anon, authenticated using (
    active and exists (select 1 from public.njs_sites s where s.id = njs_site_types.site_id and s.published)
  );
create policy njs_admin_manage_types on public.njs_site_types
  for all to authenticated using ((select public.njs_is_admin())) with check ((select public.njs_is_admin()));

create policy njs_submit_request on public.njs_requests
  for insert to anon, authenticated with check (
    status = 'new'
    and (preferred_at is null or preferred_at > now())
    and exists (select 1 from public.njs_sites s where s.id = njs_requests.site_id and s.published)
    and (type_id is null or exists (
      select 1 from public.njs_site_types t
      where t.id = njs_requests.type_id and t.site_id = njs_requests.site_id and t.active
    ))
  );
create policy njs_admin_read_requests on public.njs_requests
  for select to authenticated using ((select public.njs_is_admin()));
create policy njs_admin_update_request_status on public.njs_requests
  for update to authenticated using ((select public.njs_is_admin())) with check ((select public.njs_is_admin()));

commit;

-- 관리자 계정을 Supabase Authentication → Users에서 생성한 다음,
-- 해당 사용자 UUID를 확인하여 아래 한 줄의 주석을 풀어 별도로 실행합니다.
-- insert into public.njs_admins (user_id) values ('사용자-UUID') on conflict do nothing;
