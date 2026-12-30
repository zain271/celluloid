package com.celluloid.diary;

import com.celluloid.films.FilmLookup;
import java.net.URI;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/viewings")
class DiaryController {
    private final Diary diary;

    DiaryController(Diary diary) {
        this.diary = diary;
    }

    // A stale tab must not save a draft to a newly signed-in account.
    private static class ChangedSession extends RuntimeException {}

    private long owner(Principal member, String expected) {
        if (expected != null && !expected.equals(member.getName())) throw new ChangedSession();
        return diary.owner(member.getName());
    }

    @PostMapping(consumes = "application/json")
    ResponseEntity<Diary.Viewing> create(Principal member,
            @RequestHeader(name = "X-Expected-Handle", required = false) String expected,
            @RequestHeader(name = "Idempotency-Key", required = false) String rawKey,
            @RequestBody(required = false) byte[] body) {
        var key = NewViewing.key(rawKey);
        var draft = NewViewing.parse(body);
        var result = diary.save(owner(member, expected), key, draft);
        if (!result.created()) return ResponseEntity.ok(result.entry());
        return ResponseEntity.created(URI.create("/api/v1/viewings/" + result.entry().id())).body(result.entry());
    }

    @GetMapping
    Diary.Page list(Principal member, @RequestHeader(name = "X-Expected-Handle", required = false) String expected,
            @RequestParam(required = false) String tmdbId, @RequestParam(required = false) String page,
            @RequestParam(required = false) String size) {
        return diary.list(owner(member, expected),
                tmdbId == null ? null : (int) positive(tmdbId, "tmdbId", Integer.MAX_VALUE),
                page == null ? 1 : (int) positive(page, "page", Integer.MAX_VALUE),
                size == null ? 20 : (int) positive(size, "size", 50));
    }

    @GetMapping("/{viewingId}")
    Diary.Viewing one(Principal member, @RequestHeader(name = "X-Expected-Handle", required = false) String expected,
                      @PathVariable String viewingId) {
        return diary.one(owner(member, expected), positive(viewingId, "viewingId", Long.MAX_VALUE));
    }

    @PatchMapping(value = "/{viewingId}", consumes = "application/json")
    Diary.Viewing edit(Principal member, @PathVariable String viewingId,
            @RequestHeader(name = "X-Expected-Handle", required = false) String expected,
            @RequestHeader(name = "X-Previous-Score-Tenths", required = false) String previous,
            @RequestBody(required = false) byte[] body) {
        return diary.edit(owner(member, expected), positive(viewingId, "viewingId", Long.MAX_VALUE),
                NewViewing.changes(body), previous);
    }

    @DeleteMapping("/{viewingId}")
    ResponseEntity<Void> delete(Principal member, @PathVariable String viewingId,
            @RequestHeader(name = "X-Expected-Handle", required = false) String expected) {
        diary.delete(owner(member, expected), positive(viewingId, "viewingId", Long.MAX_VALUE));
        return ResponseEntity.noContent().build();
    }

    private static long positive(String raw, String field, long max) {
        if (raw.matches("[1-9][0-9]{0,18}")) {
            try {
                long value = Long.parseLong(raw);
                if (value <= max) return value;
            } catch (NumberFormatException ignored) {
                // Overflow is reported as a field error.
            }
        }
        throw new NewViewing.Invalid(field, "Use a positive whole number up to " + max + ".");
    }

    @ExceptionHandler(NewViewing.Invalid.class)
    ResponseEntity<?> invalid(NewViewing.Invalid e) {
        return ResponseEntity.badRequest().body(Map.of("code", "INVALID_REQUEST",
                "message", "Check the highlighted fields.",
                "errors", List.of(Map.of("field", e.field, "message", e.getMessage()))));
    }

    @ExceptionHandler({ChangedSession.class, Diary.ScoreChanged.class, Diary.Missing.class, Diary.Conflict.class, Diary.Removed.class,
            FilmLookup.NotFound.class, FilmLookup.Offline.class, DataAccessException.class, TransactionException.class})
    ResponseEntity<?> failure(RuntimeException e) {
        if (e instanceof ChangedSession) return error(401, "SIGN_IN_REQUIRED", "Account changed. Sign in again.");
        if (e instanceof Diary.ScoreChanged) return error(409, "SCORE_CHANGED", "The saved score has changed.");
        if (e instanceof Diary.Missing) return error(404, "VIEWING_NOT_FOUND", "Viewing not found.");
        if (e instanceof FilmLookup.NotFound) return error(404, "FILM_NOT_FOUND", "Film not found.");
        if (e instanceof Diary.Conflict) return error(409, "SAVE_KEY_CONFLICT", "This save key was used for different input.");
        if (e instanceof Diary.Removed) return error(410, "VIEWING_REMOVED", "The original viewing has been deleted.");
        if (e instanceof DataAccessException data && data.getMostSpecificCause() instanceof java.sql.SQLException sql
                && "P4020".equals(sql.getSQLState()))
            return error(429, "DEMO_LIMIT", "This demo allows 20 logs. End the demo to start a fresh diary.");
        return error(503, "SAVE_UNAVAILABLE", "Diary temporarily unavailable. Try again.");
    }

    private static ResponseEntity<?> error(int status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("code", code, "message", message));
    }
}
