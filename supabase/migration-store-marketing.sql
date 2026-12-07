-- The ad networks' pixels of a store (CLAUDE.md §13zf, 2026-12-07): the public ids the merchant
-- enters in Studio → Settings → Ads & tracking. Read by GET /api/store/marketing (the store's own
-- /api/marketing asks it after cookie consent). Public ids only — never an access token.
-- project_secrets is service-role only (RLS), like the other store settings on it.
ALTER TABLE project_secrets ADD COLUMN IF NOT EXISTS marketing_json jsonb;
