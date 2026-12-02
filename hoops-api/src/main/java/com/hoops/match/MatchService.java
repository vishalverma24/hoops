package com.hoops.match;

import com.hoops.api.Dto.AdminDashboardDto;
import com.hoops.api.Dto.KpisDto;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.MatchEventDto;
import com.hoops.api.Dto.NewEvent;
import com.hoops.api.Dto.PeriodScores;
import com.hoops.api.Dto.PlayerDto;
import com.hoops.api.Dto.RegistrationDto;
import com.hoops.api.Dto.RostersDto;
import com.hoops.api.Dto.ScorerDto;
import com.hoops.common.ApiException;
import com.hoops.security.AuthUser;
import com.hoops.team.RegistrationService;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamMember;
import com.hoops.team.TeamMemberRepository;
import com.hoops.team.TeamRepository;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import com.hoops.tournament.TournamentService;
import com.hoops.tournament.TournamentStatus;
import com.hoops.user.AppUser;
import com.hoops.user.Role;
import com.hoops.user.UserRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Transactional(readOnly = true)
public class MatchService {
    private final MatchRepository matches;
    private final MatchEventRepository events;
    private final TeamRepository teams;
    private final TeamMemberRepository members;
    private final UserRepository users;
    private final TournamentService tournaments;
    private final RegistrationService registrations;
    private final LiveService live;
    private final ZoneId zone;

    public MatchService(MatchRepository matches, MatchEventRepository events, TeamRepository teams,
                        TeamMemberRepository members, UserRepository users, TournamentService tournaments,
                        RegistrationService registrations, LiveService live, @Value("${app.zone}") String zone) {
        this.matches = matches;
        this.events = events;
        this.teams = teams;
        this.members = members;
        this.users = users;
        this.tournaments = tournaments;
        this.registrations = registrations;
        this.live = live;
        this.zone = ZoneId.of(zone);
    }

    public Match require(UUID id) {
        return matches.findById(id).orElseThrow(() -> ApiException.notFound("Match"));
    }

    // ---------- Reads ----------

    public MatchDto get(UUID id) {
        return toDto(require(id));
    }

    public List<MatchDto> forTournament(UUID tournamentId) {
        tournaments.require(tournamentId);
        return matches.findByTournamentIdOrderByScheduledAt(tournamentId).stream().map(this::toDto).toList();
    }

    public List<MatchDto> byStatus(MatchStatus status) {
        return matches.findByStatusOrderByScheduledAt(status).stream().map(this::toDto).toList();
    }

    /** Scorer: assigned matches in every tournament. Admin: every unfinished match. */
    public List<MatchDto> forScorer(AuthUser me) {
        List<Match> list = me.isAdmin()
                ? matches.findByStatusNotOrderByScheduledAt(MatchStatus.FINAL)
                : matches.findByScorerIdAndStatusNotOrderByScheduledAt(me.id(), MatchStatus.FINAL);
        return list.stream().map(this::toDto).toList();
    }

    public List<MatchEventDto> events(UUID matchId) {
        require(matchId);
        return events.findByMatchIdOrderByCreatedAtDesc(matchId).stream().map(MatchService::eventDto).toList();
    }

    /** Both rosters with each player's fouls in this match — feeds the scorer console. */
    public RostersDto rosters(UUID matchId) {
        Match m = require(matchId);
        Map<UUID, Integer> fouls = new HashMap<>();
        for (MatchEvent e : events.findByMatchIdOrderByCreatedAtDesc(matchId)) {
            if (e.getType() == EventType.FOUL && e.getMember() != null) fouls.merge(e.getMember().getId(), 1, Integer::sum);
        }
        return new RostersDto(roster(m.getHomeTeam(), fouls), roster(m.getAwayTeam(), fouls));
    }

    private List<PlayerDto> roster(Team team, Map<UUID, Integer> fouls) {
        return members.findByTeamIdAndStatusOrderByJerseyNo(team.getId(), RegistrationStatus.APPROVED).stream()
                .map(x -> RegistrationService.player(x, fouls.getOrDefault(x.getId(), 0), null))
                .toList();
    }

    // ---------- Scoring ----------

