# Continuous integration

[Workflow](../.github/workflows/ci.yml) · [Codespaces setup](codespaces.md) · [Backlog B05](product-backlog.md#b05)

Celluloid CI runs on pull requests targeting main, pushes to main and manual dispatch. A newer run for the same event and ref cancels the previous run. The workflow uses a read-only repository token and requires no cloud credentials.

## Run before pushing

In a Linux Codespace, stop any development servers using ports 8080, 4173 or 4197. Keep Docker running. Start at the repository root.

```bash
bash scripts/verify.sh --with-deps
```

The first run installs Chromium system packages inside the development container. For subsequent runs use `bash scripts/verify.sh`. The script stops at the first failed command. It starts PostgreSQL and Mailpit if needed and keeps the existing volume. Playwright starts and stops its own Spring Boot and Vite preview processes. Stop both with `docker compose stop db mailpit` when finished.

| Layer | Evidence | What a failure means |
| --- | --- | --- |
| [Vitest](../frontend/src/health.test.ts) | Health, network errors, film navigation, runtime formatting, local dates and score handling, followed by TypeScript and Vite builds | Check the readiness and liveness handling, types or bundled assets. |
| [JUnit and Testcontainers](../backend/src/test/java/com/celluloid/FilmMigrationTest.java) | PostgreSQL 17 runs the Compose role script and Flyway migrations in a fresh container. Two releases can share a title. Duplicate provider IDs, blank titles and application DDL are rejected. A second migration run preserves both films. | Inspect the Maven test report. A missing Docker daemon fails the job. The test has no fallback to the development database. |
| [Account checks](../tests/e2e/accounts.spec.ts) | Registration through Mailpit, session rotation, optional preferences, sign-out, duplicate handles, guest restrictions and throttling. JUnit checks code expiry and deployment settings. | Inspect the failed assertion and check local Mailpit on ports 1025 and 8025. |
| [Catalogue](../tests/e2e/films.spec.ts) | Spring Boot calls the test provider on 127.0.0.1 port 4197 using synthetic releases. Verify guest lookup, selection, missing fields, retry, pagination, validation and the five-second deadline. | Check for port conflicts and inspect the Playwright step. No real token is required. |
| [Private score corrections](../tests/e2e/score.spec.ts) | Separate owner, second member and guest sessions, edit retries and colour checks. The [PostgreSQL test](../backend/src/test/java/com/celluloid/diary/DiaryDatabaseTest.java) checks V3 to V4 upgrades, row counts and rollback. | A second member must see 404 with valid CSRF. A 403 alone cannot demonstrate owner isolation. |
| [Private diary](../tests/e2e/diary.spec.ts) | Test account isolation, duplicate saves, retries, personal layouts and saved titles during outages. | Inspect the failed assertion using synthetic data. Do not record private inputs. |
| [Playwright](../tests/e2e/preview.spec.ts) | A desktop check uses the compiled client and a real readiness response. A narrow viewport simulates one initial readiness outage, then retries against the real API. | Check the failed step, browser trace and whether port 8080 or 4173 is already occupied. |

## How the gate works

**Verify Celluloid** builds and tests the current checkout. The browser runs against a second PostgreSQL instance created by Compose. CI removes that disposable volume at job cleanup. Local verification preserves the development volume.

**Deployment gate (dry run)** depends on the verification job through `needs: verify`. It writes the commit SHA to the run summary only when verification succeeds. A failed verification skips this job. AWS deployment is scheduled for the first delivery milestone. Requiring a passing check before merge is a separate repository setting. The check to require is **Verify Celluloid**.

## Prove that a failure blocks the gate

On a draft pull request, change only the expected heading in the first browser test to an incorrect title. Commit and push that test change alone. Wait until the run finishes before restoring the test. In Actions, verify the failed browser assertion, the skipped deployment gate and the failure artifact. Restore the heading, push again and verify that both jobs pass. Link both runs in the PR before squash merging. Do not merge the intentionally failing change.

## Inspect a trace

Failed catalogue and readiness tests retain traces. Account and diary tests disable traces, video and screenshots. The upload step selects only trace.zip files and keeps them for three days. Startup failures before a test begins may have no trace. Review the Actions step logs in that case.

Download the artifact, extract it and use the local viewer from tests/e2e with `npm run show-trace -- /path/to/trace.zip`. For a local failure, use the trace path printed by Playwright.

A trace can include requests, headers and rendered content. These tests use loopback, synthetic data, no signed-in browser session and no cloud secrets. Keep real credentials, private diary entries and authenticated state out of recorded flows. Never upload the entire workspace, .env or browser storage.
