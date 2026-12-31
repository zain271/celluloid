-- A handle is also the session principal. Never give an old session a new owner.
CREATE TABLE member_handles (
    handle text PRIMARY KEY,
    owner_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX handles_owner ON member_handles(owner_id);
INSERT INTO member_handles SELECT handle,id FROM accounts;
GRANT INSERT ON member_handles TO celluloid_app;
CREATE FUNCTION reserve_member_handle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' OR NEW.handle IS DISTINCT FROM OLD.handle THEN
        INSERT INTO member_handles VALUES (NEW.handle,NEW.id);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER reserve_member_handle AFTER INSERT OR UPDATE OF handle ON accounts
    FOR EACH ROW EXECUTE FUNCTION reserve_member_handle();

ALTER TABLE accounts ADD COLUMN renamed_at timestamptz;
GRANT UPDATE(handle,renamed_at,profile_public) ON accounts TO celluloid_app;

CREATE TABLE member_profiles (
    owner_id bigint PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    revision bigint NOT NULL CHECK (revision > 0),
    settings jsonb NOT NULL CHECK (jsonb_typeof(settings)='object'),
    portrait bytea CHECK (octet_length(portrait) <= 196608)
);
GRANT SELECT, INSERT, UPDATE ON member_profiles TO celluloid_app;
