# In Retrospect

The Analytics link and the profile owner's summary lead to `/analytics`. Demo sessions use
`/demo/analytics`. Only the signed-in viewer can request their snapshot, regardless of
profile sharing settings. A private repeatable-read transaction supplies both title and
visit projections. Neither projection includes personal notes. The browser filters this
snapshot in memory and discards it when leaving the page.

## Reading the report

- All time counts each watched release once and uses the existing library's latest
  available rating for each film and each individual aspect. A genuine zero counts.
  Watchlist-only titles are excluded.
- Year and custom selections use inclusive diary dates. Ratings are resolved in write
  order within those visits, so backdated entries work like the library. A missing
  rating never replaces a previous value. Undated activity only appears in All time.
- Estimated watch time sums known runtimes for every dated viewing. An undated-only
  title contributes once. Unknown runtimes are omitted. Each habit label counts a film
  once even when repeated across logs. Format enhancements are counted separately.
- The calendar and monthly chart share a year picker within the selected period.
  Personal records use all dates in that period. Monthly scores weight each rated
  diary entry equally. Film averages weight each rated title equally.
- Groups need three distinct rated titles for highest-rated rankings. Ties use sample
  size then alphabetical order. A film can contribute to multiple genres, production
  countries, actors and directors. Credits are grouped by name, so namesakes can share
  a rank. The map uses production countries. Small territories and unmatched labels
  remain available through the country ranking.
- Ratings use half-point bins with 10 separate. A tied mode displays a dash. The radar
  shows sample sizes and omits unrated spokes. Contrasts show the five largest qualifying
  differences, or the five smallest for consistency. Cinematography and impact require
  at least 8 and a gap of one point. Impact compares against the mean of direction,
  cinematography and sound. Spread and consistency require all six aspects.

## Data and checks

No database migration or new runtime package is required. Film snapshots now include a
backdrop and available portrait references for directors and the first 24 cast positions.
All credited actor names remain eligible. For a missing portrait, the People tab
uses role-specific credits from a watched movie. Rows for the same film share a request.
The API caches results for 30 minutes. Unresolved names open the watched titles.
The map groups by TMDB production_countries. Filming locations are not used.
The page may fetch the selected hero when artwork is missing. Statistics work without TMDB.

The locally bundled map uses Natural Earth 1:110m boundaries and selected 1:50m centroids
distributed by world-atlas 2.0.2. The ISC notice is included in frontend/src/atlas.json.
No mapping service receives viewing history.

Run bash scripts/verify.sh, bash scripts/demo.sh check and bash scripts/check-container.sh.
Check a rewatch across two years, a zero, an unrated title and a partially scored film.
Check the profile shortcut, keyboard access to a calendar day, chart selections,
narrow screens, the demo reset and the empty state for a period without viewings.
