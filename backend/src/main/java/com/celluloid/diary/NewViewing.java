package com.celluloid.diary;

import java.math.BigDecimal;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

record NewViewing(int tmdbId, LocalDate date, Integer tenths, String note, String mood, String format, String cut, Breakdown breakdown) {
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS,
                    DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();
    private static final Set<String> FIELDS = Set.of("tmdbId", "watchedOn", "score", "aspects", "note", "mood", "format", "cut");

    static final class Invalid extends RuntimeException {
        final String field;
        Invalid(String field, String message) {
            super(message);
            this.field = field;
        }
    }

    static UUID key(String raw) {
        if (raw != null && raw.matches("(?i)[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")) return UUID.fromString(raw);
        throw new Invalid("Idempotency-Key", "Supply one UUID for this save.");
    }

    private static JsonNode fields(byte[] body, Set<String> allowed) {
        JsonNode node;
        try {
            node = body == null ? null : JSON.readTree(body);
        } catch (JacksonException ex) {
            throw new Invalid("body", "Check the JSON fields.");
        }
        if (node == null || !node.isObject() || node.isEmpty() || !allowed.containsAll(node.propertyNames())) {
            throw new Invalid("body", "Supply only the allowed viewing fields.");
        }
        return node;
    }

    static NewViewing parse(byte[] body) {
        JsonNode node = fields(body, FIELDS);
        if (!node.path("tmdbId").isInt() || node.path("tmdbId").intValue() <= 0) {
            throw new Invalid("tmdbId", "Select a film.");
        }
        var breakdown = Breakdown.parse(node);
        return new NewViewing(node.path("tmdbId").intValue(), date(node), breakdown == null ? score(node.get("score")) : Integer.valueOf(breakdown.tenths()),
                optional(node, "note", 4000), optional(node, "mood", 80),
                optional(node, "format", 80), optional(node, "cut", 100), breakdown);
    }

    // A present null clears a value. Missing properties must survive a partial update.
    record Changes(Set<String> supplied, LocalDate date, Integer tenths, String note, String mood,
                   String format, String cut, Breakdown breakdown) {}

    static Changes changes(byte[] body) {
        JsonNode node = fields(body, Set.of("watchedOn", "score", "aspects", "note", "mood", "format", "cut"));
        var breakdown = Breakdown.parse(node);
        return new Changes(Set.copyOf(node.propertyNames()), node.has("watchedOn") ? date(node) : null,
                breakdown == null ? score(node.get("score")) : Integer.valueOf(breakdown.tenths()), optional(node, "note", 4000), optional(node, "mood", 80),
                optional(node, "format", 80), optional(node, "cut", 100), breakdown);
    }

    private static LocalDate date(JsonNode node) {
        String day = node.path("watchedOn").asString("");
        LocalDate date;
        try {
            if (!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || day.startsWith("0000")) {
                throw new Invalid("watchedOn", "Choose a valid date.");
            }
            date = LocalDate.parse(day);
        } catch (DateTimeParseException e) {
            throw new Invalid("watchedOn", "Choose a valid date.");
        }
        return date;
    }

    private static String optional(JsonNode node, String field, int max) {
        JsonNode raw = node.get(field);
        if (raw == null || raw.isNull()) return null;
        if (!raw.isString() || raw.asString().contains("\0") || raw.asString().length() > max) {
            throw new Invalid(field, "Enter up to " + max + " characters.");
        }
        var value = raw.asString().strip();
        return value.isEmpty() ? null : value;
    }

    static Integer score(JsonNode raw) {
        if (raw == null || raw.isNull()) return null;
        if (raw.isNumber()) {
            BigDecimal value = raw.decimalValue();
            if (value.signum() >= 0 && value.compareTo(BigDecimal.TEN) <= 0
                    && value.stripTrailingZeros().scale() <= 1) return value.movePointRight(1).intValueExact();
        }
        throw new Invalid("score", "Use a score from 0 to 10 in tenths.");
    }

    String fingerprint() {
        // Canonical typed fields, independent of JSON key order or omitted optional fields.
        Object[] fields = {tmdbId, date.toString(), tenths, note, mood, format, cut, "PRIVATE"};
        if (breakdown != null) fields = new Object[]{fields, breakdown.key()};
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(JSON.writeValueAsBytes(fields)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
