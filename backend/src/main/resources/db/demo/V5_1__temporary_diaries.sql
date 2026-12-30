-- This location is enabled only in the dedicated demo database.
DO $$
BEGIN
  IF current_database() <> 'celluloid_demo' OR EXISTS (SELECT 1 FROM accounts) THEN
    RAISE EXCEPTION 'Start with an empty dedicated demo database';
  END IF;
END $$;

ALTER TABLE accounts ADD COLUMN demo_until timestamptz NOT NULL;
CREATE INDEX demo_expiry ON accounts (demo_until);
GRANT INSERT (demo_until), DELETE ON accounts TO celluloid_app;

-- AFTER INSERT excludes receipt replays. Lock the parent to serialize concurrent saves.
CREATE FUNCTION check_demo_quota() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM accounts WHERE id = NEW.owner_id AND demo_until > clock_timestamp() FOR NO KEY UPDATE;
  IF NOT FOUND OR (SELECT count(*) FROM save_receipts WHERE owner_id = NEW.owner_id) > 20 THEN
    RAISE EXCEPTION 'Demo limit' USING ERRCODE = 'P4020';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER demo_quota AFTER INSERT ON save_receipts
FOR EACH ROW EXECUTE FUNCTION check_demo_quota();
