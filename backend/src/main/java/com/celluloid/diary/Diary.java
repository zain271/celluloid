package com.celluloid.diary;

import com.celluloid.films.FilmLookup;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class Diary {
    record Film(int tmdbId, String title, Integer releaseYear, String posterUrl) {}
    record Viewing(String id, Film film, LocalDate watchedOn, BigDecimal score, String note, String mood,
                   String format, String cut, String visibility, Instant createdAt,
                   java.util.Map<String,BigDecimal> aspects, String breakdownKey, long viewingNumber) {}
    record Page(List<Viewing> items, int page, boolean hasMore) {}
    record Saved(Viewing entry, boolean created) {}
    record Receipt(String fingerprint, Long viewingId) {}
    static final class Missing extends RuntimeException {}
    static final class Conflict extends RuntimeException {}
    static final class Removed extends RuntimeException {}

    private final JdbcTemplate db;
    private final TransactionTemplate transaction;
    private final FilmLookup catalogue;

    Diary(JdbcTemplate db, TransactionTemplate transaction, FilmLookup catalogue) {
        this.db = db;
        this.transaction = transaction;
        this.catalogue = catalogue;
    }

    private static final String READ = """
            SELECT v.id, f.tmdb_id, f.title, f.release_year, f.poster_url, v.watched_on, r.score_tenths,
                   v.note, v.mood, v.format, v.cut, v.created_at,
                   (SELECT count(*) FROM viewings prior
                    WHERE prior.owner_id = v.owner_id AND prior.film_id = v.film_id
                    AND (prior.watched_on, prior.created_at, prior.id) <= (v.watched_on, v.created_at, v.id)) AS viewing_number,
                   (SELECT jsonb_object_agg(a.aspect, a.tenths) FROM rating_aspects a
                    WHERE a.viewing_id = r.viewing_id) AS aspects
            FROM viewings v JOIN films f ON f.id = v.film_id
            LEFT JOIN ratings r ON r.viewing_id = v.id
            WHERE v.owner_id = ?
            """;
    private static final RowMapper<Viewing> ROW = (rs, i) -> {
        var film = new Film(rs.getInt("tmdb_id"), rs.getString("title"),
                rs.getObject("release_year", Integer.class), rs.getString("poster_url"));
        var tenths = rs.getBigDecimal("score_tenths");
        var parts = Breakdown.stored(rs.getString("aspects"));
        return new Viewing(rs.getString("id"), film, rs.getObject("watched_on", LocalDate.class),
                tenths == null ? null : tenths.movePointLeft(1), rs.getString("note"), rs.getString("mood"),
                rs.getString("format"), rs.getString("cut"), "PRIVATE", rs.getTimestamp("created_at").toInstant(),
                parts == null ? null : parts.scores(), parts == null ? null : parts.key(), rs.getLong("viewing_number"));
    };

    long owner(String handle) {
        return db.queryForObject("SELECT id FROM accounts WHERE handle = ?", Long.class, handle);
    }

    Page list(long owner, Integer film, int page, int size) {
        var args = new java.util.ArrayList<Object>();
        args.add(owner);
        String where = "";
        if (film != null) {
            where = " AND f.tmdb_id = ?";
            args.add(film);
        }
        args.add(size + 1);
        args.add((long) (page - 1) * size);
        var rows = db.query(READ + where +
                " ORDER BY v.watched_on DESC, v.created_at DESC, v.id DESC LIMIT ? OFFSET ?", ROW, args.toArray());
        return new Page(rows.stream().limit(size).toList(), page, rows.size() > size);
    }

    Viewing one(long owner, long id) {
        return db.query(READ + " AND v.id = ?", ROW, owner, id).stream().findFirst().orElseThrow(Missing::new);
    }

    private void saveAspects(long id, Breakdown breakdown) {
        if (breakdown == null) return;
        breakdown.values().forEach((key,value) -> db.update(
                "INSERT INTO rating_aspects (viewing_id, aspect, tenths) VALUES (?, ?, ?)", id, key, value));
    }

    static final class ScoreChanged extends RuntimeException {}

    Viewing edit(long owner, long id, NewViewing.Changes changes, String expectedScore) {
        return transaction.execute(status -> {
            // Serialize changes even if an unrated viewing has no ratings row to lock.
            if (db.query("SELECT id FROM viewings WHERE owner_id = ? AND id = ? FOR UPDATE",
                    (rs, i) -> rs.getLong(1), owner, id).isEmpty()) throw new Missing();
            var current = one(owner, id);
            var supplied = changes.supplied();
            if (supplied.contains("score") || supplied.contains("aspects")) {
                Integer before = current.score() == null ? null : current.score().movePointRight(1).intValueExact();
                String previous = before == null ? "unrated" : before.toString();
                if (current.breakdownKey() != null) previous = current.breakdownKey();
                String nextKey = changes.breakdown() == null ? null : changes.breakdown().key();
                // An exact retry after a lost response is already successful.
                if (!java.util.Objects.equals(before, changes.tenths())
                        || !java.util.Objects.equals(current.breakdownKey(), nextKey)) {
                    if ((expectedScore != null || current.breakdownKey() != null) && !previous.equals(expectedScore)) throw new ScoreChanged();
                    if (changes.tenths() == null) {
                        db.update("DELETE FROM ratings WHERE viewing_id = ?", id);
                    } else {
                        db.update("""
                                INSERT INTO ratings (viewing_id, score_tenths) VALUES (?, ?)
                                ON CONFLICT (viewing_id) DO UPDATE SET score_tenths = EXCLUDED.score_tenths, rated_at = clock_timestamp()
                                """, id, changes.tenths());
                        db.update("DELETE FROM rating_aspects WHERE viewing_id = ?", id);
                        saveAspects(id, changes.breakdown());
                    }
                }
            }
            if (!java.util.Set.of("score","aspects").containsAll(supplied)) {
                db.update("""
                        UPDATE viewings SET watched_on = ?, note = ?, mood = ?, format = ?, cut = ?
                        WHERE owner_id = ? AND id = ?
                        """, supplied.contains("watchedOn") ? changes.date() : current.watchedOn(),
                        supplied.contains("note") ? changes.note() : current.note(),
                        supplied.contains("mood") ? changes.mood() : current.mood(),
                        supplied.contains("format") ? changes.format() : current.format(),
                        supplied.contains("cut") ? changes.cut() : current.cut(), owner, id);
            }
            return one(owner, id);
        });
    }

    void delete(long owner, long id) {
        // V3 cascades to ratings, leaving the receipt to prevent resurrection by a late retry.
        if (db.update("DELETE FROM viewings WHERE owner_id = ? AND id = ?", owner, id) == 0) throw new Missing();
    }

    private Saved replay(long owner, UUID key, String hash) {
        var receipt = db.query("""
                SELECT s.payload_fingerprint, v.id FROM save_receipts s
                LEFT JOIN viewings v USING (owner_id, request_id)
                WHERE s.owner_id = ? AND s.request_id = ?
                """, (rs, i) -> new Receipt(rs.getString(1), rs.getObject(2, Long.class)), owner, key)
                .stream().findFirst().orElse(null);
        if (receipt == null) return null;
        if (!receipt.fingerprint().equals(hash)) throw new Conflict();
        if (receipt.viewingId() == null) throw new Removed();
        return new Saved(one(owner, receipt.viewingId()), false);
    }

    Saved save(long owner, UUID key, NewViewing draft) {
        var hash = draft.fingerprint();
        var prior = replay(owner, key, hash);
        if (prior != null) return prior;
        // No external calls while a transaction is open. Previously saved films work during outages.
        var local = db.query("SELECT id FROM films WHERE tmdb_id = ?", (rs, i) -> rs.getLong(1),
                draft.tmdbId()).stream().findFirst();
        var film = local.isPresent() ? null : catalogue.fetch(draft.tmdbId());
        return transaction.execute(status -> {
            int inserted = db.update("""
                    INSERT INTO save_receipts (owner_id, request_id, payload_fingerprint)
                    VALUES (?, ?, ?) ON CONFLICT DO NOTHING
                    """, owner, key, hash);
            if (inserted == 0) return replay(owner, key, hash);
            long filmId = local.orElseGet(() -> db.queryForObject("""
                    INSERT INTO films (tmdb_id, title, release_year, poster_url, runtime_minutes, metadata, refreshed_at)
                    VALUES (?, ?, ?, ?, ?, ?::jsonb, now()) ON CONFLICT (tmdb_id) DO UPDATE SET tmdb_id = EXCLUDED.tmdb_id
                    RETURNING id
                    """, Long.class, film.tmdbId(), film.title(), film.year(), film.poster(), film.minutes(), film.metadata()));
            db.update("UPDATE library SET queued_at=NULL, priority=false WHERE owner_id=? AND film_id=?", owner, filmId);
            long id = db.queryForObject("""
                    INSERT INTO viewings (owner_id, request_id, film_id, watched_on, note, mood, format, cut)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
                    """, Long.class, owner, key, filmId, draft.date(), draft.note(), draft.mood(), draft.format(), draft.cut());
            if (draft.tenths() != null) {
                db.update("INSERT INTO ratings (viewing_id, score_tenths) VALUES (?, ?)", id, draft.tenths());
                saveAspects(id, draft.breakdown());
            }
            return new Saved(one(owner, id), true);
        });
    }
}
