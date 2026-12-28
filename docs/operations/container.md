# Single-origin container verification

Run `bash scripts/check-container.sh` from the repository root with Bash, Docker, OpenSSL and curl. CI runs this after the browser tests. The image check is independent of Compose and never loads the local database or developer credentials. The build downloads dependencies. The test uses a new PostgreSQL 17 container, random passwords, the local role bootstrap and Flyway. The script deletes both temporary containers, their anonymous volumes and the temporary network on exit. The local image remains tagged `celluloid:local-check`.

The application runs as UID 10001 with a 320 MiB max heap. The test requests a 1 GiB memory limit and 0.25 CPU. Nested Docker hosts may ignore limits. Measure real memory and startup on the target host before rollout. The image builds React with Node 24 and packages it in the Java 21 Spring Boot JAR with Maven 3.9.11. No Vite server runs in the final image. Existing local workflows still use Vite. Keep the image private until registration and demo isolation are ready.

## Runtime contract

| Setting | Purpose |
| --- | --- |
| PORT | HTTP port, default 8080. Terminate HTTPS at the trusted public endpoint. |
| DB_JDBC_URL | PostgreSQL JDBC URL for celluloid_app. Require TLS with certificate and hostname verification on hosted databases. |
| DB_MIGRATION_JDBC_URL | Direct connection for celluloid_migrator. Defaults to the app URL for an unpooled database. |
| DB_APP_PASSWORD and DB_MIGRATION_PASSWORD | Distinct runtime secrets. Create both roles and grants before first startup. |
| TMDB_READ_TOKEN | Runtime secret for live catalogue access. Omitted for smoke checks. |
| SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, MAIL_FROM | Existing production mail settings. The local check supplies dummy values and exercises no email flow. |

Use GET /actuator/health/readiness for traffic readiness, including the DB, and GET /actuator/health/liveness for process health. The test checks both, SPA routes, assets, secure session flags and guest access restrictions. It uses loopback HTTP and inspects cookie attributes. It does not validate real TLS, email, TMDB or a hosted database. Keep a single replica with the current in-memory sessions. A restart requires signing in again.

## Release boundary

The workflow builds and tests locally on the runner. It publishes no image and uses no cloud permissions. Before public preview, restrict registration, implement isolated demo sessions, test hosted roles and migrations, and verify secrets, HTTPS, costs and rollback. Track the full restricted AWS pilot separately in [B11](../product-backlog.md#b11).
