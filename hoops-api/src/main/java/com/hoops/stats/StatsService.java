package com.hoops.stats;

import com.hoops.common.ApiException;
import com.hoops.match.EventType;
import com.hoops.match.Match;
import com.hoops.match.MatchEvent;
import com.hoops.match.MatchEventRepository;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.match.Side;
import com.hoops.standings.StandingsService;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamMember;
import com.hoops.team.TeamMemberRepository;
import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.GameType;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentService;
import com.hoops.user.AppUser;
import com.hoops.user.UserRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Player stats from the scorer's events: a box score per game, a player table per tournament (and category), and a
 * player's profile across every tournament, matched by their email. Events without a player count for the team only.
 */
@Service
@Transactional(readOnly = true)
public class StatsService {

    /** One player's numbers (or a team's). games: games their team has played (live or final). */
    public record StatLine(String playerKey, String memberId, String name, Integer jerseyNo, String teamName, int games,
                           int points, int ones, int twos, int threes, int misses, int rebounds, int assists, int steals,
                           int blocks, int fouls, int turnovers) {}

    public record TeamBox(String teamId, String teamName, List<StatLine> players, StatLine teamOnly, StatLine totals) {}

    public record BoxScoreDto(String matchId, TeamBox home, TeamBox away) {}

    public record SeasonLine(String tournamentId, String tournamentName, String category, StatLine line) {}

    /** result: "W 21–15", "L 12–21", or "Live 8–6". */
    public record GameLine(String matchId, String tournamentId, String tournamentName, String round, String opponent,
                           String result, StatLine line) {}

    public record PlayerProfileDto(String playerKey, String name, boolean hasAccount, StatLine career,
                                   List<SeasonLine> tournaments, List<GameLine> games) {}

    private final MatchRepository matches;
    private final MatchEventRepository events;
    private final TeamMemberRepository members;
    private final TournamentService tournaments;
    private final UserRepository users;

    public StatsService(MatchRepository matches, MatchEventRepository events, TeamMemberRepository members,
                        TournamentService tournaments, UserRepository users) {
        this.matches = matches;
        this.events = events;
        this.members = members;
        this.tournaments = tournaments;
        this.users = users;
    }

    /** Running totals while counting events. */
    private static final class Acc {
        int games, points, ones, twos, threes, misses, rebounds, assists, steals, blocks, fouls, turnovers;

        void add(MatchEvent e, GameType gameType) {
            points += e.getType().points(gameType);
            switch (e.getType()) {
                case FT_MADE -> ones++;
                case FG2 -> twos++;
                case FG3 -> threes++;
                case MISS, FT_MISS -> misses++;
                case REBOUND -> rebounds++;
                case ASSIST -> assists++;
                case STEAL -> steals++;
                case BLOCK -> blocks++;
                case FOUL -> fouls++;
                case TURNOVER -> turnovers++;
                default -> { }
            }
        }

        void plus(Acc o) {
            games += o.games; points += o.points; ones += o.ones; twos += o.twos; threes += o.threes; misses += o.misses;
            rebounds += o.rebounds; assists += o.assists; steals += o.steals; blocks += o.blocks; fouls += o.fouls;
            turnovers += o.turnovers;
        }

        StatLine line(String key, String memberId, String name, Integer jersey, String team) {
            return new StatLine(key, memberId, name, jersey, team, games, points, ones, twos, threes, misses, rebounds,
                    assists, steals, blocks, fouls, turnovers);
        }
    }

    private static boolean counts(Match m) {
        return m.isPublished() && m.getWalkoverWinner() == null && tracked(m)
                && (m.getStatus() == MatchStatus.LIVE || m.getStatus() == MatchStatus.FINAL);
    }

    /** Player stats are kept only in categories where the Admin turned them on. */
    private static boolean tracked(Match m) {
        return m.getAgeGroup() != null && m.getAgeGroup().isPlayerStats();
    }

    private static boolean scoring(EventType t) {
        return t != EventType.TIMEOUT;
    }

    private List<TeamMember> rosterOf(Team team) {
        return members.findByTeamIdAndStatusOrderByJerseyNo(team.getId(), RegistrationStatus.APPROVED);
    }

    // ---------- Box score ----------