    @Transactional
    public MatchEventDto addEvent(AuthUser me, UUID matchId, NewEvent in, String headerKey) {
        String key = firstNonBlank(headerKey, in.idempotencyKey()).orElse(UUID.randomUUID().toString());
        Optional<MatchEvent> existing = events.findByIdempotencyKey(key);
        if (existing.isPresent()) {
            if (!existing.get().getMatch().getId().equals(matchId)) throw ApiException.conflict("Idempotency key already used");
            return eventDto(existing.get()); // retry of an event we already have: no double counting
        }

        Match m = require(matchId);
        requireCanScore(me, m);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        if (m.getStatus() == MatchStatus.SCHEDULED) start(m);

        MatchEvent e = new MatchEvent();
        e.setMatch(m);
        e.setIdempotencyKey(key);
        e.setSide(in.side());
        e.setType(in.type());
        e.setPeriod(in.period());
        e.setClock(in.clock());
        e.setNote(in.note());
        e.setCreatedBy(me.id());
        if (in.playerId() != null && in.type() != EventType.TIMEOUT) {
            TeamMember member = members.findById(UUID.fromString(in.playerId()))
                    .filter(x -> x.getTeam().getId().equals(m.team(in.side()).getId()))
                    .orElseThrow(() -> ApiException.badRequest("That player isn't on the " + in.side() + " team"));
            e.setMember(member);
            e.setPlayerName(member.getUser().getName());
            e.setJerseyNo(member.getJerseyNo());
        }

        m.addPoints(in.side(), in.type().points);
        m.setPeriod(Math.max(m.getPeriod(), in.period()));
        if (in.clock() != null) m.setClock(in.clock());
        MatchEvent saved = events.save(e);
        afterCommit(() -> live.publish(matchId, "score"));
        return eventDto(saved);
    }

    /** Undo: accepts the server id or the client's idempotency key. */
    @Transactional
    public void deleteEvent(AuthUser me, UUID matchId, String eventIdOrKey) {
        MatchEvent e = events.findByIdempotencyKey(eventIdOrKey)
                .or(() -> parseUuid(eventIdOrKey).flatMap(events::findById))
                .filter(x -> x.getMatch().getId().equals(matchId))
                .orElseThrow(() -> ApiException.notFound("Event"));
        Match m = e.getMatch();
        requireCanScore(me, m);
        if (m.getStatus() == MatchStatus.FINAL && !me.isAdmin()) throw ApiException.conflict("Match is final; ask the Admin to correct it");
        m.addPoints(e.getSide(), -e.getType().points);
        events.delete(e);
        afterCommit(() -> live.publish(matchId, "score"));
    }

    @Transactional
    public MatchDto finalizeMatch(AuthUser me, UUID matchId) {
        Match m = require(matchId);
        requireCanScore(me, m);
        if (m.getStatus() == MatchStatus.FINAL) return toDto(m);
        if (m.getHomeScore() == m.getAwayScore()) throw ApiException.conflict("Scores are tied: play overtime before finalising");
        m.setStatus(MatchStatus.FINAL);
        m.setClock(null);
        Tournament t = m.getTournament();
        if (matches.countByTournamentIdAndStatusNot(t.getId(), MatchStatus.FINAL) <= 1) { // this one is the last
            t.setStatus(TournamentStatus.COMPLETED);
        }
        afterCommit(() -> live.publish(matchId, "score"));
        return toDto(m);
    }

    private void start(Match m) {
        m.setStatus(MatchStatus.LIVE);
        if (m.getPeriod() == 0) m.setPeriod(1);
        Tournament t = m.getTournament();
        if (t.getStatus() == TournamentStatus.PUBLISHED) {
            t.setStatus(TournamentStatus.IN_PROGRESS);
            t.setRegistrationOpen(false);
        }
    }

    private void requireCanScore(AuthUser me, Match m) {
        if (me.isAdmin()) return;
        boolean assigned = me.role() == Role.SCORER && m.getScorer() != null && m.getScorer().getId().equals(me.id());
        if (!assigned) throw ApiException.forbidden("You are not the scorer for this match");
    }

    // ---------- Admin ----------

    @Transactional
    public MatchDto assignScorer(UUID matchId, UUID scorerId) {
        Match m = require(matchId);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        AppUser scorer = users.findById(scorerId)
                .filter(u -> u.getRole() == Role.SCORER || u.getRole() == Role.ADMIN)
                .orElseThrow(() -> ApiException.badRequest("Not a scorer"));
        m.setScorer(scorer);
        return toDto(m);
    }

    public List<ScorerDto> scorers() {
        return Stream.concat(users.findByRoleOrderByName(Role.SCORER).stream(), users.findByRoleOrderByName(Role.ADMIN).stream())
                .map(u -> new ScorerDto(u.getId().toString(), u.getName() + (u.getRole() == Role.ADMIN ? " (Admin)" : "")))
                .toList();
    }

