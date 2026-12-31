package com.celluloid.films;

import org.springframework.stereotype.Service;

/** Only public catalogue fields can become a local film record. */
@Service
public class FilmLookup {
    public record Snapshot(int tmdbId, String title, Integer year, String poster, Integer minutes, String metadata) {}
    public static final class NotFound extends RuntimeException {}
    public static final class Offline extends RuntimeException {}

    private final Catalogue catalogue;

    FilmLookup(Catalogue catalogue) {
        this.catalogue = catalogue;
    }

    public Snapshot fetch(int tmdbId) {
        try {
            var film = catalogue.details(tmdbId);
            return new Snapshot(tmdbId, film.title(), film.releaseYear(), film.posterUrl(), film.runtimeMinutes(), catalogue.metadata(film));
        } catch (Catalogue.Missing e) {
            throw new NotFound();
        } catch (Catalogue.Unavailable e) {
            throw new Offline();
        }
    }
}
