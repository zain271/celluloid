package com.celluloid.diary;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class NewViewingTest {
    private NewViewing read(String extra) {
        return NewViewing.parse(("{\"tmdbId\":70002,\"watchedOn\":\"2024-02-29\"" + extra + "}")
                .getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void keepsNullDifferentFromZeroAndStoresExactTenths() {
        assertNull(read("").tenths());
        assertNull(read(",\"score\":null").tenths());
        assertEquals(0, read(",\"score\":0").tenths());
        assertEquals(89, read(",\"score\":8.9").tenths());
        assertEquals(100, read(",\"score\":10").tenths());
        assertEquals("2024-02-29",read("").date().toString());
    }

    @Test
    void rejectsOverprecisionCoercionAndExtraFields() {
        for (String value : new String[]{"8.99", "9.00000000000000001", "-0.1", "10.1", "false", "\"9.1\""}) {
            assertThrows(NewViewing.Invalid.class, () -> read(",\"score\":" + value));
        }
        for (String extra : new String[]{",\"ownerId\":7",",\"tmdbId\":70001",",\"mood\":123"}) {
            assertThrows(NewViewing.Invalid.class, () -> read(extra));
        }
        assertThrows(NewViewing.Invalid.class, () -> NewViewing.key("1-1-1-1-1"));
    }

    @Test
    void identicalIntentHasOneFingerprint() {
        assertEquals(read("").fingerprint(),read(",\"score\":null,\"note\":\"  \"").fingerprint());
        assertEquals(read(",\"score\":9").fingerprint(),read(",\"score\":9.0").fingerprint());
        assertNotEquals(read("").fingerprint(),read(",\"score\":0").fingerprint());
        assertNotEquals(read("").fingerprint(),read(",\"cut\":\"Festival\"").fingerprint());
    }
}
