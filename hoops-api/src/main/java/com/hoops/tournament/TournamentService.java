package com.hoops.tournament;

import com.hoops.api.Dto.AgeGroupDto;
import com.hoops.api.Dto.AgeGroupInput;
import com.hoops.api.Dto.NewTournament;
import com.hoops.api.Dto.TournamentDto;
import com.hoops.api.Dto.TournamentTeamDto;
import com.hoops.common.ApiException;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamMember;
import com.hoops.team.TeamMemberRepository;
import com.hoops.team.TeamRepository;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TournamentService {
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    private final TournamentRepository tournaments;
    private final TeamRepository teams;
    private final TeamMemberRepository members;
    private final MatchRepository matches;

    public TournamentService(TournamentRepository tournaments, TeamRepository teams, TeamMemberRepository members,
                             MatchRepository matches) {
        this.tournaments = tournaments;
        this.teams = teams;
        this.members = members;
        this.matches = matches;
    }

    public Tournament require(UUID id) {
        return tournaments.findById(id).orElseThrow(() -> ApiException.notFound("Tournament"));
    }

    public List<TournamentDto> listPublic() {
        return tournaments.findByStatusNotOrderByStartDateDesc(TournamentStatus.DRAFT).stream().map(this::toDto).toList();
    }

    public TournamentDto get(UUID id) {
        return toDto(require(id));
    }

    public TournamentDto toDto(Tournament t) {
        long teamCount = teams.countByTournamentIdAndStatus(t.getId(), RegistrationStatus.APPROVED);
        return new TournamentDto(t.getId().toString(), t.getName(), t.getShortCode(), t.getGameType(), t.getFormat(), t.getStatus(),
                t.getStartDate(), t.getEndDate(), t.getVenue(), teamCount, t.getMaxTeams(), t.isRegistrationOpen(),
                t.getRegistrationDeadline(), t.getRules(), progressLabel(t),
                t.getAgeGroups().stream().map(TournamentService::ageGroupDto).toList());
    }

    public static AgeGroupDto ageGroupDto(AgeGroup g) {
        return g == null ? null : new AgeGroupDto(g.getId().toString(), g.getName(), g.getBornOnOrAfter());
    }

    /** The age group with this id in this tournament: required when the tournament has groups, null otherwise. */
    public static AgeGroup resolveGroup(Tournament t, String ageGroupId) {
        if (t.getAgeGroups().isEmpty()) return null;
        if (ageGroupId == null || ageGroupId.isBlank()) throw ApiException.badRequest("Pick an age group");
        AgeGroup g;
        try {
            g = t.ageGroup(UUID.fromString(ageGroupId));
        } catch (IllegalArgumentException e) {
            g = null;
        }
        if (g == null) throw ApiException.badRequest("Unknown age group");
        return g;
    }

    private String progressLabel(Tournament t) {
        if (t.getStatus() == TournamentStatus.COMPLETED) return "Completed";
        if (t.isRegistrationOpen()) return "Registration open";
        long total = matches.countByTournamentId(t.getId());
        if (total == 0) return "Schedule coming soon";
        long played = matches.countByTournamentIdAndStatus(t.getId(), MatchStatus.FINAL);
        if (played == 0) return "Starts " + DAY.format(t.getStartDate());
        return played + " of " + total + " matches played";
    }

    public List<TournamentTeamDto> teams(UUID tournamentId) {
        require(tournamentId);
        return teams.findByTournamentIdOrderByName(tournamentId).stream().map(team -> {
            String captain = members.findFirstByTeamIdAndCaptainTrue(team.getId()).map(TeamMember::getName).orElse("—");
            long players = members.countByTeamIdAndStatus(team.getId(), RegistrationStatus.APPROVED);
            return new TournamentTeamDto(team.getId().toString(), team.getName(), team.getShortCode(), captain, players, team.getStatus(),
                    team.getAgeGroup() == null ? null : team.getAgeGroup().getId().toString());
        }).toList();
    }

    // ---------- Admin ----------

    @Transactional
    public TournamentDto create(NewTournament in) {
        if (in.endDate().isBefore(in.startDate())) throw ApiException.badRequest("End date is before the start date");
        if (in.registrationDeadline() != null && in.registrationDeadline().isAfter(in.startDate())) {
            throw ApiException.badRequest("Registration must close before the tournament starts");
        }
        if (in.rules().getMaxPlayers() < in.rules().getMinPlayers()) throw ApiException.badRequest("Max players is below min players");
        if (in.gameType() == GameType.HALF_COURT && in.rules().getMinPlayers() < 3) {
            throw ApiException.badRequest("A 3x3 team needs at least 3 players");
        }
        Tournament t = new Tournament();
        t.setName(in.name().trim());
        t.setShortCode(shortCode(in.name()));
        t.setGameType(in.gameType() == null ? GameType.FULL_COURT : in.gameType());
        t.setFormat(in.format());
        t.setStatus(TournamentStatus.PUBLISHED);
        t.setStartDate(in.startDate());
        t.setEndDate(in.endDate());
        t.setVenue(in.venue().trim());
        t.setMaxTeams(in.maxTeams());
        t.setRegistrationOpen(true);
        t.setRegistrationDeadline(in.registrationDeadline());
        TournamentRules rules = in.rules();
        rules.setPointsWin(3);  // table points are fixed: win 3, loss 0
        rules.setPointsLoss(0);
        t.setRules(rules);
        List<AgeGroupInput> groups = in.ageGroups() == null ? List.of() : in.ageGroups();
        java.util.Set<String> names = new java.util.HashSet<>();
        for (int i = 0; i < groups.size(); i++) {
            String name = groups.get(i).name().trim();
            if (!names.add(name.toLowerCase(Locale.ROOT))) throw ApiException.badRequest("Age group \"" + name + "\" is listed twice");
            t.getAgeGroups().add(new AgeGroup(t, name, groups.get(i).bornOnOrAfter(), i));
        }
        return toDto(tournaments.save(t));
    }

    /** Admin renames an age group or changes its birth-date cutoff. Existing teams are not re-checked. */
    @Transactional
    public AgeGroupDto updateAgeGroup(UUID tournamentId, UUID groupId, AgeGroupInput in) {
        Tournament t = require(tournamentId);
        AgeGroup g = t.ageGroup(groupId);
        if (g == null) throw ApiException.notFound("Age group");
        String name = in.name().trim();
        boolean clash = t.getAgeGroups().stream().anyMatch(x -> x != g && x.getName().equalsIgnoreCase(name));
        if (clash) throw ApiException.conflict("Another age group is already called \"" + name + "\"");
        g.setName(name);
        g.setBornOnOrAfter(in.bornOnOrAfter());
        return ageGroupDto(g);
    }

    /** Permanently deletes the tournament and everything in it (teams, rosters, matches, scores). Accounts stay. */
    @Transactional
    public void delete(UUID id) {
        require(id);
        tournaments.deleteWithEverything(id);
    }

    @Transactional
    public TournamentDto setRegistrationOpen(UUID id, boolean open) {
        Tournament t = require(id);
        if (open && t.getStatus() != TournamentStatus.PUBLISHED) throw ApiException.conflict("Registration can only reopen before the tournament starts");
        t.setRegistrationOpen(open);
        return toDto(t);
    }

    static String shortCode(String name) {
        String code = Arrays.stream(name.trim().split("\\s+"))
                .filter(w -> !w.isEmpty())
                .map(w -> w.substring(0, 1))
                .collect(Collectors.joining())
                .toUpperCase(Locale.ROOT);
        return code.isEmpty() ? "T" : code.substring(0, Math.min(2, code.length()));
    }

    /** Used by RegistrationService too. */
    public static boolean isApprovedTeam(Team t) {
        return t.getStatus() == RegistrationStatus.APPROVED;
    }

    public static String captainName(List<TeamMember> m) {
        return m.stream().filter(TeamMember::isCaptain).map(TeamMember::getName).findFirst().orElse("—");
    }
}
