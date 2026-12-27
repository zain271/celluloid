package com.celluloid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

@Testcontainers
class FilmMigrationTest {
    private static final String APP_PASSWORD = UUID.randomUUID().toString();
    private static final String MIGRATION_PASSWORD = UUID.randomUUID().toString();

    // Run the same initialization SQL as Compose, isolated from the developer's database.
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine")
            .withUsername("postgres")
            .withPassword(UUID.randomUUID().toString())
            .withDatabaseName("celluloid")
            .withEnv("DB_APP_PASSWORD", APP_PASSWORD)
            .withEnv("DB_MIGRATION_PASSWORD", MIGRATION_PASSWORD)
            .withCopyFileToContainer(
                    MountableFile.forHostPath(Path.of("../infrastructure/local/roles.sql").toAbsolutePath().normalize()),
                    "/docker-entrypoint-initdb.d/01-roles.sql");

    @Test
    void freshSchemaSupportsRemakesAndPreservesThemAcrossMigrationRuns() throws SQLException {
        String url = POSTGRES.getJdbcUrl();
        Flyway flyway = Flyway.configure()
                .dataSource(url, "celluloid_migrator", MIGRATION_PASSWORD)
                .locations("classpath:db/migration")
                .load();
        assertTrue(flyway.migrate().migrationsExecuted >= 1);
        flyway.validate();

        try (var connection = DriverManager.getConnection(url, "celluloid_app", APP_PASSWORD);
                Statement sql = connection.createStatement()) {
            assertEquals(2, sql.executeUpdate("""
                    INSERT INTO films (tmdb_id, title, release_year)
                    VALUES (70001, 'Last Light', 1997), (70002, 'Last Light', 2024)
                    """));
            assertRejected(sql, "23505", "INSERT INTO films (tmdb_id, title) VALUES (70001, 'Duplicate')");
            assertRejected(sql, "23514", "INSERT INTO films (tmdb_id, title) VALUES (70003, '   ')");
            assertRejected(sql, "42501", "CREATE TABLE denied (id int)");

            assertEquals(0, flyway.migrate().migrationsExecuted);
            try (var films = sql.executeQuery("""
                    SELECT count(DISTINCT id) FROM films
                    WHERE tmdb_id IN (70001, 70002) AND title = 'Last Light'
                    """)) {
                assertTrue(films.next());
                assertEquals(2, films.getInt(1));
            }
        }
    }

    private static void assertRejected(Statement sql, String state, String statement) {
        SQLException error = assertThrows(SQLException.class, () -> sql.executeUpdate(statement));
        assertEquals(state, error.getSQLState());
    }
}
