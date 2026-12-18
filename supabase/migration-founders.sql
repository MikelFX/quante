-- Founders' program „Prvních 20 obchodů“ (2026-12-18, CLAUDE.md §13zza). Run once in the Supabase SQL
-- editor. Without it the overview shows no founders block, /founders says the program is not open
-- yet and Admin → Founders says it is not set up — nothing is charged or granted.
--
-- Written only by the server with the service role: POST/DELETE /api/founders (the merchant applies /
-- withdraws) and Admin → Founders (/api/admin/founders). RLS on, no policies, no grants to anon /
-- authenticated. The overview's counter is the number of 'approved' rows (lib/founders/model.ts seatsFrom).

create table if not exists public.founder_applications (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  user_id            text not null,                         -- Clerk user id of the store's owner
  project_id         uuid references public.projects(id) on delete set null,
  store_name         text not null,                         -- shown on the overview (the project name, editable by the operator)
  store_url          text,                                  -- https origin of the live store, read at apply time
  public_text        text not null default '',              -- one sentence about the store, written by its owner
  note               text not null default '',              -- private note to the operator
  consent_reference  boolean not null default false,        -- may be shown as a reference (required to apply)
  consent_at         timestamptz not null default now(),
  status             text not null default 'pending',       -- pending | approved | rejected | withdrawn
  decided_at         timestamptz,
  decided_by         text,                                  -- Clerk id of the admin
  perk_credits       integer not null default 0,            -- unused since the perk became free hosting (lib/founders/perk.ts)
  perk_granted_at    timestamptz,
  withdrawn_at       timestamptz,
  constraint founders_status_chk check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  constraint founders_url_https check (store_url is null or store_url ~ '^https://[a-z0-9.-]+$'),
  constraint founders_name_len check (char_length(store_name) between 1 and 80),
  constraint founders_text_len check (char_length(public_text) <= 200),
  constraint founders_note_len check (char_length(note) <= 800)
);

-- One open application per user and per store (a rejected / withdrawn one may be followed by a new one).
create unique index if not exists founders_open_user_idx on public.founder_applications (user_id)
  where status in ('pending', 'approved');
create unique index if not exists founders_open_project_idx on public.founder_applications (project_id)
  where status in ('pending', 'approved') and project_id is not null;
create index if not exists founders_status_idx on public.founder_applications (status, decided_at);

alter table public.founder_applications enable row level security;
revoke all on public.founder_applications from anon, authenticated;

-- Approve / reject atomically: an approval never takes the program past p_seats, even when two
-- admins click at once (one lock for the whole program). Returns { ok, error?, status }.
create or replace function public.founder_decide(p_id uuid, p_status text, p_seats integer, p_admin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cur text;
  taken integer;
begin
  if p_status not in ('pending', 'approved', 'rejected') then
    return jsonb_build_object('ok', false, 'error', 'bad_status');
  end if;
  perform pg_advisory_xact_lock(hashtext('founder_applications'));
  select status into cur from founder_applications where id = p_id for update;
  if cur is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if cur = 'withdrawn' then return jsonb_build_object('ok', false, 'error', 'withdrawn'); end if;
  if p_status = 'approved' and cur <> 'approved' then
    select count(*) into taken from founder_applications where status = 'approved';
    if taken >= p_seats then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  end if;
  update founder_applications
     set status = p_status,
         decided_at = case when p_status = 'pending' then null else now() end,
         decided_by = case when p_status = 'pending' then null else p_admin end
   where id = p_id;
  return jsonb_build_object('ok', true, 'status', p_status);
end;
$$;

revoke all on function public.founder_decide(uuid, text, integer, text) from public, anon, authenticated;
