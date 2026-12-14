-- People who came to our pages from an AI assistant's answer (lib/agents/referrals.ts, owner
-- 2026-12-14). A plain counter per day, assistant and page: no address, no cookie, no identifier.
-- Best-effort: without this table nothing fails, the numbers just stay empty. Service role only.
create table if not exists agent_referrals (
  day     date not null default current_date,
  source  text not null check (char_length(source) between 1 and 40),
  path    text not null check (char_length(path) between 1 and 120),
  visits  integer not null default 0,
  primary key (day, source, path)
);
alter table agent_referrals enable row level security;
-- no policies: only the service role (server) reads and writes

create or replace function agent_referral_hit(p_source text, p_path text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into agent_referrals (day, source, path, visits) values (current_date, p_source, p_path, 1)
  on conflict (day, source, path) do update set visits = agent_referrals.visits + 1;
$$;
revoke all on function agent_referral_hit(text, text) from public;
grant execute on function agent_referral_hit(text, text) to service_role;

create or replace function agent_referral_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total30d', (select coalesce(sum(visits), 0) from agent_referrals where day >= current_date - 30),
    'bySource', (select coalesce(jsonb_agg(jsonb_build_object('source', source, 'visits', n) order by n desc), '[]'::jsonb)
                 from (select source, sum(visits) as n from agent_referrals where day >= current_date - 30 group by source) s),
    'topPages', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'visits', n) order by n desc), '[]'::jsonb)
                 from (select path, sum(visits) as n from agent_referrals where day >= current_date - 30 group by path order by n desc limit 10) p)
  );
$$;
revoke all on function agent_referral_stats() from public;
grant execute on function agent_referral_stats() to service_role;
