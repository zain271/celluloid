-- Existing ratings have no children and remain Quick. Skipped aspects have no row.
CREATE TABLE rating_aspects (
    viewing_id bigint NOT NULL REFERENCES ratings(viewing_id) ON DELETE CASCADE,
    aspect text NOT NULL CHECK (aspect IN ('impact','story','direction','cinematography','acting','sound')),
    tenths smallint NOT NULL CHECK (tenths BETWEEN 0 AND 100),
    weight_version smallint NOT NULL DEFAULT 1 CHECK (weight_version = 1),
    PRIMARY KEY (viewing_id, aspect)
);
GRANT SELECT, INSERT, DELETE ON rating_aspects TO celluloid_app;
