package com.celluloid.diary;

import java.util.*;
import com.celluloid.diary.LibraryController.Title;

record ProfileInsights(int films, int entries, long minutes, int unknown, Double average, int rated,
                       List<Count> genres, Count director, Count actor, Best best, Count decade) {
    record Count(String name, int count) {}
    record Best(String name, double average, int rated) {}

    static ProfileInsights from(List<Title> titles, Map<Integer,Integer> viewings) {
        Map<String,Integer> genres = new TreeMap<>(), decades = new TreeMap<>(), directors = new TreeMap<>();
        Map<String,Integer> actors = new TreeMap<>();
        Map<String,DoubleSummaryStatistics> scores = new TreeMap<>();
        var ratings = new DoubleSummaryStatistics();
        int films=0, unknown=0;
        long minutes=0;
        for (var film : titles) {
            if (film.added()==null) continue;
            films++;
            int watches = viewings.getOrDefault(film.tmdbId(),1);
            if (film.runtimeMinutes()!=null) minutes += (long)watches * film.runtimeMinutes();
            else unknown += watches;
            if (film.releaseYear()!=null) decades.merge((film.releaseYear()/10*10)+"s",1,Integer::sum);
            if (film.score()!=null) ratings.accept(film.score().doubleValue());
            if (film.metadata()==null) continue;
            for (var genre : film.metadata().path("genres")) genres.merge(genre.asString(),1,Integer::sum);
            // One film can credit a performer in multiple roles.
            var cast = new HashSet<String>();
            for (var actor : film.metadata().path("actors")) {
                if (!actor.isString()) continue;
                String name = actor.asString().strip();
                if (!name.isEmpty() && cast.add(name)) actors.merge(name,1,Integer::sum);
            }
            for (var director : film.metadata().path("directors")) {
                String name = director.asString();
                directors.merge(name,1,Integer::sum);
                if (film.score()!=null) scores.computeIfAbsent(name,k -> new DoubleSummaryStatistics())
                        .accept(film.score().doubleValue());
            }
        }
        Best best = null;
        for (var pair : scores.entrySet()) {
            var stats = pair.getValue();
            if (stats.getCount()>=3 && (best==null || stats.getAverage()>best.average()))
                best = new Best(pair.getKey(),stats.getAverage(),(int)stats.getCount());
        }
        return new ProfileInsights(films,viewings.values().stream().mapToInt(Integer::intValue).sum(),
                minutes,unknown,ratings.getCount()==0 ? null : ratings.getAverage(),(int)ratings.getCount(),
                ranked(genres).stream().limit(6).toList(),top(directors),top(actors),best,top(decades));
    }

    private static Count top(Map<String,Integer> counts) {
        return counts.isEmpty() ? null : ranked(counts).getFirst();
    }

    private static List<Count> ranked(Map<String,Integer> counts) {
        return counts.entrySet().stream().map(e -> new Count(e.getKey(),e.getValue()))
                .sorted(Comparator.comparingInt(Count::count).reversed()).toList();
    }
}
