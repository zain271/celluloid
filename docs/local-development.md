# Run Celluloid locally

[README](../README.md) · [Backlog](product-backlog.md) · [Schema design](architecture/data-model.md)

Vite proxies requests to Spring Boot. Local account verification uses Mailpit. No mail credentials, TMDB key or AWS account are needed.

## Prerequisites

Use a full JDK 21, Node.js 24 with npm, and Docker Desktop running Linux containers with Compose v2 or later. Maven downloads through the included wrapper. Allow internet access on the first build for dependency and image downloads.

Open the repository folder in VS Code. Start each terminal at the repository root. In PowerShell check the versions and make sure the Docker server responds.

```powershell
java -version
javac -version
node --version
npm.cmd --version
docker compose version
docker info --format '{{.ServerVersion}}'
```

## Terminal 1 — Database and API

```powershell
.\scripts\setup-local.ps1
docker compose up -d --wait db mailpit
Set-Location backend
.\mvnw.cmd clean verify
.\mvnw.cmd spring-boot:run
```

The setup script creates an ignored root `.env` with three random local passwords. Running it again preserves existing settings. If scripts are restricted, copy [.env.example](../.env.example) to `.env` in the root and assign three different random alphanumeric passwords of at least 32 characters. Keep the file private. Never put these values in the frontend, logs or PR.

Compose runs PostgreSQL 17 on loopback port 5432. On the first start, [roles.sql](../infrastructure/local/roles.sql) creates a migration role with schema permissions and a runtime role with limited access. Spring Boot reads `../.env` from the backend working directory. Flyway applies [V1](../backend/src/main/resources/db/migration/V1__create_films.sql), [V2](../backend/src/main/resources/db/migration/V2__create_accounts.sql), [V3](../backend/src/main/resources/db/migration/V3__private_viewings.sql) and [V4](../backend/src/main/resources/db/migration/V4__diary_corrections.sql) once. Add a new numbered migration for future schema changes.

Wait for `Started CelluloidApplication`. Leave this terminal running. Maven verify runs the migration test against an isolated PostgreSQL container. See [continuous integration](continuous-integration.md) for browser and frontend checks.

## Terminal 2 — Web client

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
npm.cmd run dev
```

Open [Celluloid](http://127.0.0.1:5173) and [try registration](accounts.md). Open [the status page](http://127.0.0.1:5173/status) and select **Check again** to repeat the health request.

## Terminal 3 — Verify persistence

Use this check only on your local development database. It restarts the database, briefly interrupting connections.

```powershell
.\scripts\check-local.ps1
```

Expect a PASS line. The script checks readiness and the V1 Flyway record, inserts a uniquely marked test film, restarts the database, waits for readiness, checks the row and removes only that fixture. It uses the container's local administrator for verification. Spring Boot uses the restricted runtime account for its database health check.

To inspect the result manually or when script execution is restricted, run these commands from the root.

```powershell
Invoke-RestMethod http://127.0.0.1:8080/actuator/health/readiness
docker compose exec -T db psql -U postgres -d celluloid -c "SELECT version, description, success FROM flyway_schema_history"
```

The expected results are `UP` and successful versions 1, 2 and 3. For an outage check, run `docker compose stop db`, then choose **Check again**. Liveness should stay up while readiness fails. Restore with `docker compose up -d --wait db mailpit` and retry. Stopping Spring Boot instead should show that the API cannot be reached.

## Stop and resume

Stop Vite and Spring Boot with Ctrl+C in their terminals. From the root, run `docker compose stop db mailpit`. The named volume retains the database. Avoid volume deletion unless you intend to erase all local data.

Next time, run `docker compose up -d --wait db mailpit`, then start Spring Boot from `backend` and Vite from `frontend`. Repeat `npm.cmd ci` after a lockfile change.

## Troubleshooting

- **Port 5432 is busy.** Set `DB_PORT=5433` in the root `.env`, rerun Compose and restart Spring Boot. Keep the container port at 5432.
- **Password authentication failed.** Restore the credentials used when the volume was initialized. Editing the file alone does not change an existing PostgreSQL password.
- **API unreachable.** Check that port 8080 is free, that the wrapper runs from `backend` and that `JAVA_HOME`, if set, points to JDK 21. Check `docker compose ps` and the backend log.
- **Client failed to start.** Check Node 24, ensure port 5173 is free and run `npm.cmd ci` inside `frontend`.
- **Git hygiene.** Confirm `git check-ignore .env` prints `.env`. The example file belongs in Git. Actual credentials and generated build directories stay local.

On macOS or Linux, use the manual environment-file instructions, `./mvnw` and `npm`. The helper scripts also run under PowerShell 7.
