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
    void everyTournamentNeedsFourTeams() {
        for (var f : com.hoops.tournament.TournamentFormat.values()) {
            assertThat(ScheduleGenerator.plan(f, 3).pools()).isZero();
            assertThat(ScheduleGenerator.plan(f, 4).bracketSize()).isEqualTo(4); // a semi-final
        }
    }

    @Test
    void drawSettingsMustAddUpToTheKnockout() {
        var lk = com.hoops.tournament.TournamentFormat.LEAGUE_KNOCKOUT;
        // 3 pools of 4: top 2 each + 2 best third-placed = quarter-final of 8
        assertThat(ScheduleGenerator.problems(lk, 12, 3, 2, 2, 8, java.util.List.of(4, 4, 4))).isEmpty();
        assertThat(ScheduleGenerator.problems(lk, 12, 3, 2, 0, 8, java.util.List.of(4, 4, 4)))
                .anyMatch(p -> p.contains("= 6"));
        assertThat(ScheduleGenerator.problems(lk, 6, 2, 2, 0, 8, java.util.List.of(3, 3)))
                .anyMatch(p -> p.contains("needs at least 8 teams"));
        assertThat(ScheduleGenerator.problems(lk, 9, 2, 2, 0, 4, java.util.List.of(8, 1)))
                .anyMatch(p -> p.contains("Pool B needs at least 2"));
        assertThat(ScheduleGenerator.problems(com.hoops.tournament.TournamentFormat.LEAGUE, 10, 0, 0, 0, 6, java.util.List.of()))
                .anyMatch(p -> p.contains("4, 8, 16 or 32"));
    }

    @Test
    void leagueKnockoutAlwaysHasFourPoolsAndAQuarterFinal() {
        var f = com.hoops.tournament.TournamentFormat.LEAGUE_KNOCKOUT;
        var ten = ScheduleGenerator.plan(f, 10);
        assertThat(ScheduleGenerator.plan(f, 6).pools()).isEqualTo(2);
        assertThat(ScheduleGenerator.plan(f, 6).bracketSize()).isEqualTo(4);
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
