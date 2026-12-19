package com.hoops.standings;

import com.hoops.api.Dto.ResultDto;
import com.hoops.api.Dto.StandingDto;
import com.hoops.api.Dto.TeamRef;
import com.hoops.match.Side;
import com.hoops.team.RegistrationService;
import com.hoops.match.Match;
import com.hoops.match.DrawSetupRepository;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.match.ScheduleGenerator;
import com.hoops.match.Stage;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamRepository;
import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import com.hoops.tournament.TournamentService;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Standings are computed from FINAL league-stage matches every time they are read, so they can
 * never drift from the results (and a corrected result fixes them automatically).
 *
 * LEAGUE: one table, top 8 marked as qualifying. LEAGUE_KNOCKOUT: one table per pool, top 2 of each qualifying.
 * KNOCKOUT: no table (the bracket is the standings), so an empty list.
 */
@Service
@Transactional(readOnly = true)
public class StandingsService {
    private final TeamRepository teams;
    private final MatchRepository matches;
    private final TournamentService tournaments;
    private final DrawSetupRepository drawSetups;

    public StandingsService(TeamRepository teams, MatchRepository matches, TournamentService tournaments,
                            DrawSetupRepository drawSetups) {
        this.teams = teams;
        this.matches = matches;
        this.tournaments = tournaments;
        this.drawSetups = drawSetups;
    }

    /** Public table: one age group (default: the first), or the whole tournament when it has none. */
    public List<StandingDto> forTournament(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = (ageGroupId == null || ageGroupId.isBlank()) && !t.getAgeGroups().isEmpty()
                ? t.getAgeGroups().get(0)
                : TournamentService.resolveGroup(t, ageGroupId);
        return standings(t, g);
    }

    /** Same competition: both without an age group, or the same age group. */
    public static boolean inGroup(AgeGroup x, AgeGroup g) {
        return x == null ? g == null : g != null && x.getId().equals(g.getId());
    }

    /** League, knockout or both for one category: chosen at its draw, else the tournament's default. */
    public TournamentFormat formatOf(Tournament t, AgeGroup g) {
        return drawSetups.findByTournamentId(t.getId()).stream().filter(x -> inGroup(x.getAgeGroup(), g)).findFirst()
                .map(com.hoops.match.DrawSetup::getFormat).filter(java.util.Objects::nonNull).orElse(t.getFormat());
    }

    /** Table of one competition: an age group, or the whole tournament when g is null. */
    public List<StandingDto> standings(Tournament t, AgeGroup g) {
        TournamentFormat format = formatOf(t, g);
        if (format == TournamentFormat.KNOCKOUT) return List.of();

        List<Team> approved = teams.findByTournamentIdAndStatusOrderByCreatedAt(t.getId(), RegistrationStatus.APPROVED).stream()
                .filter(x -> inGroup(x.getAgeGroup(), g)).toList();
        List<Match> games = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                .filter(m -> inGroup(m.getAgeGroup(), g)).toList();
        List<StandingsCalculator.Result> results = games.stream()
                .filter(m -> m.getStatus() == MatchStatus.FINAL && m.getStage() == Stage.LEAGUE)
                .map(StandingsService::result)
                .toList();
        int win = t.getRules().getPointsWin();
        int loss = t.getRules().getPointsLoss();

        // Who qualifies comes from the Admin's draw settings (League: top N; pools: top N of each), else the suggestion.
        var setup = drawSetups.findByTournamentId(t.getId()).stream().filter(x -> inGroup(x.getAgeGroup(), g)).findFirst();
        int perPool = setup.map(x -> format == TournamentFormat.LEAGUE ? x.firstStageQualifiers(format) : x.getPerPool())
                .orElse(ScheduleGenerator.plan(format, approved.size()).qualifiersPerPool());
        // Pools show once the draw is published (a draft is for Admins only).
        boolean published = games.stream().anyMatch(Match::isPublished);
        boolean pooled = format == TournamentFormat.LEAGUE_KNOCKOUT && published && approved.stream().anyMatch(x -> x.getPool() != null);
        if (!pooled) return StandingsCalculator.compute(infos(approved), results, win, loss, perPool, null);


        Map<String, List<Team>> byPool = approved.stream()
                .filter(x -> x.getPool() != null)
                .collect(Collectors.groupingBy(Team::getPool, TreeMap::new, Collectors.toList()));
        List<StandingDto> out = new ArrayList<>();
        byPool.forEach((pool, list) -> out.addAll(StandingsCalculator.compute(infos(list), results, win, loss, perPool, pool)));
        return out;
    }

    /**
     * The super league table (the second league for the top teams), once its games are drawn and published; empty
     * otherwise. qualifies: in the top K that go on to the knockout.
     */
    public List<StandingDto> secondLeague(Tournament t, AgeGroup g) {
        List<Match> games = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                .filter(m -> inGroup(m.getAgeGroup(), g) && m.getStage() == Stage.SUPER_LEAGUE && m.isPublished()).toList();
        if (games.isEmpty()) return List.of();
        java.util.LinkedHashMap<String, Team> inIt = new java.util.LinkedHashMap<>();
        games.forEach(m -> { inIt.put(m.getHomeTeam().getId().toString(), m.getHomeTeam()); inIt.put(m.getAwayTeam().getId().toString(), m.getAwayTeam()); });
        List<StandingsCalculator.Result> results = games.stream().filter(m -> m.getStatus() == MatchStatus.FINAL)
                .map(StandingsService::result).toList();
        int knockout = drawSetups.findByTournamentId(t.getId()).stream().filter(x -> inGroup(x.getAgeGroup(), g)).findFirst()
                .map(com.hoops.match.DrawSetup::getKnockoutTeams).orElse(0);
        List<Team> list = new ArrayList<>(inIt.values());
        list.sort(java.util.Comparator.comparing(x -> x.getSeed() == null ? Integer.MAX_VALUE : x.getSeed()));
        return StandingsCalculator.compute(infos(list), results, t.getRules().getPointsWin(), t.getRules().getPointsLoss(), knockout, null);
    }

