package com.hoops.standings;

import static org.assertj.core.api.Assertions.assertThat;

import com.hoops.standings.StandingsCalculator.Result;
import com.hoops.standings.StandingsCalculator.TeamInfo;
import java.util.List;
import org.junit.jupiter.api.Test;

class StandingsCalculatorTest {
    private final List<TeamInfo> teams = List.of(new TeamInfo("a", "Alpha"), new TeamInfo("b", "Bravo"), new TeamInfo("c", "Charlie"));

    @Test
    void winsBeatLossesAndPointsFollowRules() {
        var table = StandingsCalculator.compute(teams, List.of(new Result("a", "b", 70, 60), new Result("c", "a", 50, 65)), 2, 1, 2);

        assertThat(table.get(0).teamId()).isEqualTo("a");
        assertThat(table.get(0).won()).isEqualTo(2);
        assertThat(table.get(0).points()).isEqualTo(4);
        assertThat(table.get(0).diff()).isEqualTo(25);
        assertThat(table.get(0).qualifies()).isTrue();
        assertThat(table.get(2).qualifies()).isFalse();
    }

    @Test
    void tiesOnPointsAreBrokenByPointDifference() {
        // b and c both 1-1, b has the better difference
        var table = StandingsCalculator.compute(teams,
                List.of(new Result("b", "c", 80, 50), new Result("c", "b", 61, 60), new Result("a", "b", 40, 41), new Result("c", "a", 70, 69)),
                2, 1, 0);
        assertThat(table).extracting(s -> s.teamId()).startsWith("b");
    }

    @Test
    void teamsWithNoGamesStillAppear() {
        var table = StandingsCalculator.compute(teams, List.of(), 2, 1, 4);
        assertThat(table).hasSize(3).allSatisfy(s -> assertThat(s.played()).isZero());
    }
}
