package com.hoops.team;

import com.hoops.api.Dto.AdminPlayerDto;
import com.hoops.api.Dto.EditPlayer;
import com.hoops.api.Dto.ProfileDto;
import com.hoops.api.Dto.ProfileEntry;
import com.hoops.api.Dto.UpdateProfile;
import com.hoops.api.Dto.MyTeamDto;
import com.hoops.api.Dto.NewPlayer;
import com.hoops.api.Dto.NextMatchDto;
import com.hoops.api.Dto.PlayerDto;
import com.hoops.api.Dto.RegistrationDto;
import com.hoops.api.Dto.RegistrationMode;
import com.hoops.api.Dto.RegistrationRequest;
import com.hoops.api.Dto.RosterRequestDto;
import com.hoops.api.Dto.StandingDto;
import com.hoops.api.Dto.TeamRef;
import com.hoops.common.ApiException;
import com.hoops.match.Match;
import com.hoops.match.MatchRepository;
import com.hoops.security.AuthUser;
import com.hoops.standings.StandingsService;
import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentService;
import com.hoops.tournament.TournamentStatus;
import com.hoops.user.AppUser;
import com.hoops.user.UserRepository;
import java.util.List;
import java.util.Comparator;
import java.util.Objects;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Player registration through a listed tournament:
 *  CREATE_TEAM → new PENDING team, player is its captain, Admin approves the team.
 *  Other players are added to the roster by the captain, by name (no account needed).
 *  JOIN_TEAM is no longer accepted.
 */
@Service
@Transactional(readOnly = true)
public class RegistrationService {
    private final TournamentService tournaments;
    private final TeamRepository teams;
    private final TeamMemberRepository members;
    private final UserRepository users;
    private final MatchRepository matches;
    private final StandingsService standings;

    public RegistrationService(TournamentService tournaments, TeamRepository teams, TeamMemberRepository members,
                               UserRepository users, MatchRepository matches, StandingsService standings) {
        this.tournaments = tournaments;
        this.teams = teams;
        this.members = members;
        this.users = users;
        this.matches = matches;
        this.standings = standings;
    }

    // ---------- Player ----------

    @Transactional
    public RegistrationDto register(AuthUser me, UUID tournamentId, RegistrationRequest req) {
        Tournament t = tournaments.require(tournamentId);
        if (!t.isRegistrationOpen()) throw ApiException.conflict("Registration for this tournament is closed");
        List<TeamMember> already = myEntries(me.id(), tournamentId);
        if (!already.isEmpty() && t.getAgeGroups().isEmpty()) throw ApiException.conflict("You are already registered in this tournament");
        AppUser user = users.findById(me.id()).orElseThrow(() -> ApiException.notFound("User"));

        if (req.mode() != RegistrationMode.CREATE_TEAM) {
            throw ApiException.badRequest("Players are added to a team by its captain. Register to create a team instead.");
        }
        TeamMember member;
        if (req.mode() == RegistrationMode.CREATE_TEAM) {
            String name = req.teamName() == null ? "" : req.teamName().trim();
            if (name.length() < 3) throw ApiException.badRequest("Team name needs at least 3 characters");
            if (teams.existsByTournamentIdAndNameIgnoreCase(tournamentId, name)) throw ApiException.conflict("A team with that name already exists");
            AgeGroup group = TournamentService.resolveGroup(t, req.ageGroupId());
            // One team per age group, and at most MAX_AGE_GROUPS age groups per person.
            if (already.stream().anyMatch(x -> StandingsService.inGroup(x.getTeam().getAgeGroup(), group))) {
                throw ApiException.conflict("You already have a team in " + group.getName() + ": pick another age group");
            }
            if (already.stream().map(x -> x.getTeam().getAgeGroup().getId()).distinct().count() >= MAX_AGE_GROUPS) {
                throw ApiException.conflict("You're already in " + MAX_AGE_GROUPS + " age groups in this tournament, the most allowed");
            }
            if (group != null && !group.isRegistrationOpen()) {
                throw ApiException.conflict("Registration for " + group.getName() + " is closed");
            }
            if (group != null && !group.allows(req.dob())) {
                throw ApiException.badRequest("You can't play in " + group.getName() + ": it's " + group.ruleText());
            }
            if (approvedTeams(t, group) >= t.maxTeams(group)) {
                throw ApiException.conflict("No team spots left" + (group == null ? "" : " in " + group.getName()));
            }
            String code = (req.shortCode() == null || req.shortCode().isBlank() ? name.substring(0, 2) : req.shortCode().trim())
                    .toUpperCase(Locale.ROOT);
            Team created = new Team(t, name, code, RegistrationStatus.PENDING);
            created.setAgeGroup(group);
            requireNotOnAnotherTeam(created, phone(req.phone()), "You");
            users.requirePhoneFree(phone(req.phone()), user.getId());
            Team team = teams.save(created);
            member = new TeamMember(team, user, req.jerseyNo(), blankToNull(req.position()), true, RegistrationStatus.APPROVED);
            member.setPhone(phone(req.phone()));
            member.setDob(req.dob());
            user.setPhone(phone(req.phone()));
            members.save(member);
            // Players the captain listed while registering (they can add more later).
            for (NewPlayer p : req.players() == null ? List.<NewPlayer>of() : req.players()) addTo(team, p);
            return toDto(member);
        } else {
            if (req.teamId() == null) throw ApiException.badRequest("Pick a team to join");
            Team team = teams.findById(UUID.fromString(req.teamId()))
                    .filter(x -> x.getTournament().getId().equals(tournamentId))
                    .orElseThrow(() -> ApiException.notFound("Team"));
            if (team.getStatus() != RegistrationStatus.APPROVED) throw ApiException.conflict("That team isn't approved yet");
            if (members.countByTeamIdAndStatus(team.getId(), RegistrationStatus.APPROVED) >= t.getRules().getMaxPlayers()) {
                throw ApiException.conflict("That team is full");
            }
            member = new TeamMember(team, user, req.jerseyNo(), req.position(), false, RegistrationStatus.PENDING);
        }
        return toDto(members.save(member));
    }

