package com.celluloid.films;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.util.UriUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Service
final class Catalogue {
    private static final int CHUNK = 20;
    private static final int MAX_PAGES = 500;
    private static final String TMDB = "https://api.themoviedb.org/3";
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final JsonMapper mapper;
    private final String origin;
    private final String bearer;

    Catalogue(JsonMapper mapper, @Value("${TMDB_READ_TOKEN:}") String token,
              @Value("${celluloid.catalogue.test.port:0}") int port) {
        this.mapper = mapper;
        // Playwright uses a loopback provider. A real token must never reach that server.
        origin = port == 0 ? TMDB : "http://127.0.0.1:" + port + "/3";
        bearer = port == 0 ? token.strip() : "fixture-only";
    }

    record Film(int tmdbId, String title, Integer releaseYear, String posterUrl) {}
    record Page(List<Film> items, int page, boolean hasMore) {}
    record Credit(String name, String role) {}
    record Details(int tmdbId, String title, Integer releaseYear, String posterUrl, String backdropUrl,
                   Integer runtimeMinutes, String synopsis, List<String> genres,
                   List<Credit> credits, List<Film> related) {}
    static final class Unavailable extends RuntimeException {}
    static final class Missing extends RuntimeException {}

    private static long deadline() {
        return System.nanoTime() + TimeUnit.SECONDS.toNanos(4);
    }

    Page search(String query, int page, int size) {
        long deadline = deadline();
        int offset = (page - 1) * size;
        if (offset >= CHUNK * MAX_PAGES) return new Page(List.of(), page, false);
        int start = offset / CHUNK + 1;
        int skip = offset % CHUNK;
        String encoded = UriUtils.encode(query, StandardCharsets.UTF_8);
        List<Film> films = new ArrayList<>();
        boolean more = false;
        for (int n = start; n <= MAX_PAGES; n++) {
            var data = get("/search/movie?include_adult=false&language=en-US&query=" + encoded + "&page=" + n,
                    deadline, false);
            var results = results(data);
            var pages = data.path("total_pages");
            if (!pages.isInt() || pages.intValue() < 0) throw new Unavailable();
            int i = 0;
            for (JsonNode item : results) {
                if (i++ < skip || adult(item)) continue;
                if (films.size() == size) return new Page(films, page, true);
                films.add(summary(item));
            }
            skip = 0;
            more = n < Math.min(MAX_PAGES, pages.intValue());
            if (!more || n * CHUNK >= offset + size || results.isEmpty()) break;
        }
        return new Page(films, page, !films.isEmpty() && more);
    }

    Page trending() {
        var data = get("/trending/movie/week?language=en-US", deadline(), false);
        return new Page(list(results(data), 0, 12), 1, false);
    }

    Details details(int id) {
        var data = get("/movie/" + id + "?language=en-US&append_to_response=credits,recommendations",
                deadline(), true);
        if (adult(data)) throw new Missing();
        Film film = summary(data);
        if (film.tmdbId() != id) throw new Unavailable();
        List<String> genres = new ArrayList<>();
        for (var genre : data.path("genres")) {
            String name = text(genre, "name");
            if (name != null) genres.add(name);
        }
        List<Credit> credits = new ArrayList<>();
        var people = data.path("credits");
        for (var person : people.path("crew")) {
            String name = text(person, "name");
            if (name != null && "Director".equals(text(person, "job"))) credits.add(new Credit(name, "Director"));
        }
        int actors = 0;
        for (var person : people.path("cast")) {
            String name = text(person, "name");
            if (name == null) continue;
            String role = text(person, "character");
            credits.add(new Credit(name, role == null ? "Cast" : role));
            if (++actors == 6) break;
        }
        int runtime = data.path("runtime").intValue(0);
        return new Details(id, film.title(), film.releaseYear(), film.posterUrl(),
                image(data, "backdrop_path", "w1280"), runtime > 0 ? runtime : null,
                text(data, "overview"), genres, credits, list(data.path("recommendations").path("results"), id, 6));
    }

    private static JsonNode results(JsonNode page) {
        if (!page.path("results").isArray()) throw new Unavailable();
        return page.path("results");
    }

    private static List<Film> list(JsonNode rows, int exclude, int limit) {
        List<Film> films = new ArrayList<>();
        if (rows.isArray()) for (var entry : rows) {
            if (adult(entry) || entry.path("id").intValue(0) == exclude) continue;
            films.add(summary(entry));
            if (films.size() == limit) break;
        }
        return films;
    }

    private static boolean adult(JsonNode row) {
        return row.path("adult").booleanValue(false);
    }

    private static Film summary(JsonNode row) {
        int id = row.path("id").intValue(0);
        String title = text(row, "title");
        if (title == null) title = text(row, "original_title");
        if (id <= 0 || title == null) throw new Unavailable();
        String date = text(row, "release_date");
        Integer year = date != null && date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") && !date.startsWith("0000")
                ? Integer.valueOf(date.substring(0, 4)) : null;
        return new Film(id, title, year, image(row, "poster_path", "w500"));
    }

    private static String image(JsonNode data, String key, String size) {
        String path = text(data, key);
        return path != null && path.matches("/[A-Za-z0-9_-]+[.](jpg|png|webp)")
                ? "https://image.tmdb.org/t/p/" + size + path : null;
    }

    private static String text(JsonNode data, String key) {
        JsonNode value = data.path(key);
        return value.isString() && !value.asString().isBlank() ? value.asString().strip() : null;
    }

    // One deadline covers all pages, connection setup and the entire response body.
    private JsonNode get(String path, long deadline, boolean detail) {
        long remaining = deadline - System.nanoTime();
        if (bearer.isBlank() || remaining <= 0) throw new Unavailable();
        try {
            var request = HttpRequest.newBuilder(URI.create(origin + path))
                    .timeout(Duration.ofNanos(remaining)).header("Authorization", "Bearer " + bearer)
                    .header("Accept", "application/json").GET().build();
            var call = client.sendAsync(request, HttpResponse.BodyHandlers.ofByteArray());
            HttpResponse<byte[]> reply;
            try {
                reply = call.get(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
            } catch (TimeoutException | InterruptedException ex) {
                call.cancel(true);
                if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
                throw new Unavailable();
            }
            if (detail && reply.statusCode() == 404) throw new Missing();
            if (reply.statusCode() != 200) throw new Unavailable();
            var body = mapper.readTree(reply.body());
            if (body == null || !body.isObject()) throw new Unavailable();
            return body;
        } catch (ExecutionException | IllegalArgumentException | tools.jackson.core.JacksonException ignored) {
            throw new Unavailable();
        }
    }
}
