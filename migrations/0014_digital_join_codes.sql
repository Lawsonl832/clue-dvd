-- A table keeps its original Durable Object identity when its join code rotates.
ALTER TABLE digital_tables ADD COLUMN hub_code TEXT;
UPDATE digital_tables SET hub_code = code;
CREATE UNIQUE INDEX digital_tables_hub_code ON digital_tables (hub_code);

-- Keep retired codes reserved and routable for existing credentials.
CREATE TABLE digital_table_codes (
  code TEXT PRIMARY KEY,
  hub_code TEXT NOT NULL
);
INSERT INTO digital_table_codes (code, hub_code)
SELECT code, hub_code FROM digital_tables;

CREATE TRIGGER digital_table_code_created AFTER INSERT ON digital_tables
BEGIN
  UPDATE digital_tables SET hub_code = NEW.code WHERE code = NEW.code AND NEW.hub_code IS NULL;
  INSERT INTO digital_table_codes (code, hub_code) VALUES (NEW.code, COALESCE(NEW.hub_code, NEW.code));
END;

CREATE TRIGGER digital_table_code_rotated AFTER UPDATE OF code ON digital_tables
WHEN OLD.code != NEW.code
BEGIN
  INSERT INTO digital_table_codes (code, hub_code) VALUES (NEW.code, NEW.hub_code);
END;
