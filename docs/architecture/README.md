# Celluloid architecture

[Project](../../README.md) · [Data model](data-model.md) · [Decisions](#decision-records) · [Wireframes](../design/private-diary/README.md) · [Requirements](../requirements.md)

**CEL-15 · Sprint 1 · Design for the first diary journey**

Mira picks the 2024 release of *Last Light*, logs **8.9** and later corrects it to **9.1**. The edit must preserve the original viewing. A rewatch deserves its own record. Someone who knows Mira’s entry ID still cannot read it.

This design covers the [B02 acceptance criteria](../product-backlog.md#b02). The executable application, migrations and AWS environment are future work.

## C4 level 1 · System context

Celluloid owns personal viewing history. The film provider supplies catalogue facts. A member can read their saved diary during a provider outage.

```mermaid
flowchart TD
    guest["Guest · browses films and public profiles"]
    member["Member · keeps a personal diary"]
    curator["Curator · reviews discovery labels"]
    app["Celluloid · film discovery and diary"]
    films["TMDB · external film catalogue"]
    mail["Email provider · external service"]
    guest -->|Browses| app
    member -->|Logs and revisits films| app
    curator -->|Maintains catalogue tags| app
    app -->|Searches titles and fetches metadata| films
    app -->|Requests verification and reset mail| mail
    classDef focus fill:#10253f,stroke:#d7ae68,color:#fff3d8
    class app focus
```

The curator role is included for release context. It carries the same diary access as any other member. Curated mood search, public profiles and breakdown ratings follow the first private diary milestone.

## C4 level 2 · Containers

A C4 container describes an application or data store. The browser runs the React client. A single Java process hosts the API modules. The diagram expands the system above and shows where trust changes.

```mermaid
flowchart TD
    user["Viewer"]
    subgraph device["User device · untrusted"]
        spa["React and TypeScript · browser"]
    end
    subgraph system["Celluloid · server side"]
        api["Spring Boot · REST API and business rules"]
        subgraph data["Private data network"]
            db[("PostgreSQL · accounts, films and viewings")]
        end
    end
    subgraph providers["External providers"]
        tmdb["TMDB · film metadata"]
        email["Email delivery"]
    end
    user -->|Interacts with| spa
    spa -->|"HTTPS · JSON and session cookie"| api
    api -->|"SQL over TLS"| db
    api -->|"HTTPS · catalogue requests"| tmdb
    api -->|"HTTPS · account mail"| email
    classDef focus fill:#10253f,stroke:#d7ae68,color:#fff3d8
    class api focus
```

| Boundary | Policy | Failure behaviour |
| --- | --- | --- |
| Browser → API | Spring Security authenticates the session. Use a secure, HTTP-only cookie and CSRF protection for writes. The service derives the account ID from the session. Reject owner fields in a create or edit body. | Missing session on a protected action returns 401. Invalid input returns 400. No private data appears in an error. |
| API → PostgreSQL | Only the API runtime and authorized migration tooling reach the database. Use separate runtime and migration privileges. Scope diary queries to the caller before returning results. | Roll back a failed write. Preserve the client draft for a safe retry. |
| API → TMDB | Send title queries or provider IDs with server-held credentials. Never send diary notes, scores, account IDs or session cookies. Validate external data before use. | Bound a lookup to five seconds. Distinguish provider failure from an empty result. Serve saved titles and years locally. |
| API → mail service | Send only the recipient and account message needed for verification or reset. Keep tokens out of logs. | Show the same recovery response for known and unknown emails. A delivery failure never verifies an account. |

**Deployment target.** For the first AWS pilot, serve the built React assets and API from the same origin behind an HTTPS application load balancer. Run the Spring Boot image on ECS Fargate with private RDS PostgreSQL. Keep database connections and deployment credentials out of the browser. A cost review precedes paid provisioning. Docker Compose supports local development. Minikube is a separate local deployment exercise.

## Inside Spring Boot

Organize by feature, then by responsibility inside the feature. This keeps a change to viewing rules close to its tests. The deployment unit stays small enough for one developer to operate.

| Module | Owns | Interface other modules may use |
| --- | --- | --- |
| Accounts | Verified identity, sessions, account lifecycle and profile privacy setting | Authenticated actor and account visibility |
| Catalogue | TMDB adapter, local film identity and minimum metadata for offline diary reads | Resolve a selected provider ID and read stored film summaries |
| Diary | Viewing history, ratings, privacy checks and the transaction for a save | Owner-scoped history and visibility-filtered projections |
| Discovery and collections, later | Reviewed tags, shortlist filtering, watchlists and ordered lists | Queries that respect the viewer and publication settings |
| Profiles and insights, later | Profile layout, Taste Radar and statistics | Visitor-safe profile views computed from authorized records |

A module exposes a service or query interface. Direct access to another module’s repository is out of bounds. A shared database allows foreign keys and local transactions across modules. For example, the diary service can call the catalogue service to register an already resolved film inside the same transaction.

```mermaid
flowchart TD
    security["Spring Security · authenticated actor"]
    http["Diary controller · validate request and map response"]
    usecase["Diary service · authorization and transaction"]
    rules["Domain rules · rating and viewing order"]
    catalogue["Catalogue service · resolve film identity"]
    repo["Diary repository · owner-scoped SQL"]
    store[("PostgreSQL")]
    security --> http
    http --> usecase
    usecase --> rules
    usecase --> catalogue
    usecase --> repo
    catalogue --> store
    repo --> store
```

Keep remote HTTP calls outside database transactions. Resolve missing catalogue details first, then atomically insert or reuse the film, create the viewing and persist its optional rating. If an existing request is retried, check its receipt before attempting another provider lookup. The uniqueness constraint also covers simultaneous requests.

## Three paths through the design

### Choosing the right release

The [interactive study](../design/private-diary/README.md) has two fictional films called *Last Light*. Search shows the year and a stable provider ID behind each card. Selecting the 2024 film sends its ID. The service resolves that ID, even if both films later have identical display names. See the [worked records](data-model.md#worked-records).

### A correction, a retry and a rewatch

| Action | Database effect | What Mira sees |
| --- | --- | --- |
| Save 8.9 with request A | Create viewing 101 and one rating | One diary row |
| Retry A after losing the response | Reuse viewing 101 | One row, no duplicate |
| Correct 8.9 to 9.1 | Update the rating of 101 | Same viewing date and ID |
| Retry the original A | Resolve 101 without replaying the old score | Still 9.1 |
| Deliberately log an unrated rewatch with request B | Create viewing 102 without a rating | Two diary rows, one watched film, current rating 9.1 |

### Opening someone else’s private entry

```mermaid
sequenceDiagram
    actor B as Member B
    participant API as Diary API
    participant Service as Diary service
    participant DB as PostgreSQL
    B->>API: Request viewing 101 with B's session
    API->>Service: Read 101 as authenticated B
    Service->>DB: Match viewing 101 and owner B
    DB-->>Service: No matching row
    Service-->>API: Entry unavailable
    API-->>B: 404 without private fields
```

The owner-only diary path always filters by both identifiers. The response for a missing entry is identical. Update and delete follow the same rule. A guest without a session receives 401 on this path. A future public profile uses a separate, restricted view, described in [ADR 0002](decisions/0002-diary-access.md).

## Decision records

| Record | Question |
| --- | --- |
| [0001 · Modular monolith](decisions/0001-modular-monolith.md) | Why keep one Spring Boot service, and how do we keep its modules separate? |
| [0002 · Diary access](decisions/0002-diary-access.md) | Why enforce ownership in the API and apply visibility before aggregation? |
| [0003 · Film and viewing identity](decisions/0003-film-identity.md) | How can retries, edits and genuine rewatches behave differently? |

## Handoff to CEL-16

Use the [first milestone](../requirements.md#first-milestone) as the contract walkthrough. The next ticket defines concrete paths, payloads and tests. Carry forward these distinctions.

- Search returns a provider film ID. Create returns a local viewing ID. Edit targets the viewing ID.
- Decide the exact transport for the per-save key, the replay response and the conflict payload. Preserve the same key when resending an unchanged draft after a timeout.
- Specify credentials, CSRF, validation, missing-session and inaccessible-entry responses. Never accept an owner ID as proof of identity.
- Use two independent sessions in V-01. Test actual persisted state after a failed write, a replay and a rejected cross-account edit. Revisit score history in V-04.
