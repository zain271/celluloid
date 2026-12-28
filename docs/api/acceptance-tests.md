# Private diary · Acceptance tests

[Contract guide](README.md) · [OpenAPI](openapi.yaml) · [Requirements](../requirements.md) · [B03](../product-backlog.md#b03)

**CEL-16 and CEL-22 · Test cases for V-01 and V-07**

These cases define pass conditions for implementation. The [CEL-22 browser suite](../../tests/e2e/score.spec.ts) runs PW-01 at both sizes against Spring Boot and PostgreSQL. The [database suite](../../backend/src/test/java/com/celluloid/diary/DiaryDatabaseTest.java) checks ownership, record counts and rollback on the upgraded database. The cases below also describe planned coverage beyond B09.

## Fixtures and isolation

- Start each independent scenario with a fresh database or an isolated fixture. Run the real migrations on a PostgreSQL Testcontainer. Stub the external catalogue, including empty, missing metadata and timeout cases.
- Seed two verified accounts, Mira (A) and Ari (B). Both diaries start empty. Keep credentials in the test environment. Use three isolated browser contexts for A, B and a guest. Never share authenticated storage across them.
- Return *Last Light* twice with provider IDs 70001 (1997) and 70002 (2024). Set the chosen date explicitly to 2026-12-24. Use the server’s returned viewing ID in every follow-up. Example ID `101` is illustrative.
- Obtain a fresh CSRF token in each context before sign-in and again after sign-in. Use valid tokens on all writes except the deliberate CSRF rejection test. Use a unique save key per test intent.
- Keep catalogue fixture IDs out of live provider requests. An AWS smoke test uses dedicated accounts and configured catalogue data, with cleanup after execution.

## PW-01 · Private diary journey

**Target** · Playwright on desktop 1440 × 900 and mobile 390 × 844. Use labels and accessible roles. Wait for the relevant response and visible state instead of sleeping.

| Step | Browser interaction | Contract evidence | Pass condition |
| --- | --- | --- | --- |
| 1 | A signs in and searches for Last Light. | `getCsrfToken`, `signIn`, `getSession`, `searchFilms` | Both years are distinguishable. Selecting 2024 issues `getFilm` for 70002. |
| 2 | A chooses Log Film, checks private visibility, sets the date and saves 8.9. | `createViewing` → 201, `SavedViewing` | Capture the ID and Location. The diary shows exactly one private 2024 entry scored 8.9. |
| 3 | Reload, open the entry, edit to 9.1 and reload again. | `listViewings`, `getViewing`, `editViewing` → 200, `CorrectedViewing` | A PATCH targets the captured ID. No second create occurs. One row remains with the original film, date and creation instant. |
| 4 | B signs in separately. The guest stays signed out. Both attempt A’s direct entry URL and API read. B also attempts a valid PATCH and DELETE via the API. | `getViewing`, `editViewing`, `deleteViewing` → `ViewingUnavailable` for B. Guest read → `SignInRequired`. | B receives 404, guest receives 401. No private title, date, score, note, owner or count leaks through the detail response. B’s own diary stays empty. |
| 5 | Return to A’s context and reload. Sign out and try the protected read once more. | `listViewings` → 200, `signOut` → 204, `getViewing` → 401 | Before logout, A still has one viewing scored 9.1. After logout, the former session and cached private screen are unusable. |

A’s and B’s context-bound API requests must use their respective browser cookies. For the negative writes, verify the CSRF headers were valid by performing an authorized control write in a separate test fixture. A 403 here is a test failure because it leaves the ownership rule untested.

## PW-02 · Retry after an interrupted save

Let the first POST reach the server and commit. Simulate loss of the response between the server and A’s browser. Confirm the draft survives. Retry without changing the body or save key. Expect 200 with the first ID and exactly one row after reload. A request aborted before reaching the service does not cover this case.

## PW-03 · Correct an invalid rating

Enter 10.1. Check that the error identifies the field, focus reaches it and the draft is preserved. No successful save occurs. Change to 10 and submit. Open the entry, clear the score, save and verify an unrated state. Enter 0 and verify that it displays as a score. API-03 independently checks validation when the browser is bypassed.

## API and database cases

Run these with MockMvc and PostgreSQL Testcontainers. For the concurrency case, use independent transactions and synchronized starts. Each row is a separate test or parameterized set.

| ID | Operation and input | Required result |
| --- | --- | --- |
| API-01 | `getCsrfToken`, `signIn`, `getSession` and `signOut` | Valid login rotates the anonymous session. Re-fetch the token. Invalid credentials receive a generic 401. Missing or stale CSRF on an authenticated write returns 403. Sign-out expires the session. |
| API-02 | `searchFilms` and `getFilm` with the two releases, blank input, unknown ID, no matches and a stalled provider | Preserve both IDs. Reject whitespace with 400 before provider access. Missing film gives 404. No matches gives 200 with an empty page. Timeout gives 503 within five seconds. Saved diary titles remain readable. |
| API-03 | `createViewing` and `editViewing` with 10.1, −0.1, 8.99, a numeric string, invalid date or an owner override | Each returns 400 with a field error, including `InvalidViewing` for the bad score. Reject an empty PATCH. An invalid create leaves no receipt. An invalid edit leaves the original row and rating unchanged. |
| API-04 | `createViewing` then `getViewing` for 0, 8.9, 10, null and omitted score | Use a fresh key per case. Verify numeric tenths 0, 89 and 100 in PostgreSQL. Null and omitted score create no rating row. Preserve the calendar date across time zones. |
| API-05 | Repeat the original `createViewing` after an `editViewing` from 8.9 to 9.1 | Replay returns 200 with `CorrectedViewing`, no second viewing and no reversion. Same key with a changed valid payload returns 409. B may independently use the same key for a distinct record. |
| API-06 | Two simultaneous `createViewing` requests from A with the same key and payload | Observe one 201 and one 200 for the same ID. Count exactly one receipt, viewing and rating. Repeating with a new key intentionally creates a rewatch. |
| API-07 | B calls `getViewing`, `editViewing` and `deleteViewing` for A’s ID and a missing ID | Every pair has identical 404 status and body. Verify A’s unchanged stored values, including notes. A guest gets 401 on protected requests. The public film response contains no viewing fields. |
| API-08 | `listViewings` with and without a film filter across multiple pages | Verify newest-first order, numeric tie-break, page boundaries and owner filtering before pagination. B’s private records must not affect A’s `hasMore` flag. |
| API-09 | `editViewing` changing only the score, then only the note, then clearing each | Omitted fields are unchanged. Null clears optional fields. Reject changes to film, visibility, ID or owner. On a failed write, preserve both the rating and the viewing. |
| API-10 | `deleteViewing` followed by `getViewing` and a retry of the original `createViewing` | Delete returns 204 without a body. Read returns 404. The old key gives 410. The receipt remains but the viewing and rating are gone. |
| API-11 | Force a storage failure after reserving the key and inserting a viewing, before persisting the score | Return 503. The transaction leaves no new receipt, viewing or rating. Retry the same key successfully with 201. |
| API-12 | `createViewing` with missing or malformed key, then replay a committed save during a catalogue outage | Invalid keys give 400 with no writes. The existing receipt permits replay without contacting the provider. |

## Traceability and evidence

| Requirement | Coverage |
| --- | --- |
| FR-02 · Existing verified session | PW-01, API-01. Registration and email delivery belong to B06. |
| FR-07, FR-08 · Search and film selection | PW-01, API-02, API-07 |
| FR-15, FR-16 · Log, update and remove | PW-01, PW-02, API-03 through API-06, API-08 through API-12 |
| FR-18 · Quick rating | PW-03, API-03, API-04, API-09 |
| FR-26, NFR-04 · Private access | PW-01, API-01, API-07, API-08. Public sharing follows in B20. |
| NFR-07 · Atomic persistence | API-05, API-06, API-09 through API-12 |
| NFR-09 · API contract | All operations and the contract checks below |

**V-01** requires PW-01 and supporting checks against separate sessions and persistent storage. **V-07** includes contract evidence from this ticket. The broader deployment, recovery, performance and operational gates remain in the [release plan](../product-backlog.md#release-checks).

For the implementation PR, attach a sanitized Playwright report, API test results and the contract validation output. Assert status, headers, required fields and error bodies against the [OpenAPI YAML](openapi.yaml). Check the actual database after retries and rejected mutations. Exclude session cookies, tokens, passwords and personal notes from stored traces.
