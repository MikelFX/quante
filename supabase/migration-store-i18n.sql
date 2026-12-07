-- The languages of a code-gen store (CLAUDE.md §13zh, 2026-12-07). Idempotent; safe to re-run.
-- Run manually in the Supabase SQL Editor. Until it has run, every store offers its main language
-- only, Studio → Settings → Market & language says the languages are not set up, and nothing is
-- translated or charged.
--
-- project_secrets.i18n_json   which languages the merchant offers: { "languages": ["cs","en","sk","de","fr"] }
--                             (NULL = all five; the store's main language is always offered)
-- store_translations          the store's own texts (AI-written pages, products, menus) translated once
--                             into each offered language; read by GET /api/store/i18n
-- store_translation_jobs      one row per store: the background translation run (lock, what it covered,
--                             how many texts it sent to the model this month — the monthly cap)
--
-- Service role only (server routes use supabaseAdmin and check project ownership). No policies on
-- purpose: anon/authenticated must not read or write these rows.

ALTER TABLE project_secrets ADD COLUMN IF NOT EXISTS i18n_json jsonb;

CREATE TABLE IF NOT EXISTS store_translations (
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  lang        text NOT NULL CHECK (lang IN ('en', 'cs', 'sk', 'de', 'fr')),
  src_hash    text NOT NULL,                 -- sha256(source language + newline + text), 32 hex
  src_lang    text NOT NULL,
  src         text NOT NULL CHECK (char_length(src) <= 5000),
  dst         text NOT NULL CHECK (char_length(dst) <= 6000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, lang, src_hash)
);

CREATE TABLE IF NOT EXISTS store_translation_jobs (
  project_id     uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'done', 'failed')),
  started_at     timestamptz,
  finished_at    timestamptz,
  covered        text,                       -- source language + languages + digest of the texts the last finished run covered
  corpus_size    int NOT NULL DEFAULT 0,     -- texts found in the store
  missing        int NOT NULL DEFAULT 0,     -- texts still untranslated after the last run (all languages)
  error          text,
  month          text,                       -- 'YYYY-MM' of sent_month
  sent_month     int NOT NULL DEFAULT 0,     -- texts sent to the model this month (cap per store)
  updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE store_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_translation_jobs ENABLE ROW LEVEL SECURITY;
