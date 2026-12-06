CREATE TABLE ai_spend_budget (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  spent_microdollars INTEGER NOT NULL CHECK (spent_microdollars >= 0),
  reserved_microdollars INTEGER NOT NULL DEFAULT 0 CHECK (reserved_microdollars >= 0)
);

-- Count the owner's existing $0.64 of pre-generation.
INSERT INTO ai_spend_budget (id, spent_microdollars) VALUES (1, 640000);

CREATE TABLE cached_ai_mysteries (
  id TEXT PRIMARY KEY,
  audience TEXT NOT NULL CHECK (audience IN ('public', 'table')),
  scenario_json TEXT NOT NULL,
  last_used INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX cached_ai_mysteries_rotation ON cached_ai_mysteries (audience, last_used, id);
