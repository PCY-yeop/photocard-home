-- 내집쇼츠 3차 마이그레이션: 관리자가 전화·문자로 받은 접수를 직접 추가 (NOT APPLIED YET).
-- Prerequisite: naejipshorts-bootstrap.sql and 20261130_njs_details_notifications.sql are applied. Run once.
-- Scope: njs_requests and njs_* functions/policies only.
--
-- Adds:
--   1. njs_requests.source: 'web' (고객 폼) | 'phone' | 'sms' (관리자 직접 추가). Existing rows become 'web'.
--   2. Admin INSERT policy: admins may add requests for any existing site/type, with any status allowed for the
--      kind, and a past or future visit time (a call may be logged after the fact).
--   3. Visitor INSERT policy now also requires source = 'web' and visitors get no INSERT on source/status,
--      so a customer cannot pretend to be a manual entry.
--   4. The SMS enqueue trigger skips manual entries (the operator typed them in; no alert needed).
begin;

alter table public.njs_requests
  add column source text not null default 'web' check (source in ('web', 'phone', 'sms'));

-- anon keeps the bootstrap column grant (no source/status). Only signed-in users may set them; the policies
-- below decide whether that is allowed (admins only).
grant insert (source, status) on public.njs_requests to authenticated;

drop policy njs_submit_request on public.njs_requests;
create policy njs_submit_request on public.njs_requests
  for insert to anon, authenticated with check (
    source = 'web'
    and status = 'new'
    and (preferred_at is null or preferred_at > now())
    and public.njs_request_target_ok(site_id, type_id)
  );

create policy njs_admin_insert_requests on public.njs_requests
  for insert to authenticated with check (
    (select public.njs_is_admin())
    and source in ('phone', 'sms')
  );
-- Table checks still apply to admin rows: contact_consent must be true, visit needs preferred_at,
-- 'confirmed' only for visit, type must belong to the site (FK).

create or replace function public.njs_enqueue_visit_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.request_kind = 'visit' and new.source = 'web' then
    insert into public.njs_notifications (request_id) values (new.id)
    on conflict (request_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.njs_enqueue_visit_notification() from public, anon, authenticated;

create index njs_requests_source_idx on public.njs_requests (source, created_at desc);

commit;
