package com.hoops.standings;

import static org.assertj.core.api.Assertions.assertThat;

import com.hoops.standings.StandingsCalculator.Result;
import com.hoops.standings.StandingsCalculator.TeamInfo;
import java.util.List;
import org.junit.jupiter.api.Test;

class StandingsCalculatorTest {
    private final List<TeamInfo> teams = List.of(new TeamInfo("a", "Alpha"), new TeamInfo("b", "Bravo"), new TeamInfo("c", "Charlie"));

    @Test
    void winIsThreePointsLossIsZero() {
        var table = StandingsCalculator.compute(teams, List.of(new Result("a", "b", 70, 60), new Result("c", "a", 50, 65)), 3, 0, 2);

        assertThat(table.get(0).teamId()).isEqualTo("a");
        assertThat(table.get(0).won()).isEqualTo(2);
        assertThat(table.get(0).points()).isEqualTo(6);
        assertThat(table.get(0).ppg()).isEqualTo(67.5);
        assertThat(table.get(0).qualifies()).isTrue();
        assertThat(table.get(2).qualifies()).isFalse();
    }

    @Test
    void tiesOnPointsAreBrokenByPointsPerGame() {
        // b: 2 wins (6 pts). a and c: 1 win each (3 pts); a scores 65 per game, c 56.7 → a ahead of c
        var table = StandingsCalculator.compute(teams,
                List.of(new Result("b", "a", 41, 40), new Result("c", "b", 61, 60), new Result("a", "c", 90, 80), new Result("b", "c", 30, 29)),
                3, 0, 0);
        assertThat(table).extracting(s -> s.teamId()).containsExactly("b", "a", "c");
    }

    @Test
    void thenPlusMinusPerGame() {
        // a and b: one win each, same PPG (60), different +/- per game
        var table = StandingsCalculator.compute(teams,
                List.of(new Result("a", "c", 60, 40), new Result("b", "c", 60, 59)), 3, 0, 0);
        assertThat(table).extracting(s -> s.teamId()).startsWith("a", "b");
    }

    @Test
    void walkoverGivesWinPointsButIsNotPlayed() {
        var table = StandingsCalculator.compute(teams,
                List.of(new Result("a", "b", 0, 0, "a"), new Result("a", "c", 50, 40)), 3, 0, 0);
        var a = table.stream().filter(s -> s.teamId().equals("a")).findFirst().orElseThrow();
        var b = table.stream().filter(s -> s.teamId().equals("b")).findFirst().orElseThrow();
        assertThat(a.points()).isEqualTo(6);
        assertThat(a.played()).isEqualTo(1);
        assertThat(a.walkovers()).isEqualTo(1);
        assertThat(a.ppg()).isEqualTo(50.0);
        assertThat(b.played()).isZero();
        assertThat(b.lost()).isZero();
    }

    @Test
    void teamsWithNoGamesStillAppear() {
        var table = StandingsCalculator.compute(teams, List.of(), 3, 0, 4);
        assertThat(table).hasSize(3).allSatisfy(s -> assertThat(s.played()).isZero());
    }
}
