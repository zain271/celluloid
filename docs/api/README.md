# Celluloid · Private diary API

[Project](../../README.md) · [OpenAPI YAML](openapi.yaml) · [Acceptance tests](acceptance-tests.md) · [Data model](../architecture/data-model.md) · [Wireframes](../design/private-diary/README.md)

**Sprint 5 · Contract draft 0.6.0**

Mira searches for *Last Light*, chooses the 2024 film, logs 8.9 and edits the same viewing to 9.1. A second member cannot inspect or change it, even with the exact URL.

The [OpenAPI document](openapi.yaml) covers the milestone. Registration, session access, preferences and the [film catalogue](../film-search.md) run locally. [Private diary](../private-viewing.md) creation, reads, partial edits and owner deletion run locally. The web editor supports Quick Score and Breakdown. Account recovery remains planned. See the [account guide](../accounts.md) for local verification.

## Operation map

All paths below are relative to `/api/v1`. Use JSON for request and response bodies. A 204 response has no body. Session and diary responses use `Cache-Control: no-store`.

| Method and path | OpenAPI operation | Access | Success |
| --- | --- | --- | --- |
| `GET /session/csrf` | `getCsrfToken` | Guest or member | 200, current token |
| `POST /registration/code` | `requestCode` | Email and CSRF | 202, check the private inbox |
| `POST /registration` | `register` | Same browser, code, handle, password and CSRF | 201, ready to sign in |
| `GET /preferences` | `getPreferences` | Member | 200, onboarding and mood |
| `PUT /preferences` | `savePreferences` | Member and CSRF | 204, selected or skipped |
| `POST /session` | `signIn` | Credentials and CSRF | 200, verified member and rotated session |
| `GET /session` | `getSession` | Member | 200, signed-in handle |
| `DELETE /session` | `signOut` | Member and CSRF | 204, expired session |
| `GET /films?query=Last%20Light` | `searchFilms` | Public | 200, paged results |
| `GET /films/trending` | `trendingFilms` | Public | 200, weekly titles |
| `GET /films/{tmdbId}` | `getFilm` | Public | 200, film metadata |
| `GET /viewings` | `listViewings` | Member | 200, own diary |
| `POST /viewings` | `createViewing` | Member, CSRF and save key | 201, or 200 on an identical retry |
| `GET /viewings/{viewingId}` | `getViewing` | Owner | 200, single viewing |
| `PATCH /viewings/{viewingId}` | `editViewing` | Owner and CSRF | 200, corrected viewing |
| `DELETE /viewings/{viewingId}` | `deleteViewing` | Owner and CSRF | 204, deleted |

### Browser session

1. Fetch `GET /session/csrf`. Retain the cookie in the browser and keep the response’s `token` in memory.
2. Submit `POST /session` with `email` and `password` in the JSON body and the token in `X-CSRF-TOKEN`. The server rotates the session identifier after successful authentication. The deployment cookie is Secure, HttpOnly, SameSite=Lax and scoped to `/`.
3. Fetch a fresh token after sign-in. Include it on all subsequent writes, including sign-out. On reload, use `GET /session` to restore the member and fetch the current token before writing.
4. After sign-out, discard the token, pending keys and cached personal data. Start a new anonymous session for the next sign-in. Never put passwords, cookies, tokens or diary text in logs.

A valid CSRF token establishes request provenance. The API still derives the owner from the authenticated session and scopes each private operation by that identity. Return 401 for an unauthenticated protected operation, 403 for a failed CSRF check on an otherwise eligible write and 404 for another member’s private record. Test cross-account writes with the second member’s **own valid token** so an early CSRF rejection cannot mask an ownership bug.

### Find the right release

Search returns two fixture results named *Last Light*. The 1997 result carries `tmdbId` 70001 and the 2024 result carries 70002. Selecting the second release uses `GET /films/70002`. A signed-in client loads its own history separately through `GET /viewings?tmdbId=70002`. Never include history in the public film response.

Search and diary results accept `page` starting at 1 and `size` from 1 to 50, defaulting to 20. Each response returns `items`, `page` and `hasMore`. An empty page has no items and `hasMore` is false. The diary sorts by viewing date, creation time and numeric viewing ID, newest first. The API serializes local viewing IDs as strings to preserve bigint precision.

## Save one viewing

The browser chooses one UUID when Mira submits a new log. The same UUID accompanies every retry of that save. The browser supplies the session cookie automatically. The token below is a placeholder.

```http
POST /api/v1/viewings HTTP/1.1
Content-Type: application/json
X-CSRF-TOKEN: <current-token>
Idempotency-Key: 00000000-0000-4000-8000-000000000001

{"tmdbId":70002,"watchedOn":"2026-12-24","score":8.9}
```

