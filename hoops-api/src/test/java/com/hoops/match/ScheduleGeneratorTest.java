package com.hoops.match;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ScheduleGeneratorTest {

    @Test
    void everyTeamPlaysEveryOtherTeamExactlyOnce() {
        List<String> teams = List.of("A", "B", "C", "D", "E", "F", "G", "H");
        var games = ScheduleGenerator.roundRobin(teams);

        assertThat(games).hasSize(8 * 7 / 2);
        Set<String> pairs = new HashSet<>();
        for (var g : games) {
            String key = g.home().compareTo(g.away()) < 0 ? g.home() + g.away() : g.away() + g.home();
            assertThat(pairs.add(key)).as("duplicate pairing " + key).isTrue();
        }
        assertThat(games.stream().mapToInt(ScheduleGenerator.Pairing::round).max().orElse(0)).isEqualTo(7);
    }

    @Test
    void nobodyPlaysTwiceInOneRound() {
        var games = ScheduleGenerator.roundRobin(List.of("A", "B", "C", "D", "E", "F"));
        for (int r = 1; r <= 5; r++) {
            int round = r;
            Set<String> seen = new HashSet<>();
            games.stream().filter(g -> g.round() == round).forEach(g -> {
                assertThat(seen.add(g.home())).isTrue();
                assertThat(seen.add(g.away())).isTrue();
            });
        }
    }

    @Test
    void oddTeamCountGivesOneByePerRound() {
        var games = ScheduleGenerator.roundRobin(List.of("A", "B", "C", "D", "E"));
        assertThat(games).hasSize(5 * 4 / 2);
        assertThat(games.stream().filter(g -> g.round() == 1)).hasSize(2);
    }

    @Test
    void knockoutPairsInSeedOrder() {
        var games = ScheduleGenerator.knockoutFirstRound(List.of("A", "B", "C", "D"));
        assertThat(games).extracting(g -> g.home() + g.away()).containsExactly("AB", "CD");
    }

    @Test
    void bracketOrderKeepsTopSeedsApart() {
        assertThat(ScheduleGenerator.bracketOrder(8)).containsExactly(1, 8, 4, 5, 2, 7, 3, 6);
        assertThat(ScheduleGenerator.bracketOrder(4)).containsExactly(1, 4, 2, 3);
    }

    @Test
    void knockoutWithTwelveTeamsGivesFourByes() {
        var slots = ScheduleGenerator.firstRoundSlots(12);
        assertThat(slots).hasSize(8);
        long byes = slots.stream().filter(s -> s.seedA() > 12 || s.seedB() > 12).count();
        assertThat(byes).isEqualTo(4);
        var plan = ScheduleGenerator.plan(com.hoops.tournament.TournamentFormat.KNOCKOUT, 12);
        assertThat(plan.bracketSize()).isEqualTo(16);
        assertThat(plan.knockoutMatches()).isEqualTo(11);
    }

    @Test
    void everyTournamentNeedsEightTeams() {
        for (var f : com.hoops.tournament.TournamentFormat.values()) {
            assertThat(ScheduleGenerator.plan(f, 7).pools()).isZero();
            assertThat(ScheduleGenerator.plan(f, 8).summary()).contains("Final");
        }
    }

    @Test
    void leagueKnockoutAlwaysHasFourPoolsAndAQuarterFinal() {
        var f = com.hoops.tournament.TournamentFormat.LEAGUE_KNOCKOUT;
        var ten = ScheduleGenerator.plan(f, 10);
        assertThat(ten.pools()).isEqualTo(4);
        assertThat(ten.poolSizes()).containsExactly(3, 3, 2, 2);
        assertThat(ten.qualifiersPerPool()).isEqualTo(2);
        assertThat(ten.bracketSize()).isEqualTo(8);
        var forty = ScheduleGenerator.plan(f, 40);
        assertThat(forty.pools()).isEqualTo(8);
        assertThat(forty.qualifiersPerPool()).isEqualTo(1);
        var league = ScheduleGenerator.plan(com.hoops.tournament.TournamentFormat.LEAGUE, 10);
        assertThat(league.qualifiersPerPool()).isEqualTo(8);
    }

    @Test
    void basketsAreOneTwoThreeOnBothCourts() {
        for (var g : com.hoops.tournament.GameType.values()) {
            assertThat(EventType.FT_MADE.points(g)).isEqualTo(1);
            assertThat(EventType.FG2.points(g)).isEqualTo(2);
            assertThat(EventType.FG3.points(g)).isEqualTo(3);
        }
    }
}
