package com.celluloid.diary;

import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

/** A consistent snapshot for local filtering. Never send private notes or watchlist-only films. */
@RestController
class AnalyticsController {
    private final JdbcTemplate db;
    private final Diary diary;
    private final LibraryController library;

    AnalyticsController(JdbcTemplate db, Diary diary, LibraryController library) {
        this.db = db;
        this.diary = diary;
        this.library = library;
    }

    record Details(String mood, String format, String cut) {}
    record Film(int tmdbId, String title, Integer releaseYear, String posterUrl, Integer runtimeMinutes,
                JsonNode metadata, BigDecimal score, Map<String,BigDecimal> aspects, Details details) {}
    record Visit(int tmdbId, LocalDate day, BigDecimal score, Map<String,BigDecimal> aspects, Details details) {}
    record Snapshot(List<Film> films, List<Visit> visits) {}

    @GetMapping("/api/v1/library/analytics")
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Snapshot snapshot(Principal member, @RequestHeader("X-Expected-Handle") String expected) {
        if (!member.getName().equals(expected)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        long owner = diary.owner(expected);
        var films = library.titlesFor(owner).stream().filter(t -> t.added()!=null).map(t -> {
            var d = t.details();
            return new Film(t.tmdbId(), t.title(), t.releaseYear(), t.posterUrl(), t.runtimeMinutes(),
                t.metadata(), t.score(), t.aspects(), new Details(d.path("mood").asString(null),
                d.path("format").asString(null), d.path("cut").asString(null)));
        }).toList();
        // Rating order is independent of the viewing date, especially for backfilled diaries.
        var visits = db.query("""
            SELECT f.tmdb_id,v.watched_on,v.mood,v.format,v.cut,r.score_tenths,
              (SELECT jsonb_object_agg(a.aspect,a.tenths) FROM rating_aspects a
               WHERE a.viewing_id=v.id) AS parts
            FROM viewings v JOIN films f ON f.id=v.film_id
            LEFT JOIN ratings r ON r.viewing_id=v.id
            WHERE v.owner_id=? ORDER BY r.rated_at,v.created_at,v.id
            """, (rs,i) -> {
                var score = rs.getBigDecimal("score_tenths");
                var parts = Breakdown.stored(rs.getString("parts"));
                return new Visit(rs.getInt("tmdb_id"),rs.getObject("watched_on",LocalDate.class),
                    score==null ? null : score.movePointLeft(1),parts==null ? null : parts.scores(),
                    new Details(rs.getString("mood"),rs.getString("format"),rs.getString("cut")));
            },owner);
        return new Snapshot(films,visits);
    }
}
