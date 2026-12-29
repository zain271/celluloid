# Celluloid

**A film diary for people who choose what to watch by how they want to feel.**

[Project charter](docs/project-charter.md) · [PDF edition](docs/project-charter.pdf) · [Requirements](docs/requirements.md) · [Product backlog](docs/product-backlog.md) · [Architecture](docs/architecture/README.md) · [API contract](docs/api/README.md) · [Development guide](CONTRIBUTING.md)

> “I have 100 minutes. I want something dreamlike and a little unsettling. What should I watch?”

Celluloid will turn a request like that into a shortlist using mood, pacing and runtime filters. After the credits, you can record how the film felt, revisit an earlier rating and see which kinds of films you keep coming back to.

**Sprint 5 · Private diary and weighted ratings.** [Account access](docs/accounts.md) now works locally with email verification, private accounts, session sign-in and an optional mood preference. [Film search](docs/film-search.md) is available to guests and members. Use a backend TMDB read token for live results. Members can [log a private viewing](docs/private-viewing.md), customize the prompts, switch between Journal and Posters and correct a score in either view. Use **Quick Score** or [**Breakdown**](docs/private-viewing.md#rate-by-aspect) when logging or editing a viewing.

[CI and tests](docs/continuous-integration.md) · [Run in Codespaces](docs/codespaces.md) · [Run locally](docs/local-development.md) · [First migration](backend/src/main/resources/db/migration/V1__create_films.sql) · [Interactive diary wireframes](docs/design/private-diary/README.md)

![Celluloid sign-in screen beside an illustrated lighthouse at sunset](docs/images/local-preview.webp)

## Planned experience

| Feature | How it works |
| --- | --- |
| **Discover** | Choose up to three moods and set limits such as runtime and language. Each result explains why it fits. If nothing matches, you decide which filter to relax. |
| **Film diary** | Save each viewing separately. A second screening can change your current rating while preserving your first impression. Notes are private by default. |
| **Two ways to rate** | Enter a score like **8.9/10** or rate up to six aspects with [fixed weights](docs/project-charter.md#rating-weights). An unrated viewing is valid too. |
| **Taste Radar** | Compare the films you watch with the ones you rate **8.0 or higher**. Start with genres, then switch to moods. |
| **Three Frames** | Tell a story through three images from one film or a still from each of three films. Pair them with a caption, favourites and collections on your profile. |

A private profile stays searchable by name and handle. Visitors see a lock indicator, and the API withholds the profile details even when someone opens a direct link.

## First end-to-end milestone

Explore the [interactive diary wireframes](docs/design/private-diary/README.md) and test the private viewing flow with sample data.

The [automated browser journey](tests/e2e/score.spec.ts) follows one viewing on desktop and mobile.

1. Sign in, search for a film by title and select the correct release.
2. Log a viewing with a score of **8.9** and reload the diary.
3. Change the score to **9.1** and reload again. The same entry should show the new score.
4. Open the same entry as another member and a guest. Neither can read, change or delete it.
5. Return to the original account. Confirm that the score is still **9.1**.

The [OpenAPI contract](docs/api/openapi.yaml) defines the requests behind these steps. The [acceptance plan](docs/api/acceptance-tests.md) maps them to Playwright, Spring Boot and PostgreSQL checks. The same journey will serve as a smoke test for the first AWS deployment.

## Proposed architecture

A film, a viewing and a save request have separate identities. This lets a member log two screenings on the same day while a retried request still produces one entry.

[System and container diagrams](docs/architecture/README.md) · [PostgreSQL data model](docs/architecture/data-model.md) · [Architecture decisions](docs/architecture/README.md#decision-records)

Celluloid will use a **modular monolith**. One Spring Boot application will contain separate modules for accounts, catalogue, discovery, diary, collections and profiles. Each module will separate HTTP handling, business rules and persistence.

```mermaid
flowchart TD
    web["React and TypeScript"] -->|HTTPS| alb["Load balancer"]
    alb -->|REST| api["Spring Boot on ECS Fargate"]
    api -->|SQL| db[("PostgreSQL on Amazon RDS")]
    api -->|"Film metadata"| tmdb["TMDB API"]
```

Title search will use The Movie Database (TMDB). Mood discovery will rank a smaller catalogue with manually reviewed tags. This lets a new member find a film before anyone else has rated it. Personal ratings, TMDB scores and the Celluloid community average will remain separate.

### Planned stack

| Area | Tools and responsibilities |
| --- | --- |
| Web | React, TypeScript, Vite, Tailwind CSS, shadcn/ui and TanStack Query |
| API | Java 21, Spring Boot, Spring Security, Maven and OpenAPI |
| Data | PostgreSQL, Spring Data JPA and Flyway migrations |
| Testing | Playwright for user journeys, Vitest and React Testing Library for components, JUnit and Testcontainers for service and database behaviour |
| Delivery | Docker Compose for local development, GitHub Actions for CI/CD, Amazon ECR for container images and Terraform for AWS infrastructure |
| Operations | ECS on Fargate, RDS for PostgreSQL and CloudWatch. Kubernetes manifests will be tested locally with Minikube. |

## Roadmap

| Phase | Outcome |
| --- | --- |
| **Foundation** | Establish the workflow, document scope, define acceptance criteria and prioritize the backlog. |
| **First deployment · current** | Build the diary journey, automate checks and verify it on AWS after reviewing costs. |
| **Discovery and profiles** | Add detailed ratings, curated filters, watchlists, collections, profile controls and Taste Radar. |
| **Version 1.0** | Verify accessibility, privacy, backup restoration and rollback. Publish release notes and an operations guide. |

The [project charter](docs/project-charter.md#release-criteria-and-approval) defines the release checks. The [development guide](CONTRIBUTING.md) covers repository layout, Jira keys, branch naming and pull request reviews.
