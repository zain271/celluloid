# Private diary · PostgreSQL design

[Architecture](README.md) · [Identity decision](decisions/0003-film-identity.md) · [SQL example](diary-example.sql)

**Scope** · First private diary journey. Flyway V1 and V2 implement films and accounts. V3 adds the private diary tables and an optional poster URL on films. V4 adds the runtime grants for owner-scoped corrections and deletion. V5 adds individual aspect scores. The service locks the viewing before writing a score, including when there is no rating row to lock. A film is a catalogue record, a viewing is a personal event and a rating is an optional opinion about that event.

## Entity relationships

```mermaid
erDiagram
    ACCOUNTS ||--o{ SAVE_RECEIPTS : owns
    ACCOUNTS ||--o{ VIEWINGS : logs
    FILMS ||--o{ VIEWINGS : identifies
    SAVE_RECEIPTS ||--o| VIEWINGS : creates
    VIEWINGS ||--o| RATINGS : receives
    RATINGS ||--o{ RATING_ASPECTS : includes
    ACCOUNTS {
        bigint id PK
        text handle UK
        text email UK
        text password_hash
        timestamptz verified_at
        boolean profile_public
        text mood
        timestamptz onboarded_at
    }
    FILMS {
        bigint id PK
        bigint tmdb_id UK
        text title
        smallint release_year
        integer runtime_minutes
    }
    SAVE_RECEIPTS {
        bigint owner_id PK,FK
        uuid request_id PK
        text payload_fingerprint
        timestamptz created_at
    }
    VIEWINGS {
        bigint id PK
        bigint owner_id FK
        uuid request_id FK
        bigint film_id FK
        date watched_on
        timestamptz created_at
        boolean published
        text note
        boolean note_shared
        text mood
        text viewing_format
        text film_cut
    }
    RATINGS {
        bigint viewing_id PK,FK
        smallint score_tenths
    }
    RATING_ASPECTS {
        bigint viewing_id PK,FK
        text aspect PK
        smallint tenths
        smallint weight_version
    }
```

Each viewing belongs to one account and one film. Each successful create has a receipt. A receipt survives the deletion of its viewing so a late network retry cannot recreate the deleted entry. The two receipt fields form one composite key.

## Keys and constraints

Use generated bigint identity keys for accounts, films and viewings. Keep the external provider key separate. Columns are required unless described as optional.

| Relation | Rules |
| --- | --- |
| `accounts` | Unique normalized email and handle. Normalize consistently on lookup and creation. Store an adaptive password hash. Verification precedes insertion. Store the verification time, an optional mood and the time onboarding was completed or skipped. `profile_public` defaults to false. |
| `films` | Unique positive `tmdb_id`. Require a nonblank display title. Year and positive runtime may be unknown. Title and year are descriptive, never keys. Restrict deletion while viewings reference a film. |
| `save_receipts` | Primary key `(owner_id, request_id)`. The owner references `accounts.id`. Store a server-generated fingerprint of the normalized create payload and a server timestamp. No raw note or request body is retained in the receipt. |
| `viewings` | Require owner, film, request, viewing date and creation time. The owner references `accounts.id`. A unique `(owner_id, request_id)` also references the receipt pair. The service cannot attach B’s entry to A’s receipt. |
| `viewings` privacy | `published` and `note_shared` default to false. A shared note requires publication and a nonblank note. Clear sharing when unpublishing or removing the note. Note, mood, format and cut are optional. |
| `ratings` | `viewing_id` is both primary key and cascading foreign key. Store an integer `score_tenths` from 0 through 100. One row means scored. No row means unrated. |
| `rating_aspects` | One row per supplied aspect. Scores range from 0 to 100 tenths. The key combines viewing ID and aspect. |

**Date and order.** Use the member’s calendar date directly for `watched_on`. Never derive it by converting local midnight to UTC. Use a server timestamp for `created_at`. Break ties with the generated viewing ID. Editing a score leaves both ordering fields unchanged.

**Deletion.** Delete the rating with the viewing. Keep the receipt until account deletion. An account deletion removes its viewings, receipts and credentials in one transaction, leaving common film rows intact. A failed operation must leave the original state observable. Recompute affected public counts after any visibility or deletion change.

**Scope limits.** The example omits session and reset infrastructure, enrolment tokens, full catalogue metadata, discovery tags and profile customization. They do not change the film-to-viewing relationship. Revisit receipt retention if storage or privacy requirements change.

## Worked records

All IDs below are synthetic. A and B abbreviate two different request UUIDs. Both saves belong to Mira, account 1. A different member has account 2.

| Local film | Provider ID | Title | Release |
| --- | ---: | --- | ---: |
| 10 | 70001 | Last Light | 1997 |
| 11 | 70002 | Last Light | 2024 |

| Viewing | Owner | Film | Watched on | Created at, UTC | Request | Score in tenths |
| --- | ---: | ---: | --- | --- | --- | --- |
| 101 | 1 | 11 | 2026-12-24 | 18:00 | A | 89 → 91 after edit |
| 102 | 1 | 11 | 2026-12-24 | 22:00 | B | No rating row |

