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
}
