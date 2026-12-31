package com.celluloid.diary;

import com.celluloid.films.ProfileCatalogue;
import com.celluloid.films.ProfileCatalogue.Pick;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/v1/profiles")
class ProfileController {
    private final JdbcTemplate db;
    private final JsonMapper json;
    private final ProfileCatalogue catalogue;
    private final LibraryController library;
    private final TransactionTemplate transactions;
    private final boolean demo;

    ProfileController(JdbcTemplate db, JsonMapper json, ProfileCatalogue catalogue,
                      LibraryController library, TransactionTemplate transactions, Environment env) {
        this.db=db;
        this.json=json;
        this.catalogue=catalogue;
        this.library=library;
        this.transactions=transactions;
        demo=env.matchesProfiles("demo");
    }

    record Sharing(boolean stats, boolean activity, boolean films, boolean diary, boolean watchlist) {}
    record Settings(String name, String bio, String location, String website, String quote, String source,
                    String avatar, Pick cover, int focus, List<Pick> films, String reason,
                    List<Pick> directors, List<Pick> actors, Sharing share) {
        static Settings empty() {
            return new Settings("","","","","","","initial",null,50,List.of(),"",List.of(),List.of(),
                    new Sharing(false,false,false,false,false));
        }
    }
    record Save(String handle, long revision, boolean visible, String photo, Settings settings) {}
    record Row(long id, String handle, LocalDate joined, Instant nextRename, boolean visible,
               long revision, Settings settings, byte[] photo) {}
    record Line(int id, String title, Integer year, String image, LocalDate date, BigDecimal score) {}

    private static class Problem extends RuntimeException {
        final int status;
        Problem(int status, String message) { super(message); this.status=status; }
    }
    @ExceptionHandler(Problem.class)
    ResponseEntity<?> problem(Problem error) {
        return ResponseEntity.status(error.status).body(Map.of("message",error.getMessage()));
    }

    @GetMapping
    List<Map<String,Object>> search(@RequestParam String query) {
        if (demo) throw missing();
        String q=query.strip().toLowerCase(Locale.ROOT).replaceFirst("^@","");
        if (!q.matches("[a-z0-9_]{2,24}")) throw new Problem(400,"Enter at least two username characters.");
        return db.queryForList("""
            SELECT a.handle, a.profile_public AS visible,
                   CASE WHEN a.profile_public THEN p.settings->>'name' END AS name
            FROM accounts a LEFT JOIN member_profiles p ON p.owner_id=a.id
            WHERE left(a.handle,length(?))=? ORDER BY a.handle LIMIT 20
            """,q,q);
    }

    private static Problem missing() { return new Problem(404,"Profile unavailable."); }

    private Row load(String handle, Principal user) {
        if (demo && !user.getName().equals(handle)) throw missing();
        var found=db.query("""
            SELECT a.id,a.handle,(a.verified_at AT TIME ZONE 'UTC')::date AS joined,
                   a.renamed_at + interval '30 days' AS next_change,a.profile_public,
                   p.revision,p.settings,p.portrait
            FROM accounts a LEFT JOIN member_profiles p ON p.owner_id=a.id WHERE a.handle=?
            """,(rs,index)->{
                var settings=rs.getString("settings");
                var next=rs.getTimestamp("next_change");
                return new Row(rs.getLong("id"),rs.getString("handle"),rs.getDate("joined").toLocalDate(),
                        next==null?null:next.toInstant(),rs.getBoolean("profile_public"),rs.getLong("revision"),
                        settings==null?Settings.empty():json.readValue(settings,Settings.class),rs.getBytes("portrait"));
            },handle);
        if (found.isEmpty()) throw missing();
        return found.getFirst();
    }

    @GetMapping("/self/avatar")
    Map<String,String> avatar(Principal user, @RequestHeader("X-Expected-Handle") String expected) {
        checkOwner(user,expected);
        var row=load(expected,user);
        return Map.of("avatar",row.settings.avatar,"photo",row.photo==null?"":Portrait.data(row.photo));
    }

