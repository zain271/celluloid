# ADR 0001 · One Spring Boot deployment with feature modules

[Architecture](../README.md) · [Approved technical direction](../../project-charter.md#proposed-architecture)

**Status** · Selected for the initial design under CEL-15. Implementation follows in B04.

## Context

One developer owns the client, database, API, tests and AWS deployment. Logging a new film may require adding a catalogue record, a viewing and a rating together. The first release has no demonstrated need to scale those writes independently.

## Decision

Build one Spring Boot application. Organize its packages by business capability. Within each feature, keep HTTP mapping, application services, business rules and persistence distinct. Start with accounts, catalogue and diary. Add remaining modules as their first stories arrive.

For example, a diary controller validates an input score. The diary service authorizes the actor and owns the transaction. A domain rule converts the score to integer tenths. The repository stores the rating. The catalogue service resolves the film through its own interface. None of this requires a remote call between features.

## Alternatives

| Option | Benefit | Cost for Celluloid |
| --- | --- | --- |
| One package per technical layer across the application | Minimal setup | Diary rules and dependencies become harder to locate as features grow. |
| Independently deployed services | Separate scaling and release schedules | A single viewing spans service calls, additional failure modes and deployment pipelines. |
| Feature modules in one process | One release, one database transaction, explicit ownership | All modules ship together and boundaries require active review. |

## Consequences

Review pull requests for cross-module repository access and cyclic dependencies. Test business rules without starting the full web stack and test the database path with PostgreSQL. One process means one failure domain. Time-bound provider calls so stalled catalogue requests do not exhaust resources needed for diary reads.

Reconsider a split only if measured load, independent release requirements or operational isolation justify the extra deployment. Local Kubernetes practice does not require multiple services.