    public List<RegistrationDto> myRegistrations(AuthUser me) {
        return members.findByUserIdOrderByCreatedAtDesc(me.id()).stream().map(this::toDto).toList();
    }

    /** A person can be on teams in up to this many age groups of one tournament. */
    public static final int MAX_AGE_GROUPS = 2;

    /** This person's own entries (as captain) in the tournament, oldest first, not rejected. */
    private List<TeamMember> myEntries(UUID userId, UUID tournamentId) {
        return members.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(x -> x.getTeam().getTournament().getId().equals(tournamentId))
                .filter(x -> x.registrationStatus() != RegistrationStatus.REJECTED)
                .sorted(Comparator.comparing(TeamMember::getCreatedAt))
                .toList();
    }

    /** teamId picks one of their teams (they can have one per age group); without it, their first team. */
    private Optional<TeamMember> myEntry(AuthUser me, UUID tournamentId, String teamId) {
        List<TeamMember> mine = myEntries(me.id(), tournamentId);
        if (teamId == null || teamId.isBlank()) return mine.stream().findFirst();
        return mine.stream().filter(x -> x.getTeam().getId().toString().equals(teamId)).findFirst();
    }

    public Optional<MyTeamDto> myTeam(AuthUser me, UUID tournamentId, String teamId) {
        Tournament t = tournaments.require(tournamentId);
        Optional<TeamMember> mine = myEntry(me, tournamentId, teamId);
        if (mine.isEmpty()) return Optional.empty();
        TeamMember m = mine.get();
        Team team = m.getTeam();
        List<TeamMember> roster = members.findByTeamIdOrderByJerseyNo(team.getId());

        List<PlayerDto> players = roster.stream()
                .filter(x -> x.getStatus() == RegistrationStatus.APPROVED)
                .map(x -> player(x, null, x.isUser(me.id()), m.isCaptain()))
                .toList();

        List<RosterRequestDto> requests = !m.isCaptain() ? List.of() : roster.stream()
                .filter(x -> x.getStatus() == RegistrationStatus.PENDING)
                .map(x -> new RosterRequestDto(x.getId().toString(), "JOIN_REQUEST", x.getName() + " wants to join",
                        (x.getPosition() == null ? "Player" : x.getPosition()) + (x.getJerseyNo() == null ? "" : " · wants #" + x.getJerseyNo())))
                .toList();

        String label;
        if (team.getStatus() == RegistrationStatus.PENDING) label = "Waiting for Admin approval";
        else if (m.getStatus() == RegistrationStatus.PENDING) label = "Waiting for captain approval";
        else label = standing(t, team);

        NextMatchDto next = matches.upcomingForTeam(team.getId()).stream().filter(Match::isPublished).findFirst().map(x -> nextMatch(x, team.getId())).orElse(null);

        return Optional.of(new MyTeamDto(tournamentId.toString(), ref(team), m.isCaptain(), label, next, players, requests,
                t.getStatus() == TournamentStatus.IN_PROGRESS, t.getRules().getMaxPlayers(),
                TournamentService.ageGroupDto(team.getAgeGroup())));
    }

