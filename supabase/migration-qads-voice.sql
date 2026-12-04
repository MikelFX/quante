-- Qads voice-overs (2026-12-04): a narrator + music bed laid over a finished Qads video.
-- One row per voice-over attempt (re-voicing adds a row; the newest completed one is shown).
-- Service role only (the API routes check ownership); without this table the voice feature
-- answers "not set up" and charges nothing.

create table if not exists public.qads_voiceovers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  generation_id uuid not null references public.qads_generations(id) on delete cascade,
  item_id uuid not null references public.qads_items(id) on delete cascade,

  language text not null check (language in ('cs','en','sk','de')),
  text text not null check (char_length(text) between 2 and 900),
  voice_id text not null,
  voice_name text,
  music text not null default 'none' check (music in ('none','drive','calm','luxe')),

  -- pending  — waiting for its video (asked for at Generate) or about to run
  -- working  — claimed by one function run
  status text not null default 'pending' check (status in ('pending','working','completed','failed')),
  error_code text,
  error_message text,

  storage_bucket text,
  storage_path text,
  speech_seconds numeric,
  tempo numeric,
  chars integer not null default 0,
  credits_charged integer not null default 0 check (credits_charged >= 0),

  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create index if not exists idx_qads_voiceovers_item on public.qads_voiceovers (item_id, created_at desc);
create index if not exists idx_qads_voiceovers_generation on public.qads_voiceovers (generation_id);
create index if not exists idx_qads_voiceovers_user on public.qads_voiceovers (user_id, created_at desc);
-- At most one open voice-over per video: parallel clicks can't both be charged and run.
create unique index if not exists uq_qads_voiceovers_one_open on public.qads_voiceovers (item_id)
  where status in ('pending','working');
create index if not exists idx_qads_voiceovers_open on public.qads_voiceovers (status, created_at)
  where status in ('pending','working');

alter table public.qads_voiceovers enable row level security;
-- No policies: only the service role reads or writes it.

-- The narrator line Claude writes with every video's ad copy (prefills the voice-over editor).
alter table public.qads_ad_copy add column if not exists voiceover text;
