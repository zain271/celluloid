package com.celluloid.diary;

import com.celluloid.films.FilmLookup;
import java.math.BigDecimal;
import java.security.Principal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/v1/library")
class LibraryController {
    private final Diary diary;
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final FilmLookup lookup;
    private final JsonMapper json;

    LibraryController(Diary diary, JdbcTemplate db, TransactionTemplate tx, FilmLookup lookup, JsonMapper json) {
        this.diary=diary;
        this.db=db;
        this.tx=tx;
        this.lookup=lookup;
        this.json=json;
    }

    record Title(int tmdbId, String title, Integer releaseYear, String posterUrl, Integer runtimeMinutes,
                 JsonNode metadata, boolean stale, Instant added, Instant queued, boolean priority,
                 LocalDate watchedOn, boolean direct, BigDecimal score, Map<String,BigDecimal> breakdown,
                 Map<String,BigDecimal> aspects, JsonNode details) {}

    // Resolve each aspect independently. Unrated viewings never erase an earlier score.
    private static final String QUERY = """
            WITH logs AS (
              SELECT v.film_id,v.created_at,v.watched_on,r.* FROM viewings v
              LEFT JOIN ratings r ON r.viewing_id=v.id WHERE v.owner_id=?
            ), history AS (
              SELECT film_id,min(created_at) added,max(watched_on) watched FROM logs GROUP BY film_id
            ), markers AS (SELECT * FROM library WHERE owner_id=?),
            scores AS (
              SELECT film_id,aspect,tenths,rated_at,breakdown FROM film_scores WHERE owner_id=?
              UNION ALL
              SELECT film_id,'overall',score_tenths,rated_at,
                (SELECT jsonb_object_agg(aspect,tenths) FROM rating_aspects a WHERE a.viewing_id=l.viewing_id)
                FROM logs l WHERE score_tenths IS NOT NULL
              UNION ALL
              SELECT film_id,aspect,tenths,rated_at,NULL FROM logs JOIN rating_aspects USING(viewing_id)
            ), latest AS (
              SELECT DISTINCT ON (film_id,aspect) * FROM scores ORDER BY film_id,aspect,rated_at DESC
            ), totals AS (
              SELECT film_id,max(tenths) FILTER(WHERE aspect='overall') score,
                (jsonb_agg(breakdown) FILTER(WHERE aspect='overall'))->0 AS parts,
                jsonb_object_agg(aspect,tenths) FILTER(WHERE aspect<>'overall') AS aspects
              FROM latest GROUP BY film_id
            )
            SELECT f.*,least(h.added,l.marked_at) AS added,h.watched,l.queued_at,l.priority,coalesce(l.details,'{}'::jsonb) AS details,
              f.refreshed_at IS NULL OR f.refreshed_at < now()-interval '7 days' AS stale,
              t.score,t.parts,t.aspects,EXISTS(SELECT 1 FROM film_scores s WHERE s.owner_id=l.owner_id
                AND s.film_id=f.id AND aspect='overall') AS direct
            FROM history h FULL JOIN markers l USING(film_id)
            JOIN films f ON f.id=coalesce(h.film_id,l.film_id)
            LEFT JOIN totals t ON t.film_id=f.id
            WHERE h.added IS NOT NULL OR l.marked_at IS NOT NULL OR l.queued_at IS NOT NULL
            ORDER BY f.id
            """;

    private static Map<String,BigDecimal> parts(String value) {
        return value == null || value.equals("null") ? null : Breakdown.stored(value).scores();
    }

