package com.hoops.api;

import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.MatchEventDto;
import com.hoops.api.Dto.RostersDto;
import com.hoops.api.Dto.QualifiersDto;
import com.hoops.api.Dto.ResultDto;
import com.hoops.api.Dto.StandingDto;
import com.hoops.api.Dto.TournamentDto;
import com.hoops.api.Dto.TournamentTeamDto;
import com.hoops.match.LiveService;
import com.hoops.match.MatchService;
import com.hoops.match.MatchStatus;
import com.hoops.standings.StandingsService;
import com.hoops.tournament.TournamentService;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Everything a Viewer can see without signing in. */
@RestController
@RequestMapping("/api/v1/public")
public class PublicController {
    private final TournamentService tournaments;
    private final MatchService matches;
    private final StandingsService standings;
    private final LiveService live;

    public PublicController(TournamentService tournaments, MatchService matches, StandingsService standings, LiveService live) {
        this.tournaments = tournaments;
        this.matches = matches;
        this.standings = standings;
        this.live = live;
    }

    @GetMapping("/tournaments")
    public List<TournamentDto> tournaments() {
        return tournaments.listPublic();
    }

    @GetMapping("/tournaments/{tid}")
    public TournamentDto tournament(@PathVariable UUID tid) {
        return tournaments.get(tid);
    }

    @GetMapping("/tournaments/{tid}/matches")
    public List<MatchDto> tournamentMatches(@PathVariable UUID tid) {
        return matches.forTournament(tid).stream().map(MatchDto::withoutScorerName).toList();
    }

    @GetMapping("/tournaments/{tid}/teams")
    public List<TournamentTeamDto> teams(@PathVariable UUID tid) {
        return tournaments.teams(tid);
    }

    /** Champion and runner-up of each competition, once decided. */
    @GetMapping("/tournaments/{tid}/results")
    public List<ResultDto> results(@PathVariable UUID tid) {
        return standings.results(tid);
    }

    /** Combined qualifying leaderboard across pools: pool winners by points per game, then the best of the rest. */
    @GetMapping("/tournaments/{tid}/qualifiers")
    public QualifiersDto qualifiers(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group) {
        return matches.qualifiers(tid, group);
    }

    @GetMapping("/tournaments/{tid}/standings")
    public List<StandingDto> standings(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group) {
        return standings.forTournament(tid, group);
    }

    @GetMapping("/matches")
    public List<MatchDto> matchesByStatus(@RequestParam(defaultValue = "LIVE") MatchStatus status) {
        return matches.byStatus(status).stream().map(MatchDto::withoutScorerName).toList();
    }

    @GetMapping("/matches/{mid}")
    public MatchDto match(@PathVariable UUID mid) {
        return matches.get(mid).withoutScorerName();
    }

    @GetMapping("/matches/{mid}/events")
    public List<MatchEventDto> events(@PathVariable UUID mid) {
        return matches.events(mid);
    }

    @GetMapping("/matches/{mid}/rosters")
    public RostersDto rosters(@PathVariable UUID mid) {
        return matches.rosters(mid);
    }

    @GetMapping(path = "/matches/{mid}/live", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter live(@PathVariable UUID mid) {
        matches.require(mid);
        return live.subscribe(mid);
    }
}
