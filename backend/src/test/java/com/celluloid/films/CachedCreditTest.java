package com.celluloid.films;

import static org.junit.jupiter.api.Assertions.assertEquals;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class CachedCreditTest {
    @Test
    void oldCreditsRemainReadableAndNewLinksKeepTheirIds() {
        var json = JsonMapper.builder().build();
        var credits = json.readValue("""
                [{"name":"Jo Bell","role":"Director"},
                 {"name":"Mira Rose","role":"Lou","personId":8102}]
                """, Catalogue.Credit[].class);
        assertEquals(0, credits[0].personId());
        assertEquals(8102, credits[1].personId());
    }
}
