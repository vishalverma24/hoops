package com.hoops.match;

import com.hoops.tournament.TournamentFormat;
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

    // ---------- Plan: decided from the final number of approved teams ----------

    /**
     * What the draw will produce for {@code teams} approved teams.
     * pools: 1 for a plain league or knockout. qualifiersPerPool: 0 when there is no knockout after a league.
     */
    public record Plan(TournamentFormat format, int teams, int pools, List<Integer> poolSizes, int qualifiersPerPool,
                       int bracketSize, int leagueMatches, int knockoutMatches, String summary) {}

    /** The smallest competition: a semi-final and final. */
    public static final int MIN_TEAMS = 4;

    /** Knockout sizes the Admin can pick: semi-final, quarter-final, round of 16, round of 32. */
    public static final List<Integer> BRACKET_SIZES = List.of(4, 8, 16, 32);

    public static String poolName(int index) {
        return String.valueOf((char) ('A' + index));
    }

    /** Knockout sizes the Admin can pick after a league stage: Final, semi, quarter, round of 16, round of 32. */
    public static final List<Integer> AFTER_LEAGUE_SIZES = List.of(2, 4, 8, 16, 32);

    /** Older callers: no second league, no 3rd-place match. */
    public static List<String> problems(TournamentFormat format, int teams, int pools, int perPool, int bestOthers,
                                        int knockoutTeams, List<Integer> poolSizes) {
        return problems(format, teams, pools, perPool, bestOthers, knockoutTeams, poolSizes, 0, false);
    }

    /**
     * Everything wrong with these draw settings (empty = fine). Stages: the first stage (pools, one table or a
     * straight knockout) → optionally a second league for the top N → optionally a knockout of knockoutTeams
     * (0 = none: the last table decides). Pools send pools × perPool + bestOthers on: that must be the second
     * league's size, or the knockout's when there is no second league. poolSizes are the actual pool sizes.
     */
    public static List<String> problems(TournamentFormat format, int teams, int pools, int perPool, int bestOthers,
                                        int knockoutTeams, List<Integer> poolSizes, int secondLeague, boolean thirdPlace) {
        List<String> out = new ArrayList<>();
        if (teams < MIN_TEAMS) {
            out.add("Approve at least " + MIN_TEAMS + " teams first (" + teams + " approved)");
            return out;
        }
        if (format == TournamentFormat.KNOCKOUT) {
            if (secondLeague > 0) out.add("A straight knockout has no league stage");
            return out;
        }
        int qualifiers = format == TournamentFormat.LEAGUE_KNOCKOUT ? pools * perPool + bestOthers
                : secondLeague > 0 ? secondLeague : knockoutTeams;

        // Second league: at least 3 teams, fewer than everyone (or it's the same league again).
        if (secondLeague > 0) {
            if (secondLeague < 3) out.add("The second league needs at least 3 teams");
            else if (secondLeague >= teams) out.add("The second league must be smaller than the " + teams + " approved teams");
            if (format == TournamentFormat.LEAGUE_KNOCKOUT && pools >= 1 && perPool >= 1 && qualifiers != secondLeague) {
                out.add(pools + " pool" + (pools == 1 ? "" : "s") + " × " + perPool + " + " + bestOthers + " best of the rest = "
                        + qualifiers + ", but the second league has " + secondLeague + " teams");
            }
        }
        // Knockout after the last league: none, or Final … Round of 32, no bigger than the teams going into it.
        if (knockoutTeams == 0) {
            if (format == TournamentFormat.LEAGUE_KNOCKOUT && secondLeague == 0) {
                out.add("After pools, add a second league or a knockout to decide the winner");
            }
        } else if (!AFTER_LEAGUE_SIZES.contains(knockoutTeams)) {
            out.add("The knockout must have 2, 4, 8, 16 or 32 teams");
        } else if (knockoutTeams > teams) {
            out.add("A knockout of " + knockoutTeams + " needs at least " + knockoutTeams + " teams (" + teams + " approved)");
        } else if (secondLeague > 0 && knockoutTeams > secondLeague) {
            out.add("A knockout of " + knockoutTeams + " needs at least " + knockoutTeams + " teams (" + secondLeague + " in the second league)");
        } else if (format == TournamentFormat.LEAGUE_KNOCKOUT && secondLeague == 0 && pools >= 1 && perPool >= 1
                && qualifiers != knockoutTeams) {
            out.add(pools + " pool" + (pools == 1 ? "" : "s") + " × " + perPool + " + " + bestOthers + " best of the rest = " + qualifiers
                    + ", but the knockout has " + knockoutTeams + " teams");
        }
        if (thirdPlace && knockoutTeams < 4) out.add("A 3rd-place match needs a knockout with semi-finals (4 teams or more)");

        if (format == TournamentFormat.LEAGUE) return out;
        if (pools < 1) out.add("Have at least 1 pool");
        if (perPool < 1) out.add("At least 1 team must qualify from each pool");
        if (bestOthers < 0) out.add("Best of the rest can't be negative");
        for (int i = 0; i < poolSizes.size(); i++) {
            int size = poolSizes.get(i);
            if (size < 2) out.add("Pool " + poolName(i) + " needs at least 2 teams");
            else if (size < perPool) out.add("Pool " + poolName(i) + " has " + size + " teams but " + perPool + " qualify from each pool");
        }
        int rest = teams - poolSizes.stream().mapToInt(x -> Math.min(x, Math.max(perPool, 0))).sum();
        if (bestOthers > rest) out.add("Only " + rest + " teams are left for best of the rest (asked for " + bestOthers + ")");
        return out;
    }

    /** League + Knockout default: 4 pools (8 past 32 teams); 2 pools for fewer than 8 teams. */
    public static int poolCount(int teams) {
        return teams <= 32 ? 4 : 8;
    }

    public static List<Integer> poolSizes(int teams, int pools) {
        List<Integer> sizes = new ArrayList<>();
        for (int i = 0; i < pools; i++) sizes.add(teams / pools + (i < teams % pools ? 1 : 0));
        return sizes;
    }

    public static int nextPowerOfTwo(int n) {
        int p = 1;
        while (p < n) p <<= 1;
        return p;
    }

    private static String plural(int n, String word) {
        return n + " " + word + (n == 1 ? "" : "s");
    }

    /**
     * qualifiersPerPool: how many of each table go to the quarter-final (LEAGUE: 8 from the one table;
     * LEAGUE_KNOCKOUT: 2 per pool, or 1 with 8 pools; KNOCKOUT: 0, there is no table).
     */
    /**
     * The suggested draw for this many teams (the Admin can change it): knockout of 8, or 4 below 8 teams.
     * qualifiersPerPool: LEAGUE = the top N of the table; LEAGUE_KNOCKOUT = per pool; KNOCKOUT = 0.
     */
    public static Plan plan(TournamentFormat format, int teams) {
        if (teams < MIN_TEAMS) {
            return new Plan(format, teams, 0, List.of(), 0, 0, 0, 0,
                    "Needs at least " + MIN_TEAMS + " approved teams (" + teams + " approved so far)");
        }
        int k = teams >= 8 ? 8 : 4;
        switch (format) {
            case LEAGUE -> {
                int games = teams * (teams - 1) / 2;
                return new Plan(format, teams, 1, List.of(teams), k, k, games, k - 1,
                        teams + " teams, one table: everyone plays everyone once (" + plural(games, "game") + "). Top " + k
                                + " go to the " + roundName(k) + " (" + plural(k - 1, "knockout game") + ")");
            }
            case KNOCKOUT -> {
                int size = nextPowerOfTwo(teams);
                int byes = size - teams;
                return new Plan(format, teams, 1, List.of(teams), 0, size, 0, teams - 1,
                        teams + " teams, random draw into a bracket of " + size
                                + (byes > 0 ? " (" + (byes == 1 ? "the top seed gets a bye" : "the top " + byes + " seeds get a bye") + ")" : "")
                                + ", from the " + roundName(size) + " through to the Final (" + plural(teams - 1, "game") + ")");
            }
            default -> {
                int pools = teams >= 8 ? poolCount(teams) : 2;
                List<Integer> sizes = poolSizes(teams, pools);
                int perPool = k / pools;
                int leagueGames = sizes.stream().mapToInt(n -> n * (n - 1) / 2).sum();
                String poolText = pools + " pools of " + sizes.stream().sorted().map(String::valueOf).distinct()
                        .reduce((a, b) -> a + "–" + b).orElse("");
                return new Plan(format, teams, pools, sizes, perPool, k, leagueGames, k - 1,
                        teams + " teams, random draw into " + poolText + " (" + plural(leagueGames, "pool game") + "). "
                                + (perPool == 1 ? "Each pool winner goes" : "Top " + perPool + " of each pool go")
                                + " to the " + roundName(k) + " (" + plural(k - 1, "knockout game") + ")");
            }
        }
    }

    // ---------- Knockout brackets ----------

    /** "Final", "Semi-final", "Quarter-final", or "Round of N" for a round that starts with {@code teamsInRound} places. */
    public static String roundName(int teamsInRound) {
        return switch (teamsInRound) {
            case 2 -> "Final";
            case 4 -> "Semi-final";
            case 8 -> "Quarter-final";
            default -> "Round of " + teamsInRound;
        };
    }

    /**
     * Seeds in bracket order for a bracket of {@code size} (a power of two): 1 v size, then the
     * halves mirror so seeds 1 and 2 can only meet in the final. For 8: 1,8,4,5,2,7,3,6.
     * Slot s of the first round is positions 2s and 2s+1; a seed above the team count is a bye.
     */
    public static int[] bracketOrder(int size) {
        int[] order = {1};
        while (order.length < size) {
            int n = order.length * 2;
            int[] next = new int[n];
            for (int i = 0; i < order.length; i++) {
                next[2 * i] = order[i];
                next[2 * i + 1] = n + 1 - order[i];
            }
            order = next;
        }
        return order;
    }

    /** One first-round slot: the two seeds, either of which may be above {@code teams} (a bye). */
    public record Slot(int index, int seedA, int seedB) {}

    public static List<Slot> firstRoundSlots(int teams) {
        int size = nextPowerOfTwo(teams);
        int[] order = bracketOrder(size);
        List<Slot> out = new ArrayList<>();
        for (int s = 0; s < size / 2; s++) out.add(new Slot(s, order[2 * s], order[2 * s + 1]));
        return out;
    }
}
