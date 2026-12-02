package com.hoops.standings;

import com.hoops.api.Dto.StandingDto;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pure standings maths, no Spring or database, so it is easy to unit test.
 * Order: points, then point difference, then points scored, then name.
 */
public final class StandingsCalculator {
    private StandingsCalculator() {}

    public record TeamInfo(String id, String name) {}

    public record Result(String homeId, String awayId, int homeScore, int awayScore) {}

    private static final class Row {
        final TeamInfo team;
        int played, won, lost, pf, pa;

        Row(TeamInfo team) {
            this.team = team;
        }
    }

    public static List<StandingDto> compute(List<TeamInfo> teams, List<Result> results, int pointsWin, int pointsLoss,
                                            int qualifyingPlaces) {
        Map<String, Row> rows = new LinkedHashMap<>();
        for (TeamInfo t : teams) rows.put(t.id(), new Row(t));

        for (Result r : results) {
            Row h = rows.get(r.homeId());
            Row a = rows.get(r.awayId());
            if (h == null || a == null || r.homeScore() == r.awayScore()) continue; // basketball has no draws
            h.played++;
            a.played++;
            h.pf += r.homeScore();
            h.pa += r.awayScore();
            a.pf += r.awayScore();
            a.pa += r.homeScore();
            if (r.homeScore() > r.awayScore()) {
                h.won++;
                a.lost++;
            } else {
                a.won++;
                h.lost++;
            }
        }

        List<Row> sorted = new ArrayList<>(rows.values());
        Comparator<Row> order = Comparator
                .comparingInt((Row x) -> x.won * pointsWin + x.lost * pointsLoss).reversed()
                .thenComparing(Comparator.comparingInt((Row x) -> x.pf - x.pa).reversed())
                .thenComparing(Comparator.comparingInt((Row x) -> x.pf).reversed())
                .thenComparing(x -> x.team.name());
        sorted.sort(order);

        List<StandingDto> out = new ArrayList<>();
        int rank = 1;
        for (Row x : sorted) {
            out.add(new StandingDto(rank, x.team.id(), x.team.name(), x.played, x.won, x.lost, x.pf, x.pa, x.pf - x.pa,
                    x.won * pointsWin + x.lost * pointsLoss, rank <= qualifyingPlaces));
            rank++;
        }
        return out;
    }
}
