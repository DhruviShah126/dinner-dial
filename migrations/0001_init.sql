-- My recipe library. Single user, so no user column.
CREATE TABLE recipes (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL,
  -- Where it came from. Spoonacular data is never stored: saved Spoonacular
  -- results are imported from their original source link instead.
  source_type      TEXT NOT NULL CHECK (source_type IN ('own', 'link', 'gdocs', 'instagram', 'youtube')),
  source_url       TEXT,
  image_url        TEXT,
  cuisine          TEXT,
  total_minutes    INTEGER,
  servings         INTEGER,
  protein_g        REAL,
  calories         REAL,
  ingredients_json TEXT NOT NULL DEFAULT '[]',
  steps_json       TEXT NOT NULL DEFAULT '[]',
  tags_json        TEXT NOT NULL DEFAULT '[]',
  notes            TEXT,
  rating           INTEGER CHECK (rating BETWEEN 1 AND 5),
  times_cooked     INTEGER NOT NULL DEFAULT 0,
  last_cooked_at   TEXT,
  shortlisted      INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX recipes_title ON recipes (title);
CREATE INDEX recipes_last_cooked ON recipes (last_cooked_at);

-- Shared cache of outside API responses, keyed by a normalized request.
CREATE TABLE api_cache (
  key        TEXT PRIMARY KEY,
  source     TEXT NOT NULL,
  body       TEXT NOT NULL,
  expires_at INTEGER NOT NULL  -- unix seconds
);

CREATE INDEX api_cache_expires ON api_cache (expires_at);
