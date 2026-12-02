package com.hoops.standings;

import com.hoops.api.Dto.StandingDto;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.TeamRepository;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Standings are computed from FINAL matches every time they are read, so they can
 * never drift from the results (and a corrected result fixes them automatically).
 */
@Service
@Transactional(readOnly = true)
public class StandingsService {
    private final TeamRepository teams;
    private final MatchRepository matches;

    public StandingsService(TeamRepository teams, MatchRepository matches) {
        this.teams = teams;
        this.matches = matches;
    }

    public List<StandingDto> standings(Tournament t) {
        var teamInfos = teams.findByTournamentIdAndStatusOrderByCreatedAt(t.getId(), RegistrationStatus.APPROVED).stream()
                .map(x -> new StandingsCalculator.TeamInfo(x.getId().toString(), x.getName()))
                .toList();
        var results = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                .filter(m -> m.getStatus() == MatchStatus.FINAL)
                .map(m -> new StandingsCalculator.Result(m.getHomeTeam().getId().toString(), m.getAwayTeam().getId().toString(),
                        m.getHomeScore(), m.getAwayScore()))
                .toList();
        int qualifying = t.getFormat() == TournamentFormat.LEAGUE ? Math.min(4, teamInfos.size()) : 0;
        return StandingsCalculator.compute(teamInfos, results, t.getRules().getPointsWin(), t.getRules().getPointsLoss(), qualifying);
    }
}