    @GetMapping("/{handle}")
    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    Map<String,Object> show(Principal user, @PathVariable String handle) {
        var row=load(handle,user);
        boolean owner=handle.equals(user.getName());
        Map<String,Object> response=new LinkedHashMap<>();
        response.put("handle",handle);
        response.put("owner",owner);
        response.put("visible",row.visible);
        if (!owner && !row.visible) return response;
        if (owner) {
            response.put("revision",row.revision);
            response.put("nextRename",row.nextRename);
        }
        response.put("joined",row.joined);
        response.put("settings",row.settings);
        response.put("photo",Portrait.data(row.photo));
        if (owner || row.settings.share.stats) {
            Map<Integer,Integer> counts=new HashMap<>();
            db.query("""
                SELECT f.tmdb_id,count(*) FROM viewings v JOIN films f ON v.film_id=f.id
                WHERE v.owner_id=? GROUP BY f.tmdb_id
                """,(org.springframework.jdbc.core.RowCallbackHandler)rs -> counts.put(rs.getInt(1),rs.getInt(2)),row.id);
            response.put("stats",ProfileInsights.from(library.titlesFor(row.id),counts));
        }
        if (owner || row.settings.share.activity) response.put("activity",diary(row.id,4,0));
        return response;
    }

    // Only title, date and overall score cross the sharing boundary. Never select notes or feelings.
    private List<Line> diary(long owner,int limit,int offset) {
        return db.query("""
                SELECT f.tmdb_id,f.title,f.release_year,f.poster_url,v.watched_on,r.score_tenths/10.0 AS score
                FROM viewings v JOIN films f ON f.id=v.film_id LEFT JOIN ratings r ON r.viewing_id=v.id
                WHERE v.owner_id=? ORDER BY v.watched_on DESC,v.created_at DESC,v.id DESC LIMIT ? OFFSET ?
                """,(rs,i)->new Line(rs.getInt(1),rs.getString(2),rs.getObject(3,Integer.class),
                rs.getString(4),rs.getDate(5).toLocalDate(),rs.getBigDecimal(6)),owner,limit,offset);
    }

    @GetMapping("/{handle}/shared/{section}")
    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    List<Line> section(Principal user, @PathVariable String handle, @PathVariable String section,
                       @RequestParam(defaultValue="0") int page) {
        var row=load(handle,user);
        if (page<0 || page>100000 || !row.visible || demo) throw missing();
        Sharing share=row.settings.share;
        if ("diary".equals(section) && share.diary) return diary(row.id,24,page*24);
        boolean list="watchlist".equals(section);
        if (!(list && share.watchlist || "films".equals(section) && share.films)) throw missing();
        return library.titlesFor(row.id).stream().filter(t -> list ? t.queued()!=null : t.added()!=null)
                .sorted(Comparator.comparing((LibraryController.Title t) -> list?t.queued():t.added()).reversed())
                .skip(page*24L).limit(24).map(t -> new Line(t.tmdbId(),t.title(),t.releaseYear(),t.posterUrl(),
                    null,list?null:t.score())).toList();
    }

    private static void checkOwner(Principal member,String expected) {
        if (!member.getName().equals(expected)) throw new Problem(409,"Account changed. Reload your profile.");
    }
    private static String text(String value,int max) {
        if (value==null || value.length()>max || value.indexOf(0)>=0)
            throw new Problem(400,"Check the length of your profile fields.");
        return value.strip();
    }