    /** Captain adds a player to their roster by name. No account needed; position is optional. */
    @Transactional
    public PlayerDto addPlayer(AuthUser me, UUID tournamentId, String teamId, NewPlayer in) {
        Team team = captainTeam(me, tournamentId, teamId);
        requireRosterOpen(team.getTournament());
        return player(addTo(team, in), null, false, true);
    }

    /** Adds one player by name to the team's roster: checks roster size, age group and jersey number. */
    private TeamMember addTo(Team team, NewPlayer in) {
        Tournament t = team.getTournament();
        List<TeamMember> roster = members.findByTeamIdOrderByJerseyNo(team.getId()).stream()
                .filter(x -> x.getStatus() == RegistrationStatus.APPROVED).toList();
        if (roster.size() >= t.getRules().getMaxPlayers()) {
            throw ApiException.conflict("Roster is full (max " + t.getRules().getMaxPlayers() + " players)");
        }
        AgeGroup group = team.getAgeGroup();
        if (group != null && !group.allows(in.dob())) {
            throw ApiException.badRequest(in.name().trim() + " can't play in " + group.getName() + ": it's " + group.ruleText());
        }
        if (in.jerseyNo() != null && roster.stream().anyMatch(x -> in.jerseyNo().equals(x.getJerseyNo()))) {
            throw ApiException.conflict("Jersey #" + in.jerseyNo() + " is already taken on this team");
        }
        requireNotOnAnotherTeam(team, phone(in.phone()), in.name().trim());
        String email = in.email() == null || in.email().isBlank() ? null : in.email().trim().toLowerCase(java.util.Locale.ROOT);
        users.requirePhoneMatchesEmail(phone(in.phone()), email, in.name().trim());
        if (email == null && group != null && group.isPlayerStats()) {
            throw ApiException.badRequest(in.name().trim() + " needs an email: " + group.getName() + " keeps player stats");
        }
        if (email != null && roster.stream().anyMatch(x -> email.equals(x.getEmail()))) {
            throw ApiException.conflict(email + " is already on this team");
        }
        TeamMember m = TeamMember.named(team, in.name().trim(), phone(in.phone()), in.dob(), in.jerseyNo(), blankToNull(in.position()));
        if (email != null) m.linkEmail(email, users.findByEmailIgnoreCase(email).orElse(null));
        return members.save(m);
    }

    /**
     * A player (by phone number) can be on only one team per competition (the whole tournament, or one age group),
     * and in at most MAX_AGE_GROUPS age groups of a tournament. Rejected entries and rejected teams don't count.
     */
    private void requireNotOnAnotherTeam(Team team, String phone, String who) {
        requireNotOnAnotherTeam(team, phone, who, null);
    }

    /** except: the roster entry being edited, which doesn't clash with itself. */
    private void requireNotOnAnotherTeam(Team team, String phone, String who, UUID except) {
        if (phone == null || phone.isBlank()) return;
        String where = team.getAgeGroup() == null ? "" : " in " + team.getAgeGroup().getName();
        List<TeamMember> same = members.findByTeamTournamentIdAndPhone(team.getTournament().getId(), phone).stream()
                .filter(x -> x.getStatus() != RegistrationStatus.REJECTED && x.getTeam().getStatus() != RegistrationStatus.REJECTED)
                .filter(x -> except == null || !x.getId().equals(except))
                .toList();
        List<String> otherGroups = same.stream()
                .filter(x -> !StandingsService.inGroup(x.getTeam().getAgeGroup(), team.getAgeGroup()) && x.getTeam().getAgeGroup() != null)
                .map(x -> x.getTeam().getAgeGroup().getName()).distinct().toList();
        if (otherGroups.size() >= MAX_AGE_GROUPS) {
            throw ApiException.conflict(who + ": phone " + phone + " already plays in " + String.join(" and ", otherGroups)
                    + ". A player can be in at most " + MAX_AGE_GROUPS + " age groups.");
        }
        for (TeamMember x : same) {
            if (!StandingsService.inGroup(x.getTeam().getAgeGroup(), team.getAgeGroup())) continue;
            if (Objects.equals(x.getTeam().getId(), team.getId())) {
                throw ApiException.conflict(who + ": phone " + phone + " is already on your roster (" + x.getName() + ")");
            }
            throw ApiException.conflict(who + ": phone " + phone + " is already registered with " + x.getTeam().getName() + where
                    + " (" + x.getName() + "). A player can play for only one team" + where + ".");
        }
    }

