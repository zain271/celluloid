package com.celluloid.diary;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class ProfileInsightsTest {
    private LibraryController.Title title(int id, Integer runtime, Integer score, boolean queued) {
        var meta = JsonMapper.builder().build().readTree("""
                {"directors":["Example Director"],"genres":["Drama","Thriller"],
                 "actors":["Mira Rose","Mira Rose"]}
                """);
        return new LibraryController.Title(id, "Film", 1994, null, runtime, meta, false,
                queued ? null : Instant.EPOCH, queued ? Instant.EPOCH : null, false, null, false,
                score == null ? null : BigDecimal.valueOf(score), null, null, null);
    }

    @Test
    void oneFilmPerTitleAndOneRuntimePerViewing() {
        var result = ProfileInsights.from(List.of(title(1,91,9,false),title(2,100,0,false),
                title(3,null,6,false),title(4,70,null,true)),Map.of(1,3,3,2));
        assertEquals(3, result.films());
        assertEquals(5, result.entries());
        assertEquals(373, result.minutes());
        assertEquals(2, result.unknown());
        assertEquals(5.0, result.average());
        assertEquals(new ProfileInsights.Count("Mira Rose",3), result.actor());
        assertEquals(3, result.best().rated());
        assertEquals("1990s", result.decade().name());
        assertEquals(3, result.genres().getFirst().count());
    }

    @Test
    void actorCanComeFromAnyCastPositionAndLegacyTitlesNeedNoCast() {
        var mapper = JsonMapper.builder().build();
        var other = new LibraryController.Title(2, "Other", 2024, null, 80,
                mapper.readTree("{\"actors\":[\"Ada\",\"Mira Rose\"]}"),
                false, Instant.EPOCH, null, false, null, false, null, null, null, null);
        var legacy = new LibraryController.Title(3, "Old entry", 2023, null, 90,
                mapper.readTree("{}"), false, Instant.EPOCH, null, false, null, false, null, null, null, null);
        var result = ProfileInsights.from(List.of(title(1,91,null,false),other,legacy),Map.of());
        assertEquals(new ProfileInsights.Count("Mira Rose",2), result.actor());
        assertEquals("2020s", result.decade().name());
        assertNull(ProfileInsights.from(List.of(legacy),Map.of()).actor());
    }

    @Test
    void unratedAndMissingDataDoNotBecomeZero() {
        var result = ProfileInsights.from(List.of(title(1,null,null,false)),Map.of(1,5));
        assertEquals(5,result.unknown());
        assertNull(result.average());
        assertNull(result.best());
        assertEquals(1,result.director().count());
        var empty = ProfileInsights.from(List.of(),Map.of());
        assertNull(empty.decade());
        assertNull(empty.actor());
        assertTrue(empty.genres().isEmpty());
    }
}