    private static String website(String value) {
        var url=text(value,240);
        if (url.isEmpty()) return "";
        try {
            var uri=URI.create(url);
            if ("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getRawUserInfo()==null)
                return uri.toASCIIString();
        } catch (IllegalArgumentException ignored) {}
        throw new Problem(400,"Enter a valid HTTPS website.");
    }

    private Pick resolve(String kind, Pick input, List<Pick> saved) {
        if (input==null || input.id()<1) throw new Problem(400,"Check your selections.");
        return saved.stream().filter(p->p.id()==input.id()).findFirst().orElseGet(()->catalogue.pick(kind,input.id()));
    }

    private List<Pick> resolve(String kind,List<Pick> input,List<Pick> saved) {
        if (input==null || input.size()>6 || input.contains(null) || input.stream().map(Pick::id).distinct().count()!=input.size())
            throw new Problem(400,"Choose up to six different favourites.");
        return input.stream().map(p->resolve(kind,p,saved)).toList();
    }

    private Settings validate(Settings s,Settings old) {
        if (s==null || s.share==null || s.focus<0 || s.focus>100 || s.avatar==null ||
            !Set.of("initial","dusk","moon","frame","photo").contains(s.avatar)) throw new Problem(400,"Check your profile settings.");
        var saved=new ArrayList<>(old.films);
        if (old.cover!=null) saved.add(old.cover);
        var cover=s.cover==null?null:resolve("film",s.cover,saved);
        if (cover!=null && cover.backdrop()==null) throw new Problem(400,"Choose a film with a backdrop.");
        return new Settings(text(s.name,50),text(s.bio,300),text(s.location,80),website(s.website),
                text(s.quote,200),text(s.source,100),s.avatar,cover,s.focus,resolve("film",s.films,saved),
                s.films.isEmpty()?"":text(s.reason,280),resolve("directors",s.directors,old.directors),
                resolve("actors",s.actors,old.actors),demo?Settings.empty().share:s.share);
    }

    @PutMapping(consumes="application/json")
    void save(Principal user, @RequestHeader("X-Expected-Handle") String expected, HttpServletRequest req)
            throws IOException {
        checkOwner(user,expected);
        byte[] data=req.getInputStream().readNBytes(320001);
        if (data.length>320000) throw new Problem(413,"Choose a smaller photo.");
        Save body;
        try { body=json.readValue(data,Save.class); }
        catch (tools.jackson.core.JacksonException error) { throw new Problem(400,"Invalid profile."); }
        if (body==null || body.handle==null || !body.handle.matches("[a-z0-9_]{3,24}"))
            throw new Problem(400,"Use 3–24 lowercase letters, numbers or underscores.");
        var old=load(expected,user);
        if (body.revision!=old.revision) throw conflict();
        boolean rename=!expected.equals(body.handle);
        if (demo && (body.visible || rename)) throw new Problem(403,"Demo profiles stay private.");
        if (rename && old.nextRename!=null && old.nextRename.isAfter(Instant.now()))
            throw new Problem(409,"You can change your username once every 30 days.");
        var settings=validate(body.settings,old.settings);
        byte[] photo;
        try {
            photo=!"photo".equals(settings.avatar)?null:
                    Objects.equals(body.photo,Portrait.data(old.photo))?old.photo:Portrait.clean(body.photo);
        } catch (IllegalArgumentException ex) { throw new Problem(400,"Choose a valid profile photo."); }
        if ("photo".equals(settings.avatar) && photo==null) throw new Problem(400,"Choose a photo.");
        try {
            transactions.executeWithoutResult(status -> {
                int changed=db.update("""
                    UPDATE accounts SET profile_public=?, handle=?, renamed_at=CASE WHEN ? THEN now() ELSE renamed_at END
                    WHERE id=? AND handle=?
                    """,body.visible,body.handle,rename,old.id,expected);
                if (changed!=1) throw conflict();
                int written=db.update("""
                    INSERT INTO member_profiles(owner_id,settings,portrait,revision) VALUES (?,?::jsonb,?,1)
                    ON CONFLICT(owner_id) DO UPDATE SET settings=excluded.settings,portrait=excluded.portrait,
                      revision=member_profiles.revision+1 WHERE member_profiles.revision=?
                    """,old.id,json.writeValueAsString(settings),photo,body.revision);
                if (written!=1) throw conflict();
            });
        } catch (DuplicateKeyException e) { throw new Problem(409,"That username is reserved. Try another."); }
        if (rename) req.getSession().invalidate();
    }

    private static Problem conflict() { return new Problem(409,"Profile changed elsewhere. Reload before saving."); }
}
