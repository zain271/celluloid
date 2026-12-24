# Celluloid · Project charter

[Repository overview](../README.md) · [PDF edition](project-charter.pdf) · [Development conventions](../CONTRIBUTING.md)

| Document | Value |
| --- | --- |
| Charter revision | 1.1 · 23 December 2026 |
| First issued | 19 December 2026 |
| Product release in scope | 1.0 |
| Owner | Zain Mohd |
| Delivery | Solo development · 12 to 16 weeks estimated |
| Decision | Approved · 23 December 2026 |

A film diary and discovery platform for people who choose films by mood and want to remember how each viewing felt.

## Mandate

Deliver a responsive web application that lets a member find a film, record a viewing and share a curated profile while keeping personal reflections private.

## Contents

1. [Purpose and ownership](#purpose-and-ownership)
2. [Planned scope for release 1.0](#planned-scope-for-release-10)
3. [How ratings and privacy work](#how-ratings-and-privacy-work)
4. [Proposed architecture](#proposed-architecture)
5. [Milestones and working practices](#milestones-and-working-practices)
6. [Constraints and safeguards](#constraints-and-safeguards)
7. [Release criteria and approval](#release-criteria-and-approval)

## Purpose and ownership

A viewer might want a melancholy film with a steady pace that runs under two hours. What can they search for if no title comes to mind?

### The problem

A title search gives that viewer little direction. After the screening, a single score can hide why a film mattered or how a rewatch changed their mind. Celluloid helps viewers choose by mood, record each viewing and decide which parts of their diary to share.

### Who benefits

| Audience | Need |
| --- | --- |
| Curious viewers | Find a film by atmosphere, pace and available time. See why a title fits, including less familiar choices. |
| Film diarists | Log a film in seconds or evaluate seven aspects. Keep the date, score and notes for each viewing. |
| Collectors and guests | Arrange favourites and collections on a personal page. Visitors can explore published selections without an account. |

### Objectives for the first release

| Objective | Outcome |
| --- | --- |
| Discovery | Return an explainable shortlist that respects the viewer’s limits. Make the size and boundaries of the curated catalogue clear. |
| Personal history | Give every viewing its own record. Let a member revisit an earlier opinion and compare viewing habits with favourite genres. |
| Selective sharing | Make the public view predictable. A visitor can see only what the owner has chosen to share. |
| Operability | Ship a tested AWS release with a repeatable build, documented recovery steps and evidence of ongoing maintenance. |

> **Accountability**
>
> Zain Mohd serves as product owner, developer and maintainer. He decides priorities, approves scope and spending, reviews his own changes and makes the release decision.

## Planned scope for release 1.0

Four primary destinations keep the interface simple. Home, Discover, Library and Profile share a global film search and a Log Film action.

| Area | Planned behaviour |
| --- | --- |
| Entry and accounts | Guests can browse films and public profiles. Members register with email, verify access, sign in, recover a password and manage or delete their account. Onboarding preferences are optional. |
| Home | Show a featured pick, mood shortcuts, watchlist suggestions, hidden gems and recent logs. Use curated picks for new members. |
| Discover | Combine up to three moods with pacing, runtime, genre, period, language and country. Support unseen, lesser-known and watchlist-only choices. Explain matches and offer a random pick within the filters. |
| Film details | Show the synopsis, year, runtime, credits, genres and available imagery. Include related titles, viewing history, separate scores and actions to log, favourite, save or collect the film. |
| Diary and library | Create, edit or delete a dated viewing. Optional fields include a rating, notes, mood, format and cut. Browse the diary, unique watched films, a watchlist and manually ordered collections. |
| Profile and search | Find members by name or handle. Curate a backdrop, favourites, featured collections, Three Frames, Taste Radar and statistics. Show viewing time, counts, favourite genres and directors. Reorder or hide sections and preview the visitor view. |
| Visual design | Offer Midnight and two alternate themes. Use deep navy, soft gold, restrained film grain and separate app and profile styles. Support mobile layouts, keyboard operation, reduced motion and a grain toggle. |
| Catalogue upkeep | Give the owner a restricted way to review mood and pacing labels, correct film matches and extend the discovery set. |

### Scope boundaries

Later candidates include Letterboxd import, custom rating weights, Google sign-in, smart collections, regional streaming filters, annual reports and comparisons between friends.

Excluded from this plan are personal artwork or sketch uploads, social feeds, direct messages, video streaming, television tracking, subscriptions and native mobile apps.

## How ratings and privacy work

Quick mode accepts a score from 0.0 to 10.0 in tenths. Breakdown mode applies fixed weights. A member may also save a viewing without a score.

### Rating weights

| Aspect | Fixed weight |
| --- | ---: |
| Personal impact | 25% |
| Story and writing | 20% |
| Direction and pacing | 15% |
| Cinematography and design | 15% |
| Performances | 10% |
| Sound and music | 10% |
| Characters | 5% |

The info button shows these fixed weights. Multiply each score by its weight, then divide the sum by the total weight of the scored aspects. Score at least one aspect.

Round once to one decimal. Reserve the gold glow for an unrounded 10.0.

### Score colours

| Score | Colour | Hex |
| --- | --- | --- |
| 1.0 | Maroon | `#811D3E` |
| 3.0 | Red | `#AD3742` |
| 5.0 | Orange | `#FA9444` |
| 7.0 | Yellow | `#E7D858` |
| 8.5 | Light green | `#99DC76` |
| 9.6 | Bright green | `#3DE988` |
| 10.0 | Gold | `#FFDA75` |

Use a continuous colour scale and show the number. An unrated viewing is distinct from a zero.

### Scores and profile visibility

| Feature | Rule |
| --- | --- |
| Score sources | Show personal, TMDB and Celluloid scores separately. Show the TMDB vote count when available. A rewatch preserves earlier entries. Each member’s latest scored viewing sets their current score. |
| Taste Radar | Default to genres with an optional moods view. Compare the share of distinct films watched against the share among films rated 8.0 or higher. Show sample sizes and flag sparse data. A film can count on multiple axes. |
| Three Frames | Choose three available images from one film or one image from each of three films. Add a short caption. Offer available posters when backdrops are missing. |
| Privacy | Public and private profiles appear in member search. Private profiles show only a name, handle and lock indicator. Block details through direct links and the API. Keep notes private by default. Exclude private entries from public statistics. |

> **Proposed community rule**
>
> Publish the Celluloid average after five eligible members rate a film. Count one current score per person. Confirm eligibility and the threshold during requirements review.

## Proposed architecture

Spring Boot runs as a single service. Each feature module separates REST controllers, business logic and database access.

```mermaid
flowchart TD
    client["React and TypeScript"] -->|HTTPS| api["Spring Boot REST controllers"]
    api --> services["Feature services and access checks"]
    services --> data["Spring Data JPA"]
    data -->|SQL| db[("PostgreSQL on Amazon RDS")]
    services --> adapter["Film catalogue adapter"]
    adapter -->|HTTPS| tmdb["TMDB API"]
```

The API checks visibility before returning data and keeps provider credentials on the server.

| Layer | Technical direction |
| --- | --- |
| Interface | React, TypeScript and Vite with Tailwind CSS, shadcn/ui, React Router and TanStack Query. Reusable components keep ratings, forms and navigation consistent. |
| Backend | Java 21, Spring Boot, Maven, Spring Security and Bean Validation. Describe REST endpoints with OpenAPI and Swagger UI. Organize code by accounts, catalogue, discovery, diary, collections and profiles. |
| Data and search | Spring Data JPA and Hibernate access PostgreSQL. Flyway tracks schema changes. Search the wider TMDB catalogue by title. Rank locally tagged films by mood and pace. Link viewing history, ratings and preferences to member accounts. |
| Delivery | Run locally with Docker Compose. Run CI on pull requests with GitHub Actions. After merge to main, CD publishes a tested image to ECR, deploys to ECS on Fargate and checks service health. Serve the web client and API behind an HTTPS load balancer. Keep RDS private. |
| Operations | Define infrastructure with Terraform. Use VPC network controls, IAM roles, managed secrets, CloudWatch and Spring Boot Actuator. Use GitHub OIDC for short-lived AWS access. Test Kubernetes manifests locally with Minikube. |

> **First working increment**
>
> Search for a film, save a quick rating, reload the diary and edit the score. Verify persistence against PostgreSQL and demonstrate the same flow in an early AWS deployment after cost review.

## Milestones and working practices

Plan for one developer working 12 to 18 hours a week. The estimate of 12 to 16 weeks includes learning time. Review it after the first working increment.

| Milestone | Weeks | Exit evidence |
| --- | --- | --- |
| Initiation | 1 | Verify the GitHub and Jira connection, publish the charter and README, and prioritize the first backlog. |
| Requirements and design | 1 to 2 | Draft the requirements specification, wireframes, C4 diagrams, entity relationships, API contracts and test plan. Validate the tagging approach. |
| Foundations | 1 to 2 | Configure the application, authentication, local database, containers and automated checks. Review AWS costs and prove a small deployment. |
| Diary and ratings | 2 | Demonstrate the first working increment on AWS. Add breakdowns, rewatches, edit and delete tests. |
| Discovery | 2 | Review tags, implement filters and test match explanations and empty results against a sample set. |
| Library and profiles | 2 to 3 | Verify watchlists, collections, Three Frames, themes, profile search and private access rules. |
| Insights | 1 | Validate both radar modes, viewing totals, rating distributions and monthly activity on known data. |
| Release preparation | 2 to 3 | Verify AWS delivery, local Kubernetes, accessibility and recovery. Publish the runbook, release notes and v1.0.0 tag. |

### Agile delivery in one-week sprints

Select Jira items with acceptance criteria. Include the issue key in the branch name, Conventional Commit messages and pull request title. Review the diff and squash merge to main after checks pass. Review progress and adjust the backlog weekly.

> **Definition of done**
>
> Meet the acceptance criteria. Run relevant checks, preview documentation and test affected app flows. Update guides, migrations and operating steps as needed. Record evidence in the pull request, verify the merge on main and close the Jira item.

## Constraints and safeguards

The owner provides development time and manages the repository, cloud account, provider credentials and ongoing support. The first release assumes noncommercial use.

### Budget and dependencies

The monthly spending limit remains open. Before provisioning paid resources, estimate compute, database, storage, networking, email and domain costs. Record the owner’s limit, set alerts and document how to shut down unused resources. Revisit the hosting design if the estimate exceeds that limit.

The project needs GitHub, Jira, AWS, TMDB developer access and an email delivery option. Include the approved TMDB logo and attribution in Credits. Review usage terms before launch and again if the product becomes commercial.

### Risk register

| Risk | Impact | Trigger and response |
| --- | --- | --- |
| Scope growth | High | If a milestone slips, defer cosmetic options first. Re-estimate the remaining work before cutting a core journey. |
| Sparse mood data | High | If combinations produce poor matches, improve coverage using a reviewed tag guide. Show the limits of the catalogue and let users relax filters explicitly. |
| Private data exposure | High | If a guest can retrieve a private record or infer it from a chart, block release, correct authorization and add a regression test. |
| Provider outage | Medium | If TMDB is unavailable, keep saved logs readable, explain search failures and retry safely. Provide fallbacks for missing artwork. |
| Cost overrun | High | If spend approaches the owner’s limit, inspect the cost drivers, remove idle resources and reduce capacity or pause the demo. |
| Data loss | High | If a migration or restore fails, halt deployment. Rehearse recovery using a backup and validate diary history before resuming. |
| Small user base | Medium | If few ratings exist, keep the community score hidden. Use personal history, TMDB scores and curated picks independently. |

The owner reviews risks weekly. Impact estimates are provisional. Track active mitigations and any change to scope, cost or delivery date in Jira.

## Release criteria and approval

The owner will assess the first release against the checks below. Personal logging and discovery must work even when there are no other members.

| Area | Release check |
| --- | --- |
| Core journeys | Playwright passes the critical flows for account access, discovery to watchlist, quick logging, detailed ratings, rewatches and visitor privacy. Exercise desktop and mobile layouts. |
| Discovery quality | Aim for 200 to 300 reviewed films with mood and pacing labels. Verify that all results in a fixed test set respect hard filters, explain their match and handle empty sets without widening limits. |
| Correctness | JUnit and Mockito cover rating rules. MockMvc and Testcontainers verify API permissions, migrations and PostgreSQL persistence. Vitest and React Testing Library cover interactive components. |
| Accessibility | Target WCAG 2.2 AA. Combine axe-core checks with manual keyboard, focus, zoom and contrast reviews. Verify that score labels and a text alternative to the radar convey the same information. |
| Release readiness | Require passing CI, dependency and image scans, no unresolved critical defects and a successful AWS smoke test. Verify health alerts, database restoration and rollback in a safe environment. |

### Handover and maintenance

Keep the README, diagrams, decision records, API reference, test evidence, deployment guide, runbook and changelog in GitHub. After launch, review errors, costs and dependency updates weekly. Record incidents in Jira and publish tested fixes as versioned releases.

### Approval and change control

Revision 1.1 confirms the Celluloid name and aligns the delivery workflow with the repository. Zain Mohd approved this revision on 23 December 2026. Track scope changes in Jira with their impact on time, cost and testing. Update both charter formats in the same pull request.

| Owner | Decision | Approval date |
| --- | --- | --- |
| Zain Mohd | Approved | 23 December 2026 |

### Technical references

- [TMDB discovery filters](https://developer.themoviedb.org/reference/discover-movie)
- [TMDB usage and credits](https://developer.themoviedb.org/docs/faq)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [GitHub Actions on AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
