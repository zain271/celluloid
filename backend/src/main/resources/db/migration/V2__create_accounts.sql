CREATE TABLE accounts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,24}$'),
  password_hash text NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  profile_public boolean NOT NULL DEFAULT false,
  mood text CHECK (mood IN ('Dreamlike', 'Comforting', 'Unsettling', 'Melancholic')),
  onboarded_at timestamptz
);

-- Only verified registrations create an account. Codes stay in the pending session.
GRANT SELECT, INSERT, UPDATE (mood, onboarded_at) ON accounts TO celluloid_app;
