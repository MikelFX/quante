-- Interest test for the Pro tier (2026-12-17, lib/pro-interest.ts, /api/pricing/interest).
-- One row per visitor (IP hash), day, plan and event. Service role only.
create table if not exists public.pricing_interest (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date,
  plan text not null check (plan in ('pro')),
  event text not null check (event in ('view', 'click')),
  locale text not null default 'cs',
  credits_bucket integer not null default 0,
  hosted integer not null default 0,
  ip_hash text not null,
  unique (plan, event, ip_hash, day)
);
alter table public.pricing_interest enable row level security;
create index if not exists pricing_interest_created on public.pricing_interest (created_at desc);