    public List<StandingDto> secondLeague(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = (ageGroupId == null || ageGroupId.isBlank()) && !t.getAgeGroups().isEmpty()
                ? t.getAgeGroups().get(0) : TournamentService.resolveGroup(t, ageGroupId);
        return secondLeague(t, g);
    }

    /** Champion and runner-up of every competition in the tournament (undecided ones have nulls). */
    public List<ResultDto> results(UUID tournamentId) {
        Tournament t = tournaments.require(tournamentId);
        List<Match> all = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream().filter(Match::isPublished).toList();
        List<AgeGroup> groups = t.getAgeGroups().isEmpty() ? java.util.Collections.<AgeGroup>singletonList(null) : t.getAgeGroups();
        List<ResultDto> out = new ArrayList<>();
        for (AgeGroup g : groups) {
            List<Match> games = all.stream().filter(m -> inGroup(m.getAgeGroup(), g)).toList();
            String gid = g == null ? null : g.getId().toString();
            String gname = g == null ? null : g.getName();
            Match fin = games.stream()
                    .filter(m -> m.getStage() == Stage.KNOCKOUT && "Final".equals(m.getRound()))
                    .findFirst().orElse(null);
            Match thirdGame = games.stream().filter(m -> com.hoops.match.MatchService.THIRD_PLACE.equals(m.getRound())
                    && m.getStatus() == MatchStatus.FINAL).findFirst().orElse(null);
            TeamRef third = thirdGame == null ? null : RegistrationService.ref(thirdGame.team(winnerSide(thirdGame)));
            if (fin != null) {
                if (fin.getStatus() != MatchStatus.FINAL) {
                    out.add(new ResultDto(gid, gname, null, null, fin.getId().toString(), null, null, false, third));
                    continue;
                }
                Side won = fin.getWalkoverWinner() != null ? fin.getWalkoverWinner()
                        : fin.getHomeScore() > fin.getAwayScore() ? Side.home : Side.away;
                Side lost = won == Side.home ? Side.away : Side.home;
                boolean wo = fin.getWalkoverWinner() != null;
                out.add(new ResultDto(gid, gname, RegistrationService.ref(fin.team(won)), RegistrationService.ref(fin.team(lost)),
                        fin.getId().toString(), wo ? null : score(fin, won), wo ? null : score(fin, lost), wo, third));
                continue;
            }
            // No knockout: the last league table decides once every game of it is played (super league if there is one).
            var setup = drawSetups.findByTournamentId(t.getId()).stream().filter(x -> inGroup(x.getAgeGroup(), g)).findFirst();
            boolean tableDecides = setup.map(x -> x.getKnockoutTeams() == 0).orElse(false) && formatOf(t, g) != TournamentFormat.KNOCKOUT;
            boolean secondPlanned = setup.map(x -> x.getSecondLeagueTeams() > 0).orElse(false);
            boolean secondDrawn = games.stream().anyMatch(m -> m.getStage() == Stage.SUPER_LEAGUE);
            boolean done = tableDecides && !games.isEmpty() && (!secondPlanned || secondDrawn)
                    && games.stream().allMatch(m -> m.getStatus() == MatchStatus.FINAL);
            List<StandingDto> table = !done ? List.of() : secondDrawn ? secondLeague(t, g) : standings(t, g);
            TeamRef first = table.size() > 0 ? new TeamRef(table.get(0).teamId(), table.get(0).teamName(), null) : null;
            TeamRef second = table.size() > 1 ? new TeamRef(table.get(1).teamId(), table.get(1).teamName(), null) : null;
            TeamRef thirdInTable = table.size() > 2 ? new TeamRef(table.get(2).teamId(), table.get(2).teamName(), null) : null;
            out.add(new ResultDto(gid, gname, first, second, null, null, null, false, thirdInTable));
        }
        return out;
    }

    private static Side winnerSide(Match m) {
        if (m.getWalkoverWinner() != null) return m.getWalkoverWinner();
        return m.getHomeScore() > m.getAwayScore() ? Side.home : Side.away;
    }

    private static int score(Match m, Side s) {
        return s == Side.home ? m.getHomeScore() : m.getAwayScore();
    }

    /** Final order of one pool, best first (used to seed the knockout). */
    public List<String> poolOrder(Tournament t, AgeGroup g, String pool) {
        return standings(t, g).stream().filter(s -> Objects.equals(s.pool(), pool)).map(StandingDto::teamId).toList();
    }

    private static List<StandingsCalculator.TeamInfo> infos(List<Team> list) {
        return list.stream().map(x -> new StandingsCalculator.TeamInfo(x.getId().toString(), x.getName())).toList();
    }

    private static StandingsCalculator.Result result(Match m) {
        String walkover = m.getWalkoverWinner() == null ? null : m.team(m.getWalkoverWinner()).getId().toString();
        return new StandingsCalculator.Result(m.getHomeTeam().getId().toString(), m.getAwayTeam().getId().toString(),
                m.getHomeScore(), m.getAwayScore(), walkover);
    }
}