    /** Admin: every player on every roster (captains too), newest first. Filter by name/phone/team and tournament. */
    public List<AdminPlayerDto> allPlayers(String q, String tournamentId) {
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return members.findAll().stream()
                .filter(m -> m.getStatus() != RegistrationStatus.REJECTED)
                .filter(m -> tournamentId == null || tournamentId.isBlank() || m.getTeam().getTournament().getId().toString().equals(tournamentId))
                .filter(m -> needle.isEmpty() || m.getName().toLowerCase(Locale.ROOT).contains(needle)
                        || (m.getPhone() != null && m.getPhone().contains(needle))
                        || m.getTeam().getName().toLowerCase(Locale.ROOT).contains(needle))
                .sorted(Comparator.comparing(TeamMember::getCreatedAt).reversed())
                .map(m -> {
                    Team team = m.getTeam();
                    Tournament t = team.getTournament();
                    return new AdminPlayerDto(m.getId().toString(), m.getName(), m.getPhone(), m.getDob(), m.currentAge(),
                            m.getJerseyNo(), m.getPosition(), m.isCaptain(), m.getUser() != null,
                            m.getUser() == null ? null : m.getUser().getEmail(), team.getId().toString(), team.getName(),
                            team.getStatus(), t.getId().toString(), t.getName(),
                            team.getAgeGroup() == null ? null : team.getAgeGroup().getName());
                })
                .toList();
    }

    /** Captain removes a player from their roster. Kept as REJECTED so past score sheets still show the name. */
    @Transactional
    public void removePlayer(AuthUser me, UUID tournamentId, UUID memberId) {
        TeamMember m = members.findById(memberId)
                .filter(x -> x.getTeam().getTournament().getId().equals(tournamentId))
                .orElseThrow(() -> ApiException.notFound("Player"));
        Team team = captainTeam(me, tournamentId, m.getTeam().getId().toString());
        requireRosterOpen(team.getTournament());
        if (m.isCaptain()) throw ApiException.conflict("The captain can't be removed from the team");
        m.setStatus(RegistrationStatus.REJECTED);
    }

    /**
     * Edits a roster entry: name, jersey, position, phone, date of birth. Never the email (it's the player's username).
     * Allowed for the team's captain, and for the player themself. Works after the tournament starts too (e.g. a new jersey).
     */
    @Transactional
    public PlayerDto editPlayer(AuthUser me, UUID memberId, EditPlayer in) {
        TeamMember m = members.findById(memberId)
                .filter(x -> x.getStatus() != RegistrationStatus.REJECTED)
                .orElseThrow(() -> ApiException.notFound("Player"));
        Team team = m.getTeam();
        boolean self = m.getUser() != null && m.getUser().getId().equals(me.id());
        boolean captain = members.findByTeamIdOrderByJerseyNo(team.getId()).stream()
                .anyMatch(x -> x.isCaptain() && x.getUser() != null && x.getUser().getId().equals(me.id()));
        if (!self && !captain) throw ApiException.forbidden("Only the team captain or the player can edit these details");
        String name = in.name().trim();
        boolean jerseyTaken = in.jerseyNo() != null && members.findByTeamIdOrderByJerseyNo(team.getId()).stream()
                .anyMatch(x -> !x.getId().equals(m.getId()) && x.getStatus() == RegistrationStatus.APPROVED
                        && in.jerseyNo().equals(x.getJerseyNo()));
        if (jerseyTaken) throw ApiException.conflict("Jersey #" + in.jerseyNo() + " is already taken on " + team.getName());
        AgeGroup group = team.getAgeGroup();
        if (group != null && !group.allows(in.dob())) {
            throw ApiException.badRequest(name + " can't play in " + group.getName() + ": it's " + group.ruleText());
        }
        requireNotOnAnotherTeam(team, phone(in.phone()), name, m.getId());
        users.requirePhoneMatchesEmail(phone(in.phone()), m.getEmail(), name);
        m.setName(name);
        m.setJerseyNo(in.jerseyNo());
        m.setPosition(blankToNull(in.position()));
        m.setPhone(phone(in.phone()));
        m.setDob(in.dob());
        return player(m, null, self, true);
    }

