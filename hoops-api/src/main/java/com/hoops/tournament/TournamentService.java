package com.hoops.tournament;

import com.hoops.api.Dto.AgeGroupDto;
import com.hoops.api.Dto.AgeGroupInput;
import com.hoops.api.Dto.NewTournament;
import com.hoops.api.Dto.UpdateTournament;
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
import java.time.LocalDate;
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
    private final com.hoops.match.DrawSetupRepository drawSetups;

    public TournamentService(TournamentRepository tournaments, TeamRepository teams, TeamMemberRepository members,
                             MatchRepository matches, com.hoops.match.DrawSetupRepository drawSetups) {
        this.tournaments = tournaments;
        this.drawSetups = drawSetups;
        this.teams = teams;
        this.members = members;
        this.matches = matches;
    }

    public Tournament require(UUID id) {
        return tournaments.findById(id).orElseThrow(() -> ApiException.notFound("Tournament"));
    }

    public List<TournamentDto> listPublic() {
        return tournaments.findByStatusNotAndCustomFalseOrderByStartDateDesc(TournamentStatus.DRAFT).stream().map(this::toDto).toList();
    }

    public TournamentDto get(UUID id) {
        return toDto(require(id));
    }

    public TournamentDto toDto(Tournament t) {
        long teamCount = teams.countByTournamentIdAndStatus(t.getId(), RegistrationStatus.APPROVED);
        return new TournamentDto(t.getId().toString(), t.getName(), t.getShortCode(), t.getGameType(), t.getFormat(), t.getStatus(),
                t.getStartDate(), t.getEndDate(), t.getVenue(), teamCount, t.getMaxTeams(), t.isRegistrationOpen(),
                t.getRegistrationDeadline(), t.getRules(), progressLabel(t),
                t.getAgeGroups().stream().map(g -> ageGroupDto(g, approvedIn(t, g), formatOf(t, g))).toList(), t.getCourts(), t.getPrizePool(),
                t.getLogo(), t.isCustom());
    }

    private long approvedIn(Tournament t, AgeGroup g) {
        return teams.findByTournamentIdOrderByName(t.getId()).stream()
                .filter(x -> x.getStatus() == RegistrationStatus.APPROVED && x.getAgeGroup() != null && x.getAgeGroup().getId().equals(g.getId()))
                .count();
    }

    /** League / knockout / both, once this category has been drawn; null before. */
    private TournamentFormat formatOf(Tournament t, AgeGroup g) {
        return drawSetups.findByTournamentId(t.getId()).stream()
                .filter(x -> x.getAgeGroup() != null && x.getAgeGroup().getId().equals(g.getId()))
                .findFirst().map(com.hoops.match.DrawSetup::getFormat).orElse(null);
    }

    public static AgeGroupDto ageGroupDto(AgeGroup g) {
        return ageGroupDto(g, 0, null);
    }

    public static AgeGroupDto ageGroupDto(AgeGroup g, long teamCount) {
        return ageGroupDto(g, teamCount, null);
    }

    public static AgeGroupDto ageGroupDto(AgeGroup g, long teamCount, TournamentFormat format) {
        return g == null ? null : new AgeGroupDto(g.getId().toString(), g.getName(), g.getBornOnOrAfter(),
                g.getGender(), g.getMaxTeams(), teamCount, g.isRegistrationOpen(), format, g.isPlayerStats());
    }

    private static AgeGroup newGroup(Tournament t, AgeGroupInput in, int sort) {
        AgeGroup g = new AgeGroup(t, in.name().trim(), in.bornOnOrAfter(), sort);
        g.setGender(in.gender() == null ? Gender.OPEN : in.gender());
        g.setMaxTeams(in.maxTeams());
        if (in.registrationOpen() != null) g.setRegistrationOpen(in.registrationOpen());
        if (in.playerStats() != null) g.setPlayerStats(in.playerStats());
        return g;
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
        validate(in.startDate(), in.endDate(), in.registrationDeadline(), in.gameType(), in.rules());
        Tournament t = new Tournament();
        t.setName(in.name().trim());
        t.setShortCode(shortCode(in.name()));
        t.setGameType(in.gameType() == null ? GameType.FULL_COURT : in.gameType());
        // The format is chosen per category at the draw; this is only the default suggestion.
        t.setFormat(in.format() == null ? TournamentFormat.LEAGUE_KNOCKOUT : in.format());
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
        t.setCourts(in.courts() == null ? 2 : in.courts());
        t.setPrizePool(in.prizePool());
        t.setLogo(logo(in.logo()));
        t.setBanner(image(in.banner(), "Banner"));
        t.setSponsorLogos(sponsors(in.sponsors()));
        List<AgeGroupInput> groups = in.ageGroups() == null ? List.of() : in.ageGroups();
        java.util.Set<String> names = new java.util.HashSet<>();
        for (int i = 0; i < groups.size(); i++) {
            String name = groups.get(i).name().trim();
            if (!names.add(name.toLowerCase(Locale.ROOT))) throw ApiException.badRequest("Age group \"" + name + "\" is listed twice");
            t.getAgeGroups().add(newGroup(t, groups.get(i), i));
        }
        return toDto(tournaments.save(t));
    }

    /** A built-in logo path or an uploaded image (data URL); anything else is refused. Blank = no logo. */
    private static String logo(String in) {
        if (in == null || in.isBlank()) return null;
        String v = in.trim();
        if (v.matches("^/logos/[a-z0-9-]+\\.(webp|png|svg)$") || v.matches("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")) return v;
        throw ApiException.badRequest("Logo must be one of the built-in logos or an uploaded PNG, JPEG or WebP image");
    }

    /** An uploaded image (data URL); blank = none. */
    private static String image(String in, String what) {
        if (in == null || in.isBlank()) return null;
        String v = in.trim();
        if (v.matches("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")) return v;
        throw ApiException.badRequest(what + " must be an uploaded PNG, JPEG or WebP image");
    }

    /** Sponsor logos (built-in paths or uploads), stored one per line. Empty = none. */
    private static String sponsors(java.util.List<String> in) {
        if (in == null) return null;
        java.util.List<String> ok = in.stream().filter(x -> x != null && !x.isBlank()).map(TournamentService::logo).toList();
        return ok.isEmpty() ? null : String.join("\n", ok);
    }

    public com.hoops.api.Dto.BrandingDto branding(UUID id) {
        Tournament t = require(id);
        java.util.List<String> sponsors = t.getSponsorLogos() == null ? java.util.List.of()
                : java.util.Arrays.stream(t.getSponsorLogos().split("\n")).filter(x -> !x.isBlank()).toList();
        return new com.hoops.api.Dto.BrandingDto(t.getBanner(), sponsors);
    }

    private static void validate(LocalDate start, LocalDate end, LocalDate deadline, GameType gameType, TournamentRules rules) {
        if (end.isBefore(start)) throw ApiException.badRequest("End date is before the start date");
        if (deadline != null && deadline.isAfter(start)) {
            throw ApiException.badRequest("Registration must close before the tournament starts");
        }
        // No roster minimum: a captain can register alone and add players later. Only the maximum counts.
        rules.setMinPlayers(1);
        if (rules.getMaxPlayers() < 3 || rules.getMaxPlayers() > 12) {
            throw ApiException.badRequest("Max players per team must be between 3 and 12");
        }
    }

    /**
     * Admin edits the tournament's details. Court and format are fixed once fixtures are drawn; max teams can't drop
     * below the teams already approved (per age group). Rule changes apply to games from now on.
     */
    @Transactional
    public TournamentDto update(UUID id, UpdateTournament in) {
        Tournament t = require(id);
        GameType gameType = in.gameType() == null ? t.getGameType() : in.gameType();
        validate(in.startDate(), in.endDate(), in.registrationDeadline(), gameType, in.rules());
        boolean drawn = matches.countByTournamentId(id) > 0;
        if (drawn && gameType != t.getGameType()) {
            throw ApiException.conflict("Court type can't change once the fixtures are drawn");
        }
        List<Team> approved = teams.findByTournamentIdOrderByName(id).stream()
                .filter(x -> x.getStatus() == RegistrationStatus.APPROVED)
                .filter(x -> x.getAgeGroup() == null || x.getAgeGroup().getMaxTeams() == null) // own limit: checked per category
                .toList();
        long most = approved.stream()
                .collect(Collectors.groupingBy(x -> x.getAgeGroup() == null ? "" : x.getAgeGroup().getId().toString(), Collectors.counting()))
                .values().stream().mapToLong(Long::longValue).max().orElse(0);
        if (in.maxTeams() < most) {
            throw ApiException.conflict("Max teams can't be below the " + most + " teams already approved"
                    + (t.getAgeGroups().isEmpty() ? "" : " in one age group"));
        }
        String name = in.name().trim();
        if (!name.equals(t.getName())) {
            t.setName(name);
            t.setShortCode(shortCode(name));
        }
        t.setGameType(gameType);
        if (in.format() != null && !drawn) t.setFormat(in.format());
        t.setStartDate(in.startDate());
        t.setEndDate(in.endDate());
        t.setVenue(in.venue().trim());
        t.setMaxTeams(in.maxTeams());
        t.setRegistrationDeadline(in.registrationDeadline());
        if (in.courts() != null) t.setCourts(in.courts());
        t.setPrizePool(in.prizePool());
        t.setLogo(logo(in.logo()));
        if (in.banner() != null) t.setBanner(image(in.banner(), "Banner"));
        if (in.sponsors() != null) t.setSponsorLogos(sponsors(in.sponsors()));
        TournamentRules rules = in.rules();
        rules.setPointsWin(3);  // table points stay fixed
        rules.setPointsLoss(0);
        t.setRules(rules);
        return toDto(t);
    }

    /** Admin adds an age group after creation. Not possible once teams have joined a tournament without groups. */
    @Transactional
    public AgeGroupDto addAgeGroup(UUID tournamentId, AgeGroupInput in) {
        Tournament t = require(tournamentId);
        if (t.getAgeGroups().isEmpty() && !teams.findByTournamentIdOrderByName(tournamentId).isEmpty()) {
            throw ApiException.conflict("Teams have already registered without an age group, so groups can't be added now");
        }
        String name = in.name().trim();
        if (t.getAgeGroups().stream().anyMatch(x -> x.getName().equalsIgnoreCase(name))) {
            throw ApiException.conflict("Another age group is already called \"" + name + "\"");
        }
        int sort = t.getAgeGroups().stream().mapToInt(AgeGroup::getSort).max().orElse(-1) + 1;
        AgeGroup g = newGroup(t, in, sort);
        t.getAgeGroups().add(g);
        tournaments.flush();
        return ageGroupDto(g);
    }

    /** Admin removes an age group nobody has registered in yet. */
    @Transactional
    public void removeAgeGroup(UUID tournamentId, UUID groupId) {
        Tournament t = require(tournamentId);
        AgeGroup g = t.ageGroup(groupId);
        if (g == null) throw ApiException.notFound("Age group");
        boolean used = teams.findByTournamentIdOrderByName(tournamentId).stream()
                .anyMatch(x -> x.getAgeGroup() != null && x.getAgeGroup().getId().equals(groupId));
        if (used) throw ApiException.conflict(g.getName() + " already has teams, so it can't be removed");
        t.getAgeGroups().remove(g);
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
        long teamsIn = approvedIn(t, g);
        if (in.maxTeams() != null && in.maxTeams() < teamsIn) {
            throw ApiException.conflict(name + " already has " + teamsIn + " approved teams: the limit can't be lower");
        }
        g.setName(name);
        g.setBornOnOrAfter(in.bornOnOrAfter());
        if (in.gender() != null) g.setGender(in.gender());
        g.setMaxTeams(in.maxTeams());
        if (in.registrationOpen() != null) g.setRegistrationOpen(in.registrationOpen());
        if (in.playerStats() != null) g.setPlayerStats(in.playerStats());
        return ageGroupDto(g, teamsIn);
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
