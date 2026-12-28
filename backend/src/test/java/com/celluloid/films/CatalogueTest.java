package com.celluloid.films;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class CatalogueTest {
    private final Catalogue catalogue = new Catalogue(JsonMapper.builder().build(), "", 0);
    private final FilmController controller = new FilmController(catalogue);

    @Test
    void missingTokenFailsClosedWithoutReturningFakeResults() {
        assertThrows(Catalogue.Unavailable.class, catalogue::trending);
        assertThrows(Catalogue.Unavailable.class, () -> controller.search("Test", null, null));
        assertThrows(Catalogue.Unavailable.class, () -> controller.film("42"));
    }

    @Test
    void invalidInputFailsBeforeTheProviderIsCalled() {
        for (String title : new String[]{null, "  ", "a".repeat(201), "abc\ndef"}) {
            var failure = assertThrows(FilmController.Invalid.class, () -> controller.search(title, null, null));
            assertEquals("query", failure.field);
        }
        for (String value : new String[]{"-1", "0", "not-a-number", "999999999999999"}) {
            assertThrows(FilmController.Invalid.class, () -> controller.film(value));
            assertThrows(FilmController.Invalid.class, () -> controller.search("test", value, null));
            assertThrows(FilmController.Invalid.class, () -> controller.search("test", null, value));
        }
    }
}
