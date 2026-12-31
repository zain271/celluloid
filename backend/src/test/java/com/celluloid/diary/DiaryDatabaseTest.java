package com.celluloid.diary;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

@Testcontainers
class DiaryDatabaseTest {
    private static final String APP = UUID.randomUUID().toString();
    private static final String MIGRATOR = UUID.randomUUID().toString();

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine")
            .withUsername("postgres")
            .withPassword(UUID.randomUUID().toString())
            .withDatabaseName("celluloid")
            .withEnv("DB_APP_PASSWORD", APP)
            .withEnv("DB_MIGRATION_PASSWORD", MIGRATOR)
            .withCopyFileToContainer(
                    MountableFile.forHostPath(Path.of("../infrastructure/local/roles.sql").toAbsolutePath().normalize()),
                    "/docker-entrypoint-initdb.d/01-roles.sql");

    private NewViewing.Changes patch(String json) {
        return NewViewing.changes(json.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void upgradeExistingDiaryAndCorrectExactlyOneRatingAsItsOwner() {
        String url = POSTGRES.getJdbcUrl();
        Flyway.configure().dataSource(url, "celluloid_migrator", MIGRATOR).target("3").load().migrate();
        var source = new DriverManagerDataSource(url, "celluloid_app", APP);
        var db = new JdbcTemplate(source);
        // Seed the film locally. No catalogue provider is available during this test.
        var diary = new Diary(db, new TransactionTemplate(new DataSourceTransactionManager(source)), null);
        db.update("""
                INSERT INTO accounts (email, handle, password_hash) VALUES
                ('a@example.test','alpha','unused'), ('b@example.test','bravo','unused')
                """);
        db.update("INSERT INTO films (tmdb_id, title, release_year) VALUES (70002,'Last Light',2024)");
        long a = diary.owner("alpha");
        long b = diary.owner("bravo");
        var key = UUID.randomUUID();
        var draft = new NewViewing(70002, LocalDate.of(2026,12,24), 89, "Private", "Wistful", "35 mm", "Festival", null);
        db.update("INSERT INTO save_receipts (owner_id,request_id,payload_fingerprint) VALUES (?,?,?)",
                a, key, draft.fingerprint());
        long id = db.queryForObject("""
                INSERT INTO viewings (owner_id,request_id,film_id,watched_on,note,mood,format,cut)
                SELECT ?,?,id,?,?,?,?,? FROM films WHERE tmdb_id=70002 RETURNING id
                """, Long.class, a, key, draft.date(), draft.note(), draft.mood(), draft.format(), draft.cut());
        db.update("INSERT INTO ratings (viewing_id,score_tenths) VALUES (?,89)",id);
        Flyway.configure().dataSource(url, "celluloid_migrator", MIGRATOR).load().migrate();
        var entry = diary.one(a, id);
        assertNull(entry.aspects());
        assertEquals(new BigDecimal("8.9"), entry.score());
        var edit = patch("{\"score\":9.1}");
        assertThrows(Diary.Missing.class, () -> diary.one(b, id));
        assertThrows(Diary.Missing.class, () -> diary.edit(b, id, edit, null));
        assertThrows(Diary.Missing.class, () -> diary.delete(b, id));
        assertTrue(diary.list(b, null, 1, 10).items().isEmpty());
        var corrected = diary.edit(a, id, edit, "89");
        assertEquals(new Diary.Viewing(entry.id(), entry.film(), entry.watchedOn(), new BigDecimal("9.1"),
                "Private", "Wistful", "35 mm", "Festival", "PRIVATE", entry.createdAt(), null, null, 1), corrected);
        assertEquals(corrected, diary.save(a, key, draft).entry());
        assertEquals(1, db.queryForObject("SELECT count(*) FROM viewings", Integer.class));
        assertEquals(91, db.queryForObject("SELECT score_tenths FROM ratings", Integer.class));
        assertThrows(Diary.ScoreChanged.class, () -> diary.edit(a, id, patch("{\"score\":2}"), "89"));

        // Make the second write fail and prove the rating update rolls back as well.
        var schema = new JdbcTemplate(new DriverManagerDataSource(url, "celluloid_migrator", MIGRATOR));
        schema.execute("ALTER TABLE viewings ADD CONSTRAINT reject_test_note CHECK (note <> 'reject')");
        assertThrows(DataIntegrityViolationException.class, () ->
                diary.edit(a, id, patch("{\"score\":3,\"note\":\"reject\"}"), "91"));
        assertEquals(corrected, diary.one(a, id));
        diary.edit(a, id, patch("{\"score\":null}"), "91");
        assertEquals(0, db.queryForObject("SELECT count(*) FROM ratings", Integer.class));
        diary.edit(a, id, patch("{\"score\":0}"), "unrated");
        assertEquals(0, db.queryForObject("SELECT score_tenths FROM ratings", Integer.class));
        var weighted = diary.edit(a, id, patch("""
                {"aspects":{"impact":9,"story":8}}
                """), "0");
        assertEquals(new BigDecimal("8.6"), weighted.score());
        assertEquals(2, db.queryForObject("SELECT count(*) FROM rating_aspects", Integer.class));
        assertThrows(DataIntegrityViolationException.class, () -> diary.edit(a, id, patch("""
                {"aspects":{"sound":4},"note":"reject"}
                """), weighted.breakdownKey()));
        assertEquals(weighted, diary.one(a, id));
        diary.delete(a, id);
        assertEquals(0, db.queryForObject("SELECT count(*) FROM rating_aspects", Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM ratings", Integer.class));
        assertThrows(Diary.Removed.class, () -> diary.save(a, key, draft));
    }
}
