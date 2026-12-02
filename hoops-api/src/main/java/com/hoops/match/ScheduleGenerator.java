package com.hoops.match;

import java.util.ArrayList;
import java.util.List;

/** Pure fixture generation (no Spring), unit tested in ScheduleGeneratorTest. */
public final class ScheduleGenerator {
    private ScheduleGenerator() {}

    public record Pairing<T>(int round, T home, T away) {}

    /**
     * Single round robin with the circle method: every team plays every other team once.
     * With an odd number of teams one team rests each round.
     */
    public static <T> List<Pairing<T>> roundRobin(List<T> teams) {
        List<T> list = new ArrayList<>(teams);
        if (list.size() < 2) return List.of();
        if (list.size() % 2 == 1) list.add(null); // bye
        int n = list.size();
        List<Pairing<T>> out = new ArrayList<>();
        for (int round = 0; round < n - 1; round++) {
            for (int i = 0; i < n / 2; i++) {
                T a = list.get(i);
                T b = list.get(n - 1 - i);
                if (a == null || b == null) continue;
                // alternate home/away so nobody is always home
                out.add(round % 2 == 0 ? new Pairing<>(round + 1, a, b) : new Pairing<>(round + 1, b, a));
            }
            // rotate everyone except the first
            T last = list.remove(n - 1);
            list.add(1, last);
        }
        return out;
    }

    /** First knockout round: 1 v 2, 3 v 4, ... in the given (seeded) order. */
    public static <T> List<Pairing<T>> knockoutFirstRound(List<T> teams) {
        List<Pairing<T>> out = new ArrayList<>();
        for (int i = 0; i + 1 < teams.size(); i += 2) out.add(new Pairing<>(1, teams.get(i), teams.get(i + 1)));
        return out;
    }
}