    // ---------- Profile ----------

    public ProfileDto profile(AuthUser me) {
        AppUser u = users.findById(me.id()).orElseThrow(() -> ApiException.notFound("User"));
        List<ProfileEntry> entries = members.findByUserIdOrderByCreatedAtDesc(u.getId()).stream()
                .filter(x -> x.getStatus() != RegistrationStatus.REJECTED && x.getTeam().getStatus() != RegistrationStatus.REJECTED)
                .map(x -> {
                    Team team = x.getTeam();
                    return new ProfileEntry(team.getTournament().getId().toString(), team.getTournament().getName(),
                            team.getId().toString(), team.getName(),
                            team.getAgeGroup() == null ? null : team.getAgeGroup().getName(), x.isCaptain(), team.getStatus(),
                            player(x, null, true, true));
                })
                .toList();
        return new ProfileDto(u.getId().toString(), u.getName(), u.getEmail(), u.getPhone(), u.getRole(),
                u.getEmail() == null ? null : com.hoops.stats.PlayerKey.ofEmail(u.getEmail()), entries);
    }

    /** Name and phone only: the email is the login and stays. The new name goes on the person's roster entries too. */
    @Transactional
    public ProfileDto updateProfile(AuthUser me, UpdateProfile in) {
        AppUser u = users.findById(me.id()).orElseThrow(() -> ApiException.notFound("User"));
        String name = in.name().trim();
        u.setName(name);
        String newPhone = in.phone() == null || in.phone().isBlank() ? null : phone(in.phone());
        users.requirePhoneFree(newPhone, u.getId());
        u.setPhone(newPhone);
        members.findByUserIdOrderByCreatedAtDesc(u.getId()).forEach(x -> x.setName(name));
        return profile(me);
    }

    /** Approved teams in one competition (an age group, or the whole tournament). */
    private long approvedTeams(Tournament t, AgeGroup g) {
        return teams.findByTournamentIdAndStatusOrderByCreatedAt(t.getId(), RegistrationStatus.APPROVED).stream()
                .filter(x -> StandingsService.inGroup(x.getAgeGroup(), g)).count();
    }

    private Team captainTeam(AuthUser me, UUID tournamentId, String teamId) {
        return myEntry(me, tournamentId, teamId)
                .filter(TeamMember::isCaptain)
                .map(TeamMember::getTeam)
                .orElseThrow(() -> ApiException.forbidden("Only the team captain can change the roster"));
    }

    private static void requireRosterOpen(Tournament t) {
        if (t.getStatus() == TournamentStatus.IN_PROGRESS || t.getStatus() == TournamentStatus.COMPLETED) {
            throw ApiException.conflict("Rosters are locked once the tournament has started");
        }
    }

    /** Digits only (validated as exactly 10 digits). */
    private static String phone(String s) {
        return s.replaceAll("[^0-9]", "");
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim().toUpperCase(java.util.Locale.ROOT);
    }

    /** Captain approves or rejects a join request on their own team. */
    @Transactional
    public void decideAsCaptain(AuthUser me, UUID tournamentId, UUID memberId, boolean approve) {
        TeamMember request = members.findById(memberId).orElseThrow(() -> ApiException.notFound("Request"));
        Team team = request.getTeam();
        if (!team.getTournament().getId().equals(tournamentId)) throw ApiException.notFound("Request");
        boolean isCaptain = members.findFirstByTeamIdAndCaptainTrue(team.getId())
                .map(c -> c.isUser(me.id())).orElse(false);
        if (!isCaptain && !me.isAdmin()) throw ApiException.forbidden("Only the team captain can do that");
        if (request.getStatus() != RegistrationStatus.PENDING) throw ApiException.conflict("Already decided");
        if (approve && members.countByTeamIdAndStatus(team.getId(), RegistrationStatus.APPROVED) >= team.getTournament().getRules().getMaxPlayers()) {
            throw ApiException.conflict("Roster is full");
        }
        request.setStatus(approve ? RegistrationStatus.APPROVED : RegistrationStatus.REJECTED);
    }

