-- Older browser tests could put their synthetic daily pick in the local preview cache.
-- Keep every other pick and all private records intact.
DELETE FROM daily_feature
WHERE film->>'tmdbId' = '71001'
  AND film->>'title' = 'Night Train'
  AND film->>'synopsis' = 'A projectionist returns to the coast for a final screening.';