    private long owner(Principal member, String expected) {
        if (expected != null && !member.getName().equals(expected)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return diary.owner(member.getName());
    }

    @GetMapping
    List<Title> list(Principal member, @RequestHeader(value="X-Expected-Handle",required=false) String expected) {
        return titlesFor(owner(member,expected));
    }

    List<Title> titlesFor(long id) {
        return db.query(QUERY,(rs,i)-> {
            var added=rs.getTimestamp("added");
            var queued=rs.getTimestamp("queued_at");
            var metadata=rs.getString("metadata");
            var score=rs.getBigDecimal("score");
            return new Title(rs.getInt("tmdb_id"),rs.getString("title"),rs.getObject("release_year",Integer.class),
                    rs.getString("poster_url"),rs.getObject("runtime_minutes",Integer.class),
                    metadata==null ? null : json.readTree(metadata),rs.getBoolean("stale"),
                    added==null ? null : added.toInstant(),queued==null ? null : queued.toInstant(),
                    rs.getBoolean("priority"),rs.getObject("watched",LocalDate.class),rs.getBoolean("direct"),
                    score==null ? null : score.movePointLeft(1),parts(rs.getString("parts")),parts(rs.getString("aspects")),
                    json.readTree(rs.getString("details")));
        },id,id,id);
    }

    @PutMapping(value="/{id}/{action}", consumes="application/json")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void change(Principal member,@RequestHeader("X-Expected-Handle") String expected,
                @PathVariable int id,@PathVariable String action,@RequestBody byte[] body) {
        long owner=owner(member,expected);
        if(id<1 || !Set.of("watch","unwatch","queue","remove","pin","unpin","rate","clear","refresh").contains(action))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var draft=action.equals("rate") ? NewViewing.changes(body) : null;
        if (draft!=null && (draft.date()!=null || (draft.supplied().contains("score") && draft.tenths()==null)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);

        var ids=db.queryForList("SELECT id FROM films WHERE tmdb_id=?", Long.class,id);
        if(action.equals("refresh")) {
            if(ids.isEmpty() || !Boolean.TRUE.equals(db.queryForObject("""
                    SELECT EXISTS(SELECT 1 FROM films f WHERE id=?
                    AND (refreshed_at IS NULL OR refreshed_at<now()-interval '7 days')
                    AND (EXISTS(SELECT 1 FROM library WHERE owner_id=? AND film_id=f.id)
                    OR EXISTS(SELECT 1 FROM viewings WHERE owner_id=? AND film_id=f.id)))
                    """, Boolean.class,ids.getFirst(),owner,owner))) return;
            var film=lookup.fetch(id);
            db.update("""
                UPDATE films SET title=?,release_year=?,poster_url=?,runtime_minutes=?,metadata=?::jsonb,refreshed_at=now()
                WHERE tmdb_id=?
                """,film.title(),film.year(),film.poster(),film.minutes(),film.metadata(),id);
            return;
        }
        if(ids.isEmpty() && !Set.of("watch","queue","rate").contains(action)) return;
        var film=ids.isEmpty() ? lookup.fetch(id) : null;
        tx.executeWithoutResult(status -> {
            long key=film==null ? ids.getFirst() : db.queryForObject("""
                INSERT INTO films(tmdb_id,title,release_year,poster_url,runtime_minutes,metadata,refreshed_at)
                VALUES(?,?,?,?,?,?::jsonb,now()) ON CONFLICT(tmdb_id) DO UPDATE SET tmdb_id=excluded.tmdb_id RETURNING id
                """,Long.class,id,film.title(),film.year(),film.poster(),film.minutes(),film.metadata());
            db.update("""
                INSERT INTO library(owner_id,film_id) VALUES(?,?) ON CONFLICT(owner_id,film_id)
                DO UPDATE SET priority=library.priority
                """,owner,key);
            String where=" WHERE owner_id=? AND film_id=?";
            switch(action) {
                case "watch","rate" -> db.update("UPDATE library SET marked_at=coalesce(marked_at,now()),queued_at=NULL,priority=false"+where,owner,key);
                case "unwatch" -> {
                    if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM viewings"+where+")",Boolean.class,owner,key)))
                        throw new ResponseStatusException(HttpStatus.CONFLICT);
                    db.update("UPDATE library SET marked_at=NULL,details='{}'::jsonb"+where,owner,key);
                    db.update("DELETE FROM film_scores"+where,owner,key);
                }
                case "clear" -> db.update("DELETE FROM film_scores"+where,owner,key);
                case "queue" -> db.update("UPDATE library SET queued_at=coalesce(queued_at,now())"+where,owner,key);
                case "remove" -> db.update("UPDATE library SET queued_at=NULL,priority=false"+where,owner,key);
                case "pin","unpin" -> db.update("UPDATE library SET priority=?"+where+" AND queued_at IS NOT NULL",
                        action.equals("pin"),owner,key);
            }
            if(draft!=null) {
                // Merge only submitted keys. A JSON null explicitly removes a saved field.
                var changes = json.createObjectNode();
                var supplied = draft.supplied();
                if(supplied.contains("mood")) changes.put("mood",draft.mood());
                if(supplied.contains("note")) changes.put("note",draft.note());
                if(supplied.contains("format")) changes.put("format",draft.format());
                if(supplied.contains("cut")) changes.put("cut",draft.cut());
                if(!changes.isEmpty()) db.update(
                        "UPDATE library SET details=jsonb_strip_nulls(details || ?::jsonb)"+where,
                        json.writeValueAsString(changes),owner,key);
            }
            if(draft!=null && draft.tenths()!=null) {
                var b=draft.breakdown();
                score(owner,key,"overall",draft.tenths(),b==null?null:json.writeValueAsString(b.values()));
                if(b!=null) b.values().forEach((name,n)->score(owner,key,name,n,null));
            }
            db.update("DELETE FROM library"+where+" AND queued_at IS NULL AND marked_at IS NULL",owner,key);
        });
    }

    private void score(long owner,long key,String name,int tenths,String breakdown) {
        db.update("""
            INSERT INTO film_scores(owner_id,film_id,aspect,tenths,breakdown) VALUES (?,?,?,?,?::jsonb)
            ON CONFLICT(owner_id,film_id,aspect) DO UPDATE SET tenths=excluded.tenths,
              rated_at=excluded.rated_at,breakdown=excluded.breakdown
            """,owner,key,name,tenths,breakdown);
    }

    @ExceptionHandler(NewViewing.Invalid.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    void invalid() {}
    @ExceptionHandler(FilmLookup.NotFound.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    void missing() {}
    @ExceptionHandler(FilmLookup.Offline.class)
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    void offline() {}
}
