-- CEL-15 design exercise. Use a fresh scratch session and run the entire file.
-- Explicit IDs and fixture fingerprints make the results easy to inspect.
-- Every result column should return 1. No persistent objects are created.
BEGIN;

CREATE TEMP TABLE demo_accounts (
  id bigint PRIMARY KEY,
  handle text NOT NULL UNIQUE,
  profile_public boolean NOT NULL DEFAULT FALSE
);

CREATE TEMP TABLE demo_films (
  id bigint PRIMARY KEY,
  tmdb_id bigint NOT NULL UNIQUE CHECK (tmdb_id > 0),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  release_year smallint
);

CREATE TEMP TABLE demo_save_receipts (
  owner_id bigint NOT NULL REFERENCES demo_accounts(id),
  request_id uuid NOT NULL,
  payload_fingerprint text NOT NULL,
  PRIMARY KEY (owner_id, request_id)
);

CREATE TEMP TABLE demo_viewings (
  id bigint PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES demo_accounts(id),
  request_id uuid NOT NULL,
  film_id bigint NOT NULL REFERENCES demo_films(id),
  watched_on date NOT NULL,
  created_at timestamptz NOT NULL,
  published boolean NOT NULL DEFAULT FALSE,
  note text,
  note_shared boolean NOT NULL DEFAULT FALSE,
  UNIQUE (owner_id, request_id),
  FOREIGN KEY (owner_id, request_id)
    REFERENCES demo_save_receipts(owner_id, request_id),
  CHECK (NOT note_shared OR
         (published AND note IS NOT NULL AND length(trim(note)) > 0))
);

CREATE TEMP TABLE demo_ratings (
  viewing_id bigint PRIMARY KEY REFERENCES demo_viewings(id) ON DELETE CASCADE,
  score_tenths smallint NOT NULL CHECK (score_tenths BETWEEN 0 AND 100)
);

INSERT INTO demo_accounts (id, handle) VALUES (1, 'mira'), (2, 'ari');
INSERT INTO demo_films VALUES
  (10, 70001, 'Last Light', 1997),
  (11, 70002, 'Last Light', 2024);

-- The first member chooses the 2024 release.
INSERT INTO demo_save_receipts VALUES
  (1, '00000000-0000-4000-8000-000000000001', 'fixture-a');
INSERT INTO demo_viewings
  (id, owner_id, request_id, film_id, watched_on, created_at)
VALUES
  (101, 1, '00000000-0000-4000-8000-000000000001', 11,
   '2026-12-24', '2026-12-24 18:00:00+00');
INSERT INTO demo_ratings VALUES (101, 89);

SELECT CASE WHEN COUNT(*) = 2 AND COUNT(DISTINCT tmdb_id) = 2
            THEN 1 ELSE 0 END AS distinct_releases
FROM demo_films WHERE title = 'Last Light';

SELECT COUNT(*) AS private_correct_release
FROM demo_viewings v JOIN demo_films f ON f.id = v.film_id
JOIN demo_ratings r ON r.viewing_id = v.id
WHERE v.id = 101 AND f.release_year = 2024 AND NOT v.published
  AND NOT v.note_shared AND r.score_tenths = 89;

-- Account 2 cannot read or mutate account 1's private viewing.
SELECT CASE WHEN COUNT(*) = 0 THEN 1 ELSE 0 END AS private_read_denied
FROM demo_viewings WHERE id = 101 AND owner_id = 2;

UPDATE demo_viewings SET published = TRUE WHERE id = 101 AND owner_id = 2;
DELETE FROM demo_viewings WHERE id = 101 AND owner_id = 2;
SELECT COUNT(*) AS private_writes_denied
FROM demo_viewings WHERE id = 101 AND owner_id = 1 AND NOT published;

-- A correction preserves identity. A later retry must not revert the score.
UPDATE demo_ratings SET score_tenths = 91
WHERE viewing_id IN (SELECT id FROM demo_viewings WHERE id = 101 AND owner_id = 1);

INSERT INTO demo_save_receipts VALUES
  (1, '00000000-0000-4000-8000-000000000001', 'fixture-a')
ON CONFLICT (owner_id, request_id) DO NOTHING;

-- The service follows the existing receipt path on conflict.
SELECT COUNT(*) AS retry_preserves_edit
FROM demo_save_receipts s
JOIN demo_viewings v ON v.owner_id = s.owner_id AND v.request_id = s.request_id
JOIN demo_ratings r ON r.viewing_id = v.id
WHERE s.owner_id = 1 AND s.request_id = '00000000-0000-4000-8000-000000000001'
  AND s.payload_fingerprint = 'fixture-a' AND v.id = 101 AND r.score_tenths = 91;

-- A second intentional viewing on the same date gets a separate request.
INSERT INTO demo_save_receipts VALUES
  (1, '00000000-0000-4000-8000-000000000002', 'fixture-b');
INSERT INTO demo_viewings
  (id, owner_id, request_id, film_id, watched_on, created_at)
VALUES
  (102, 1, '00000000-0000-4000-8000-000000000002', 11,
   '2026-12-24', '2026-12-24 22:00:00+00');

SELECT CASE WHEN COUNT(*) = 2 AND COUNT(DISTINCT film_id) = 1
            THEN 1 ELSE 0 END AS two_viewings_one_film
FROM demo_viewings WHERE owner_id = 1;

CREATE TEMP VIEW demo_current_score AS
SELECT v.id, r.score_tenths
FROM demo_viewings v JOIN demo_ratings r ON r.viewing_id = v.id
WHERE v.owner_id = 1 AND v.film_id = 11
ORDER BY v.watched_on DESC, v.created_at DESC, v.id DESC
LIMIT 1;

SELECT COUNT(*) AS unrated_preserves_score
FROM demo_current_score WHERE id = 101 AND score_tenths = 91;

INSERT INTO demo_ratings VALUES (102, 75);
SELECT COUNT(*) AS latest_scored_wins
FROM demo_current_score WHERE id = 102 AND score_tenths = 75;

-- Simulate a save interrupted after changing both records.
SAVEPOINT pending_edit;
UPDATE demo_viewings SET note = 'Uncommitted draft' WHERE id = 102 AND owner_id = 1;
UPDATE demo_ratings SET score_tenths = 0
WHERE viewing_id IN (SELECT id FROM demo_viewings WHERE id = 102 AND owner_id = 1);
SELECT COUNT(*) AS zero_is_a_score FROM demo_current_score WHERE score_tenths = 0;
ROLLBACK TO SAVEPOINT pending_edit;
RELEASE SAVEPOINT pending_edit;

SELECT COUNT(*) AS rollback_restores_both
FROM demo_viewings v JOIN demo_ratings r ON r.viewing_id = v.id
WHERE v.id = 102 AND v.note IS NULL AND r.score_tenths = 75;

DELETE FROM demo_viewings WHERE id = 102 AND owner_id = 1;
SELECT COUNT(*) AS previous_score_restored
FROM demo_current_score WHERE id = 101 AND score_tenths = 91;

SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM demo_ratings WHERE viewing_id = 102)
                 AND EXISTS (SELECT 1 FROM demo_save_receipts
                             WHERE owner_id = 1 AND payload_fingerprint = 'fixture-b')
            THEN 1 ELSE 0 END AS deleted_score_and_retained_receipt;

ROLLBACK;
