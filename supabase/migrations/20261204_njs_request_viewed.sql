-- Stores when a Studio administrator first opened a request without changing its workflow status.
begin;
alter table public.njs_requests add column viewed_at timestamptz;
grant update (viewed_at) on public.njs_requests to authenticated;
commit;
