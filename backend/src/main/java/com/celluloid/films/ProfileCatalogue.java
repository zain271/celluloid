package com.celluloid.films;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/people")
public class ProfileCatalogue {
    private final Catalogue source;
    private final Cache<Integer, Pick> films = cache();
    private final Cache<Integer, Catalogue.Biography> people = cache();

    ProfileCatalogue(Catalogue source) { this.source = source; }

    private static <T> Cache<Integer,T> cache() {
        return Caffeine.newBuilder().maximumSize(256).expireAfterWrite(Duration.ofMinutes(30)).build();
    }

    // Save only data supplied by the catalogue. Stored snapshots work even during outages.
    public record Pick(int id, String name, String image, String backdrop, Integer year) {}

    @GetMapping
    List<Catalogue.Artist> search(@RequestParam String query) {
        if (query.isBlank() || query.length()>100 || query.chars().anyMatch(Character::isISOControl))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try { return source.people(query.strip()); }
        catch (Catalogue.Unavailable e) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE); }
    }

    private final Cache<Integer, Catalogue.Portraits> portraits = cache();

    @GetMapping("/credits/{id}")
    Catalogue.Portraits credits(@PathVariable int id) {
        if (id<1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try { return portraits.get(id, source::portraits); }
        catch (Catalogue.Missing e) { throw new ResponseStatusException(HttpStatus.NOT_FOUND); }
        catch (Catalogue.Unavailable e) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE); }
    }

    @GetMapping("/{id}")
    Catalogue.Biography biography(@PathVariable int id) {
        if (id<1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try { return people.get(id, source::biography); }
        catch (Catalogue.Missing e) { throw new ResponseStatusException(HttpStatus.NOT_FOUND); }
        catch (Catalogue.Unavailable e) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE); }
    }

    @GetMapping("/pick/{kind}/{id}")
    public Pick pick(@PathVariable String kind, @PathVariable int id) {
        if (id<1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if ("film".equals(kind)) {
            try {
                return films.get(id, key -> {
                    var f = source.details(key);
                    return new Pick(key, f.title(), f.posterUrl(), f.backdropUrl(), f.releaseYear());
                });
            } catch (Catalogue.Missing e) { throw new ResponseStatusException(HttpStatus.NOT_FOUND); }
            catch (Catalogue.Unavailable e) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE); }
        }
        var data = biography(id);
        if (!(("directors".equals(kind) && !data.directed().isEmpty()) ||
              ("actors".equals(kind) && !data.acted().isEmpty())))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return new Pick(id, data.person().name(), data.person().image(), null, null);
    }
}
