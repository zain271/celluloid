-- Provider metadata is shared. Viewing details and request keys are owner-scoped.
ALTER TABLE films ADD COLUMN poster_url text;

CREATE TABLE save_receipts (
  owner_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  payload_fingerprint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, request_id)
);

CREATE TABLE viewings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  film_id bigint NOT NULL REFERENCES films(id) ON DELETE RESTRICT,
  watched_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  note text,
  mood text,
  format text,
  cut text,
  published boolean NOT NULL DEFAULT false,
  note_shared boolean NOT NULL DEFAULT false,
  UNIQUE (owner_id, request_id),
  FOREIGN KEY (owner_id, request_id) REFERENCES save_receipts(owner_id, request_id),
  CHECK (NOT note_shared OR (published AND note IS NOT NULL AND btrim(note) <> ''))
);
CREATE INDEX diary_order ON viewings (owner_id, watched_on DESC, created_at DESC, id DESC);
CREATE INDEX diary_by_film ON viewings (owner_id, film_id, watched_on DESC, created_at DESC, id DESC);

CREATE TABLE ratings (
  viewing_id bigint PRIMARY KEY REFERENCES viewings(id) ON DELETE CASCADE,
  score_tenths smallint NOT NULL CHECK (score_tenths BETWEEN 0 AND 100)
);

GRANT SELECT, INSERT ON save_receipts, ratings TO celluloid_app;
GRANT SELECT, INSERT (owner_id, request_id, film_id, watched_on, note, mood, format, cut)
  ON viewings TO celluloid_app;
