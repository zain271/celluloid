# Celluloid in GitHub Codespaces

[Project overview](../README.md) · [Container definition](../.devcontainer/devcontainer.json) · [Windows setup](local-development.md)

Use one two-core codespace for the project. All terminal examples below use Bash. The client and API run in the development container. Docker Compose runs PostgreSQL 17 in a separate container. No credentials or database are needed on the laptop.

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
docker compose up -d --wait db
cd backend
./mvnw clean verify && ./mvnw spring-boot:run
```

The setup script creates a private root .env once, with separate random passwords for the database administrator, migration role and application. The ignore check should print .env. Keep it out of Git and terminal screenshots. The database initializes roles only on an empty volume. Flyway applies pending migrations at API startup. Wait for Started CelluloidApplication.

### Terminal 2 — Client

```bash
cd frontend
npm ci && npm run build && npm run dev
```

In **Ports**, open the forwarded address for **5173** with visibility set to **Private**. If missing, forward port 5173 manually. The Vite server accepts the specific Codespaces hostname and proxies the health requests over loopback. No need to publish 8080 or 5432. Confirm the green connection message and test **Check again**.

### Terminal 3 — Persistence

```bash
bash scripts/check-local.sh
git status --short
```

The local smoke check confirms V1, inserts a unique film, restarts only the development database, waits for API readiness, checks the film and deletes the fixture. Expect PASS. If interrupted, inspect the database before repeating the check. To investigate a failure use docker compose ps and the API terminal. Avoid printing resolved Compose configuration because it contains secrets.

## End and resume a session

Stop the two foreground servers with Ctrl+C. Run `docker compose stop db` from the root. Commit and push work you want to keep. Use **Codespaces: Stop Codespace** in the command palette. Compute stops, stored data continues to count toward the monthly allowance. Review [billing](https://github.com/settings/billing) before starting additional codespaces.

Resume the same codespace from [your codespaces](https://github.com/codespaces). Run `docker compose up -d --wait db` from the root, `./mvnw spring-boot:run` inside backend and `npm run dev` inside frontend. Repeat npm ci if the lockfile changed or dependencies are missing.
