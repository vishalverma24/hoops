package com.hoops.standings;

import com.hoops.api.Dto.StandingDto;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pure standings maths, no Spring or database, so it is easy to unit test.
 *
 * Table points: win 3, loss 0 (taken from the tournament rules).
 * Order: table points, then points scored per game (PPG), then +/- per game, then name.
 * Walkover (opponent did not turn up): the team that showed up gets the win points, but the game is not
 * counted as played, so PPG and +/- per game are unchanged for both teams.
 */
public final class StandingsCalculator {
    private StandingsCalculator() {}

    public record TeamInfo(String id, String name) {}

    /** walkoverWinnerId: null for a played game, else the id of the team that showed up. */
    public record Result(String homeId, String awayId, int homeScore, int awayScore, String walkoverWinnerId) {
        public Result(String homeId, String awayId, int homeScore, int awayScore) {
            this(homeId, awayId, homeScore, awayScore, null);
        }
    }

    private static final class Row {
        final TeamInfo team;
        int played, won, lost, pf, pa, walkovers;

        Row(TeamInfo team) {
            this.team = team;
        }

        int points(int win, int loss) {
            return (won + walkovers) * win + lost * loss;
        }

        double ppg() {
            return played == 0 ? 0 : (double) pf / played;
        }

        double plusMinusPerGame() {
            return played == 0 ? 0 : (double) (pf - pa) / played;
        }
    }

    public static List<StandingDto> compute(List<TeamInfo> teams, List<Result> results, int pointsWin, int pointsLoss,
                                            int qualifyingPlaces) {
        return compute(teams, results, pointsWin, pointsLoss, qualifyingPlaces, null);
    }

    /** One table; {@code pool} is copied onto every row (null for a single table). */
    public static List<StandingDto> compute(List<TeamInfo> teams, List<Result> results, int pointsWin, int pointsLoss,
                                            int qualifyingPlaces, String pool) {
        Map<String, Row> rows = new LinkedHashMap<>();
        for (TeamInfo t : teams) rows.put(t.id(), new Row(t));

        for (Result r : results) {
            Row h = rows.get(r.homeId());
            Row a = rows.get(r.awayId());
            if (h == null || a == null) continue;
            if (r.walkoverWinnerId() != null) {
                Row w = r.walkoverWinnerId().equals(r.homeId()) ? h : a;
                w.walkovers++;
                continue; // not a played game: no played, PF, PA or loss for anyone
            }
            if (r.homeScore() == r.awayScore()) continue; // basketball has no draws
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
                .comparingInt((Row x) -> x.points(pointsWin, pointsLoss)).reversed()
                .thenComparing(Comparator.comparingDouble(Row::ppg).reversed())
                .thenComparing(Comparator.comparingDouble(Row::plusMinusPerGame).reversed())
                .thenComparing(x -> x.team.name());
        sorted.sort(order);

        List<StandingDto> out = new ArrayList<>();
        int rank = 1;
        for (Row x : sorted) {
            out.add(new StandingDto(rank, x.team.id(), x.team.name(), x.played, x.won, x.lost, x.pf, x.pa, x.pf - x.pa,
                    x.points(pointsWin, pointsLoss), rank <= qualifyingPlaces, pool, x.walkovers,
                    round1(x.ppg()), round1(x.plusMinusPerGame())));
            rank++;
        }
        return out;
    }

    private static double round1(double v) {
        return Math.round(v * 10) / 10.0;
    }
}