The diary lists 102 first. Watched shows film 11 once with two viewings. The newest **scored** viewing is 101, so the current score stays 9.1. If Mira rates 102 at 7.5, that becomes current. Deleting 102 restores 9.1. If she clears the rating on 101 as well, the film remains watched and unrated.

## Write rules

### Create and retry

1. Obtain the verified account from the session. Reject owner overrides. Validate the date and optional rating before converting the score to tenths. Treat missing and zero as different values.
2. The client creates one request UUID per deliberate save. Fingerprint the canonical create fields, including selected provider ID, date, optional fields, privacy, score and any breakdown in stable key order. Compare to the original create fingerprint, even after an edit.
3. Check for an existing receipt. For new work, resolve any missing film details outside the database transaction. On failure, do not commit a receipt. Preserve the draft.
4. Within one transaction, reserve the receipt using the unique pair. In PostgreSQL, use `INSERT ... ON CONFLICT DO NOTHING RETURNING`. If another request won the race, read the committed receipt in a subsequent statement at Read Committed isolation and follow the outcomes below.
5. Insert or reuse the film by provider ID. Create the viewing and optional rating together. Commit before confirming success. A failed write rolls back all new rows from that attempt.

| Existing receipt | Result |
| --- | --- |
| Same payload, viewing present | Return the current viewing with the original ID. Do not overwrite later edits. |
| Different payload | Reject the conflicting reuse with 409. The client must reconcile the prior result before submitting changed data. |
| Same payload, viewing deleted | Return 410 to that owner. Never reconstruct the deleted viewing. |
| Same UUID used by a different account | Independent save under a separate owner key. No information about the first account is returned. |

Receipt checks are account-scoped. A timeout does not authorize a new UUID. A deliberate rewatch does. Keep the original request immutable while retrying.

### Edit and delete

Start a transaction. Fetch and lock the row by both signed-in account and viewing ID before touching its rating. If absent, return the same 404 as for a missing viewing. Update the selected fields and upsert, preserve or remove the rating as requested. A score correction cannot reassign the owner or film. Delete uses the same guard. Return success only after commit.

## Read rules

The following is an owner-only query sketch. The application supplies the session parameter. Joining ratings before ranking prevents an unrated rewatch from hiding an earlier score.

```sql
SELECT film_id, viewing_id, score_tenths
FROM (
    SELECT v.film_id, v.id AS viewing_id, r.score_tenths,
           ROW_NUMBER() OVER (
               PARTITION BY v.film_id
               ORDER BY v.watched_on DESC, v.created_at DESC, v.id DESC
           ) AS position_in_history
    FROM viewings v
    JOIN ratings r ON r.viewing_id = v.id
    WHERE v.owner_id = :session_account_id
) AS scored
WHERE position_in_history = 1;
```

The Watched list starts from **all** owner viewings, grouped by film, then left joins the current scores. The diary starts from each viewing. For a future visitor query, restrict the input to eligible published rows on a public profile **before** counting or ranking. Community queries partition by owner and film, keeping one eligible score per member. See [visibility rules](../requirements.md#visibility-rules).

### Index plan

| Access pattern | Index or constraint |
| --- | --- |
| Resolve provider film | Unique `films(tmdb_id)` |
| Reuse a create request | Receipt primary key and viewing unique pair on `(owner_id, request_id)` |
| Page through personal history | `viewings(owner_id, watched_on DESC, created_at DESC, id DESC)` |
| Review one film’s history | `viewings(owner_id, film_id, watched_on DESC, created_at DESC, id DESC)` |
| Read one viewing and score | Viewing and rating primary keys, plus mandatory owner predicate on the viewing |

Validate these candidates with representative data and query plans before adding further indexes. The diary and single-film queries have different ordering needs.

## Rating evolution

Quick scores use exact tenths. Validate decimal input before converting, so 8.99 fails rather than becoming 9.0. Zero is stored as 0.

V5 adds `rating_aspects`. Each supplied aspect has one row per viewing, stored in tenths with weight revision 1. A rating with no aspect rows is Quick. A viewing with no rating is unrated. The server writes the inputs and rounded result in one transaction using the [fixed weights](../project-charter.md#rating-weights). Deleting a rating cascades to its aspects. Existing Quick scores need no backfill.

The client checks every supplied value for an exact 10 before showing gold. A 9.99 average displays as 10.0 in green. An edit compares the original breakdown key, so two different sets of inputs with the same total are distinguishable.

## Verification

The [temporary SQL exercise](diary-example.sql) demonstrates the data relationships, corrected score, retry, rewatch, owner filtering and rollback using fictional records. Run the full file in a fresh scratch session. Each check should return 1. All objects are temporary and the final rollback discards them.

The exercise intentionally uses explicit IDs, abbreviated fingerprint values and a sequential retry. It cannot prove session authentication, transaction races or API behaviour. Verify those with Spring Boot, MockMvc, PostgreSQL Testcontainers and separate Playwright sessions in V-01 and V-04.
