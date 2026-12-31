package com.celluloid.films;

import java.time.LocalDate;
import java.time.ZoneOffset;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/v1/films")
class Explore {
    private final Catalogue catalogue;
    private final JdbcTemplate db;
    private final JsonMapper json;
    Explore(Catalogue catalogue, JdbcTemplate db, JsonMapper json) {
        this.catalogue = catalogue;
        this.db = db;
        this.json = json;
    }

    // Persist the first successful pick for this UTC day across restarts and parallel instances.
    @GetMapping("/featured")
    synchronized Catalogue.Details featured() {
        var today = LocalDate.now(ZoneOffset.UTC);
        String sql = "SELECT film::text FROM daily_feature WHERE day=?";
        var saved = db.queryForList(sql, String.class, today);
        if (!saved.isEmpty()) return json.readValue(saved.getFirst(), Catalogue.Details.class);
        var film = catalogue.popular();
        db.update("INSERT INTO daily_feature VALUES (?,?::jsonb) ON CONFLICT DO NOTHING",
                today, json.writeValueAsString(film));
        return json.readValue(db.queryForObject(sql, String.class, today), Catalogue.Details.class);
    }

    @GetMapping("/collection")
    Catalogue.Collection collection(@RequestParam String shelf, @RequestParam(defaultValue="1") int page) {
        if (page < 1 || page > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return catalogue.collection(shelf, page);
    }

    @ExceptionHandler(FilmController.Invalid.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    void invalid() {}
    @ExceptionHandler({Catalogue.Missing.class, Catalogue.Unavailable.class})
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    void unavailable() {}
}
