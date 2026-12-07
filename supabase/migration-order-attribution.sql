-- Which ad link brought a store order (2026-12-07, CLAUDE.md §13zd).
--
-- The store keeps the ad link's utm_* parameters and the ad networks' click ids (gclid, gbraid,
-- wbraid, fbclid, ttclid) in a first-party cookie — only after the shopper accepted cookies — and
-- its checkout proxy sends them with the order. app/api/store/checkout cleans them again
-- (lib/attribution/model.ts) and stores them here, e.g.
--   {"utm_source":"facebook","utm_medium":"paid_social","utm_campaign":"qads-branka",
--    "utm_content":"video-9x16-v1","utm_id":"1a2b3c4d-5e6f7a8b","fbclid":"…","at":1796640000}
-- Qads ad links carry utm_id = <first 8 hex of the generation>-<first 8 hex of the version>; Qads and
-- the Dashboard count an ad's orders by it (lib/qads/ad-sales.ts).
--
-- Without this migration orders are stored as before, without attribution, and Qads shows that
-- order counting is not set up yet. Safe to run more than once.

ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS attribution jsonb;

-- The ad orders of a user's stores: project ids from the user's own projects, then the orders that
-- came through an ad link.
CREATE INDEX IF NOT EXISTS store_orders_ad_ref_idx
  ON store_orders (project_id, (attribution->>'utm_id'))
  WHERE (attribution->>'utm_id') IS NOT NULL;
