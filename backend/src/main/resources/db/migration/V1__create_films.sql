-- A release is identified by the provider ID. Titles can repeat.
CREATE TABLE films (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tmdb_id bigint NOT NULL UNIQUE CHECK (tmdb_id > 0),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  release_year smallint CHECK (release_year > 0),
  runtime_minutes integer CHECK (runtime_minutes > 0)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON films TO celluloid_app;
