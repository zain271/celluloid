-- Keep identity, ownership, creation time, sharing flags and receipts immutable to the app.
GRANT UPDATE (watched_on, note, mood, format, cut), DELETE ON viewings TO celluloid_app;
GRANT UPDATE (score_tenths), DELETE ON ratings TO celluloid_app;
