# Member profiles

Phase 3 adds member profiles, member search, a fixed editorial layout, person pages and a short viewing summary. The full analytics workspace, followers, collections and custom branding remain separate features.

## Navigation and visibility

The account menu opens My profile, Edit profile, Find members and credits. The web routes are /profile, /edit-profile, /members, /profile/{handle} and /people/{id}. Search accepts a username prefix of at least two characters and returns up to 20 matches. Film credits and favourite people use TMDB person IDs, including for people with identical names.

A public profile is visible to signed-in members. Guests can browse the film and person catalogue. Private accounts remain searchable by username, but their profile details are hidden. New profiles start private. Members can preview their own view and a visitor’s view in the editor.

| Section | Default when first published | Shared data |
| --- | --- | --- |
| Identity | Visible | Handle, display name, avatar, bio, website, location, quote, source and membership date |
| Favourites | Visible | Backdrop, film spotlight, caption, five supporting films and up to six people in each role |
| Viewing patterns | Off | Totals, watch time, rating average, genre counts, directors, actors and decade |
| Recent activity | Off | Last four logs with dates and overall scores |
| My Films | Off | Watched titles and latest overall ratings |
| Diary | Off | Dated viewings and overall scores |
| Watchlist | Off | Queued titles |

Private mode overrides all section switches. Returning to public mode restores the previous switch choices. Recent activity and Diary are independent, and both can reveal dates and ratings. Neither projection returns viewing notes, mood, cut, format, rating breakdowns, email addresses or request keys. Personal endpoints remain owner-only. The demo uses its separate database and cannot publish, rename or search members. Account deletion cascades to profile content, portraits and reserved handles.

## Saving

Read the owner view from GET /api/v1/profiles/{handle}. PUT /api/v1/profiles accepts handle, visible, revision, photo and the complete settings object. Send the existing X-Expected-Handle and session CSRF token. A stale revision returns 409. The update transaction checks the account and profile version together. Renaming requires another sign-in, is allowed every 30 days and reserves previous handles to their owner to prevent reassignment of session identities. The account ID and diary stay intact.

Settings contain name (50 characters), bio (300), location (80), website (240, HTTPS), quote (200), source (100), avatar, cover, focus (0–100), films, reason (280), directors, actors and share. Empty optional text uses an empty string. Share contains five boolean switches named stats, activity, films, diary and watchlist. A selection contains id, name, image, year and backdrop. The server uses the ID to resolve names and artwork for new selections. The first film is the spotlight. Existing selections keep their saved catalogue data through an outage.

Avatar options are initial, dusk, moon, frame and photo. The client crops JPEG, PNG or WebP locally and sends a square JPEG. The server limits the request size, checks JPEG dimensions prior to decoding and writes fresh image bytes. A single portrait is stored per account in PostgreSQL. Switching to an illustration removes the stored photo on save.

## Counting rules

Each distinct watched film contributes once to genre, decade, director, actor and rating figures. The profile shares the library’s latest available score rule. Zero counts. Blank ratings and watchlist-only films are excluded from the average. Director and actor highlights use the names saved in the library metadata. Multiple roles in one film count once for an actor. Equal counts are resolved alphabetically by credited name. A director needs three distinct rated films for highest rated. Genre counts can overlap. The chart uses the top six genres relative to the largest count, with a numbered list for exact values. Fewer than three genres use the list alone.

Estimated time sums the runtime once per diary entry or once for an undated title with no diary entry. Unknown runtimes are excluded and flagged. Older titles may need a visit to My Films for the existing metadata refresh. The summary never requests a separate TMDB lookup per library film.

## Verification

The profile tests cover guest and member boundaries, opt-in sharing and revocation, stale writes, invalid URLs and images, a username change, the mobile editor, image cropping and removal, an actor and director selection and filmography navigation. The two-session demo test also checks that a visitor cannot publish, search for or read another temporary profile. The production bundle probes include all new deep links and a protected profile endpoint.
