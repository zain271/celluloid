-- Undated details belong to the member's film, independent of individual viewings.
ALTER TABLE library ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(details) = 'object');
