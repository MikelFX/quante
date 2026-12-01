-- „Audit zdarma + ukázka“ (2026-12-01): the slide-in offer on assetradigital.agency and the Quante
-- pages. A visitor leaves the address of their web / e-shop and an e-mail; AssetraDigital builds a
-- sample in Quante and sends it back. Run once in the Supabase SQL editor.
--
-- Written only by POST /api/audit and Admin → Audits (/api/admin/audit), both with the service role.
-- RLS is on with no policies and anon/authenticated have no grants, so nothing can read or write
-- this table from the browser. Without it the request still reaches the inbox (the e-mail says the
-- copy was not stored).

create table if not exists public.audit_requests (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  url              text not null,                        -- normalised https?:// address (lib/assetra/audit.ts auditUrl)
  email            text not null,                        -- where the sample goes
  lang             text not null default 'cs',           -- cs | en (the page the visitor was on)
  host             text not null default '',             -- assetradigital.agency | quantecode.com | preview host
  page             text not null default '/',            -- path the panel was sent from
  consent_version  text not null,                        -- AUDIT_CONSENT_VERSION: which consent sentence they ticked
  consent_at       timestamptz not null default now(),
  status           text not null default 'new',          -- new | building | sent | declined | spam
  sample_url       text,                                 -- link to the sample the owner sent back
  sent_at          timestamptz,
  note             text not null default '',             -- owner's own note
  notified_at      timestamptz,                          -- notification e-mail handed to Resend
  ip_hash          text,                                 -- salted SHA-256 of the IP, only for abuse limits
  user_agent       text,
  constraint audit_url_len check (char_length(url) between 8 and 300),
  constraint audit_url_scheme check (url ~ '^https?://'),
  constraint audit_email_len check (char_length(email) between 3 and 254),
  constraint audit_lang_chk check (lang in ('cs', 'en')),
  constraint audit_status_chk check (status in ('new', 'building', 'sent', 'declined', 'spam')),
  constraint audit_sample_https check (sample_url is null or sample_url ~ '^https://'),
  constraint audit_note_len check (char_length(note) <= 2000)
);

create index if not exists audit_requests_created_idx on public.audit_requests (created_at desc);
create index if not exists audit_requests_ip_created_idx on public.audit_requests (ip_hash, created_at desc);
create index if not exists audit_requests_email_created_idx on public.audit_requests (email, created_at desc);

alter table public.audit_requests enable row level security;
revoke all on public.audit_requests from anon, authenticated;
