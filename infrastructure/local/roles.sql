-- Run once by the PostgreSQL image on an empty local volume.
\getenv migration_pass DB_MIGRATION_PASSWORD
\getenv app_pass DB_APP_PASSWORD
CREATE ROLE celluloid_migrator LOGIN PASSWORD :'migration_pass';
CREATE ROLE celluloid_app LOGIN PASSWORD :'app_pass';

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO celluloid_migrator;
GRANT USAGE ON SCHEMA public TO celluloid_app;
