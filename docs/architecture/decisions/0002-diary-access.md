# ADR 0002 · Authorize every diary operation in the API

[Architecture](../README.md) · [Visibility rules](../../requirements.md#visibility-rules) · [Data model](../data-model.md)

**Status** · Selected for the initial design under CEL-15. Covers FR-26 and NFR-04.

## Context

The wireframe hides private data from a simulated visitor. A real visitor could request a URL directly. A member with a valid session may still be looking at another member’s entry. Even a count or a change in a chart can reveal a private viewing.

## Decision

Spring Security authenticates the session. Each diary use case derives the actor from that session and requires a matching owner for private records. Constrain the database operation by both owner ID and viewing ID. Never bind a caller-supplied owner field to a persistence entity.

| Request | Outcome |
| --- | --- |
| Signed-out caller requests an owner-only record | 401 without private data |
| Verified owner requests their record | Return the owner projection |
| Different member or curator attempts to read, edit or delete a private entry | 404 with the same body as a missing entry. No mutation. |
| Ordinary member attempts a curator operation | 403 |
| Visitor searches for a private profile | Only name, handle and lock status |

The browser may hide controls to reduce confusion. The API repeats all necessary checks. Use separate response shapes for owner and visitor views. Exclude email, private notes and account settings from public responses. Keep personalized responses out of shared caches.

## Why filter first

Suppose a public viewing scored 8.5 and a later private rewatch scored 6.0. The owner’s current score is 6.0. A visitor must still see 8.5. Picking the latest row first and filtering afterwards would make the public score disappear, exposing that something changed.

Restrict the candidate set to currently published entries on public profiles before selecting the latest scored viewing, counting films or building radar axes. A note also needs its own sharing flag. A switch to private takes effect on the next read.

## Alternatives and consequences

Client-side checks alone cannot protect direct API calls. Database row-level security can add protection later, but it requires a reliable per-request identity in pooled connections. Start with scoped repositories and integration tests. Every new endpoint and aggregate requires a negative test.

V-01 uses independent sessions to verify isolation. V-05 repeats direct reads after privilege and visibility changes. A leaked field or a successful unauthorized write blocks release.
