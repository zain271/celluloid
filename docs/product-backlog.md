# Celluloid · Product backlog

[Overview](../README.md) · [Requirements](requirements.md) · [Charter](project-charter.md) · [Development guide](../CONTRIBUTING.md)

**Release 1.0** · Initial plan from CEL-8

The first delivery should answer one question. Can a member find the right film, save a private 8.9, change it to 9.1 and prove that another member cannot read it? Build and test that journey before expanding the catalogue or adding profile features.

[First sprint](#sprint-1) · [Delivery order](#delivery-order) · [Acceptance criteria](#acceptance-criteria) · [Release checks](#release-checks)

## How to use this backlog

The B numbers identify work in this plan. Use the actual Jira key in branches, commits and pull requests. Jira tracks live status and sprint assignments. This document records priorities, dependencies and acceptance criteria. Update it when the plan changes.

| Priority | Decision |
| --- | --- |
| P0 | Prove the private diary locally and on AWS. Defer paid provisioning until the budget is approved. |
| P1 | Complete the core product and mandatory release checks. Address privacy and data integrity defects immediately. |
| P2 | Finish personalization, insights and catalogue breadth after the core works. If capacity slips, review these items first against the charter. |

All three priorities are planned for 1.0. The order below accounts for dependencies. Quality checks begin with the features they protect. Their final release review happens after the relevant features are ready.

## Sprint 1

**Goal** · Walk through one private viewing from screen to database and agree on how to test it before writing the production code.

| Order | Task | Time budget | Evidence |
| --- | --- | ---: | --- |
| 1 | [Wireframe the private diary journey](#b01) | 3 h | Annotated mobile and desktop flow |
| 2 | [Model film identity, viewings and ownership](#b02) | 4 h | Context, container and entity diagrams with a short design decision |
| 3 | [Specify the diary API and acceptance tests](#b03) | 4 h | Validated OpenAPI draft and mapped V-01 cases |

Plan **11 hours** in one week, leaving 1–7 hours of the charter’s 12–18 hour capacity for learning, review and unexpected work. These are estimates. If the walkthrough exposes an ownership gap, resolve it before starting the implementation. Keep B04 in the backlog until the sprint review.

**Sprint demo** · Follow the [five-step diary scenario](requirements.md#first-milestone) using the wireframes and API examples. Identify which record changes on edit, where access is denied and how a retry avoids a duplicate. The first running implementation follows in B04–B09.

## Delivery order

| Epic | Outcome |
| --- | --- |
| E1 · Design and development foundations | A developer can follow the first viewing from a wireframe to an API contract, then run a tested application locally. |
| E2 · Private film diary | A member can find a film, log it, rate it and return to it securely. Rewatching preserves earlier opinions. |
| E3 · Discovery and library | A viewer can find a film by mood and time, understand its match and save it to an ordered collection. |
| E4 · Profiles and taste | A member can share selected films and compare viewing patterns without exposing private entries. |
| E5 · AWS delivery and release | A tested version runs on AWS within an agreed budget. Deployment, recovery and routine maintenance are documented and rehearsed. |

Read down the table for the suggested pickup order. An item may start once its dependencies are complete. B10 can move forward as soon as B02 is ready. If spending approval is pending, continue local work such as B12–B15. Start the catalogue sample early so tag review can proceed in small batches.

| Ref | Work | Epic | Priority | Depends on |
| --- | --- | --- | --- | --- |
| [B01](#b01) | Wireframe the private diary journey | E1 | P0 | None |
| [B02](#b02) | Model film identity, viewings and ownership | E1 | P0 | B01 |
| [B03](#b03) | Specify the diary API and acceptance tests | E1 | P0 | B02 |
| [B04](#b04) | Run React, Spring Boot and PostgreSQL locally | E1 | P0 | B03 |
| [B05](#b05) | Run pull request checks in GitHub Actions | E1 | P0 | B04 |
| [B06](#b06) | Register, verify and sign in securely | E2 | P0 | B05 |
| [B07](#b07) | Search for a film and select the correct release | E2 | P0 | B05 |
| [B08](#b08) | Save a private viewing with a Quick score | E2 | P0 | B06, B07 |
| [B09](#b09) | Edit a score and prove diary isolation | E2 | P0 | B08 |
| [B10](#b10) | Estimate AWS costs and define shutdown steps | E5 | P0 | B02 |
| [B11](#b11) | Deploy the private diary to AWS and smoke-test it | E5 | P0 | B09, B10 |
| [B12](#b12) | Recover access and manage account settings | E2 | P1 | B06 |
| [B13](#b13) | Keep rewatch history and manage diary entries | E2 | P1 | B09 |
| [B14](#b14) | Rate a viewing by six weighted aspects | E2 | P1 | B13 |
| [B15](#b15) | Curate a small discovery catalogue | E3 | P1 | B07 |
| [B16](#b16) | Find films by mood, pace and available time | E3 | P1 | B15 |
| [B17](#b17) | Save films and filter discovery by viewing history | E3 | P1 | B13, B16 |
| [B18](#b18) | Browse Home and return to a previous search | E3 | P1 | B17 |
| [B19](#b19) | Create and order film collections | E3 | P1 | B17 |
| [B20](#b20) | Control profile search and publication | E4 | P1 | B12, B19 |
| [B21](#b21) | Personalize a profile with Three Frames and themes | E4 | P2 | B20 |
| [B22](#b22) | Separate personal, TMDB and community scores | E4 | P1 | B14, B20 |
| [B23](#b23) | Compare viewing habits in Taste Radar and statistics | E4 | P2 | B14, B20 |
| [B24](#b24) | Review discovery coverage and catalogue credits | E3 | P2 | B16, B17 |
| [B25](#b25) | Verify accessibility, performance and API contracts | E5 | P1 | B18, B21, B22, B23, B24 |
| [B26](#b26) | Rehearse recovery and release version 1.0 | E5 | P1 | B11, B25 |

## Acceptance criteria

Use these checks with the detailed [functional rules](requirements.md#functional-requirements), [quality budgets](requirements.md#quality-requirements) and [verification plan](requirements.md#verification-plan). Before scheduling later work, estimate it against actual capacity and split anything that cannot fit in a week. For example, B24 can be divided into batches of reviewed films.

### B01

**Wireframe the private diary journey** · Task

Resolve the main interaction before building components.

- Sketch mobile and desktop states for sign-in, title search, release selection, Quick rating, diary and edit. Include empty results, save failure and a private default.
- Walk through 8.9 to 9.1 on the same entry. Annotate keyboard focus, validation and what a second member sees. Save the linked wireframes in the repo.

Scope · FR-02, FR-05, FR-07, FR-08, FR-15, FR-16, FR-18, FR-26, NFR-01, NFR-02  /  Verification · V-01, V-06

### B02

**Model film identity, viewings and ownership** · Task

Make repeat viewings possible without duplicating films or exposing private history.

- Draw context and container diagrams plus a small ER diagram for accounts, films, viewings and ratings. Label the browser, API, PostgreSQL and TMDB trust boundaries.
- Trace two same-title films, a rewatch and a rejected cross-account read. Record why ownership checks live in the API and why the backend is a modular monolith.

Scope · FR-07, FR-15, FR-16, FR-17, FR-26, NFR-04, NFR-07  /  Verification · V-01, V-04

### B03

**Specify the diary API and acceptance tests** · Task

Give the client and server one agreement for the first feature.

- Write and validate an OpenAPI draft for session access, film lookup, diary listing, creation, reading and editing. Include sample success, invalid score, unauthenticated and private entry responses.
- Link endpoint examples to the first Playwright journey and API tests. Include a retried save, an invalid 10.1 and an attempt by member B to read or edit A’s entry.

Scope · FR-02, FR-07, FR-08, FR-15, FR-16, FR-18, FR-26, NFR-04, NFR-07, NFR-09  /  Verification · V-01, V-07

### B04

**Run React, Spring Boot and PostgreSQL locally** · Task

Start from a clean clone with repeatable setup.

- Use Docker Compose for PostgreSQL and document startup for the React TypeScript client and Spring Boot API. A health check confirms database connectivity.
- Run Flyway on an empty database and restart without losing fixture data. Publish example configuration with no credentials.

Scope · NFR-06, NFR-07, NFR-10  /  Verification · V-07

### B05

**Run pull request checks in GitHub Actions** · Task

Catch broken builds and database migrations before merge.

- Build both applications, run frontend checks, Java tests and a PostgreSQL Testcontainers migration test on a pull request.
- Run a Playwright smoke check and retain a failure trace without secrets. Demonstrate a failed check prevents the deployment job from proceeding.

Scope · NFR-06, NFR-07, NFR-10, NFR-13  /  Verification · V-07

### B06

**Register, verify and sign in securely** · Story

As a viewer, I want my diary tied to my own account.

- Verify an email with a test mailbox, reject a case-variant duplicate handle and allow onboarding to be skipped.
- Sign out and confirm session reuse fails. Test protected writes, request forgery protection and secure cookie settings in deployment configuration.

Scope · FR-01, FR-02, NFR-04, NFR-05, NFR-06  /  Verification · V-01, V-02

### B07

**Search for a film and select the correct release** · Story

As a viewer, I want to distinguish remakes before logging one.

- Search TMDB through the backend. Distinguish same-title results by year and ID. Open details with available metadata, related films and image fallbacks.
- Test empty queries, no matches and provider failure separately. Offer retry within the timeout budget and return guests to their selected film after sign-in.

Scope · FR-01, FR-07, FR-08, NFR-06, NFR-08, NFR-09  /  Verification · V-01, V-03

### B08

**Save a private viewing with a Quick score** · Story

As a member, I want to remember what I watched and what I thought.

- Save a date and optional score. Reload the diary and verify the same film and date. Distinguish zero from unrated and reject excess precision.
- Retry a request without duplicating it. Deny access to a guest and a second member. With the provider offline, the saved title remains readable.

Scope · FR-08, FR-15, FR-18, FR-26, NFR-04, NFR-07, NFR-08  /  Verification · V-01, V-04

### B09

**Edit a score and prove diary isolation** · Story

As a member, I want corrections to preserve my original entry.

- Change 8.9 to 9.1 and reload. Verify the same ID, film and viewing date, with one database record. Keep the draft on a failed save.
- Automate all five V-01 steps with separate Playwright contexts and backend checks for unauthorized reads, edits and deletes. Run them in CI.

Scope · FR-16, FR-18, FR-26, NFR-04, NFR-07, NFR-09  /  Verification · V-01

### B10

**Estimate AWS costs and define shutdown steps** · Task

Decide what can safely run before spending money.

- Compare compute, load balancer, database, storage, network and email costs against an explicit owner limit. Document a lower-cost option if needed.
- Record the approved ceiling, budget alert settings and a teardown plan that protects data. Leave paid resources unprovisioned until the limit is approved.

Scope · NFR-12  /  Verification · V-07

### B11

**Deploy the private diary to AWS and smoke-test it** · Task

Prove the first complete journey on the target infrastructure.

- After cost approval, configure budget alerts, Terraform, private RDS, managed secrets, HTTPS and GitHub OIDC. Publish a tested image to ECR and deploy to ECS Fargate.
- Run the first milestone using isolated test accounts, record the revision and health result, then confirm cleanup and check actual spend. Keep access restricted during the pilot.

Scope · NFR-04, NFR-05, NFR-06, NFR-10, NFR-12  /  Verification · V-01, V-07

### B12

**Recover access and manage account settings** · Story

As a member, I want to recover access or remove my data.

- Test indistinguishable reset responses, rate limits, one-time expiry and session revocation. Allow edits to account preferences.
- Test cancellation and confirmed account deletion with renewed authentication. Remove active records and verify private access is revoked. Recheck aggregates when B22 lands.

Scope · FR-03, FR-04, NFR-04, NFR-05, NFR-06  /  Verification · V-02

### B13

**Keep rewatch history and manage diary entries** · Story

As a diarist, I want to keep each screening separate.

- Add optional notes, mood, format and cut. Log two intentional same-day viewings and check date ordering, counts and one Watched row.
- Confirm cancellation and deletion, restoring the prior current rating when applicable. An unrated rewatch preserves the last score.

Scope · FR-15, FR-16, FR-17, FR-22, NFR-07  /  Verification · V-04, V-05

### B14

**Rate a viewing by six weighted aspects** · Story

As a member, I want to explain a score and see how each aspect affects it.

- Show fixed weights, allow partial input and compute the result on the server. Verify the 8.6, 5.0 and 9.99 examples from the specification.
- Preserve aspect scores on edit, explain what will be saved when switching modes and show gold only for exact perfection. Test a failed write rolls back all aspect changes.

Scope · FR-18, FR-19, FR-20, NFR-01, NFR-07  /  Verification · V-04

### B15

**Curate a small discovery catalogue** · Task

Test whether human-reviewed labels can produce useful matches.

- Define mood, pace and lesser-known labelling rules. Curate an initial sample of 20 films and review sparse combinations before larger batches.
- Provide a curator-only workflow to correct, publish and withdraw labels without changing diary history. Check rejection for an ordinary member.

Scope · FR-09, FR-11, FR-13, NFR-04  /  Verification · V-03

### B16

**Find films by mood, pace and available time** · Story

As a viewer, I want a shortlist that respects tonight’s constraints.

- Apply all active mood and metadata filters. Reject a fourth mood and reversed bounds. Show catalogue size and match reasons.
- Test the A–D fixtures, missing runtimes and empty results. Random picks never leave the eligible set. Clearing a filter requires explicit action.

Scope · FR-09, FR-10, FR-12, NFR-09  /  Verification · V-03

### B17

**Save films and filter discovery by viewing history** · Story

As a member, I want to narrow tonight’s choices to films I have saved or never seen.

- Keep favourites and watchlist independent, persistent and duplicate-free. Logging a viewing preserves both.
- Verify watchlist-only, unseen and lesser-known filters, including an unrated viewing and guest restrictions. Automate discovery through watchlist reload.

Scope · FR-08, FR-11, FR-23, NFR-04  /  Verification · V-03, V-05

### B18

**Browse Home and return to a previous search** · Story

As a viewer, I want a useful starting point even with no history.

- Show curated picks and mood shortcuts for new visitors. Give members recent logs and relevant watchlist suggestions.
- Verify primary navigation, global search and Log Film on mobile and desktop. Back navigation restores query and filters.

Scope · FR-01, FR-05, FR-06, NFR-01, NFR-02  /  Verification · V-02, V-06

### B19

**Create and order film collections** · Story

As a collector, I want to arrange film lists without changing my diary.

- Create, rename and order collections. Add, remove and order films, then verify persistence after reload.
- Keep new collections private. Explicit publication must respect profile visibility. Deleting a collection leaves diary records intact.

Scope · FR-08, FR-22, FR-24, FR-26, NFR-04  /  Verification · V-05

### B20

**Control profile search and publication** · Story

As a member, I want people to find my handle while I control what they can read.

- Search names and handles. Enforce the visibility matrix for profiles, individual entries, shared notes and collections across pages and API reads.
- Compare visitor preview with a guest session. After changing to private, retest direct links and cached responses. Warn before republishing previously shared data.

Scope · FR-01, FR-25, FR-26, FR-27, NFR-04  /  Verification · V-05

### B21

**Personalize a profile with Three Frames and themes** · Story

As a film fan, I want my profile to reflect my taste.

- Select a backdrop, favourites and featured collections. Reorder or hide sections. Check both Three Frames modes, caption, poster fallback and incomplete selection.
- Save app and profile themes independently. Verify Midnight, two alternatives, subtle static grain and reduced motion in a visitor session.

Scope · FR-27, FR-28, FR-31, NFR-01, NFR-02  /  Verification · V-05, V-06

### B22

**Separate personal, TMDB and community scores** · Story

As a viewer, I want to know whose rating I am seeing.

- Label sources and available TMDB vote counts. Hide the community number and count below five eligible members. Missing scores remain absent.
- Verify 8.0 then 7.8 with the rewatch fixture. Recompute on unpublish, profile change or account deletion. A private rewatch cannot change the public result.

Scope · FR-04, FR-17, FR-21, FR-26, NFR-04  /  Verification · V-04, V-05

### B23

**Compare viewing habits in Taste Radar and statistics** · Story

As a diarist, I want to compare what I watch with what I rate highly.

- Test genre and mood views with distinct films, rewatches, missing tags, limited samples and empty groups. Provide a text equivalent.
- Verify viewing time, monthly counts, unique films, genres, directors and score distribution. Recalculate every public total using only visible records.

Scope · FR-17, FR-26, FR-29, FR-30, NFR-01, NFR-04  /  Verification · V-05, V-06

### B24

**Review discovery coverage and catalogue credits** · Task

Confirm the release catalogue supports useful searches.

- Expand the reviewed catalogue in batches toward 200–300 films. Record coverage, test representative combinations and document any shortfall.
- Verify provider credits with the charter references, test missing images and rerun discovery checks against the expanded sample.

Scope · FR-09, FR-10, FR-12, FR-13, FR-14, NFR-08  /  Verification · V-03

### B25

**Verify accessibility, performance and API contracts** · Task

Make quality checks repeatable before release.

- Run V-01 through V-06, axe-core and manual keyboard, contrast, zoom, motion and viewport checks. Record defects, fix release blockers and rerun affected checks.
- Check OpenAPI responses and run the NFR-03 benchmark under its specified load. Report p95, errors, environment and follow-up actions.

Scope · NFR-01, NFR-02, NFR-03, NFR-04, NFR-08, NFR-09  /  Verification · V-01, V-02, V-03, V-04, V-05, V-06, V-07

### B26

**Rehearse recovery and release version 1.0** · Task

Make the deployed application recoverable and maintainable.

- Verify health alerts, restore a backup in isolation, validate privacy and deletion handling, and rehearse image rollback. Verify local Kubernetes manifests on Minikube.
- Run release scans and AWS smoke tests. Resolve release blockers. Publish the runbook, changelog, release tag and weekly maintenance checklist with test evidence.

Scope · NFR-06, NFR-10, NFR-11, NFR-12, NFR-13  /  Verification · V-07

## Release checks

| Decision | Required evidence |
| --- | --- |
| Start implementation | B01–B03 describe the same diary fields, visibility rules and error cases. |
| First deployment | B09 passes against PostgreSQL. B10 records owner approval for costs. B11 demonstrates a restricted AWS pilot. |
| Public release | All in-scope items meet their checks. B25 records the quality results. B26 includes restore, rollback, security and deployment evidence. |

For each completed item, attach relevant test or review evidence to its pull request and verify the squash merge on the main branch. At sprint review, record what changed, adjust the remaining order and compare actual effort with the [charter estimate](project-charter.md#milestones-and-working-practices). Keep later ideas in the [scope boundaries](project-charter.md#scope-boundaries) until a scope decision brings them into the plan.