    /**
     * League: single round robin, one round per week from the start date.
     * Knockout / groups: first round only, in registration order (seed later rounds by hand).
     * Two courts in parallel, games every 90 minutes from 10:00 local time.
     */
    @Transactional
    public List<MatchDto> generateSchedule(UUID tournamentId) {
        Tournament t = tournaments.require(tournamentId);
        if (matches.existsByTournamentId(tournamentId)) throw ApiException.conflict("This tournament already has a schedule");
        List<Team> approved = teams.findByTournamentIdAndStatusOrderByCreatedAt(tournamentId, RegistrationStatus.APPROVED);
        if (approved.size() < 2) throw ApiException.conflict("Approve at least 2 teams first");

        List<ScheduleGenerator.Pairing<Team>> pairings = t.getFormat() == TournamentFormat.LEAGUE
                ? ScheduleGenerator.roundRobin(approved)
                : ScheduleGenerator.knockoutFirstRound(approved);

        Map<Integer, Integer> slotInRound = new HashMap<>();
        List<Match> created = new ArrayList<>();
        for (var p : pairings) {
            int i = slotInRound.merge(p.round(), 1, Integer::sum) - 1;
            LocalDate day = t.getStartDate().plusWeeks(p.round() - 1L);
            LocalTime time = LocalTime.of(10, 0).plusMinutes(90L * (i / 2));
            OffsetDateTime at = day.atTime(time).atZone(zone).toOffsetDateTime();
            String round = t.getFormat() == TournamentFormat.LEAGUE ? "Round " + p.round() : "Round 1";
            created.add(new Match(t, round, "Court " + (i % 2 + 1), at, p.home(), p.away()));
        }
        t.setRegistrationOpen(false);
        return matches.saveAll(created).stream().map(m -> toDto(m, Collections.emptyList())).toList();
    }

    public AdminDashboardDto dashboard(UUID tournamentId) {
        Tournament t = tournaments.require(tournamentId);
        List<Match> list = matches.findByTournamentIdOrderByScheduledAt(tournamentId);
        LocalDate today = LocalDate.now(zone);
        OffsetDateTime threeHoursAgo = OffsetDateTime.now(zone).minusHours(3);
        List<RegistrationDto> regs = registrations.forTournament(tournamentId);
        KpisDto kpis = new KpisDto(
                list.stream().filter(m -> m.getScheduledAt().atZoneSameInstant(zone).toLocalDate().equals(today)).count(),
                list.stream().filter(m -> m.getStatus() == MatchStatus.LIVE).count(),
                list.stream().filter(m -> m.getStatus() == MatchStatus.SCHEDULED && m.getScheduledAt().isBefore(threeHoursAgo)).count(),
                list.stream().filter(m -> m.getStatus() != MatchStatus.FINAL && m.getScorer() == null).count(),
                regs.stream().filter(r -> r.status() == RegistrationStatus.PENDING).count());
        return new AdminDashboardDto(tournaments.toDto(t), kpis, list.stream().map(this::toDto).toList(), regs, scorers());
    }

    // ---------- Mapping ----------

    public MatchDto toDto(Match m) {
        return toDto(m, events.findByMatchIdOrderByCreatedAtDesc(m.getId()));
    }

    private MatchDto toDto(Match m, List<MatchEvent> evs) {
        int periods = Math.max(m.getPeriod(), evs.stream().mapToInt(MatchEvent::getPeriod).max().orElse(0));
        List<Integer> home = new ArrayList<>(Collections.nCopies(periods, 0));
        List<Integer> away = new ArrayList<>(Collections.nCopies(periods, 0));
        int homeFouls = 0;
        int awayFouls = 0;
        for (MatchEvent e : evs) {
            int idx = e.getPeriod() - 1;
            if (idx >= 0 && idx < periods && e.getType().points > 0) {
                List<Integer> side = e.getSide() == Side.home ? home : away;
                side.set(idx, side.get(idx) + e.getType().points);
            }
            if (e.getType() == EventType.FOUL && e.getPeriod() == m.getPeriod()) {
                if (e.getSide() == Side.home) homeFouls++;
                else awayFouls++;
            }
        }
        // Matches with a score but no events (entered as a final result) show no period breakdown.
        if (evs.isEmpty()) {
            home = List.of();
            away = List.of();
        }
        AppUser scorer = m.getScorer();
        return new MatchDto(m.getId().toString(), m.getTournament().getId().toString(), m.getTournament().getName(),
                m.getRound(), m.getCourt(), m.getScheduledAt(), m.getStatus(), m.getPeriod(), m.getClock(),
                RegistrationService.ref(m.getHomeTeam()), RegistrationService.ref(m.getAwayTeam()), m.getHomeScore(),
                m.getAwayScore(), homeFouls, awayFouls, new PeriodScores(home, away),
                scorer == null ? null : scorer.getId().toString(), scorer == null ? null : scorer.getName(), m.getVersion());
    }

    static MatchEventDto eventDto(MatchEvent e) {
        return new MatchEventDto(e.getId().toString(), e.getIdempotencyKey(), e.getMatch().getId().toString(), e.getSide(),
                e.getType(), e.getPeriod(), e.getClock(), e.getMember() == null ? null : e.getMember().getId().toString(),
                e.getPlayerName(), e.getJerseyNo(), e.getNote(), e.getCreatedAt());
    }

    // ---------- Helpers ----------

    private static void afterCommit(Runnable r) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    r.run();
                }
            });
        } else {
            r.run();
        }
    }

    private static Optional<String> firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return Optional.of(a.trim());
        if (b != null && !b.isBlank()) return Optional.of(b.trim());
        return Optional.empty();
    }

    private static Optional<UUID> parseUuid(String s) {
        try {
            return Optional.of(UUID.fromString(s));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
