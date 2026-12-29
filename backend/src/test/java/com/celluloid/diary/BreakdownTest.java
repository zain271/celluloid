package com.celluloid.diary;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class BreakdownTest {
    private NewViewing create(String aspects) {
        return NewViewing.parse(("{\"tmdbId\":1,\"watchedOn\":\"2026-12-29\",\"aspects\":" + aspects + "}")
                .getBytes(StandardCharsets.UTF_8));
    }

    @Test void exactRoundingAndZero() {
        assertEquals(86, create("{\"impact\":9,\"story\":8}").tenths());
        assertEquals(50, create("{\"impact\":9,\"story\":0}").tenths());
        assertEquals(0, create("{\"acting\":0}").tenths());
        assertEquals(91, create("{\"direction\":9,\"acting\":9.1}").tenths());
        var high = create("""
                {"impact":10,"story":10,"direction":10,"cinematography":10,"acting":10,"sound":9.9}
                """);
        assertEquals(100, high.tenths());
        assertEquals(99, high.breakdown().values().get("sound"));
    }

    @Test void validatesAndPreservesIdentity() {
        for (var input : new String[]{"{}", "null","[]","{\"acting\":null}","{\"story\":false}",
                "{\"sound\":10.1}", "{\"story\":-1}", "{\"story\":8.01}", "{\"impact\":\"9\"}",
                "{\"genre\":9}", "{\"story\":1,\"story\":1}", "{\"impact\":4},\"score\":4"}) {
            assertThrows(NewViewing.Invalid.class, () -> create(input));
        }
        var first = create("{\"impact\":8,\"story\":8}");
        assertEquals(first.fingerprint(), create("{\"story\":8.0,\"impact\":8}").fingerprint());
        assertNotEquals(first.fingerprint(), create("{\"acting\":8}").fingerprint());
    }
}
