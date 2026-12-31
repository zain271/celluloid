-- Only undated activity lives here. Dated viewings remain the source of diary history.
ALTER TABLE films ADD COLUMN metadata jsonb, ADD COLUMN refreshed_at timestamptz;
ALTER TABLE ratings ADD COLUMN rated_at timestamptz;
UPDATE ratings r SET rated_at=v.created_at FROM viewings v WHERE v.id=r.viewing_id;
ALTER TABLE ratings ALTER COLUMN rated_at SET DEFAULT clock_timestamp(),
                    ALTER COLUMN rated_at SET NOT NULL;
GRANT UPDATE (rated_at) ON ratings TO celluloid_app;

CREATE TABLE library (
    owner_id bigint REFERENCES accounts(id) ON DELETE CASCADE,
    film_id bigint REFERENCES films(id) ON DELETE CASCADE,
    marked_at timestamptz,
    queued_at timestamptz,
    priority boolean NOT NULL DEFAULT false CHECK (NOT priority OR queued_at IS NOT NULL),
    PRIMARY KEY (owner_id, film_id)
);
-- One current undated score and at most six independently timestamped aspects.
CREATE TABLE film_scores (
    owner_id bigint, film_id bigint,
    aspect text CHECK (aspect IN ('overall','impact','story','direction','cinematography','acting','sound')),
    tenths smallint NOT NULL CHECK (tenths BETWEEN 0 AND 100),
    breakdown jsonb,
    rated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (owner_id,film_id,aspect),
    FOREIGN KEY (owner_id,film_id) REFERENCES library ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON library, film_scores TO celluloid_app;
CREATE TABLE daily_feature (day date PRIMARY KEY, film jsonb NOT NULL);
GRANT SELECT, INSERT ON daily_feature TO celluloid_app;
