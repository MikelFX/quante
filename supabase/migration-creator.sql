-- Content Creator, phase 1 (2026-12-22): saved designs and creation jobs. The renders themselves are
-- ordinary qads_generations (style 'creator') + qads_items rows, so the Higgsfield webhook, the sweep
-- cron, storage, AI marking and refunds are shared with Ads. Service role only (RLS on, no policies
-- for clients): every read and write goes through the app's API, which checks the owner.
-- Safe to run more than once.

create table if not exists public.creator_designs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '' check (char_length(description) <= 300),
  style text not null check (char_length(style) between 10 and 2000),
  colors text[] not null default '{}',
  fonts text[] not null default '{}',
  tone text not null default 'calm',
  formats text[] not null default '{reel,post,carousel,story}',
  bans text not null default '' check (char_length(bans) <= 600),
  refs text[] not null default '{}',
  caption_style text not null default '' check (char_length(caption_style) <= 400),
  language text not null default 'cs',
  category text not null default 'other',
  -- private = owner only; link = anyone holding share_token may use it; public = marketplace (phase 2,
  -- the API does not set it yet).
  visibility text not null default 'private' check (visibility in ('private','link','public')),
  share_token text unique,
  -- Marketplace (phase 2): nothing sets these yet.
  price_type text check (price_type is null or price_type in ('one_time','per_use')),
  price_credits integer check (price_credits is null or price_credits > 0),
  uses integer not null default 0,
  sales integer not null default 0,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  version integer not null default 1,
  copied_from uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_creator_designs_user on public.creator_designs (user_id, updated_at desc) where deleted_at is null;
alter table public.creator_designs enable row level security;

create table if not exists public.creator_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  -- Versions of one piece: root_id = the first job, parent_id = the version it came from.
  root_id uuid,
  parent_id uuid references public.creator_jobs(id) on delete set null,
  version_no integer not null default 1,
  step text not null check (step in ('create','iterate','rerender','final')),
  design_id uuid,
  design_snapshot jsonb,
  format text not null check (format in ('reel','post','carousel','story')),
  kind text not null check (kind in ('video','image')),
  seconds smallint not null default 0,
  slides smallint not null default 1,
  intent text not null default '',
  instruction text not null default '',
  language text not null default 'cs',
  -- [{path, kind, mime, bytes, duration, width, height}] — the owner's own uploads in creator-inputs.
  inputs jsonb not null default '[]',
  consent boolean not null default false,
  analysis jsonb,
  prompt_parts jsonb,
  prompt text,
  caption text,
  hashtags text[] not null default '{}',
  cover_time real,
  status text not null default 'queued' check (status in ('queued','analyzing','generating','checking','completed','failed')),
  -- When the current step was claimed; a step older than the route's limit is taken over again.
  claimed_at timestamptz,
  attempt smallint not null default 0,
  -- Automatic re-renders after a failed text check (at most one).
  retries smallint not null default 0,
  error text,
  generation_id uuid,
  -- {bucket, path, mime, cover_path, slides:[path]} once delivered.
  output jsonb,
  "check" jsonb,
  credits integer not null default 0,
  -- {fable_in, fable_out, fable_usd, render_usd, check_usd, usd} — what the job really cost us.
  cost jsonb not null default '{}',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists idx_creator_jobs_user on public.creator_jobs (user_id, created_at desc);
create index if not exists idx_creator_jobs_root on public.creator_jobs (root_id, version_no);
create index if not exists idx_creator_jobs_open on public.creator_jobs (status, claimed_at) where status in ('queued','analyzing','generating','checking');
create index if not exists idx_creator_jobs_generation on public.creator_jobs (generation_id) where generation_id is not null;
alter table public.creator_jobs enable row level security;

-- Private bucket for Creator uploads (videos up to 100 MB). The browser uploads straight into it with a
-- one-time signed URL (Vercel can't take a body this big); the server then checks the real type and
-- length before anything uses the file. NOTE: Supabase's project-wide upload limit (Storage →
-- Settings) must be at least 100 MB too.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creator-inputs', 'creator-inputs', false, 104857600,
        array['video/mp4','video/quicktime','video/webm','image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Every Creator upload after the server checked it (real type from the bytes, length, size). Jobs
-- only use rows of the caller; the sweep deletes uploads (file + row) after 30 days.
create table if not exists public.creator_uploads (
  path text primary key,
  user_id text not null,
  kind text not null check (kind in ('video','image','file')),
  mime text not null,
  bytes bigint not null,
  duration real not null default 0,
  width integer not null default 0,
  height integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_creator_uploads_user on public.creator_uploads (user_id, created_at desc);
alter table public.creator_uploads enable row level security;
