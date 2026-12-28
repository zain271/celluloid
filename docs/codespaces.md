# Celluloid in GitHub Codespaces

[Project overview](../README.md) · [Container definition](../.devcontainer/devcontainer.json) · [Windows setup](local-development.md)

Use one two-core codespace for the project. All terminal examples below use Bash. The client and API run in the development container. Docker Compose runs PostgreSQL 17 and the Mailpit test inbox. No credentials or database are needed on the laptop.

Set the [TMDB read token](film-search.md) before resuming for live movie data. Automated checks run without it.

## First start

Open the branch containing the container definition. If you added the configuration to a running codespace, save all files and select **Codespaces: Rebuild Container** from the command palette. Use a normal rebuild. Files in the workspace survive a rebuild. Treat local database data and everything outside the workspace as disposable.

Verify the container in a new terminal. Look for Java 21, Node 24, a Docker server version and Docker Compose.

```bash
java -version
node --version
docker info --format '{{.ServerVersion}}'
docker compose version
```

Start each terminal at the repository root. Stop on any error.

### Terminal 1 — Database and API

```bash
bash scripts/setup-local.sh
git check-ignore .env
docker compose up -d --wait db mailpit
cd backend
./mvnw clean verify && ./mvnw spring-boot:run
```

The setup script creates a private root .env once, with separate random passwords for the database administrator, migration role and application. The ignore check should print .env. Keep it out of Git and terminal screenshots. The database initializes roles only on an empty volume. Flyway applies pending migrations at API startup. Wait for Started CelluloidApplication.

### Terminal 2 — Client

```bash
cd frontend
npm ci && npm run build && npm run dev
```

In **Ports**, open **5173** for Celluloid and **8025** for Mailpit. Forward missing ports manually and keep both **Private**. Never publish the inbox. Vite proxies API and health requests on loopback. Leave 8080, 1025 and 5432 unforwarded. [Try account creation](accounts.md) or visit the app’s /status page to check the database connection.

### Terminal 3 — Persistence

```bash
bash scripts/check-local.sh
git status --short
```

The local smoke check confirms V1, inserts a unique film, restarts only the development database, waits for API readiness, checks the film and deletes the fixture. Expect PASS. If interrupted, inspect the database before repeating the check. To investigate a failure use docker compose ps and the API terminal. Avoid printing resolved Compose configuration because it contains secrets.

## End and resume a session

Stop the two foreground servers with Ctrl+C. Run `docker compose stop db mailpit` from the root. Commit and push work you want to keep. Use **Codespaces: Stop Codespace** in the command palette. Compute stops, stored data continues to count toward the monthly allowance. Review [billing](https://github.com/settings/billing) before starting additional codespaces.

Resume the same codespace from [your codespaces](https://github.com/codespaces). Run `docker compose up -d --wait db mailpit` from the root, `./mvnw spring-boot:run` inside backend and `npm run dev` inside frontend. Repeat npm ci if the lockfile changed or dependencies are missing.
