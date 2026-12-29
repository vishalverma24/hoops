package com.hoops.match;

import com.hoops.api.Dto.AddCustomPlayer;
import com.hoops.api.Dto.CustomPlayer;
import com.hoops.api.Dto.CustomTeam;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.NewCustomMatch;
import com.hoops.api.Dto.PlayerDto;
import com.hoops.common.ApiException;
import com.hoops.team.RegistrationService;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamMember;
import com.hoops.team.TeamMemberRepository;
import com.hoops.team.TeamRepository;
import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.GameType;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import com.hoops.tournament.TournamentRepository;
import com.hoops.tournament.TournamentRules;
import com.hoops.tournament.TournamentStatus;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Custom matches: a one-off game the Admin sets up by typing two team names and the players' names (no emails,
 * phones or dates of birth). Each is stored as a tiny tournament of its own (marked custom, one category, two teams,
 * one game), so the scorer console, live page, overlay and box score work exactly as for tournament games.
 */
@Service
@Transactional(readOnly = true)
public class CustomMatchService {
    /** The category every custom match has: player stats are switched on or off here. */
    static final String CATEGORY = "Custom match";
    static final int MAX_PLAYERS = 12;

    private final TournamentRepository tournaments;
    private final TeamRepository teams;
    private final TeamMemberRepository members;
    private final MatchRepository matches;
    private final MatchService matchService;
    private final LiveService live;
    private final ZoneId zone;

    public CustomMatchService(TournamentRepository tournaments, TeamRepository teams, TeamMemberRepository members,
                              MatchRepository matches, MatchService matchService, LiveService live,
                              @Value("${app.zone}") String zone) {
        this.tournaments = tournaments;
        this.teams = teams;
        this.members = members;
        this.matches = matches;
        this.matchService = matchService;
        this.live = live;
        this.zone = ZoneId.of(zone);
    }

    /** At least 3 players a team in 3x3, 5 in 5x5. */
    public static int minPlayers(GameType gt) {
        return gt == GameType.HALF_COURT ? 3 : 5;
    }

    // ---------- Reads ----------

    /** Every custom match, newest first. */
    public List<MatchDto> list() {
        return tournaments.findByCustomTrueOrderByCreatedAtDesc().stream()
                .flatMap(t -> matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream())
                .map(matchService::toDto)
                .toList();
    }

    // ---------- Create ----------

    @Transactional
    public MatchDto create(NewCustomMatch in) {
        GameType gt = in.gameType();
        String homeName = in.home().name().trim();
        String awayName = in.away().name().trim();
        if (homeName.equalsIgnoreCase(awayName)) throw ApiException.badRequest("The two teams need different names");
        check(in.home(), gt);
        check(in.away(), gt);

        boolean is3x3 = gt == GameType.HALF_COURT;
        TournamentRules rules = new TournamentRules();
        rules.setPeriods(in.periods() != null ? in.periods() : is3x3 ? 1 : 4);
        rules.setPeriodMinutes(in.periodMinutes() != null ? in.periodMinutes() : 10);
        rules.setTeamFoulBonus(is3x3 ? 6 : 5);
        rules.setMaxPlayers(MAX_PLAYERS);

        LocalDate today = LocalDate.now(zone);
        String title = blank(in.title()) ? homeName + " vs " + awayName : in.title().trim();
        Tournament t = new Tournament();
        t.setCustom(true);
        t.setName(title);
        t.setShortCode(code(title).isEmpty() ? "CM" : code(title));
        t.setGameType(gt);
        t.setFormat(TournamentFormat.LEAGUE);
        t.setStatus(TournamentStatus.PUBLISHED);
        t.setStartDate(today);
        t.setEndDate(today);
        t.setVenue(blank(in.venue()) ? "Custom match" : in.venue().trim());
        t.setMaxTeams(2);
        t.setCourts(1);
        t.setRegistrationOpen(false);
        t.setRules(rules);
        AgeGroup g = new AgeGroup(t, CATEGORY, null, 0);
        g.setRegistrationOpen(false);
        g.setPlayerStats(in.playerStats() == null || in.playerStats());
        t.getAgeGroups().add(g);
        t = tournaments.save(t);
        AgeGroup group = t.getAgeGroups().get(0);

        String homeCode = shortCode(in.home(), "H");
        String awayCode = shortCode(in.away(), "A");
        if (awayCode.equals(homeCode)) awayCode = awayCode.substring(0, Math.min(2, awayCode.length())) + "2";
        Team home = team(t, group, homeName, homeCode, in.home().players());
        Team away = team(t, group, awayName, awayCode, in.away().players());

        String court = blank(in.court()) ? "Court 1" : in.court().trim();
        Match m = new Match(t, "Custom match", court, OffsetDateTime.now(zone), home, away);
        m.setStage(Stage.LEAGUE);
        m.setAgeGroup(group);
        m.setPublished(true);
        // No scorer assigned: any Admin can score it from the console.
        return matchService.toDto(matches.save(m));
    }