    public BoxScoreDto boxScore(UUID matchId) {
        Match m = matches.findById(matchId).filter(Match::isPublished).orElseThrow(() -> ApiException.notFound("Match"));
        if (!tracked(m)) throw ApiException.notFound("Box score (player stats are off for this category)");
        GameType gt = m.getTournament().getGameType();
        List<MatchEvent> evs = events.findByMatchIdOrderByCreatedAtDesc(matchId);
        return new BoxScoreDto(m.getId().toString(), teamBox(m, Side.home, evs, gt), teamBox(m, Side.away, evs, gt));
    }

    private TeamBox teamBox(Match m, Side side, List<MatchEvent> evs, GameType gt) {
        Team team = m.team(side);
        Map<UUID, Acc> byMember = new LinkedHashMap<>();
        List<TeamMember> roster = new ArrayList<>(rosterOf(team));
        roster.forEach(x -> byMember.put(x.getId(), new Acc()));
        Acc teamOnly = new Acc();
        Acc totals = new Acc();
        for (MatchEvent e : evs) {
            if (e.getSide() != side || !scoring(e.getType())) continue;
            totals.add(e, gt);
            if (e.getMember() == null) { teamOnly.add(e, gt); continue; }
            if (!byMember.containsKey(e.getMember().getId())) { roster.add(e.getMember()); byMember.put(e.getMember().getId(), new Acc()); }
            byMember.get(e.getMember().getId()).add(e, gt);
        }
        List<StatLine> players = roster.stream()
                .map(x -> { Acc a = byMember.get(x.getId()); a.games = 1; return a.line(PlayerKey.of(x), x.getId().toString(), x.getName(), x.getJerseyNo(), team.getName()); })
                .sorted(Comparator.comparingInt(StatLine::points).reversed())
                .toList();
        return new TeamBox(team.getId().toString(), team.getName(), players,
                teamOnly.line(null, null, "Team", null, team.getName()), totals.line(null, null, "Totals", null, team.getName()));
    }

    // ---------- Tournament ----------

    /** Every player in one category (or the whole tournament) with their totals; the most points first. */
    public List<StatLine> tournamentPlayers(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = ageGroupId == null || ageGroupId.isBlank() ? null : TournamentService.resolveGroup(t, ageGroupId);
        List<Match> played = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                .filter(StatsService::counts)
                .filter(m -> g == null || StandingsService.inGroup(m.getAgeGroup(), g))
                .toList();
        return lines(played, t.getGameType());
    }

    /** Lines for every rostered player of the teams in these games, counting only these games. */
    private List<StatLine> lines(List<Match> played, GameType gt) {
        Map<UUID, Integer> gamesOfTeam = new HashMap<>();
        Map<UUID, Team> teamsById = new LinkedHashMap<>();
        for (Match m : played) {
            for (Side s : Side.values()) {
                Team team = m.team(s);
                teamsById.put(team.getId(), team);
                gamesOfTeam.merge(team.getId(), 1, Integer::sum);
            }
        }
        Map<UUID, Acc> byMember = new LinkedHashMap<>();
        Map<UUID, TeamMember> memberById = new HashMap<>();
        for (Team team : teamsById.values()) {
            for (TeamMember x : rosterOf(team)) { memberById.put(x.getId(), x); byMember.put(x.getId(), new Acc()); }
        }
        if (!played.isEmpty()) {
            for (MatchEvent e : events.findByMatchIdIn(played.stream().map(Match::getId).toList())) {
                if (e.getMember() == null || !scoring(e.getType())) continue;
                memberById.putIfAbsent(e.getMember().getId(), e.getMember());
                byMember.computeIfAbsent(e.getMember().getId(), k -> new Acc()).add(e, gt);
            }
        }
        List<StatLine> out = new ArrayList<>();
        byMember.forEach((id, a) -> {
            TeamMember x = memberById.get(id);
            a.games = gamesOfTeam.getOrDefault(x.getTeam().getId(), 0);
            out.add(a.line(PlayerKey.of(x), id.toString(), x.getName(), x.getJerseyNo(), x.getTeam().getName()));
        });
        out.sort(Comparator.comparingInt(StatLine::points).reversed().thenComparing(StatLine::name, String.CASE_INSENSITIVE_ORDER));
        return out;
    }

    // ---------- Player profile ----------

