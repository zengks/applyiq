-- Plan and usage limit messages no longer point to an upgrade, since paid plans are
-- not offered yet. The "Plan limit:" / "Usage limit:" prefixes stay: the app matches them.
create or replace function public.enforce_record_limit() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare total integer; paid boolean;
begin
  if auth.uid() is null then return new; end if;
  if auth.uid() <> new.user_id then raise exception 'Not authorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  paid := public.has_pro_access(new.user_id);
  if tg_table_name = 'applications' then
    if exists(select 1 from public.applications where id = new.id and user_id = new.user_id) then return new; end if;
    select count(*) into total from public.applications where user_id = new.user_id;
    if not paid and total >= 5 then raise exception 'Plan limit: The Free plan includes 5 saved applications. Remove one to add another.'; end if;
  else
    if exists(select 1 from public.resumes where id = new.id and user_id = new.user_id) then return new; end if;
    select count(*) into total from public.resumes where user_id = new.user_id;
    if total >= (case when paid then 3 else 1 end) then
      raise exception '%', case when paid then 'Plan limit: Pro includes 3 résumés. Remove one to add another.'
        else 'Plan limit: The Free plan includes 1 résumé. Remove it to add a different one.' end;
    end if;
  end if;
  return new;
end $$;

create or replace function public.reserve_ai_analysis(account_id uuid, feature_name text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare paid boolean; hourly integer; monthly integer; spend numeric; reservation uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(account_id::text, 0));
  paid := public.has_pro_access(account_id);
  select count(*) into hourly from public.api_analysis_requests where user_id = account_id and created_at >= now() - interval '1 hour';
  if hourly >= (case when paid then 30 else 5 end) then raise exception 'Usage limit: Too many analyses this hour. Please wait and try again.'; end if;
  select count(*) into monthly from public.api_analysis_requests where user_id = account_id and created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  if not paid and monthly >= 3 then raise exception 'Usage limit: The Free plan includes 3 AI requests per calendar month. Your allowance resets on the 1st (UTC).'; end if;
  select coalesce(sum(cost_usd),0) into spend from public.api_usage where user_id = account_id and created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  if spend >= 50 then raise exception 'Usage limit: Your monthly AI fair-use budget has been reached.'; end if;
  insert into public.api_analysis_requests(user_id, feature) values(account_id, feature_name) returning id into reservation;
  return reservation;
end $$;

-- Same access as before; the uid is read once per statement instead of once per row.
alter policy subscriptions_select_own on public.subscriptions to authenticated
  using ((select auth.uid()) = user_id);
alter policy api_usage_select_own on public.api_usage to authenticated
  using ((select auth.uid()) = user_id);
alter policy api_rate_limit_hits_select_own on public.api_rate_limit_hits to authenticated
  using ((select auth.uid()) = user_id);
