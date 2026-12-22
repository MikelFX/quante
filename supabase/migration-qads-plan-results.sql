-- Plan results (2026-12-21, CLAUDE.md §13zzb). Idempotent; safe to re-run. Run manually in the
-- Supabase SQL Editor. Until it has run, Plan shows "results are not set up yet", ads made from a
-- plan are made as before (just not linked to it) and stores drop ad-link visits.
--
-- qads_plan_ads    which generation was made from which concept of which plan (one row per
--                  generation; a concept can be made many times)
-- qads_ad_clicks   visits through an ad link, counted per store, ad ref (utm_id) and day — only the
--                  ref, no address, cookie or identifier (store route app/api/ad-click, scaffold 12)
-- qads_ad_stats    numbers the owner imported from an ad network's CSV export, per ad ref and
--                  network (the latest import of a network replaces that network's numbers)
--
-- Service role only (server routes use supabaseAdmin and check ownership). No policies on purpose.

CREATE TABLE IF NOT EXISTS qads_plan_ads (
  generation_id  uuid PRIMARY KEY,
  plan_id        uuid NOT NULL REFERENCES qads_plans(id) ON DELETE CASCADE,
  ad_index       integer NOT NULL CHECK (ad_index >= 0 AND ad_index < 50),
  user_id        text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS qads_plan_ads_plan_idx ON qads_plan_ads (plan_id);

CREATE TABLE IF NOT EXISTS qads_ad_clicks (
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  ref         text NOT NULL CHECK (ref ~ '^[0-9a-f]{8}-[0-9a-f]{8}$'),
  day         date NOT NULL,
  clicks      integer NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, ref, day)
);
CREATE INDEX IF NOT EXISTS qads_ad_clicks_ref_idx ON qads_ad_clicks (ref);

-- One visit, atomically. A store may add at most 5000 visits per ad and day (a runaway guard).
CREATE OR REPLACE FUNCTION qads_ad_click_add(p_project uuid, p_ref text)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO qads_ad_clicks (project_id, ref, day, clicks)
  VALUES (p_project, p_ref, (now() AT TIME ZONE 'Europe/Prague')::date, 1)
  ON CONFLICT (project_id, ref, day)
  DO UPDATE SET clicks = qads_ad_clicks.clicks + 1 WHERE qads_ad_clicks.clicks < 5000
  RETURNING clicks;
$$;
REVOKE ALL ON FUNCTION qads_ad_click_add(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS qads_ad_stats (
  user_id      text NOT NULL,
  ref          text NOT NULL CHECK (ref ~ '^[0-9a-f]{8}-[0-9a-f]{8}$'),
  source       text NOT NULL CHECK (source IN ('meta', 'tiktok', 'sklik', 'google', 'other')),
  impressions  bigint NOT NULL DEFAULT 0,
  clicks       bigint NOT NULL DEFAULT 0,
  spend_cents  bigint NOT NULL DEFAULT 0,
  currency     text NOT NULL DEFAULT 'CZK',
  imported_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ref, source)
);

ALTER TABLE qads_plan_ads ENABLE ROW LEVEL SECURITY;
ALTER TABLE qads_ad_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE qads_ad_stats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON qads_plan_ads, qads_ad_clicks, qads_ad_stats FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Check:
--   SELECT count(*) FROM qads_plan_ads;
--   SELECT ref, sum(clicks) FROM qads_ad_clicks GROUP BY ref ORDER BY 2 DESC LIMIT 10;
