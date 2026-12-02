package com.hoops.match;

import com.hoops.api.Dto.AdminDashboardDto;
import com.hoops.api.Dto.DivisionDto;
import com.hoops.api.Dto.KpisDto;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.MatchEventDto;
import com.hoops.api.Dto.NewEvent;
import com.hoops.api.Dto.PeriodScores;
import com.hoops.api.Dto.PlayerDto;
import com.hoops.api.Dto.RegistrationDto;
import com.hoops.api.Dto.RostersDto;
import com.hoops.api.Dto.SchedulePlanDto;
import com.hoops.api.Dto.ScheduleStateDto;
import com.hoops.common.ApiException;
import com.hoops.standings.StandingsService;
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
import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.ScorerService;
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
import java.util.Objects;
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
    private final StandingsService standings;
    private final ScorerService scorerService;
    private final ZoneId zone;

    public MatchService(MatchRepository matches, MatchEventRepository events, TeamRepository teams,
                        TeamMemberRepository members, UserRepository users, TournamentService tournaments,
                        RegistrationService registrations, LiveService live, StandingsService standings,
                        ScorerService scorerService,
                        @Value("${app.zone}") String zone) {
        this.matches = matches;
        this.events = events;
        this.teams = teams;
        this.members = members;
        this.users = users;
        this.tournaments = tournaments;
        this.registrations = registrations;
        this.live = live;
        this.standings = standings;
        this.scorerService = scorerService;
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
        if (m.getWalkoverWinner() != null) throw ApiException.conflict("Match was a walkover");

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
            e.setPlayerName(member.getName());
            e.setJerseyNo(member.getJerseyNo());
        }

        m.addPoints(in.side(), in.type().points(m.getTournament().getGameType()));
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
        m.addPoints(e.getSide(), -e.getType().points(m.getTournament().getGameType()));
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
        // Every competition ends with a final; the tournament completes once all of them have.
        if (m.getStage() == Stage.KNOCKOUT && "Final".equals(m.getRound())) maybeComplete(t);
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
        boolean assigned = m.getScorer() != null && m.getScorer().getId().equals(me.id());
        if (!assigned) throw ApiException.forbidden("You are not the scorer for this match");
    }

    // ---------- Admin ----------

    @Transactional
    public MatchDto assignScorer(UUID matchId, UUID scorerId) {
        Match m = require(matchId);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        AppUser scorer = users.findById(scorerId).orElseThrow(() -> ApiException.badRequest("Not a scorer"));
        if (!scorerService.canScore(m.getTournament(), scorer)) {
            throw ApiException.badRequest(scorer.getName() + " is not a scorer in this tournament: add them first");
        }
        for (Team side : List.of(m.getHomeTeam(), m.getAwayTeam())) {
            boolean plays = members.findByTeamIdOrderByJerseyNo(side.getId()).stream()
                    .anyMatch(x -> x.getStatus() != RegistrationStatus.REJECTED && x.isUser(scorer.getId()));
            if (plays) throw ApiException.badRequest(scorer.getName() + " plays for " + side.getName() + ", so can't score this match");
        }
        m.setScorer(scorer);
        return toDto(m);
    }

    // ---------- Schedule: drawn from the final number of approved teams ----------

    /** How the draw would work out right now, for the Admin to preview before drawing. */
    public SchedulePlanDto plan(Tournament t, AgeGroup g) {
        int n = approvedIn(t, g).size();
        var p = ScheduleGenerator.plan(t.getFormat(), n);
        return new SchedulePlanDto(p.teams(), p.pools(), p.poolSizes(), p.qualifiersPerPool(), p.bracketSize(),
                p.leagueMatches(), p.knockoutMatches(), p.summary());
    }

    /**
     * The draw. Closes registration, shuffles the approved teams, then:
     * LEAGUE: one round robin. KNOCKOUT: random seeds, first round with byes for the top seeds.
     * LEAGUE_KNOCKOUT: pools sized from the team count, round robin inside each pool; the knockout is
     * drawn later from the pool tables ({@link #nextRound}).
     * Games: one round per week from the start date, two courts, every 90 minutes from 10:00.
     */
    @Transactional
    public List<MatchDto> generateSchedule(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        String what = g == null ? "This tournament" : g.getName();
        if (!matchesIn(t, g).isEmpty()) throw ApiException.conflict(what + " already has a schedule");
        List<Team> approved = new ArrayList<>(approvedIn(t, g));
        if (approved.size() < ScheduleGenerator.MIN_TEAMS) {
            throw ApiException.conflict(what + ": approve at least " + ScheduleGenerator.MIN_TEAMS
                    + " teams first. Every competition has a quarter-final, semi-final and final");
        }

        t.setRegistrationOpen(false);
        Collections.shuffle(approved);
        approved.forEach(x -> { x.setPool(null); x.setSeed(null); });

        List<Match> created = new ArrayList<>();
        switch (t.getFormat()) {
            case LEAGUE -> created.addAll(leagueGames(t, approved, null, 0));
            case KNOCKOUT -> {
                for (int i = 0; i < approved.size(); i++) approved.get(i).setSeed(i + 1);
                created.addAll(firstKnockoutRound(t, approved, t.getStartDate()));
            }
            case LEAGUE_KNOCKOUT -> {
                int pools = ScheduleGenerator.poolCount(approved.size());
                for (int i = 0; i < approved.size(); i++) approved.get(i).setPool(poolName(i % pools));
                for (int p = 0; p < pools; p++) {
                    String pool = poolName(p);
                    List<Team> inPool = approved.stream().filter(x -> pool.equals(x.getPool())).toList();
                    created.addAll(leagueGames(t, inPool, pool, p));
                }
            }
        }
        created.forEach(m -> m.setAgeGroup(g));
        return saveScheduled(t, created);
    }

    private List<Team> approvedIn(Tournament t, AgeGroup g) {
        return teams.findByTournamentIdAndStatusOrderByCreatedAt(t.getId(), RegistrationStatus.APPROVED).stream()
                .filter(x -> StandingsService.inGroup(x.getAgeGroup(), g)).toList();
    }

    private List<Match> matchesIn(Tournament t, AgeGroup g) {
        return matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream()
                .filter(m -> StandingsService.inGroup(m.getAgeGroup(), g)).toList();
    }

    /** Games already on each day across the whole tournament (all age groups share the courts). */
    private Map<LocalDate, Integer> gamesPerDay(Tournament t) {
        Map<LocalDate, Integer> out = new HashMap<>();
        for (Match m : matches.findByTournamentIdOrderByScheduledAt(t.getId())) {
            out.merge(m.getScheduledAt().atZoneSameInstant(zone).toLocalDate(), 1, Integer::sum);
        }
        return out;
    }

    /** Every tournament (or, with age groups, every group) is complete once its final is final. */
    private void maybeComplete(Tournament t) {
        List<Match> all = matches.findByTournamentIdOrderByScheduledAt(t.getId());
        List<AgeGroup> playing = t.getAgeGroups().stream()
                .filter(g -> all.stream().anyMatch(m -> StandingsService.inGroup(m.getAgeGroup(), g))).toList();
        boolean done = t.getAgeGroups().isEmpty() ? finalDone(all, null)
                : !playing.isEmpty() && playing.stream().allMatch(g -> finalDone(all, g));
        if (done) t.setStatus(TournamentStatus.COMPLETED);
    }

    private static boolean finalDone(List<Match> all, AgeGroup g) {
        return all.stream().anyMatch(m -> StandingsService.inGroup(m.getAgeGroup(), g) && m.getStage() == Stage.KNOCKOUT
                && "Final".equals(m.getRound()) && m.getStatus() == MatchStatus.FINAL);
    }

    /**
     * Moves the knockout on. League + Knockout with no knockout yet: needs every pool game final, then seeds
     * the qualifiers (pool winners first, runners-up after) and draws the first knockout round.
     * Otherwise: needs every game of the latest knockout round final, then pairs the winners.
     * After the final, the tournament is marked completed.
     */
    @Transactional
    public List<MatchDto> nextRound(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        List<Match> all = matchesIn(t, g);
        if (all.isEmpty()) throw ApiException.conflict("Draw the schedule first");
        List<Match> knockout = all.stream().filter(m -> m.getStage() == Stage.KNOCKOUT).toList();
        LocalDate lastDay = all.stream().map(m -> m.getScheduledAt().atZoneSameInstant(zone).toLocalDate())
                .max(LocalDate::compareTo).orElse(t.getStartDate());

        if (knockout.isEmpty()) {
            if (t.getFormat() == TournamentFormat.KNOCKOUT) throw ApiException.conflict("Nothing to draw yet");
            long open = all.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
            if (open > 0) throw ApiException.conflict(open + " league game" + (open == 1 ? " is" : "s are") + " not final yet");
            List<Team> approved = approvedIn(t, g);
            int perPool = ScheduleGenerator.plan(t.getFormat(), approved.size()).qualifiersPerPool();
            List<String> pools = approved.stream().map(Team::getPool).filter(Objects::nonNull).distinct().sorted().toList();
            Map<String, Team> byId = new HashMap<>();
            approved.forEach(x -> { byId.put(x.getId().toString(), x); x.setSeed(null); });
            // Seeds: all pool winners (A1, B1, ...), then all runners-up, and so on. With the bracket order
            // this keeps teams from the same pool apart until as late as possible.
            List<Team> seeded = new ArrayList<>();
            if (t.getFormat() == TournamentFormat.LEAGUE) {
                // Top 8 of the one table, seeded by finishing place.
                standings.standings(t, g).stream().limit(perPool).forEach(row -> seeded.add(byId.get(row.teamId())));
            } else {
                for (int place = 0; place < perPool; place++) {
                    for (String pool : pools) {
                        List<String> order = standings.poolOrder(t, g, pool);
                        if (place < order.size()) seeded.add(byId.get(order.get(place)));
                    }
                }
            }
            for (int i = 0; i < seeded.size(); i++) seeded.get(i).setSeed(i + 1);
            List<Match> qf = firstKnockoutRound(t, seeded, lastDay.plusWeeks(1));
            qf.forEach(m -> m.setAgeGroup(g));
            return saveScheduled(t, qf);
        }

        int round = knockout.stream().mapToInt(Match::getBracketRound).max().orElse(1);
        List<Match> current = knockout.stream().filter(m -> m.getBracketRound() == round).toList();
        long open = current.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
        if (open > 0) throw ApiException.conflict(open + " game" + (open == 1 ? "" : "s") + " in the " + current.get(0).getRound() + " still to finish");

        List<Team> seeded = approvedIn(t, g).stream()
                .filter(x -> x.getSeed() != null).sorted(java.util.Comparator.comparing(Team::getSeed)).toList();
        int size = ScheduleGenerator.nextPowerOfTwo(seeded.size());
        int slotsThisRound = size >> round; // round 1 has size/2 slots
        if (slotsThisRound <= 1) {
            maybeComplete(t); // the final is done
            return List.of();
        }
        // Winner of each slot of this round (round 1 slots without a game are byes).
        Map<Integer, Team> winners = new HashMap<>();
        for (Match m : current) winners.put(m.getBracketRound() == round ? m.getBracketSlot() : -1, winner(m));
        if (round == 1) {
            for (var slot : ScheduleGenerator.firstRoundSlots(seeded.size())) {
                if (!winners.containsKey(slot.index())) {
                    int seed = Math.min(slot.seedA(), slot.seedB());
                    winners.put(slot.index(), seeded.get(seed - 1));
                }
            }
        }
        int nextSlots = slotsThisRound / 2;
        String name = ScheduleGenerator.roundName(nextSlots * 2);
        LocalDate day = lastDay.plusWeeks(1);
        List<Match> created = new ArrayList<>();
        for (int s = 0; s < nextSlots; s++) {
            Team a = winners.get(2 * s);
            Team b = winners.get(2 * s + 1);
            Match m = new Match(t, name, "Court 1", day.atStartOfDay(zone).toOffsetDateTime(), a, b);
            m.setStage(Stage.KNOCKOUT);
            m.setBracketRound(round + 1);
            m.setBracketSlot(s);
            m.setAgeGroup(g);
            created.add(m);
        }
        return saveScheduled(t, created);
    }

    private List<Match> leagueGames(Tournament t, List<Team> list, String pool, int poolIndex) {
        List<Match> out = new ArrayList<>();
        for (var p : ScheduleGenerator.roundRobin(list)) {
            LocalDate day = t.getStartDate().plusWeeks(p.round() - 1L);
            Match m = new Match(t, "Round " + p.round(), "Court 1", day.atStartOfDay(zone).toOffsetDateTime(), p.home(), p.away());
            m.setStage(Stage.LEAGUE);
            m.setPool(pool);
            out.add(m);
        }
        return out;
    }

    /** First knockout round for teams already seeded 1..n (list in seed order). Byes create no game. */
    private List<Match> firstKnockoutRound(Tournament t, List<Team> bySeed, LocalDate day) {
        List<Team> ordered = bySeed.stream().sorted(java.util.Comparator.comparing(Team::getSeed)).toList();
        int n = ordered.size();
        String name = ScheduleGenerator.roundName(ScheduleGenerator.nextPowerOfTwo(n));
        List<Match> out = new ArrayList<>();
        for (var slot : ScheduleGenerator.firstRoundSlots(n)) {
            if (slot.seedA() > n || slot.seedB() > n) continue; // bye: the top seed goes straight through
            Match m = new Match(t, name, "Court 1", day.atStartOfDay(zone).toOffsetDateTime(),
                    ordered.get(slot.seedA() - 1), ordered.get(slot.seedB() - 1));
            m.setStage(Stage.KNOCKOUT);
            m.setBracketRound(1);
            m.setBracketSlot(slot.index());
            out.add(m);
        }
        return out;
    }

    /** Two courts, 90 minutes apart, after any games already on that day (other age groups share the courts). */
    private List<MatchDto> saveScheduled(Tournament t, List<Match> created) {
        Map<LocalDate, Integer> slotOfDay = gamesPerDay(t);
        for (Match m : created) {
            LocalDate day = m.getScheduledAt().atZoneSameInstant(zone).toLocalDate();
            int i = slotOfDay.merge(day, 1, Integer::sum) - 1;
            m.setScheduledAt(at(day, i));
            m.setCourt("Court " + (i % 2 + 1));
        }
        return matches.saveAll(created).stream().map(m -> toDto(m, Collections.emptyList())).toList();
    }

    private OffsetDateTime at(LocalDate day, int slot) {
        return day.atTime(LocalTime.of(10, 0).plusMinutes(90L * (slot / 2))).atZone(zone).toOffsetDateTime();
    }

    private static Team winner(Match m) {
        if (m.getWalkoverWinner() != null) return m.team(m.getWalkoverWinner());
        return m.getHomeScore() >= m.getAwayScore() ? m.getHomeTeam() : m.getAwayTeam();
    }

    /**
     * Walkover: the other team did not turn up. Admin only. The game becomes final at 0-0 and is not counted as
     * played; the team that showed up gets the win points (and advances in a knockout).
     */
    @Transactional
    public MatchDto walkover(UUID matchId, Side winner) {
        Match m = require(matchId);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        if (m.getStatus() == MatchStatus.LIVE) throw ApiException.conflict("Match has started: finalise it instead");
        m.setWalkoverWinner(winner);
        m.setHomeScore(0);
        m.setAwayScore(0);
        m.setStatus(MatchStatus.FINAL);
        m.setClock(null);
        if (m.getStage() == Stage.KNOCKOUT && "Final".equals(m.getRound())) maybeComplete(m.getTournament());
        afterCommit(() -> live.publish(matchId, "score"));
        return toDto(m);
    }

    private static String poolName(int i) {
        return String.valueOf((char) ('A' + i));
    }

    /** What the Admin's schedule button should do next. */
    private ScheduleStateDto nextAction(Tournament t, AgeGroup g, List<Match> list) {
        if (list.isEmpty()) {
            return new ScheduleStateDto("DRAW", "Draw fixtures", g == null
                    ? "Closes registration and draws the fixtures from the approved teams."
                    : "Closes registration for the whole tournament and draws " + g.getName() + " from its approved teams.");
        }
        List<Match> knockout = list.stream().filter(m -> m.getStage() == Stage.KNOCKOUT).toList();
        if (knockout.isEmpty()) {
            long open = list.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
            String from = t.getFormat() == TournamentFormat.LEAGUE ? "the top 8 of the table" : "the pool tables";
            return new ScheduleStateDto(open == 0 ? "NEXT_ROUND" : "WAIT", "Draw quarter-final",
                    open == 0 ? "All league games are final: seed the quarter-final from " + from + "."
                            : open + " league game" + (open == 1 ? "" : "s") + " left before the quarter-final can be drawn.");
        }
        int round = knockout.stream().mapToInt(Match::getBracketRound).max().orElse(1);
        List<Match> current = knockout.stream().filter(m -> m.getBracketRound() == round).toList();
        long open = current.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
        String name = current.get(0).getRound();
        if ("Final".equals(name)) {
            return open == 0 ? new ScheduleStateDto("NONE", "", "The final is done.")
                    : new ScheduleStateDto("WAIT", "Next round", "Final still to play.");
        }
        return new ScheduleStateDto(open == 0 ? "NEXT_ROUND" : "WAIT", "Draw next round",
                open == 0 ? name + " finished: pair the winners." : open + " game" + (open == 1 ? "" : "s") + " left in the " + name + ".");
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
        List<DivisionDto> divisions = t.getAgeGroups().isEmpty()
                ? List.of(division(t, null, list))
                : t.getAgeGroups().stream().map(g -> division(t, g, list)).toList();
        return new AdminDashboardDto(tournaments.toDto(t), kpis, list.stream().map(this::toDto).toList(), regs, scorerService.assignable(t),
                divisions, scorerService.list(t));
    }

    private DivisionDto division(Tournament t, AgeGroup g, List<Match> all) {
        List<Match> mine = all.stream().filter(m -> StandingsService.inGroup(m.getAgeGroup(), g)).toList();
        return new DivisionDto(g == null ? null : g.getId().toString(), g == null ? t.getName() : g.getName(),
                g == null ? null : g.getBornOnOrAfter(), plan(t, g), nextAction(t, g, mine));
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
            int pts = e.getType().points(m.getTournament().getGameType());
            if (idx >= 0 && idx < periods && pts > 0) {
                List<Integer> side = e.getSide() == Side.home ? home : away;
                side.set(idx, side.get(idx) + pts);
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
                m.getRound(), m.getStage(), m.getPool(), m.getBracketRound(), m.getCourt(), m.getScheduledAt(), m.getStatus(), m.getPeriod(), m.getClock(),
                RegistrationService.ref(m.getHomeTeam()), RegistrationService.ref(m.getAwayTeam()), m.getHomeScore(),
                m.getAwayScore(), homeFouls, awayFouls, new PeriodScores(home, away),
                scorer == null ? null : scorer.getId().toString(), scorer == null ? null : scorer.getName(), m.getVersion(),
                m.getWalkoverWinner(),
                m.getAgeGroup() == null ? null : m.getAgeGroup().getId().toString(),
                m.getAgeGroup() == null ? null : m.getAgeGroup().getName());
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
