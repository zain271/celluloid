package com.celluloid.diary;

import java.math.BigDecimal;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// Revision 1. Inputs are integer tenths. A missing rating is represented by no Breakdown.
record Breakdown(Map<String, Integer> values) {
    private static final Map<String, Integer> WEIGHTS = Map.of(
            "impact", 25, "story", 20, "direction", 15, "cinematography", 15, "acting", 15, "sound", 10);
    private static final JsonMapper JSON = JsonMapper.builder().build();

    Breakdown {
        values = Map.copyOf(values);
        if (values.isEmpty() || !WEIGHTS.keySet().containsAll(values.keySet())
                || values.values().stream().anyMatch(v -> v < 0 || v > 100)) throw invalid();
    }

    private static NewViewing.Invalid invalid() {
        return new NewViewing.Invalid("aspects", "Supply one to six aspect scores and omit the overall score.");
    }

    static Breakdown parse(JsonNode body) {
        if (!body.has("aspects")) return null;
        var node = body.get("aspects");
        if (body.has("score") || !node.isObject()) throw invalid();
        var entries = new TreeMap<String, Integer>();
        for (String key : node.propertyNames()) {
            if (!WEIGHTS.containsKey(key) || node.get(key).isNull()) throw invalid();
            entries.put(key, NewViewing.score(node.get(key)));
        }
        return new Breakdown(entries);
    }

    static Breakdown stored(String json) {
        if (json == null) return null;
        var node = JSON.readTree(json);
        var entries = new TreeMap<String, Integer>();
        for (String key : node.propertyNames()) entries.put(key, node.get(key).intValue());
        return new Breakdown(entries);
    }

    int tenths() {
        int sum = 0, total = 0;
        for (var item : values.entrySet()) {
            int weight = WEIGHTS.get(item.getKey());
            sum += weight * item.getValue();
            total += weight;
        }
        return (2 * sum + total) / (2 * total);
    }

    Map<String, BigDecimal> scores() {
        var scores = new TreeMap<String, BigDecimal>();
        values.forEach((key,value) -> scores.put(key, BigDecimal.valueOf(value, 1)));
        return scores;
    }

    String key() {
        return new TreeMap<>(values).entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue()).collect(Collectors.joining(",", "v1:", ""));
    }
}
