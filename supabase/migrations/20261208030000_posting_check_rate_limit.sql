-- Caps how many posting URLs one account can make the server fetch per hour, so the
-- status check cannot be used to send repeated requests to third-party sites.
create table if not exists public.posting_check_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url_count integer not null check (url_count > 0),
  created_at timestamptz not null default now()
);
create index if not exists posting_check_requests_user_created_idx on public.posting_check_requests(user_id, created_at);
alter table public.posting_check_requests enable row level security;
revoke all on public.posting_check_requests from anon, authenticated;
grant all on public.posting_check_requests to service_role;

-- Only the server can reserve checks. The advisory lock makes parallel requests count.
create or replace function public.reserve_posting_checks(account_id uuid, urls integer) returns void
language plpgsql security invoker set search_path = '' as $$
declare recent integer;
begin
  if urls is null or urls < 1 then raise exception 'urls must be positive'; end if;
  perform pg_advisory_xact_lock(hashtextextended(account_id::text, 1));
  delete from public.posting_check_requests where user_id = account_id and created_at < now() - interval '1 day';
  select coalesce(sum(url_count), 0) into recent from public.posting_check_requests
    where user_id = account_id and created_at >= now() - interval '1 hour';
  if recent + urls > 200 then
    raise exception 'Usage limit: Too many job link checks this hour. Please try again later.';
  end if;
  insert into public.posting_check_requests(user_id, url_count) values (account_id, urls);
end $$;
revoke all on function public.reserve_posting_checks(uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_posting_checks(uuid, integer) to service_role;
