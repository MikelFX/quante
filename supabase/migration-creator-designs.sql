-- Content Creator, part 2 (2026-12-22): design kits (font, text style, logo, own graphics), the assets
-- they use, and the design library where owners offer a design for free or for credits. Run AFTER
-- migration-creator.sql. Service role only (RLS on, no policies for clients): every read and write
-- goes through the app's API, which checks the owner. Safe to run more than once.

-- ─── The kit of a design ─────────────────────────────────────────────────────────────────────────
alter table public.creator_designs add column if not exists kit jsonb;

-- Logos, fonts and graphics a user uploaded or had drawn. Files live in the private bucket
-- creator-kits; w/h/loop_s/ink/font are what the layout needs to place them.
create table if not exists public.creator_assets (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  slot text not null check (slot in ('logo','logoMotion','font','character','frame','headline','badge','button','end','photo','module')),
  name text not null default '' check (char_length(name) <= 80),
  status text not null default 'ready' check (status in ('waiting','generating','processing','ready','failed')),
  path text,
  preview_path text,
  mime text,
  w integer not null default 0,
  h integer not null default 0,
  loop_s real not null default 0,
  ink text,
  font jsonb,
  -- Drawn by AI: the prompt, the solid colour asked for behind it, the provider's request, and which
  -- order it belongs to (one order = one price; seq 0 is drawn first, the rest take its style).
  prompt text,
  key_color text,
  status_url text,
  batch_id uuid,
  seq smallint not null default 0,
  attempt smallint not null default 0,
  batch_credits integer not null default 0,
  settled boolean not null default false,
  error text,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- An element put together in the editor (its layers) or what an own typeface was drawn from.
alter table public.creator_assets add column if not exists data jsonb;
-- Photos and own elements came later than the first version of this file.
alter table public.creator_assets drop constraint if exists creator_assets_slot_check;
alter table public.creator_assets add constraint creator_assets_slot_check
  check (slot in ('logo','logoMotion','font','character','frame','headline','badge','button','end','photo','module'));
create index if not exists idx_creator_assets_user on public.creator_assets (user_id, created_at desc) where deleted_at is null;
create index if not exists idx_creator_assets_batch on public.creator_assets (batch_id, seq) where batch_id is not null;
create index if not exists idx_creator_assets_open on public.creator_assets (status, created_at) where status in ('waiting','generating','processing');
alter table public.creator_assets enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creator-kits', 'creator-kits', false, 31457280,
        array['image/png','image/jpeg','image/webp','image/gif','image/apng','video/webm','video/mp4','video/quicktime','font/ttf','font/otf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- An own font put on a shop from the Studio: the shop's pages load it from here, so it is public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-fonts', 'store-fonts', true, 5242880, array['font/ttf','font/otf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ─── Finished pieces are not kept ────────────────────────────────────────────────────────────────
-- Videos and photos are deleted a day after they are finished (lib/creator/keep.ts); this marks when.
alter table public.creator_jobs add column if not exists files_deleted_at timestamptz;
create index if not exists idx_creator_jobs_files on public.creator_jobs (completed_at) where status = 'completed' and files_deleted_at is null;
-- A design from the library: which listing, and what the author asks for each use (part of `credits`).
alter table public.creator_jobs add column if not exists listing_id uuid;
alter table public.creator_jobs add column if not exists design_fee integer not null default 0;

-- ─── The library ─────────────────────────────────────────────────────────────────────────────────
-- One listing per design. `snapshot` is what people see and use: the design as it was approved, with
-- its kit files. A change by the owner waits in `pending` until it is approved again.
create table if not exists public.creator_listings (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null unique references public.creator_designs(id),
  user_id text not null,
  author_name text not null check (char_length(author_name) between 2 and 40),
  name text not null,
  category text not null default 'other',
  status text not null default 'pending' check (status in ('pending','approved','rejected','removed','withdrawn')),
  price_type text not null default 'free' check (price_type in ('free','one_time','per_use')),
  price_credits integer not null default 0 check (price_credits between 0 and 2000),
  snapshot jsonb,
  pending jsonb,
  -- What the operator told the author (why it was not approved / was taken down).
  note text,
  gets integer not null default 0,
  uses integer not null default 0,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_creator_listings_open on public.creator_listings (status, category, uses desc);
create index if not exists idx_creator_listings_user on public.creator_listings (user_id);
alter table public.creator_listings enable row level security;

-- Who has which design (kind 'get', once per person, free ones too) and every paid use (kind 'use',
-- once per job). The author's share waits until payout_at, then it is credited once.
create table if not exists public.creator_design_sales (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.creator_listings(id),
  buyer_id text not null,
  author_id text not null,
  kind text not null check (kind in ('get','use')),
  job_id uuid,
  price integer not null default 0,
  author_credits integer not null default 0,
  fee_credits integer not null default 0,
  status text not null default 'free' check (status in ('free','held','paid','refunded')),
  payout_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_creator_sales_get on public.creator_design_sales (listing_id, buyer_id) where kind = 'get';
create unique index if not exists uq_creator_sales_use on public.creator_design_sales (job_id) where kind = 'use';
create index if not exists idx_creator_sales_payout on public.creator_design_sales (payout_at) where status = 'held';
create index if not exists idx_creator_sales_buyer on public.creator_design_sales (buyer_id, created_at desc);
create index if not exists idx_creator_sales_author on public.creator_design_sales (author_id, created_at desc);
alter table public.creator_design_sales enable row level security;

create table if not exists public.creator_design_ratings (
  listing_id uuid not null references public.creator_listings(id),
  user_id text not null,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (listing_id, user_id)
);
alter table public.creator_design_ratings enable row level security;

create table if not exists public.creator_design_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.creator_listings(id),
  user_id text not null,
  reason text not null check (reason in ('copyright','person','offensive','other')),
  note text not null default '' check (char_length(note) <= 600),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create unique index if not exists uq_creator_reports_open on public.creator_design_reports (listing_id, user_id) where status = 'open';
alter table public.creator_design_reports enable row level security;

-- Counters move in the database, so two people at once never lose one.
create or replace function public.creator_listing_bump(p_id uuid, p_gets integer, p_uses integer)
returns void language sql security definer set search_path = public as $$
  update public.creator_listings set gets = gets + p_gets, uses = uses + p_uses where id = p_id;
$$;
create or replace function public.creator_listing_rate(p_id uuid, p_user text, p_stars integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.creator_design_ratings (listing_id, user_id, stars) values (p_id, p_user, p_stars)
  on conflict (listing_id, user_id) do update set stars = excluded.stars, created_at = now();
  update public.creator_listings l
     set rating_sum = r.s, rating_count = r.c
    from (select coalesce(sum(stars), 0)::int s, count(*)::int c from public.creator_design_ratings where listing_id = p_id) r
   where l.id = p_id;
end $$;
revoke all on function public.creator_listing_bump(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.creator_listing_rate(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.creator_listing_bump(uuid, integer, integer) to service_role;
grant execute on function public.creator_listing_rate(uuid, text, integer) to service_role;
