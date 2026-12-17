create table if not exists public.results_interest (
  kind text not null check (kind in ('price-drop', 'meterline-call')),
  email text not null check (length(email) between 3 and 254),
  stack jsonb not null check (jsonb_typeof(stack) = 'array' and jsonb_array_length(stack) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (kind, email, stack)
);

create table if not exists public.results_interest_quota (
  ip_key text not null,
  window_start timestamptz not null,
  used integer not null,
  primary key (ip_key, window_start)
);
create index if not exists results_interest_quota_time on public.results_interest_quota (window_start);

alter table public.results_interest enable row level security;
alter table public.results_interest_quota enable row level security;
revoke all on public.results_interest, public.results_interest_quota from public;

create or replace function public.record_results_interest(
  p_kind text, p_email text, p_stack jsonb, p_ip_key text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  window_time timestamptz := pg_catalog.date_bin('15 minutes', pg_catalog.statement_timestamp(), timestamp with time zone '2000-01-01 00:00:00+00');
begin
  delete from public.results_interest_quota where window_start < window_time - interval '1 hour';
  insert into public.results_interest_quota (ip_key, window_start, used)
  values (p_ip_key, window_time, 1)
  on conflict (ip_key, window_start) do update
    set used = results_interest_quota.used + 1
    where results_interest_quota.used < 5;
  if not found then
    return greatest(1, ceil(extract(epoch from (window_time + interval '15 minutes' - pg_catalog.statement_timestamp())))::integer);
  end if;
  insert into public.results_interest (kind, email, stack)
  values (p_kind, p_email, p_stack)
  on conflict (kind, email, stack) do nothing;
  return 0;
end;
$$;

revoke all on function public.record_results_interest(text, text, jsonb, text) from public;
do $$
begin
  if exists (select from pg_catalog.pg_roles where rolname = 'anon') then
    revoke all on public.results_interest, public.results_interest_quota from anon, authenticated;
    revoke all on function public.record_results_interest(text, text, jsonb, text) from anon, authenticated;
  end if;
  if exists (select from pg_catalog.pg_roles where rolname = 'service_role') then
    grant select, insert on public.results_interest to service_role;
    grant select, insert, update, delete on public.results_interest_quota to service_role;
    grant execute on function public.record_results_interest(text, text, jsonb, text) to service_role;
  end if;
end;
$$;