    private void check(CustomTeam team, GameType gt) {
        int min = minPlayers(gt);
        List<CustomPlayer> ps = team.players() == null ? List.of() : team.players();
        String name = team.name().trim();
        if (ps.size() < min)
            throw ApiException.badRequest(name + " needs at least " + min + " players for " + (gt == GameType.HALF_COURT ? "3x3" : "5x5"));
        if (ps.size() > MAX_PLAYERS) throw ApiException.badRequest(name + " can have at most " + MAX_PLAYERS + " players");
        Set<Integer> jerseys = new HashSet<>();
        for (CustomPlayer p : ps) {
            if (blank(p.name())) throw ApiException.badRequest("Every player in " + name + " needs a name");
            if (p.jerseyNo() != null && !jerseys.add(p.jerseyNo()))
                throw ApiException.badRequest("#" + p.jerseyNo() + " is used twice in " + name);
        }
    }

    private Team team(Tournament t, AgeGroup g, String name, String code, List<CustomPlayer> players) {
        Team team = new Team(t, name, code, RegistrationStatus.APPROVED);
        team.setAgeGroup(g);
        team = teams.save(team);
        for (CustomPlayer p : players) members.save(TeamMember.named(team, p.name().trim(), null, null, p.jerseyNo(), null));
        return team;
    }

    // ---------- While it's on ----------

    /** Adds a player to one side of a custom match (before it's final). */
    @Transactional
    public PlayerDto addPlayer(UUID matchId, AddCustomPlayer in) {
        Match m = custom(matchId);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("The match is final: players can't be added any more");
        Team team = m.team(in.side());
        List<TeamMember> roster = members.findByTeamIdAndStatusOrderByJerseyNo(team.getId(), RegistrationStatus.APPROVED);
        if (roster.size() >= MAX_PLAYERS) throw ApiException.conflict(team.getName() + " already has " + MAX_PLAYERS + " players");
        if (in.jerseyNo() != null && roster.stream().anyMatch(x -> Objects.equals(x.getJerseyNo(), in.jerseyNo())))
            throw ApiException.conflict("#" + in.jerseyNo() + " is already taken in " + team.getName());
        TeamMember p = members.save(TeamMember.named(team, in.name().trim(), null, null, in.jerseyNo(), null));
        UUID id = m.getId();
        afterCommit(() -> live.publish(id, "score")); // consoles and live pages refresh their rosters
        return RegistrationService.player(p, 0, null);
    }

    /** Deletes the custom match with its teams, players and score sheet. */
    @Transactional
    public void delete(UUID matchId) {
        Match m = custom(matchId);
        tournaments.deleteWithEverything(m.getTournament().getId());
    }

    private Match custom(UUID matchId) {
        Match m = matchService.require(matchId);
        if (!m.getTournament().isCustom()) throw ApiException.badRequest("That match is part of a tournament, not a custom match");
        return m;
    }

    // ---------- Helpers ----------

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    /** The Admin's short code, else the team's initials ("Agra Hawks" → "AH", "Kings" → "KIN"). */
    private static String shortCode(CustomTeam t, String fallback) {
        if (!blank(t.shortCode())) {
            String c = t.shortCode().replaceAll("[^A-Za-z0-9]", "").toUpperCase(Locale.ROOT);
            if (!c.isEmpty()) return c.substring(0, Math.min(3, c.length()));
        }
        String c = code(t.name());
        return c.isEmpty() ? fallback : c;
    }

    static String code(String name) {
        String[] words = name.trim().replaceAll("[^A-Za-z0-9 ]", " ").trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        if (words.length >= 2) {
            for (String w : words) if (!w.isEmpty() && sb.length() < 3) sb.append(w.charAt(0));
        } else if (words.length == 1) {
            sb.append(words[0], 0, Math.min(3, words[0].length()));
        }
        return sb.toString().toUpperCase(Locale.ROOT);
    }

    private static void afterCommit(Runnable r) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            r.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                r.run();
            }
        });
    }
}