    /** A player everywhere they've played: by key from a box score or stats table. */
    public PlayerProfileDto profile(String key) {
        List<TeamMember> entries;
        if (key != null && key.startsWith("e") && key.length() == 21) {
            entries = members.findByEmailHash(key.substring(1));
        } else if (key != null && key.startsWith("m") && key.length() == 33) {
            UUID id = UUID.fromString(key.substring(1).replaceFirst("(.{8})(.{4})(.{4})(.{4})(.{12})", "$1-$2-$3-$4-$5"));
            entries = members.findById(id).map(List::of).orElse(List.of());
        } else {
            entries = List.of();
        }
        entries = entries.stream().filter(x -> x.getStatus() == RegistrationStatus.APPROVED).toList();
        if (entries.isEmpty()) throw ApiException.notFound("Player");
        return profileOf(key, entries);
    }

    /** The signed-in user's own stats, through their email. */
    public PlayerProfileDto mine(UUID userId) {
        AppUser u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        List<TeamMember> entries = new ArrayList<>(members.findByEmailIgnoreCase(u.getEmail()));
        members.findByUserIdOrderByCreatedAtDesc(userId).forEach(x -> { if (!entries.contains(x)) entries.add(x); });
        List<TeamMember> approved = entries.stream().filter(x -> x.getStatus() == RegistrationStatus.APPROVED).toList();
        if (approved.isEmpty()) {
            return new PlayerProfileDto(PlayerKey.ofEmail(u.getEmail()), u.getName(), true,
                    new Acc().line(PlayerKey.ofEmail(u.getEmail()), null, u.getName(), null, null), List.of(), List.of());
        }
        return profileOf(PlayerKey.ofEmail(u.getEmail()), approved);
    }

    private PlayerProfileDto profileOf(String key, List<TeamMember> entries) {
        Acc career = new Acc();
        List<SeasonLine> seasons = new ArrayList<>();
        List<GameLine> games = new ArrayList<>();
        Set<UUID> memberIds = new HashSet<>();
        entries.forEach(x -> memberIds.add(x.getId()));
        for (TeamMember x : entries) {
            Team team = x.getTeam();
            Tournament t = team.getTournament();
            GameType gt = t.getGameType();
            List<Match> played = matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                    .filter(StatsService::counts)
                    .filter(m -> m.getHomeTeam().getId().equals(team.getId()) || m.getAwayTeam().getId().equals(team.getId()))
                    .toList();
            Map<UUID, List<MatchEvent>> evsByMatch = new HashMap<>();
            if (!played.isEmpty()) {
                for (MatchEvent e : events.findByMatchIdIn(played.stream().map(Match::getId).toList())) {
                    if (e.getMember() != null && memberIds.contains(e.getMember().getId()) && scoring(e.getType())) {
                        evsByMatch.computeIfAbsent(e.getMatch().getId(), k -> new ArrayList<>()).add(e);
                    }
                }
            }
            Acc season = new Acc();
            season.games = played.size();
            for (Match m : played) {
                Acc game = new Acc();
                game.games = 1;
                evsByMatch.getOrDefault(m.getId(), List.of()).forEach(e -> game.add(e, gt));
                Acc counted = new Acc();
                counted.plus(game);
                counted.games = 0;
                season.plus(counted);
                Side mine = m.getHomeTeam().getId().equals(team.getId()) ? Side.home : Side.away;
                Side other = mine == Side.home ? Side.away : Side.home;
                int us = mine == Side.home ? m.getHomeScore() : m.getAwayScore();
                int them = mine == Side.home ? m.getAwayScore() : m.getHomeScore();
                String result = (m.getStatus() == MatchStatus.LIVE ? "Live" : us > them ? "W" : us < them ? "L" : "T") + " " + us + "–" + them;
                games.add(new GameLine(m.getId().toString(), t.getId().toString(), t.getName(), m.getRound(), m.team(other).getName(),
                        result, game.line(key, x.getId().toString(), x.getName(), x.getJerseyNo(), team.getName())));
            }
            career.plus(season);
            seasons.add(new SeasonLine(t.getId().toString(), t.getName(), team.getAgeGroup() == null ? null : team.getAgeGroup().getName(),
                    season.line(key, x.getId().toString(), x.getName(), x.getJerseyNo(), team.getName())));
        }
        TeamMember latest = entries.stream().max(Comparator.comparing(TeamMember::getCreatedAt)).orElse(entries.get(0));
        boolean account = entries.stream().anyMatch(x -> x.getUser() != null);
        java.util.Collections.reverse(games); // newest first (tournaments in roster order, games in schedule order)
        return new PlayerProfileDto(key, latest.getName(), account,
                career.line(key, null, latest.getName(), null, null), seasons, games);
    }
}
