-- Qads captions + call to action (2026-12-06): a voice-over can burn captions that follow the
-- narrator word by word and a call-to-action end card into the finished video (lib/qads/captions).
-- storage_path is then the captioned video and plain_path the same voiced video without them.
-- Without these columns voice-overs keep working exactly as before, only without captions.

alter table public.qads_voiceovers add column if not exists captions boolean not null default false;
alter table public.qads_voiceovers add column if not exists cta text check (cta is null or char_length(cta) <= 40);
alter table public.qads_voiceovers add column if not exists end_title text check (end_title is null or char_length(end_title) <= 60);
alter table public.qads_voiceovers add column if not exists plain_path text;