    // ---------- Admin ----------

    public List<RegistrationDto> forTournament(UUID tournamentId) {
        return members.findByTeamTournamentIdOrderByCreatedAtDesc(tournamentId).stream()
                .filter(m -> m.isCaptain() || m.getStatus() == RegistrationStatus.PENDING)
                .map(this::toDto)
                .toList();
    }

    /** Admin approves a new team (captain's registration) or, if needed, a single player. */
    @Transactional
    public void decideAsAdmin(UUID tournamentId, UUID registrationId, boolean approve) {
        TeamMember m = members.findById(registrationId)
                .filter(x -> x.getTeam().getTournament().getId().equals(tournamentId))
                .orElseThrow(() -> ApiException.notFound("Registration"));
        RegistrationStatus next = approve ? RegistrationStatus.APPROVED : RegistrationStatus.REJECTED;
        if (m.isCaptain()) {
            Team team = m.getTeam();
            if (approve && team.getStatus() != RegistrationStatus.APPROVED
                    && approvedTeams(team.getTournament(), team.getAgeGroup()) >= team.getTournament().maxTeams(team.getAgeGroup())) {
                throw ApiException.conflict(team.getAgeGroup() == null ? "Tournament is full" : team.getAgeGroup().getName() + " is full");
            }
            team.setStatus(next);
        } else {
            m.setStatus(next);
        }
    }

    // ---------- Mapping ----------

    public RegistrationDto toDto(TeamMember m) {
        Team team = m.getTeam();
        return new RegistrationDto(m.getId().toString(), team.getTournament().getId().toString(), team.getTournament().getName(),
                team.getId().toString(), team.getName(), m.getName(),
                m.isCaptain() ? RegistrationMode.CREATE_TEAM : RegistrationMode.JOIN_TEAM, m.registrationStatus(), m.getCreatedAt(),
                m.getPhone(), m.currentAge(), m.getDob(), team.getAgeGroup() == null ? null : team.getAgeGroup().getName());
    }

    /** Public view: no phone number. */
    public static PlayerDto player(TeamMember m, Integer fouls, Boolean isYou) {
        return player(m, fouls, isYou, false);
    }

    public static PlayerDto player(TeamMember m, Integer fouls, Boolean isYou, boolean withPhone) {
        return new PlayerDto(m.getId().toString(), m.getName(), m.getJerseyNo(), m.getPosition(), m.isCaptain(), fouls, isYou,
                withPhone ? m.getPhone() : null, withPhone ? m.currentAge() : null, withPhone ? m.getDob() : null,
                withPhone ? m.getEmail() : null, com.hoops.stats.PlayerKey.of(m));
    }

    public static TeamRef ref(Team t) {
        return new TeamRef(t.getId().toString(), t.getName(), t.getShortCode());
    }

    private String standing(Tournament t, Team team) {
        List<StandingDto> table = standings.standings(t, team.getAgeGroup());
        return table.stream().filter(s -> s.teamId().equals(team.getId().toString())).findFirst()
                .map(s -> s.played() == 0 ? "No games played yet" : ordinal(s.rank()) + " · " + s.won() + "-" + s.lost())
                .orElse("Approved");
    }

    private static NextMatchDto nextMatch(Match m, UUID teamId) {
        Team opp = m.getHomeTeam().getId().equals(teamId) ? m.getAwayTeam() : m.getHomeTeam();
        return new NextMatchDto(m.getId().toString(), opp.getName(), m.getRound(), m.getCourt(), m.getScheduledAt());
    }

    static String ordinal(int n) {
        int mod100 = n % 100;
        String suffix = (mod100 >= 11 && mod100 <= 13) ? "th" : switch (n % 10) {
            case 1 -> "st";
            case 2 -> "nd";
            case 3 -> "rd";
            default -> "th";
        };
        return n + suffix;
    }
}
