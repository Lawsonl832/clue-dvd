-- The digital Durable Object serializes commands by table code. D1 provides
-- the durable snapshot and an optimistic write guard.
CREATE TABLE digital_tables (
  code TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL
);
