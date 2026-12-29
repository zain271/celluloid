# Celluloid · Software requirements

[Overview](../README.md) · [Approved charter](project-charter.md) · [Development guide](../CONTRIBUTING.md)

**Release 1.0** · CEL-7 · 23 December 2026

A viewer should be able to find a film for tonight, remember what they thought of it and decide what another person can see. All three journeys must work even when Celluloid has only one member.

**Sprint 3 design update** · FR-31 supersedes the original charter’s grain toggle. The grain stays on as a subtle static texture. Refine layout and typography as each journey becomes usable.

This specification defines expected behaviour and release checks. Implementation and test results will follow in separate pull requests.

[First milestone](#first-milestone) · [Functional requirements](#functional-requirements) · [Worked examples](#worked-examples) · [Quality requirements](#quality-requirements) · [Verification plan](#verification-plan)

## First milestone

**Can I record a private viewing, change my mind and be sure nobody else can read it?**

Use two verified test members, A and B, with empty diaries. Seed two search results with the same title, different years and different film IDs. Use a fixed catalogue response in CI and a real PostgreSQL database for persistence.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Sign in as A and search by title. | Both releases appear with their years. Choosing the newer one opens the correct film. |
| 2 | Select **Log Film**, enter 8.9 in Quick mode and save with default visibility. | A sees one dated private viewing for the selected film. The server assigns an entry ID. |
| 3 | Reload Library, edit the score to 9.1 and reload again. | The same entry now shows 9.1. The date, film and ID are unchanged. Exactly one record exists. |
| 4 | Open the entry as B in a separate browser context, then as a guest. | Neither visitor receives the entry in the page or response body. B cannot change or delete it through the API. |
| 5 | Reopen the diary as A. | The original entry still shows 9.1. |

Start here when splitting the backlog. Implement only the sign-in, lookup, diary, Quick rating and access checks needed for these steps first. Repeat the journey with isolated test accounts after the first AWS deployment.

## Functional requirements

Each row defines a user-visible outcome and a way to decide whether it works. Use the stable IDs in Jira descriptions, test names and pull requests. Several rows can belong to one story.

- A **guest** is signed out. A **member** has a verified account. An **owner** is the member whose record is being accessed.
- A **curator** maintains catalogue labels. This role grants no additional access to personal records.
- A **film** has one catalogue identity. A **viewing** is a dated diary entry. The same person may log the same film more than once.

### Accounts and navigation

| ID | Behaviour | Acceptance criteria |
| --- | --- | --- |
| FR-01 | Browse as a guest | Home, Discover, film details and published profiles open without sign-in. A personal action prompts for sign-in and returns the member to the selected film without creating a record automatically. |
| FR-02 | Create and access an account | Register with an email and unique handle. Reject duplicate handles regardless of case. Require email verification before personal writes. A verified member can sign in, skip preferences and reach Home. Signing out invalidates the session. |
| FR-03 | Recover access | Existing and unknown emails receive the same on-screen response. A valid reset link lets its recipient choose a new password once. Expired or reused links fail. The old password and existing sessions stop working after reset. |
| FR-04 | Manage or delete an account | A member can edit their display name and preferences. Deletion requires renewed authentication and explicit confirmation. Cancellation preserves data. Confirming ends sessions, removes the account and personal records from active storage and recalculates affected aggregates. |
| FR-05 | Navigate on mobile and desktop | Home, Discover, Library and Profile are reachable from primary navigation. Search and Log Film are available across these destinations. Back navigation from a film restores the previous query and filters. |
| FR-06 | Find a starting point | With a seeded catalogue and no history, show a featured film, mood shortcuts and lesser-known picks. Once available, show the member’s own recent logs and watchlist suggestions. Empty sections offer a relevant action or remain hidden. |

### Catalogue and discovery

| ID | Behaviour | Acceptance criteria |
| --- | --- | --- |
| FR-07 | Search by title | Trim input. A blank query sends no lookup. Search the wider TMDB catalogue, including films without local mood tags. Show title, year when known and an image or fallback. Distinguish no matches from a provider failure. |
| FR-08 | Inspect a film | Open by film ID. Show available synopsis, year, runtime, genres, credits, imagery and related titles. Provide actions to log, save, favourite and collect. Only the signed-in owner sees their personal history here. Missing metadata never becomes a fabricated value. |
| FR-09 | Discover by mood | Identify the reviewed catalogue and show its size. Allow zero to three distinct moods, such as Melancholic, Unsettling and Comforting. Require all selected moods. A fourth selection explains the limit and preserves the first three. Reject an invalid request at the API as well. |
| FR-10 | Refine the shortlist | Combine pacing, runtime in minutes, genre, release year range, original language and production country. Use inclusive bounds. Reject reversed ranges. Exclude films with missing data for an active constraint. A film must satisfy every active filter. |
| FR-11 | Narrow by familiarity | Unseen excludes every film in the member’s diary, even unrated ones. Watchlist-only includes only saved films. Guests must sign in for these two filters. Lesser-known uses the curator’s explicit label and works for guests. |
| FR-12 | Explain or vary the results | Show the matching tags and relevant facts on each result. Random pick draws only from the full eligible set. For an empty set, disable random pick and offer to clear a filter. Never silently widen the search. |
| FR-13 | Maintain discovery data | A curator can review a film ID, edit moods, pace and lesser-known status, correct an association and publish or withdraw the label set. Only reviewed data appears in Discover. Changing labels never moves or deletes a viewing. Reject edits by ordinary members. |
| FR-14 | Credit the catalogue | A Credits view accessible to guests displays the approved TMDB logo and attribution. Verify it against the provider guidance linked in the [charter references](project-charter.md#technical-references) before launch. |

### Diary and ratings

| ID | Behaviour | Acceptance criteria |
| --- | --- | --- |
| FR-15 | Log a viewing | Require a film and a valid viewing date. Default to the member’s local calendar date. Keep the chosen day unchanged across time zones. Reject impossible dates. Rating, notes, mood, format and cut are optional. Start private. Repeating the same save request produces one record. |
| FR-16 | Edit or delete | The owner can edit a viewing without changing its ID, cancel without writing, or delete after confirmation. A failed save keeps the draft visible and the previous record intact. Recompute affected history, scores and charts after successful changes. |
| FR-17 | Preserve rewatches | A deliberate new log creates a distinct entry even on the same day. Order by viewing date, breaking ties by creation order. Use the newest scored entry in the applicable visibility set. An unrated rewatch does not erase a prior score. |
| FR-18 | Rate quickly | Accept 0.0 through 10.0 in tenths, including whole numbers. Reject negative, out-of-range or over-precision input on both client and server. Clearing the score gives an unrated entry. Zero remains a real score. |
| FR-19 | Rate by aspect | The information control exposes all six [fixed weights](project-charter.md#rating-weights). Apply Quick input limits to each aspect. Members cannot edit weights. Require at least one scored aspect to store a breakdown. Leaving them all blank saves an unrated viewing. Recalculate on the server and preserve the individual scores for editing. |
| FR-20 | Switch modes and display scores | Save one active rating mode per scored entry. Warn before discarding entered aspects. Ignore inactive inputs in calculations. Show the number and the [score colours](project-charter.md#score-colours) in every theme. Only an exact 10 earns gold. |
| FR-21 | Distinguish score sources | Label personal, TMDB and Celluloid scores separately. Show the TMDB vote count when provided. Missing values never appear as zero. Keep the community average hidden below the [eligibility threshold](#community-score). |

### Library and profiles

| ID | Behaviour | Acceptance criteria |
| --- | --- | --- |
| FR-22 | Browse viewing history | Diary shows each viewing newest first. Watched shows one row per film with its current score and viewing count. Deleting the final viewing removes the film from Watched without removing separate collection entries. |
| FR-23 | Manage watchlist and favourites | Save or remove a film from either list independently. Repeated adds never duplicate a film. Membership survives reload. Logging a viewing leaves both choices intact until the member changes them. |
| FR-24 | Organize collections | Create, rename, reorder and delete collections. Add, remove and manually order films within a collection. Persist order across reloads. Publishing is explicit. Deleting a collection preserves films, ratings and diary entries. |
| FR-25 | Find a profile | Search display names and handles without case sensitivity. Show private accounts with only display name, handle and lock indicator. Opening a private profile as a visitor reveals no other fields. The owner still has full access. |
| FR-26 | Control sharing | Let the owner change profile visibility, publish or unpublish entries and preview the visitor view. Notes require a separate sharing choice. Enforce the [visibility rules](#visibility-rules) on pages, direct links, API responses, statistics and community scores. |
| FR-27 | Personalize the profile | Select a backdrop, favourites and featured collections. Reorder or hide sections. Save and reload to preserve the layout. Visitor preview must match a separate guest session, including hidden sections. |
| FR-28 | Create Three Frames | Select three available frames from one film or one from each of three films. Permit a short caption. Offer available posters for missing backdrops. Explain incomplete selections and prevent publication until three valid images exist. |
| FR-29 | Compare taste | Default Taste Radar to genres. Allow switching to moods. Compare distinct films watched with those rated at least 8.0 using the [radar calculation](#taste-radar). Show counts, sparse-data guidance and an equivalent text table. |
| FR-30 | Summarize viewing | Show counts of viewings and unique films, viewing time, favourite genres and directors, rating distribution and monthly activity. Count each viewing for time and month. Flag missing runtimes. Rank genres and directors by distinct watched films. Count one current score per film in the distribution. |
| FR-31 | Adjust appearance | Default to Midnight with deep navy, soft gold and restrained grain. Offer two alternate themes. Save app and profile styles separately. Use subtle static grain across themes without a toggle. Respect reduced motion on all pages, including visits to another member’s profile. |

### Visibility rules

Default new profiles, entries and collections to private. A public profile makes explicitly published content eligible for display. A section hidden from the profile stays off that page. Unpublishing an item also revokes its direct link.

| Data | Owner | Everyone else |
| --- | --- | --- |
| Private profile | Full access | Display name, handle and lock only, even if individual items were previously public |
| Public profile | Full access | Visible sections and published items only |
| Viewing and score | All entries | Only a published entry on a public profile |
| Note | All notes | Only a separately shared note on an otherwise visible entry |
| Watchlist, email and account settings | Full access | Never returned |
| Charts and totals | All own viewings | Recompute using only visible viewings, including when choosing the current score |

Changing visibility must take effect on the next read, including cached responses. Switching back to public must tell the owner which previously published items will reappear. A curator viewing another account follows the visitor rules.

## Worked examples

These decisions make the charter testable. The examples use synthetic data and can become fixtures for the first implementation tests.

### Rating calculation

Use decimal arithmetic. Divide the sum of each entered score times its weight by the sum of the entered weights. Ignore missing aspects and include explicit zeroes. Round once to the nearest tenth, with ties rounded up. Keep the exact result or enough data to reconstruct it when deciding whether to show gold.

| Inputs | Result |
| --- | --- |
| Personal impact 9.0 and story 8.0 | (9 × 25 + 8 × 20) / 45 = 8.555… → **8.6** |
| Personal impact 9.0 and story 0.0 | 225 / 45 = **5.0** |
| All aspects 10 except Sound & Music 9.9 | 9.99 → **10.0**, ordinary high-score colour |
| Quick 10 or every scored aspect 10 | **10.0**, gold |
| No aspects | Cannot save a breakdown. The member may choose to log without a rating. |

### Community score

Use **five distinct eligible members** as the initial threshold. Count one score per verified, active member with a public profile and a published scored viewing for the film. Use the latest such viewing, even if a newer private entry exists. Average the displayed scores and round once to a tenth. Below five, show no numeric average or exact count.

Four eligible members and one private member yield no community score. Five eligible members with scores 9, 8, 7, 6 and 10 yield **8.0**. If the first member publishes a rewatch rated 8, the result is **7.8** across five members. Making that profile private hides the aggregate again.

### Discovery fixtures

| Film | Moods | Pace | Minutes | Member state |
| --- | --- | --- | ---: | --- |
| A | Dreamlike, unsettling | Slow | 100 | Watchlist |
| B | Dreamlike, unsettling | Slow | 101 | Unseen |
| C | Dreamlike | Slow | 95 | Watched, unrated |
| D | Dreamlike, unsettling | Fast | Unknown | Unseen |

With both moods, slow pace and a 100-minute maximum, only A qualifies. A 99-minute maximum gives no results. Removing the limit returns A and B. Starting again with only Dreamlike and a 100-minute maximum returns A and C. Adding Unseen removes C.

### Taste Radar

For each axis, divide the number of distinct films carrying that tag by the total number of distinct films with known tags in that view. Repeat within the subset whose current displayed rating is at least 8.0. Use catalogue moods for the mood view. A film can contribute to multiple axes, so percentages can sum to more than 100%.

| Film | Genre | Viewing scores in date order |
| --- | --- | --- |
| A | Drama, Mystery | 6.0, 8.5 |
| B | Drama | Unrated |
| C | Comedy | 9.0 |

Drama represents **2 of 3 watched** and **1 of 2 highly rated**. A counts once. If its rewatch is private and the other entries are public, a visitor sees Drama in **2 of 3 watched** and **0 of 1 highly rated**. Show counts alongside percentages and report how many films lack tags. Mark samples of one or two as limited. For an empty group, show an explanation instead of a zero polygon.

## Quality requirements

The numerical targets below are initial engineering budgets for a solo project. Record measurements and the environment in the relevant pull request. If a target needs to change, document the evidence and rationale before changing it.

| ID | Quality | Release check |
| --- | --- | --- |
| NFR-01 | Accessibility | Target WCAG 2.2 AA. Run axe-core on the core journeys with zero unresolved serious or critical findings. Manually verify keyboard completion, visible focus, dialog focus return, contrast, error announcements, non-colour score labels and the radar alternative. Automated results alone cannot establish conformance. |
| NFR-02 | Responsive layout | Complete the first milestone at 390 × 844 and 1440 × 900 CSS pixels. At 320 CSS pixels and at 200% desktop zoom, controls and text remain reachable without clipping or page-wide horizontal scrolling. Check reduced motion and legibility over static grain. |
| NFR-03 | Response time | In a warmed local Docker Compose environment with 300 curated films and 1,000 diary entries, run 100 requests per operation at five concurrent clients. Target p95 of 500 ms or less for diary reads and local discovery, 800 ms or less for viewing writes and zero unexpected failures. Record hardware. Exclude external calls. |
| NFR-04 | Authorization | Check ownership and visibility on the server for every personal read, write and aggregate. Return 401 for unauthenticated protected actions, 403 for missing curator privileges and 404 for inaccessible private entries. Cross-account tests must show no leaked fields, counts or mutations. |
| NFR-05 | Account protection | Use HTTPS in deployment, adaptive password hashing, secure HTTP-only session cookies and CSRF protection for cookie-authenticated writes. Expire reset tokens within 30 minutes. Rate-limit failed sign-ins and reset requests. In a test configuration of five attempts per minute, throttle the sixth request. Test expiration, replay, throttling, logout and missing CSRF tokens. |
| NFR-06 | Secrets and logs | Keep provider keys, database credentials and signing secrets out of Git and browser bundles. Use short-lived deployment credentials. Check a test run for exposed credentials, session values, emails and diary text in logs and errors. No matches are permitted. |
| NFR-07 | Data integrity | Use versioned Flyway migrations and atomic writes for a viewing and its scores. Run migrations on an empty database and an existing fixture. Simulate a failed aspect write and a retried save. Verify no partial record, duplicate entry or changed prior score. |
| NFR-08 | External failures | With a stalled film provider, end the lookup within five seconds and offer retry. Keep saved diary entries readable from local data. With missing images, keep the title, controls and accessible fallback visible. Distinguish service failure from zero matches. |
| NFR-09 | API contract | Publish an OpenAPI description for each implemented REST operation. Document authentication, inputs, success and error responses. Verify representative responses against the contract. Invalid payloads return a 400 response with field errors and leave stored state unchanged. |
| NFR-10 | Build and deployment | From a fresh clone, follow documented setup, run the relevant automated checks and build the container. GitHub Actions must block deployment on a failed required check. Deploy the tested image to AWS, check service health and run the first milestone. Verify local Kubernetes manifests on Minikube separately. |
| NFR-11 | Recovery | Before release, restore a backup into an isolated environment and compare viewing IDs, counts, scores and visibility with the source fixture. Rehearse rollback to a compatible image. Record elapsed time and recovery steps. Keep restored data isolated until any subsequent account deletions are reapplied. |
| NFR-12 | Operations and cost | Before paid provisioning, record an owner-approved spending limit, an estimate, budget alerts and shutdown steps. Confirm an induced health failure reaches the configured alert destination. Review costs, errors and dependency updates weekly after launch. |
| NFR-13 | Release safety | Run dependency and image scans. Resolve critical findings and all known privacy leaks, data-loss defects and blockers in the core journeys before release. Record test evidence, deployment revision, rollback instructions and release notes with the version tag. |

## Verification plan

These are planned checks. The IDs below group related requirements so a single story can cover several checks without creating a Jira ticket per row.

| Check | Scope | Evidence to collect |
| --- | --- | --- |
| V-01 · Private diary | FR-02, FR-07, FR-08, FR-15, FR-16, FR-18, FR-26, NFR-04, NFR-07 | Playwright runs the [first milestone](#first-milestone) in separate browser contexts. MockMvc and PostgreSQL Testcontainers verify rejected reads and writes. |
| V-02 · Access and navigation | FR-01 to FR-06, NFR-05, NFR-06 | Playwright checks guest return, verification, skipped onboarding, reset, sign-out and deletion. API tests cover expired links and revoked sessions. Inspect sanitized logs. |
| V-03 · Discovery to watchlist | FR-07 to FR-14, FR-23, NFR-08, NFR-09 | JUnit exercises each filter and all [discovery fixtures](#discovery-fixtures). Playwright saves a match and checks it after reload. Stub provider failures and verify curator permissions. Review a target catalogue of 200–300 tagged films before launch. |
| V-04 · Rating and rewatch | FR-15 to FR-21, NFR-07 | JUnit checks the [calculation](#rating-calculation), rounding and eligibility. Component tests check mode switching. Playwright logs a rewatch, edits it, deletes it and verifies the previous score returns. |
| V-05 · Library and visibility | FR-22 to FR-28, NFR-04 | Playwright reorders a collection, publishes a profile, compares preview with guest access and makes it private. Repeat direct API reads after the switch. Verify no visitor can infer unpublished entries. |
| V-06 · Insights and display | FR-29 to FR-31, NFR-01, NFR-02 | Check both radar modes against the [worked example](#taste-radar). Use Vitest and React Testing Library for empty states and themes. Run Playwright, axe-core and manual checks on desktop and mobile. |
| V-07 · Delivery and maintenance | NFR-03, NFR-09 to NFR-13 | Retain benchmark results, API contract checks, CI reports, cost review, smoke test, health alert, database restore and rollback evidence in the release record. |

### Planning boundaries

- **Initial decisions for implementation.** Use all selected moods, a curator label for lesser-known films, a five-person public rating threshold and private defaults. The examples above define how those choices affect results. Revisit them through a documented change if usability testing suggests a better rule.
- **Before paid deployment.** The owner still needs to set the monthly AWS limit. Local development and requirements work can proceed independently.
- **Outside release 1.0.** Follow the [charter boundaries](project-charter.md#scope-boundaries). Imports, custom weights and friend comparisons remain later candidates. Streaming, messaging and personal artwork uploads are excluded.
- **Traceability.** Keep requirement IDs stable. Reference affected IDs and verification checks in implementation pull requests. Record scope changes in Jira and update the charter when the approved scope changes.
