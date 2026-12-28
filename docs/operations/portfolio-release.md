# Celluloid · January 9 portfolio release

**Sprint 5 goal.** A reviewer can open an HTTPS link without credentials, find a film, log a score, refresh and correct it in an isolated diary. The application uses React, Spring Boot and PostgreSQL. The demo remains available when the developer's Codespace is stopped.

**Decision, December 28, 2026.** Prioritize a working full-stack link on the AWS Free plan while eligible, followed by a free-host migration. Keep the [AWS pilot](../product-backlog.md#b11) separate and restricted. The target is a portfolio preview. A preview leaves account recovery, full release checks and AWS evidence open. Do not claim a production launch or AWS deployment on the basis of this plan.

[Cost comparison](aws-costs.md) · [Operations](hosting-runbook.md) · [First user journey](../requirements.md#first-milestone)

## Delivery order

| Toronto dates | Deliverable | Exit check |
| --- | --- | --- |
| Dec 28 | B10 and hosting eligibility | Record CAD 0. Check Free plan eligibility, balance and dates. Check available Render hours, transfer, builds, payment status, other services and Neon availability. Keep the AWS pilot separate. |
| Dec 29–30 | Package one service and test hosting early | One immutable build serves UI and API. Deep links reload. Test a synthetic-only, access-restricted staging service with no live registration or public write access. Measure startup, idle wake and memory. |
| Dec 30–Jan 1 | Weighted ratings | Ship B14 with the scoring checks below. |
| Jan 2–3 | Database and isolated demo sessions | Flyway works against an empty target and an upgrade. A visitor can log, reload and edit. Another browser cannot read or change that entry. No shared user or exposed inbox. |
| Jan 4 | Release candidate online | Use the live catalogue with attribution and the restricted demo flow. Check a clean browser on another network. Verify database writes, TLS and error handling. Address hosting blockers immediately. |
| Jan 5–6 | Regression and resilience | Run automated tests, scans, mobile checks, rollback, recovery and expiry checks. Time a cold visit after 20 minutes idle. Resolve critical failures. |
| Jan 7–8 | Portfolio handoff and buffer | Record live URL, commit, screenshots and a short walkthrough. Update README, portfolio and résumé. Review the link on a phone outside the development session. Freeze feature scope. |
| Jan 9 | Application checkpoint | Verify the exact link printed on the résumé in a signed-out browser. Start targeted applications if it passes. Keep a walkthrough available for cold starts or outages. |

Use actual Jira keys. Create separate follow-up stories for the single-service build, hosted database and demo access, deployment and verification, and portfolio evidence. Keep B11 associated with the AWS requirements. Delay collection sorting, social features and nonessential polish until the link is dependable.

## Weighted ratings are in scope

Move [B14](../product-backlog.md#b14) into this sprint. Record a dependency adjustment in Jira because B13 includes collection work beyond this release. Existing separate viewings and editing cover the scoring prerequisites. Test that changing a rewatch does not change another viewing. Keep full B13 open.

- Keep Quick as the default. Offer Breakdown in the log and editor. Reuse the numeric controls and show the seven [fixed weights](../project-charter.md#rating-weights) behind an information button. No custom weighting or extra charts.
- Store the mode and aspect tenths per viewing in a forward migration. Existing scores remain Quick. Compute on the server and preview in React. Skip blank fields, include explicit zero, reject an empty breakdown and normalize by the entered weights. Warn before dropping entered aspects. Save changes atomically with owner isolation. Detect stale edits even when two breakdowns have equal totals.
- Follow the [calculation examples](../requirements.md#rating-calculation). Impact 9 and story 8 gives 8.6. Story zero gives 5.0 with impact 9. A raw 9.995 displays 10.0 without gold. Only exact perfection gets gold. Verify cancellation, failed saves, clearing, reload, switching modes and mobile controls.

## Proposed deployment

One credit-covered Lightsail container or eligible EC2 instance (later a Render Free service) serves the built frontend and Spring API through one HTTPS origin. The service calls TMDB with a server-side read token and connects to a separate Neon Free PostgreSQL database. Use the provider hostname. Require Free plan access without upgrading. The fallback must have no billable overage or payment method attached. Check other projects sharing the workspace before deploying. If free capacity is unavailable, review another full-stack option with the same zero-spend constraints. Do not silently upgrade, run a keep-alive job or use a temporary Codespace URL.

### What has been demonstrated locally

A December 28 feasibility experiment used the CEL-22 package with its two-file catalogue test fix. In an isolated test copy, the Vite production build was placed in Spring Boot static resources. An MVC controller forwarded the UI routes to index.html. Spring Security allowed only the required public GET paths and assets alongside the existing API rules. Playwright ran against port 8080 with no Vite preview server. All 18 tests passed with PostgreSQL 17, a simulated catalogue and a local test inbox.

The JVM used a 224 MiB heap cap, Serial GC, one active processor, 512 KiB thread stacks, a 128 MiB metaspace cap and 48 MiB code cache. The database pool used zero minimum idle and four maximum connections. Peak observed Java RSS was 266,016 KiB sampled every half second. Lightsail Nano and the [free fallback](https://render.com/docs/compute-plans) have 512 MB RAM and limited CPU. Sampling on a local machine does not reproduce that CPU share, enforce a container memory limit or measure operational capacity. The prototype is separate from the B10 cost-review files. No cloud deployment has been tested.

### Build and hosting work still required

- Build from committed source with Node 24, Java 21 and the locked dependencies. Use a multi-stage image and a non-root runtime. Exclude local environment files, build outputs, dependencies and test artifacts from the context. Scan dependencies and the image. Deploy a reviewed revision only when required checks pass. The existing CI deployment gate is a dry run.
- Bind to 0.0.0.0 and the configured container port, e.g. 8080 for Lightsail or the assigned PORT on Render. Keep loopback defaults for development. Serve built assets, allowlisted UI routes and REST on one origin. Missing API paths must never return the React shell. Exclude the local status page and fake catalogue from the public build. Expose minimal liveness information without repeatedly waking the database. Test readiness including a real database query on deploy.
- Use a dedicated PostgreSQL database and authenticated TLS with certificate and hostname verification. Use a direct migration endpoint. Provision the roles expected by V1–V4 with limited privileges, checking [Neon role behaviour](https://neon.com/docs/manage/database-access). Local Docker initialization does not run on a hosted service. Isolate migration credentials from the running app. Test migration and restore on synthetic data before enabling traffic.
- Use secure, HTTP-only session cookies, SameSite protections and CSRF on every mutation. Disable email registration endpoints and forms in the demo profile. Local Mailpit is for development. Never publish a shared account, test email inbox or Codespace secret.
- Offer a visible **Try demo** action. Issue a distinct temporary server identity per visitor, keep the session across page reloads, limit requests and records, and provide reset. Explain that entries are temporary and discourage sensitive text. Enforce expiry and remove orphaned records on a bounded schedule. A restart can end memory-backed sessions. Test this explicitly. Use a dedicated demo database with no access to personal diaries.
- Keep the TMDB token on the server, enforce rate limits and timeouts, check Credits and provider usage terms, and test unavailable posters and catalogue outages. Verify the production bundle and logs contain no credentials, private notes, cookies or mail codes.

## Acceptance record

Leave each item unchecked until verified on the hosted revision. Record results in the release PR.

- [ ] URL, deployed commit or image digest, date, region, free quota and rollback revision recorded.
- [ ] A signed-out visitor on another network opens the exact HTTPS URL without GitHub, a password or a certificate warning. Both desktop and mobile work, including a direct link reload.
- [ ] Search distinguishes two releases. A visitor saves 8.9 and edits to 9.1. A weighted score and its inputs survive editing. Refresh preserves one viewing with the original release, date and ID. Unrated and zero differ.
- [ ] An independent browser and a guest cannot read, edit or delete the first browser's entry. Verify expiry, reset, throttling, CSRF and session changes.
- [ ] Scan results, alert test, recovery, failed-deployment rollback and blocked public registration verified. No known critical issue remains.
- [ ] Check a cold start with the Codespace stopped. Record time to useful content. If startup is slow, provide a short captioned recording beside the link and set expectations before the click.
- [ ] Capture the catalogue, score editor and diary with synthetic content. Test both the demo link and repository link in the final résumé PDF.

### Portfolio copy after verification

**Celluloid — Personal film diary**
Built a React and TypeScript film diary backed by Spring Boot and PostgreSQL. Integrated TMDB search, added editable decimal ratings and verified private diary access across separate browser sessions with Playwright.

Add the actual hosting provider only after verifying the deployed link. Describe the temporary demo scope openly. For a private repository, link to a public case study until the source is ready to share.
