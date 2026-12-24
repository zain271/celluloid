# ADR 0003 · Separate film, viewing and save identities

[Architecture](../README.md) · [Worked records](../data-model.md#worked-records) · [SQL exercise](../diary-example.sql)

**Status** · Selected for the initial design under CEL-15. Covers FR-07, FR-15 through FR-17 and NFR-07.

## Context

Two films can share a title. Two screenings can share a date. Two HTTP requests can describe one screening if the first response was lost. Those similarities mean different things to the viewer.

## Decision

| Question | Identity | Rule |
| --- | --- | --- |
| Which film did Mira pick? | Local film ID, unique TMDB ID | Show the year and send the selected provider ID. Metadata can change without changing diary links. |
| Which screening did she mean? | Viewing ID | Each deliberate log gets a new ID, even on the same day. Corrections reuse it. |
| Is this a repeated HTTP request? | Account ID and create request UUID | Store the pair once. Replay the result for an identical retry. Reject changed input for the same pair. |
| Which score did she edit? | Rating keyed by viewing ID | At most one rating per viewing. Removing a rating leaves the viewing intact. |

A request UUID identifies one save intent. It never grants access. A separate receipt records the canonical payload fingerprint alongside the owner and request IDs. Write it in the same transaction as the viewing. If the viewing is deleted, a later retry cannot restore it. Refer to the [write rules](../data-model.md#write-rules) for the replay outcomes.

## Alternatives and consequences

Title matching could merge unrelated films. A uniqueness constraint on owner, film and date would discard legitimate same-day screenings. A uniqueness constraint only on the viewing row would stop retries until the viewing was deleted.

A receipt adds one small row per deliberate save and a retention obligation. Keep only the information needed for replay handling. Use a server-keyed fingerprint of the normalized payload so the receipt does not retain readable notes. Document key rotation and retention before production. Remove receipts when deleting the account.

Storing Quick scores as tenths makes zero distinct from missing and avoids floating-point comparisons at rating boundaries. The later weighted mode must preserve whether a result was exactly perfect before rounding.