The first success returns **201 Created**, `Location: /api/v1/viewings/101` and the `SavedViewing` example.

```json
{
  "id": "101",
  "film": {
    "tmdbId": 70002,
    "title": "Last Light",
    "releaseYear": 2024,
    "posterUrl": null
  },
  "watchedOn": "2026-12-24",
  "score": 8.9,
  "note": null,
  "mood": null,
  "format": null,
  "cut": null,
  "visibility": "PRIVATE",
  "createdAt": "2026-12-24T18:00:00Z"
}
```

### Change the score

```http
PATCH /api/v1/viewings/101 HTTP/1.1
Content-Type: application/json
X-CSRF-TOKEN: <current-token>
X-Previous-Score-Tenths: 89

{"score":9.1}
```

Expect **200 OK** with `CorrectedViewing`. Only `score` changes. On PATCH, omitted fields retain their values and explicit null clears an optional field. A score of 0 remains a real rating. The body must contain at least one permitted field. The server rejects ownership, visibility, ID and film changes.

### Breakdown ratings

On POST or PATCH send `{"aspects":{"impact":9,"story":8}}` in place of the score field, alongside any other required fields. The server calculates 8.6. Each submitted map replaces the full set. Leave out skipped aspects. An empty map, unknown keys, null values, or a body containing both score and aspects returns 400. To clear either mode send `{"score":null}`. Omit both fields on PATCH to preserve the existing rating.

Read the rounded `score`, the original `aspects` and the opaque `breakdownKey` from the response. The latter two are null outside Breakdown mode. Pass the previous key unchanged in `X-Previous-Score-Tenths` to change an existing breakdown. Use integer tenths for Quick or `unrated` for a blank score. A mismatch returns 409 unless the requested rating is already saved.

The client sends the selected calendar date without time-zone conversion. Read numeric scores as exact decimals. Validate the range and tenths before multiplying by ten for storage. Reject 8.99 instead of rounding it. Translate 9.1 to 91 and back at the API boundary.

The editor sends the optional `X-Previous-Score-Tenths` header with integer tenths or `unrated`. A conflicting update returns 409 `SCORE_CHANGED`. Fetch the current viewing before allowing the user to retry. A score already equal to the desired value is safe to repeat. Without this header, edits use the last committed write. Score comparison does not protect other mutable fields.

### Retry behaviour

The request key and payload fingerprint belong to the authenticated owner. Compare normalized values, including a default null for each absent optional create field. Equivalent JSON property order or numeric spelling must not create a conflict. Compare against the original request, even after a correction.

| Situation | Response and client behaviour |
| --- | --- |
| First attempt succeeds but the response is lost | Retry the unchanged body and key. Expect 200 and the same viewing ID. |
| Original save of 8.9 arrives again after the edit | Return the current 9.1. Never replay the old write. |
| Same owner and key, different valid input | 409 `SAVE_KEY_CONFLICT`. Reconcile the saved entry before deciding whether to edit it or create a new one. |
| Same owner and original request after deletion | 410 `VIEWING_REMOVED`. Leave the diary unchanged. |
| Intentional rewatch | Create a fresh key. The same film and date may produce a second viewing. |
| Provider outage or failed transaction | 503. Keep the draft and key. A receipt lookup for an already committed request precedes provider access. |
| Missing key, malformed UUID or invalid input | 400. Do not reserve a key or persist a viewing. Correct the draft before submitting. |

Use the [transaction rules](../architecture/data-model.md#write-rules) for simultaneous requests and rollback. Approving the contract does not imply that these behaviours have been implemented.

## Error examples

An invalid request containing `"score": 10.1` returns **400**. Each field error identifies the failing input without echoing private values.

```json
{
  "code": "INVALID_REQUEST",
  "message": "Check the highlighted fields.",
  "errors": [
    {"field": "score", "message": "Use a value from 0 to 10 in steps of 0.1."}
  ]
}
```

A signed-out request to the private diary returns **401**.

```json
{"code":"SIGN_IN_REQUIRED","message":"Sign in to continue."}
```

Another member requesting viewing 101 receives the same **404** as for an unknown viewing.

```json
{"code":"VIEWING_NOT_FOUND","message":"Viewing not found."}
```

## Reviewing a contract change

Review the YAML and [acceptance scenarios](acceptance-tests.md) together. Check changed examples against the matching request or response schema. Ensure new fields cannot expose private data. Revalidate the contract after editing. With the optional `openapi-spec-validator` tool installed, run this from the repository root.

```powershell
python -m openapi_spec_validator docs/api/openapi.yaml
```

When the backend is available, check actual status codes, headers and serialized responses against the same document. Keep the static contract check separate from live browser and persistence tests.
