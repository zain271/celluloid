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
    record Credit(String name, String role, Integer personId) {
        Credit {
            // Phase 2 daily features predate person links.
            if (personId == null) personId = 0;
        }
    }
    record Details(int tmdbId, String title, Integer releaseYear, String posterUrl, String backdropUrl,
                   Integer runtimeMinutes, String synopsis, List<String> genres,
                   List<Credit> credits, List<Film> related, Metadata metadata) {}
    record Metadata(String originalTitle, String releaseDate, String language, List<String> countries,
                    List<String> genres, List<String> directors, List<String> actors, Double average, int votes,
                    String backdrop, List<Artist> artists) {}

    String metadata(Details film) {
        return mapper.writeValueAsString(film.metadata());
    }

    Details popular() {
        var films = list(results(get("/movie/popular?language=en-US&page=1", deadline(), false)), 0, 1);
        if (films.isEmpty()) throw new Unavailable();
        return details(films.getFirst().tmdbId());
    }

    record Collection(List<Film> items, int page, boolean hasMore, String art) {}
    Collection collection(String shelf, int page) {
        String path = switch(shelf) {
            case "trending" -> "/trending/movie/week?language=en-US";
            default -> {
                if (!shelf.matches("28|12|16|35|80|99|18|10751|14|36|27|10402|9648|10749|878|10770|53|10752|37"))
                    throw new FilmController.Invalid("shelf", "Select a collection.");
                yield "/discover/movie?include_adult=false&language=en-US&sort_by=popularity.desc&with_genres=" + shelf;
            }
        };
        var data = get(path + "&page=" + page, deadline(), false);
        var rows = results(data);
        String art = null;
        for (var item : rows) {
            if (!adult(item)) art = image(item,"backdrop_path","w780");
            if (art != null) break;
        }
        return new Collection(list(rows, 0, 20), page, page < Math.min(500,data.path("total_pages").intValue(1)), art);
    }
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
        var artists = new ArrayList<Artist>();
        for (var person : people.path("crew")) {
            String name = text(person, "name");
            if (name != null && "Director".equals(text(person, "job"))) {
                credits.add(new Credit(name, "Director", person.path("id").intValue(0)));
                if (person.path("id").intValue(0)>0 && !adult(person)) artists.add(artist(person));
            }
        }
        var actors = new ArrayList<String>();
        for (var person : people.path("cast")) {
            String name = text(person, "name");
            if (name == null) continue;
            actors.add(name);
            if (actors.size()<=24 && person.path("id").intValue(0)>0 && !adult(person)) artists.add(artist(person));
            if (actors.size() > 6) continue;
            String role = text(person, "character");
            credits.add(new Credit(name, role == null ? "Cast" : role, person.path("id").intValue(0)));
        }
        var countries = new ArrayList<String>();
        for (var country : data.path("production_countries")) {
            var name = text(country,"name");
            if (name != null) countries.add(name);
        }
        int runtime = data.path("runtime").intValue(0);
        int votes = data.path("vote_count").intValue(0);
        var metadata = new Metadata(text(data,"original_title"), text(data,"release_date"), text(data,"original_language"),
                countries, genres, credits.stream().filter(c -> c.role().equals("Director")).map(Credit::name).toList(),
                actors, votes > 0 && data.path("vote_average").isNumber() ? data.path("vote_average").doubleValue() : null, votes,
                image(data,"backdrop_path","w1280"), artists);
        return new Details(id, film.title(), film.releaseYear(), film.posterUrl(),
                image(data, "backdrop_path", "w1280"), runtime > 0 ? runtime : null,
                text(data, "overview"), genres, credits, list(data.path("recommendations").path("results"), id, 6), metadata);
    }

    record Artist(int id, String name, String image, String department) {}
    record Portraits(List<Artist> directors, List<Artist> actors) {}

    Portraits portraits(int id) {
        var data = get("/movie/" + id + "?language=en-US&append_to_response=credits", deadline(), true);
        if (adult(data)) throw new Missing();
        if (data.path("id").intValue(0) != id) throw new Unavailable();
        var credits = data.path("credits");
        return new Portraits(credited(credits.path("crew"), true), credited(credits.path("cast"), false));
    }

    private List<Artist> credited(JsonNode credits, boolean directors) {
        var results = new ArrayList<Artist>();
        for (var item : credits) {
            if (directors && !"Director".equals(text(item,"job"))) continue;
            if (item.path("id").intValue(0)>0 && text(item,"name")!=null && !adult(item))
                results.add(artist(item));
        }
        return List.copyOf(results);
    }

    record Biography(Artist person, String biography, List<Film> directed, List<Film> acted) {}

    private Artist artist(JsonNode node) {
        int id = node.path("id").intValue(0);
        String name = text(node, "name");
        if (id < 1 || name == null || adult(node)) throw new Missing();
        return new Artist(id, name, image(node, "profile_path", "w185"), text(node, "known_for_department"));
    }

    List<Artist> people(String query) {
        var data = get("/search/person?include_adult=false&language=en-US&query=" +
                UriUtils.encode(query, StandardCharsets.UTF_8), deadline(), false);
        var artists = new ArrayList<Artist>();
        for (var item : results(data)) {
            if (!adult(item) && text(item,"name") != null && item.path("id").intValue(0)>0)
                artists.add(artist(item));
        }
        return artists;
    }

    Biography biography(int id) {
        var data = get("/person/" + id + "?language=en-US&append_to_response=movie_credits", deadline(), true);
        Artist person = artist(data);
        if (person.id()!=id) throw new Unavailable();
        var credits = data.path("movie_credits");
        if (!credits.isObject()) throw new Unavailable();
        return new Biography(person, text(data,"biography"),
                filmography(credits.path("crew"), true), filmography(credits.path("cast"), false));
    }

    private static List<Film> filmography(JsonNode rows, boolean directing) {
        var found = new java.util.LinkedHashMap<Integer,Film>();
        for (var row : rows) {
            if (adult(row) || (directing && !"Director".equals(text(row,"job")))) continue;
            if (row.path("id").intValue(0)<1 || text(row,"title")==null) continue;
            Film film = summary(row);
            found.putIfAbsent(film.tmdbId(), film);
        }
        return new ArrayList<>(found.values());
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
