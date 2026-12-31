-- Run as the local Compose admin. Never store synthetic catalogue data in the preview DB.
\set ON_ERROR_STOP on
SELECT 'CREATE DATABASE celluloid_e2e'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='celluloid_e2e')
\gexec
\connect celluloid_e2e
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO celluloid_migrator;
GRANT USAGE ON SCHEMA public TO celluloid_app;
