package com.celluloid.films;

import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/films")
class FilmController {
    private final Catalogue catalogue;

    FilmController(Catalogue catalogue) {
        this.catalogue = catalogue;
    }

    @GetMapping
    Catalogue.Page search(@RequestParam(required = false) String query,
                          @RequestParam(required = false) String page,
                          @RequestParam(required = false) String size) {
        String title = query == null ? "" : query.strip();
        if (title.isEmpty() || title.length() > 200 || title.chars().anyMatch(Character::isISOControl)) {
            throw new Invalid("query", "Enter a film title of up to 200 characters.");
        }
        int number = page == null ? 1 : positive(page, "page", 10000);
        int count = size == null ? 20 : positive(size, "size", 50);
        return catalogue.search(title, number, count);
    }

    @GetMapping("/trending")
    Catalogue.Page trending() {
        return catalogue.trending();
    }

    @GetMapping("/{tmdbId}")
    Catalogue.Details film(@PathVariable String tmdbId) {
        return catalogue.details(positive(tmdbId, "tmdbId", Integer.MAX_VALUE));
    }

    private static int positive(String raw, String field, int max) {
        try {
            int value = Integer.parseInt(raw);
            if (value > 0 && value <= max) return value;
        } catch (NumberFormatException ignored) {
            // The same field error covers malformed, negative and overflowing values.
        }
        throw new Invalid(field, "Use a whole number between 1 and " + max + ".");
    }

    static final class Invalid extends RuntimeException {
        final String field;
        Invalid(String field, String message) {
            super(message);
            this.field = field;
        }
    }

    @ExceptionHandler(Invalid.class)
    ResponseEntity<?> invalid(Invalid e) {
        return ResponseEntity.badRequest().body(Map.of("code", "INVALID_REQUEST",
                "message", "Check the highlighted fields.",
                "errors", List.of(Map.of("field", e.field, "message", e.getMessage()))));
    }

    @ExceptionHandler(Catalogue.Missing.class)
    ResponseEntity<?> missing() {
        return ResponseEntity.status(404).body(Map.of("code", "FILM_NOT_FOUND", "message", "Film not found."));
    }

    @ExceptionHandler(Catalogue.Unavailable.class)
    ResponseEntity<?> unavailable() {
        return ResponseEntity.status(503).body(Map.of("code", "CATALOGUE_UNAVAILABLE",
                "message", "Film search is temporarily unavailable."));
    }
}
