package com.hoops.match;

import com.hoops.api.Dto.AdminDashboardDto;
import com.hoops.api.Dto.DivisionDto;
import com.hoops.api.Dto.TeamRef;
import com.hoops.api.Dto.StandingDto;
import com.hoops.api.Dto.PoolDto;
import com.hoops.api.Dto.EditMatch;
import com.hoops.api.Dto.DrawRequest;
import com.hoops.api.Dto.DrawPreviewDto;
import com.hoops.api.Dto.KpisDto;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.MatchEventDto;
import com.hoops.api.Dto.NewEvent;
import com.hoops.api.Dto.QualifierRow;
import com.hoops.api.Dto.QualifiersDto;
import com.hoops.api.Dto.ClockRequest;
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
import com.hoops.tournament.GameType;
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
import java.util.LinkedHashMap;
import java.util.Comparator;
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
    private final DrawSetupRepository drawSetups;
    private final ZoneId zone;

    public MatchService(MatchRepository matches, MatchEventRepository events, TeamRepository teams,
                        TeamMemberRepository members, UserRepository users, TournamentService tournaments,
                        RegistrationService registrations, LiveService live, StandingsService standings,
                        ScorerService scorerService, DrawSetupRepository drawSetups,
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
        this.drawSetups = drawSetups;
        this.zone = ZoneId.of(zone);
    }

    public Match require(UUID id) {
        return matches.findById(id).orElseThrow(() -> ApiException.notFound("Match"));
    }

    // ---------- Reads ----------

    /** Public: draft fixtures (not published yet) don't exist for anyone but Admins. */
    public MatchDto get(UUID id) {
        Match m = require(id);
        if (!m.isPublished()) throw ApiException.notFound("Match");
        return toDto(m);
    }

    public List<MatchDto> forTournament(UUID tournamentId) {
        tournaments.require(tournamentId);
        return matches.findByTournamentIdOrderByScheduledAt(tournamentId).stream().filter(Match::isPublished).map(this::toDto).toList();
    }

    public List<MatchDto> byStatus(MatchStatus status) {
        return matches.findByStatusOrderByScheduledAt(status).stream().filter(Match::isPublished).map(this::toDto).toList();
    }

    /** Scorer: assigned matches in every tournament. Admin: every unfinished match. */
    public List<MatchDto> forScorer(AuthUser me) {
        List<Match> list = me.isAdmin()
                ? matches.findByStatusNotOrderByScheduledAt(MatchStatus.FINAL)
                : matches.findByScorerIdAndStatusNotOrderByScheduledAt(me.id(), MatchStatus.FINAL);
        return list.stream().filter(Match::isPublished).map(this::toDto).toList();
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
        if (!require(matchId).isPublished()) throw ApiException.conflict("Publish the fixtures before scoring this match");
        String key = firstNonBlank(headerKey, in.idempotencyKey()).orElse(UUID.randomUUID().toString());
        Optional<MatchEvent> existing = events.findByIdempotencyKey(key);
        if (existing.isPresent()) {
            if (!existing.get().getMatch().getId().equals(matchId)) throw ApiException.conflict("Idempotency key already used");
            return eventDto(existing.get()); // retry of an event we already have: no double counting
        }

        Match m = require(matchId);
        requireIsScorer(me, m);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        if (m.getStatus() == MatchStatus.SCHEDULED) start(m);
        if (m.getWalkoverWinner() != null) throw ApiException.conflict("Match was a walkover");

        MatchEvent e = new MatchEvent();
        e.setMatch(m);
        e.setIdempotencyKey(key);
        e.setSide(in.side());
        e.setType(in.type());
        e.setPeriod(in.period());
        e.setClock(in.clock() != null ? in.clock() : clockText(remainingMs(m)));
        e.setNote(in.note());
        e.setCreatedBy(me.id());
        boolean playerStats = m.getAgeGroup() != null && m.getAgeGroup().isPlayerStats();
        // Categories that keep player stats: every basket goes to a player (fouls without one are team fouls).
        if (playerStats && in.playerId() == null && in.type().points(m.getTournament().getGameType()) > 0) {
            throw ApiException.badRequest("Pick the player who scored: this category keeps player stats");
        }
        // Fouls go to a player in full court only: 3x3 keeps team fouls.
        boolean teamFoulOnly = in.type() == EventType.FOUL && m.getTournament().getGameType() == GameType.HALF_COURT;
        if (playerStats && in.playerId() != null && in.type() != EventType.TIMEOUT && !teamFoulOnly) {
            TeamMember member = members.findById(UUID.fromString(in.playerId()))
                    .filter(x -> x.getTeam().getId().equals(m.team(in.side()).getId()))
                    .orElseThrow(() -> ApiException.badRequest("That player isn't on the " + in.side() + " team"));
            e.setMember(member);
            e.setPlayerName(member.getName());
            e.setJerseyNo(member.getJerseyNo());
        }

        m.addPoints(in.side(), in.type().points(m.getTournament().getGameType()));
        m.setPeriod(Math.max(m.getPeriod(), in.period()));
        MatchEvent saved = events.save(e);
        if (in.type().points(m.getTournament().getGameType()) > 0) maybeGameUp(m, in.side());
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
        // The basket that ended the game (3x3 game up, or the last event before finalising) can still be undone by
        // the scorer: the game goes back to live. Older events of a final game: Admin corrections only.
        boolean latest = events.findByMatchIdOrderByCreatedAtDesc(m.getId()).stream().findFirst()
                .map(x -> x.getId().equals(e.getId())).orElse(false);
        if (m.getStatus() == MatchStatus.FINAL && !me.isAdmin()) {
            if (!latest) throw ApiException.conflict("Match is final; ask the Admin to correct it");
            requireIsScorer(me, m);
            m.setStatus(MatchStatus.LIVE);
        } else if (m.getStatus() == MatchStatus.FINAL) {
            requireCanScore(me, m);
        } else {
            requireIsScorer(me, m);
        }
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
        finish(m);
        return toDto(m);
    }

    /** Final whistle: stop the clock and, after the last Final of the tournament, complete it. */
    private void finish(Match m) {
        m.setStatus(MatchStatus.FINAL);
        pauseClock(m);
        m.setClock(null);
        // A competition ends with its Final (and 3rd-place match), or with the last league game when a table decides;
        // the tournament completes once every competition has.
        if (m.getStage() == Stage.KNOCKOUT || m.isPublished()) maybeComplete(m.getTournament());
        UUID id = m.getId();
        afterCommit(() -> live.publish(id, "score"));
    }

    /** 3x3: the first team to 21 wins straight away. */
    static final int GAME_UP = 21;
    /** 3x3 overtime: the first team to score 2 points in overtime wins. */
    static final int OVERTIME_POINTS = 2;

    /** After a basket in 3x3: ends the game at 21, or in overtime once a team has scored 2. */
    private void maybeGameUp(Match m, Side scorer) {
        if (m.getTournament().getGameType() != GameType.HALF_COURT || m.getStatus() == MatchStatus.FINAL) return;
        int periods = m.getTournament().getRules().getPeriods();
        boolean overtime = m.getPeriod() > periods;
        int mine = scorer == Side.home ? m.getHomeScore() : m.getAwayScore();
        if (!overtime) {
            if (mine >= GAME_UP) finish(m);
            return;
        }
        int inOvertime = events.findByMatchIdOrderByCreatedAtDesc(m.getId()).stream()
                .filter(e -> e.getSide() == scorer && e.getPeriod() > periods)
                .mapToInt(e -> e.getType().points(GameType.HALF_COURT)).sum();
        if (inOvertime >= OVERTIME_POINTS && m.getHomeScore() != m.getAwayScore()) finish(m);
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

    /**
     * One scorer per match: only the assigned scorer records events, so two devices never score the same game.
     * A match with no scorer assigned can be scored by an Admin.
     */
    private void requireIsScorer(AuthUser me, Match m) {
        if (m.getScorer() == null) {
            if (me.isAdmin()) return;
            throw ApiException.forbidden("No scorer is assigned to this match");
        }
        if (!m.getScorer().getId().equals(me.id()))
            throw ApiException.forbidden("Only " + m.getScorer().getName() + " can score this match");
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
        var p = ScheduleGenerator.plan(standings.formatOf(t, g), n);
        return new SchedulePlanDto(p.teams(), p.pools(), p.poolSizes(), p.qualifiersPerPool(), p.bracketSize(),
                p.leagueMatches(), p.knockoutMatches(), p.summary());
    }

    /** Makes the drafted fixtures of one competition visible to everyone. */
    @Transactional
    public List<MatchDto> publishSchedule(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        List<Match> drafts = matchesIn(t, g).stream().filter(m -> !m.isPublished()).toList();
        if (drafts.isEmpty()) throw ApiException.conflict("There's no draft to publish");
        drafts.forEach(m -> m.setPublished(true));
        return drafts.stream().map(this::toDto).toList();
    }

    /** Throws away drafted fixtures (nothing published yet) so the Admin can set up the draw again. */
    @Transactional
    public void discardDraft(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        List<Match> all = matchesIn(t, g);
        if (all.isEmpty()) throw ApiException.conflict("There's no draft to discard");
        if (all.stream().anyMatch(Match::isPublished)) {
            // A drafted super league or knockout round: drop just that, so it can be drawn again.
            List<Match> drafts = all.stream().filter(m -> !m.isPublished() && m.getStage() != Stage.LEAGUE).toList();
            if (drafts.isEmpty()) throw ApiException.conflict("These fixtures are published: edit matches instead");
            matches.deleteAll(drafts);
            return;
        }
        matches.deleteAll(all);
        approvedIn(t, g).forEach(x -> { x.setPool(null); x.setSeed(null); });
        setupOf(t, g).ifPresent(drawSetups::delete);
    }

    /**
     * The draw, set up by the Admin (DrawRequest): LEAGUE: one round robin, then the top N. KNOCKOUT: random seeds,
     * first round with byes for the top seeds. LEAGUE_KNOCKOUT: round robin inside each pool; the knockout is drawn
     * later from the pool tables ({@link #nextRound}). Games: one round every roundGapDays from the start date, on
     * the chosen courts, slotMinutes apart from the first game.
     *
     * What the draw would look like with these settings. Nothing is saved; a random pool draw unless poolOf is given. */
    public DrawPreviewDto previewDraw(UUID tournamentId, String ageGroupId, DrawRequest r) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        TournamentFormat fmt = r.format() != null ? r.format() : standings.formatOf(t, g);
        List<Team> teams = approvedIn(t, g);
        Map<String, List<Team>> pools = fmt == TournamentFormat.LEAGUE_KNOCKOUT && intOf(r.pools()) > 0 && !teams.isEmpty()
                ? assignPools(teams, intOf(r.pools()), r.poolOf(), false) : new LinkedHashMap<>();
        List<String> problems = drawProblems(t, g, fmt, teams.size(), r, pools);
        Map<String, String> poolOf = new LinkedHashMap<>();
        List<PoolDto> poolDtos = new ArrayList<>();
        pools.forEach((name, list) -> {
            list.forEach(x -> poolOf.put(x.getId().toString(), name));
            poolDtos.add(new PoolDto(name, list.stream().map(MatchService::ref).toList()));
        });
        int n = teams.size();
        int k = knockoutSize(fmt, n, r);
        int second = fmt == TournamentFormat.KNOCKOUT ? 0 : intOf(r.secondLeagueTeams());
        boolean third = Boolean.TRUE.equals(r.thirdPlace()) && k >= 4;
        int leagueGames = switch (fmt) {
            case LEAGUE -> n * (n - 1) / 2;
            case KNOCKOUT -> 0;
            case LEAGUE_KNOCKOUT -> pools.values().stream().mapToInt(l -> l.size() * (l.size() - 1) / 2).sum();
        } + second * (second - 1) / 2;
        int knockoutGames = (fmt == TournamentFormat.KNOCKOUT ? Math.max(n - 1, 0) : Math.max(k - 1, 0)) + (third ? 1 : 0);
        String first = switch (fmt) {
            case LEAGUE -> n + " teams in one table (" + n * (n - 1) / 2 + " games)";
            case KNOCKOUT -> n + " teams in a bracket of " + k + ", from the " + ScheduleGenerator.roundName(k);
            case LEAGUE_KNOCKOUT -> n + " teams in " + pools.size() + " pool" + (pools.size() == 1 ? "" : "s") + " ("
                    + pools.values().stream().mapToInt(l -> l.size() * (l.size() - 1) / 2).sum() + " games). Top "
                    + intOf(r.perPool()) + " of each pool"
                    + (intOf(r.bestOthers()) > 0 ? " + the best " + intOf(r.bestOthers()) + " of the rest" : "") + " go through";
        };
        StringBuilder summary = new StringBuilder(first);
        if (fmt != TournamentFormat.KNOCKOUT) {
            if (second > 0) {
                summary.append(fmt == TournamentFormat.LEAGUE ? ". The top " + second : ". These " + second)
                        .append(" play a super league (").append(second * (second - 1) / 2).append(" games)");
            }
            summary.append(k > 0
                    ? (second > 0 || fmt == TournamentFormat.LEAGUE ? ". The top " + k + " then play the " : " to the ")
                            + ScheduleGenerator.roundName(k) + " (" + (k - 1) + " knockout game" + (k == 2 ? "" : "s") + ")"
                    : ". The " + (second > 0 ? "super league" : "table") + " decides the winner");
        }
        if (third) summary.append(", plus a 3rd-place match");
        summary.append(".");
        return new DrawPreviewDto(poolDtos, poolOf, n, k, leagueGames, knockoutGames, summary.toString(), problems);
    }

    /** Draws the fixtures with the Admin's settings (and pools from the preview, if given), and closes registration. */
    @Transactional
    public List<MatchDto> generateSchedule(UUID tournamentId, String ageGroupId, DrawRequest r) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        TournamentFormat fmt = r.format() != null ? r.format() : standings.formatOf(t, g);
        List<Team> approved = new ArrayList<>(approvedIn(t, g));
        Map<String, List<Team>> pools = fmt == TournamentFormat.LEAGUE_KNOCKOUT && intOf(r.pools()) > 0
                ? assignPools(approved, intOf(r.pools()), r.poolOf(), true) : new LinkedHashMap<>();
        List<String> problems = drawProblems(t, g, fmt, approved.size(), r, pools);
        if (!problems.isEmpty()) throw ApiException.conflict(problems.get(0));

        t.setRegistrationOpen(false);
        Collections.shuffle(approved);
        approved.forEach(x -> { x.setPool(null); x.setSeed(null); });

        List<Match> created = new ArrayList<>();
        switch (fmt) {
            case LEAGUE -> created.addAll(leagueGames(t, approved, null, startOf(t, r), gapOf(r)));
            case KNOCKOUT -> {
                for (int i = 0; i < approved.size(); i++) approved.get(i).setSeed(i + 1);
                created.addAll(firstKnockoutRound(t, approved, startOf(t, r)));
            }
            case LEAGUE_KNOCKOUT -> pools.forEach((name, inPool) -> {
                inPool.forEach(x -> x.setPool(name));
                created.addAll(leagueGames(t, inPool, name, startOf(t, r), gapOf(r)));
            });
        }
        created.forEach(m -> { m.setAgeGroup(g); m.setPublished(false); }); // a draft until the Admin publishes it

        DrawSetup setup = setupOf(t, g).orElseGet(DrawSetup::new);
        setup.setTournament(t);
        setup.setAgeGroup(g);
        setup.setFormat(fmt);
        if (g == null) t.setFormat(fmt); // no categories: the tournament's own format
        setup.setPools(pools.size());
        setup.setPerPool(fmt == TournamentFormat.LEAGUE_KNOCKOUT ? intOf(r.perPool()) : 0);
        setup.setBestOthers(fmt == TournamentFormat.LEAGUE_KNOCKOUT ? intOf(r.bestOthers()) : 0);
        setup.setKnockoutTeams(knockoutSize(fmt, approved.size(), r));
        setup.setSecondLeagueTeams(fmt == TournamentFormat.KNOCKOUT ? 0 : intOf(r.secondLeagueTeams()));
        setup.setThirdPlace(Boolean.TRUE.equals(r.thirdPlace()) && setup.getKnockoutTeams() >= 4);
        setup.setCourts(r.courts());
        // Fixtures are dated, not timed: games keep their order within a day, a minute apart, never shown as a time.
        setup.setFirstGame(r.firstGame() == null ? java.time.LocalTime.MIDNIGHT : r.firstGame());
        setup.setSlotMinutes(r.slotMinutes() == null ? 1 : r.slotMinutes());
        setup.setRoundGapDays(gapOf(r));
        setup.setStartDate(startOf(t, r));
        drawSetups.save(setup);
        return saveScheduled(t, created, setup);
    }

    private List<String> drawProblems(Tournament t, AgeGroup g, TournamentFormat fmt, int n, DrawRequest r, Map<String, List<Team>> pools) {
        List<String> out = new ArrayList<>();
        String what = g == null ? "This tournament" : g.getName();
        if (!matchesIn(t, g).isEmpty()) out.add(what + " already has a schedule");
        out.addAll(ScheduleGenerator.problems(fmt, n, intOf(r.pools()), intOf(r.perPool()), intOf(r.bestOthers()),
                knockoutSize(fmt, n, r), pools.values().stream().map(List::size).toList(), intOf(r.secondLeagueTeams()),
                Boolean.TRUE.equals(r.thirdPlace())));
        if (r.startDate() != null && r.startDate().isAfter(t.getEndDate())) out.add("The start date is after the tournament ends");
        return out;
    }

    private static int intOf(Integer x) {
        return x == null ? 0 : x;
    }

    /** Knockout format: every team (bracket rounded up with byes). Otherwise the Admin's choice. */
    private static int knockoutSize(TournamentFormat fmt, int teams, DrawRequest r) {
        return fmt == TournamentFormat.KNOCKOUT ? ScheduleGenerator.nextPowerOfTwo(Math.max(teams, 2)) : intOf(r.knockoutTeams());
    }

    /**
     * Pools A, B, … : the Admin's assignment (teamId → letter) when it covers exactly these teams, otherwise a random
     * draw. strict: an assignment that no longer matches the teams is an error (they changed since the preview).
     */
    private static Map<String, List<Team>> assignPools(List<Team> teams, int pools, Map<String, String> poolOf, boolean strict) {
        Map<String, List<Team>> out = new LinkedHashMap<>();
        for (int i = 0; i < pools; i++) out.put(ScheduleGenerator.poolName(i), new ArrayList<>());
        boolean given = poolOf != null && !poolOf.isEmpty();
        boolean covers = given && poolOf.size() == teams.size()
                && teams.stream().allMatch(x -> out.containsKey(poolOf.get(x.getId().toString())));
        if (covers) {
            teams.forEach(x -> out.get(poolOf.get(x.getId().toString())).add(x));
            return out;
        }
        if (given && strict) throw ApiException.conflict("The teams or pools changed since the preview: preview the draw again");
        List<Team> shuffled = new ArrayList<>(teams);
        Collections.shuffle(shuffled);
        for (int i = 0; i < shuffled.size(); i++) out.get(ScheduleGenerator.poolName(i % pools)).add(shuffled.get(i));
        return out;
    }

    private static TeamRef ref(Team x) {
        return new TeamRef(x.getId().toString(), x.getName(), x.getShortCode());
    }

    /**
     * The combined qualifying leaderboard. Pools: every pool winner (ranked by points, then points per game, then +/- per
     * game), then every runner-up the same way, down to the places that qualify; then the best of the rest (pool place
     * first, then the same order). League: the one table. Everyone else follows, so the cut line shows.
     */
    private List<QualifierRow> qualifyingRows(Tournament t, AgeGroup g, DrawSetup setup) {
        List<StandingDto> table = standings.standings(t, g);
        // Same order as the pool tables: points first, then points per game, then +/- per game.
        Comparator<StandingDto> byPpg = Comparator.comparingInt(StandingDto::points).reversed()
                .thenComparing(Comparator.comparingDouble(StandingDto::ppg).reversed())
                .thenComparing(Comparator.comparingDouble(StandingDto::plusMinusPerGame).reversed());
        List<StandingDto> ordered = new ArrayList<>();
        List<String> how = new ArrayList<>();
        int qualify;
        if (standings.formatOf(t, g) == TournamentFormat.LEAGUE) {
            qualify = setup.firstStageQualifiers(TournamentFormat.LEAGUE);
            for (StandingDto row : table) { ordered.add(row); how.add(ordered.size() <= qualify ? "Top " + qualify : null); }
        } else {
            int perPool = setup.getPerPool();
            for (int place = 1; place <= perPool; place++) {
                int p = place;
                String label = place == 1 ? "Pool winner" : "Pool " + ordinal(place);
                table.stream().filter(row -> row.rank() == p).sorted(byPpg).forEach(row -> { ordered.add(row); how.add(label); });
            }
            List<StandingDto> rest = table.stream().filter(row -> row.rank() > perPool)
                    .sorted(Comparator.comparingInt(StandingDto::rank).thenComparing(byPpg)).toList();
            for (int i = 0; i < rest.size(); i++) { ordered.add(rest.get(i)); how.add(i < setup.getBestOthers() ? "Best of rest" : null); }
            qualify = (int) how.stream().filter(java.util.Objects::nonNull).count();
        }
        List<QualifierRow> out = new ArrayList<>();
        int seed = 0;
        for (int i = 0; i < ordered.size(); i++) {
            StandingDto r = ordered.get(i);
            Integer s = how.get(i) != null && seed < qualify ? ++seed : null;
            out.add(new QualifierRow(s, r.teamId(), r.teamName(), r.pool(), r.rank(), r.played(), r.won(), r.lost(),
                    r.pointsFor(), r.pointsAgainst(), r.ppg(), r.plusMinusPerGame(), s == null ? null : how.get(i), r.points()));
        }
        return out;
    }

    private static String ordinal(int n) {
        return n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : switch (n % 10) { case 1 -> "st"; case 2 -> "nd"; case 3 -> "rd"; default -> "th"; });
    }

    /** Public: who's on course for the knockout, across all pools. Empty until the draw is published. */
    public QualifiersDto qualifiers(UUID tournamentId, String ageGroupId) {
        Tournament t = tournaments.require(tournamentId);
        AgeGroup g = TournamentService.resolveGroup(t, ageGroupId);
        List<Match> league = matchesIn(t, g).stream().filter(m -> m.getStage() == Stage.LEAGUE).toList();
        if (standings.formatOf(t, g) == TournamentFormat.KNOCKOUT || league.isEmpty() || league.stream().anyMatch(m -> !m.isPublished())) {
            return new QualifiersDto(false, 0, 0, 0, List.of());
        }
        DrawSetup setup = setupOrDefault(t, g, approvedIn(t, g).size());
        boolean complete = league.stream().allMatch(m -> m.getStatus() == MatchStatus.FINAL);
        List<QualifierRow> rows = qualifyingRows(t, g, setup);
        int qualify = (int) rows.stream().filter(r -> r.seed() != null).count();
        return new QualifiersDto(complete, qualify, setup.getPerPool(), setup.getBestOthers(), rows);
    }

    /** Fixtures are just who plays whom: the organiser sets days and times. Internally they sit on the start date, in order. */
    private static LocalDate startOf(Tournament t, DrawRequest r) {
        return r.startDate() != null ? r.startDate() : t.getStartDate();
    }

    private static int gapOf(DrawRequest r) {
        return r.roundGapDays() == null ? 0 : r.roundGapDays();
    }

    private java.util.Optional<DrawSetup> setupOf(Tournament t, AgeGroup g) {
        return drawSetups.findByTournamentId(t.getId()).stream()
                .filter(x -> StandingsService.inGroup(x.getAgeGroup(), g)).findFirst();
    }

    /** The saved setup, or the old fixed defaults for competitions drawn before setups existed. */
    private DrawSetup setupOrDefault(Tournament t, AgeGroup g, int teams) {
        return setupOf(t, g).orElseGet(() -> {
            DrawSetup d = new DrawSetup();
            var plan = ScheduleGenerator.plan(t.getFormat(), teams);
            d.setPools(plan.pools());
            d.setPerPool(t.getFormat() == TournamentFormat.LEAGUE_KNOCKOUT ? plan.qualifiersPerPool() : 0);
            d.setKnockoutTeams(t.getFormat() == TournamentFormat.LEAGUE ? plan.qualifiersPerPool() : plan.bracketSize());
            return d;
        });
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
        if (t.isCustom()) { // one game: done when it is
            if (matches.findByTournamentIdOrderByScheduledAt(t.getId()).stream().allMatch(x -> x.getStatus() == MatchStatus.FINAL))
                t.setStatus(TournamentStatus.COMPLETED);
            return;
        }
        List<Match> all = matches.findByTournamentIdOrderByScheduledAt(t.getId());
        List<AgeGroup> playing = t.getAgeGroups().stream()
                .filter(g -> all.stream().anyMatch(m -> StandingsService.inGroup(m.getAgeGroup(), g))).toList();
        boolean done = t.getAgeGroups().isEmpty() ? finalDone(all, null)
                : !playing.isEmpty() && playing.stream().allMatch(g -> finalDone(all, g));
        if (done) t.setStatus(TournamentStatus.COMPLETED);
    }

    private boolean finalDone(List<Match> all, AgeGroup g) {
        List<Match> mine = all.stream().filter(m -> StandingsService.inGroup(m.getAgeGroup(), g)).toList();
        boolean finalPlayed = mine.stream().anyMatch(m -> m.getStage() == Stage.KNOCKOUT && "Final".equals(m.getRound())
                && m.getStatus() == MatchStatus.FINAL);
        boolean thirdOpen = mine.stream().anyMatch(m -> THIRD_PLACE.equals(m.getRound()) && m.getStatus() != MatchStatus.FINAL);
        if (finalPlayed) return !thirdOpen;
        // No knockout: the last league decides, once every game is final (and published).
        if (mine.isEmpty() || mine.stream().anyMatch(m -> m.getStage() == Stage.KNOCKOUT)) return false;
        Tournament t = mine.get(0).getTournament();
        DrawSetup setup = setupOf(t, g).orElse(null);
        if (setup == null || setup.getKnockoutTeams() > 0) return false;
        boolean secondDrawn = mine.stream().anyMatch(m -> m.getStage() == Stage.SUPER_LEAGUE);
        if (setup.getSecondLeagueTeams() > 0 && !secondDrawn) return false;
        return mine.stream().allMatch(m -> m.isPublished() && m.getStatus() == MatchStatus.FINAL);
    }

    /** Round name of the 3rd-place match (knockout stage, same bracket round as the Final, slot 1). */
    public static final String THIRD_PLACE = "3rd place";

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
        if (all.stream().anyMatch(m -> !m.isPublished())) throw ApiException.conflict("Publish the fixtures first");
        List<Match> knockout = all.stream().filter(m -> m.getStage() == Stage.KNOCKOUT).toList();
        DrawSetup setup = setupOrDefault(t, g, approvedIn(t, g).size());
        LocalDate lastDay = all.stream().map(m -> m.getScheduledAt().atZoneSameInstant(zone).toLocalDate())
                .max(LocalDate::compareTo).orElse(t.getStartDate());

        List<Match> second = all.stream().filter(m -> m.getStage() == Stage.SUPER_LEAGUE).toList();
        if (knockout.isEmpty()) {
            if (standings.formatOf(t, g) == TournamentFormat.KNOCKOUT) throw ApiException.conflict("Nothing to draw yet");
            long open = all.stream().filter(m -> m.getStage() == Stage.LEAGUE && m.getStatus() != MatchStatus.FINAL).count();
            if (open > 0) throw ApiException.conflict(open + " league game" + (open == 1 ? " is" : "s are") + " not final yet");
            List<Team> approved = approvedIn(t, g);
            Map<String, Team> byId = new HashMap<>();
            approved.forEach(x -> byId.put(x.getId().toString(), x));

            // Pools / first table done → the super league for the qualifiers (seeded in qualifying order).
            if (setup.getSecondLeagueTeams() > 0 && second.isEmpty()) {
                approved.forEach(x -> x.setSeed(null));
                List<Team> qualified = qualifyingRows(t, g, setup).stream().filter(r -> r.seed() != null)
                        .map(r -> byId.get(r.teamId())).toList();
                for (int i = 0; i < qualified.size(); i++) qualified.get(i).setSeed(i + 1);
                List<Match> games = superLeagueGames(t, qualified, lastDay.plusDays(setup.getRoundGapDays()), setup.getRoundGapDays());
                games.forEach(m -> { m.setAgeGroup(g); m.setPublished(false); }); // a draft: the Admin can edit, then publish
                return saveScheduled(t, games, setup);
            }
            long openSecond = second.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
            if (openSecond > 0) {
                throw ApiException.conflict(openSecond + " super league game" + (openSecond == 1 ? " is" : "s are") + " not final yet");
            }
            if (setup.getKnockoutTeams() == 0) {
                throw ApiException.conflict("There's no knockout: the " + (second.isEmpty() ? "table" : "super league") + " decides the winner");
            }
            // Last league done → the knockout: top K of the super league, or the qualifiers of the first stage.
            approved.forEach(x -> x.setSeed(null));
            List<Team> seeded = second.isEmpty()
                    ? qualifyingRows(t, g, setup).stream().filter(r -> r.seed() != null).map(r -> byId.get(r.teamId())).toList()
                    : standings.secondLeague(t, g).stream().limit(setup.getKnockoutTeams()).map(r -> byId.get(r.teamId())).toList();
            for (int i = 0; i < seeded.size(); i++) seeded.get(i).setSeed(i + 1);
            List<Match> first = firstKnockoutRound(t, seeded, lastDay.plusDays(setup.getRoundGapDays()));
            first.forEach(m -> { m.setAgeGroup(g); m.setPublished(false); }); // a draft: the Admin can edit, then publish
            return saveScheduled(t, first, setup);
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
        LocalDate day = lastDay.plusDays(setup.getRoundGapDays());
        List<Match> created = new ArrayList<>();
        for (int s = 0; s < nextSlots; s++) {
            Team a = winners.get(2 * s);
            Team b = winners.get(2 * s + 1);
            Match m = new Match(t, name, "Court 1", day.atStartOfDay(zone).toOffsetDateTime(), a, b);
            m.setStage(Stage.KNOCKOUT);
            m.setBracketRound(round + 1);
            m.setBracketSlot(s);
            m.setAgeGroup(g);
            m.setPublished(false); // a draft: the Admin can edit, then publish
            created.add(m);
        }
        // Drawing the Final after the semi-finals: the two losers play for 3rd, if the Admin asked for it.
        if (nextSlots == 1 && setup.isThirdPlace() && current.size() == 2) {
            Match third = new Match(t, THIRD_PLACE, "Court 1", day.atStartOfDay(zone).toOffsetDateTime(), loser(current.get(0)), loser(current.get(1)));
            third.setStage(Stage.KNOCKOUT);
            third.setBracketRound(round + 1);
            third.setBracketSlot(1);
            third.setAgeGroup(g);
            third.setPublished(false);
            created.add(0, third); // played before the Final
        }
        return saveScheduled(t, created, setup);
    }

    /** Round robin for the super league: the qualified teams, one round every gapDays from start. */
    private List<Match> superLeagueGames(Tournament t, List<Team> list, LocalDate start, int gapDays) {
        List<Match> out = new ArrayList<>();
        for (var p : ScheduleGenerator.roundRobin(list)) {
            LocalDate day = start.plusDays((long) gapDays * (p.round() - 1));
            Match m = new Match(t, "Super league · Round " + p.round(), "Court 1", day.atStartOfDay(zone).toOffsetDateTime(), p.home(), p.away());
            m.setStage(Stage.SUPER_LEAGUE);
            out.add(m);
        }
        return out;
    }

    private List<Match> leagueGames(Tournament t, List<Team> list, String pool, LocalDate start, int gapDays) {
        List<Match> out = new ArrayList<>();
        for (var p : ScheduleGenerator.roundRobin(list)) {
            LocalDate day = start.plusDays((long) gapDays * (p.round() - 1));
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
    /** Courts in parallel, slotMinutes apart from the first game, after any games already on that day. */
    private List<MatchDto> saveScheduled(Tournament t, List<Match> created, DrawSetup setup) {
        Map<LocalDate, Integer> slotOfDay = gamesPerDay(t);
        int courts = Math.max(setup.getCourts(), 1);
        for (Match m : created) {
            LocalDate day = m.getScheduledAt().atZoneSameInstant(zone).toLocalDate();
            int i = slotOfDay.merge(day, 1, Integer::sum) - 1;
            m.setScheduledAt(day.atTime(setup.getFirstGame().plusMinutes((long) setup.getSlotMinutes() * (i / courts)))
                    .atZone(zone).toOffsetDateTime());
            m.setCourt("Court " + (i % courts + 1));
        }
        return matches.saveAll(created).stream().map(m -> toDto(m, Collections.emptyList())).toList();
    }


    private static Team loser(Match m) {
        Team w = winner(m);
        return w == m.getHomeTeam() ? m.getAwayTeam() : m.getHomeTeam();
    }

    private static Team winner(Match m) {
        if (m.getWalkoverWinner() != null) return m.team(m.getWalkoverWinner());
        return m.getHomeScore() >= m.getAwayScore() ? m.getHomeTeam() : m.getAwayTeam();
    }

    /**
     * Admin changes a match that hasn't started: date, time, court and, optionally, the teams (approved teams of the
     * same competition).
     */
    @Transactional
    public MatchDto editMatch(UUID matchId, EditMatch in) {
        Match m = require(matchId);
        if (m.getStatus() != MatchStatus.SCHEDULED) throw ApiException.conflict("Only matches that haven't started can be changed");
        Team home = in.homeTeamId() == null || in.homeTeamId().isBlank() ? m.getHomeTeam() : teamFor(m, in.homeTeamId());
        Team away = in.awayTeamId() == null || in.awayTeamId().isBlank() ? m.getAwayTeam() : teamFor(m, in.awayTeamId());
        if (home.getId().equals(away.getId())) throw ApiException.badRequest("A team can't play itself");
        if (m.getStage() == Stage.KNOCKOUT) {
            swapIntoKnockout(m, Side.home, home);
            swapIntoKnockout(m, Side.away, away);
        }
        m.setHomeTeam(home);
        m.setAwayTeam(away);
        java.time.LocalTime at = in.time() != null ? in.time() : m.getScheduledAt().atZoneSameInstant(zone).toLocalTime();
        LocalDate on = in.date() != null ? in.date() : m.getScheduledAt().atZoneSameInstant(zone).toLocalDate();
        m.setScheduledAt(on.atTime(at).atZone(zone).toOffsetDateTime());
        m.setCourt(in.court().trim());
        afterCommit(() -> live.publish(matchId, "score"));
        return toDto(m);
    }

    /**
     * Editing the knockout draw: putting a team into this game moves the team it replaces into the new team's old
     * place in the same round (another game, or its bye), so every team stays in the bracket once. Only qualified
     * teams (seeded) can be picked.
     */
    private void swapIntoKnockout(Match m, Side side, Team incoming) {
        Team outgoing = m.team(side);
        if (outgoing.getId().equals(incoming.getId())) return;
        // Already in this game (home and away swapped round): nothing moves elsewhere.
        if (m.getHomeTeam().getId().equals(incoming.getId()) || m.getAwayTeam().getId().equals(incoming.getId())) return;
        List<Match> round = matchesIn(m.getTournament(), m.getAgeGroup()).stream()
                .filter(x -> x.getStage() == Stage.KNOCKOUT && x.getBracketRound() == m.getBracketRound() && !x.getId().equals(m.getId()))
                .toList();
        for (Match other : round) {
            if (other.getStatus() != MatchStatus.SCHEDULED && (other.getHomeTeam().getId().equals(incoming.getId())
                    || other.getAwayTeam().getId().equals(incoming.getId()))) {
                throw ApiException.conflict(incoming.getName() + "'s game has already started");
            }
            if (other.getHomeTeam().getId().equals(incoming.getId())) { other.setHomeTeam(outgoing); return; }
            if (other.getAwayTeam().getId().equals(incoming.getId())) { other.setAwayTeam(outgoing); return; }
        }
        if (m.getBracketRound() != 1) {
            throw ApiException.badRequest(incoming.getName() + " isn't in the " + m.getRound() + ": pick a team from this round");
        }
        // Only qualified teams (they have a seed) can be in the knockout.
        if (incoming.getSeed() == null) {
            throw ApiException.badRequest(incoming.getName() + " didn't qualify for the knockout");
        }
        // The picked team had a bye: swap seeds, so the bye goes to the replaced team.
        Integer seed = incoming.getSeed();
        incoming.setSeed(outgoing.getSeed());
        outgoing.setSeed(seed);
    }

    private Team teamFor(Match m, String teamId) {
        Team x;
        try {
            x = teams.findById(UUID.fromString(teamId)).orElse(null);
        } catch (IllegalArgumentException e) {
            x = null;
        }
        if (x == null || !x.getTournament().getId().equals(m.getTournament().getId())
                || !StandingsService.inGroup(x.getAgeGroup(), m.getAgeGroup()) || x.getStatus() != RegistrationStatus.APPROVED) {
            throw ApiException.badRequest("Pick an approved team from this competition");
        }
        return x;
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
        if (!m.isPublished()) throw ApiException.conflict("Publish the fixtures first");
        m.setWalkoverWinner(winner);
        m.setHomeScore(0);
        m.setAwayScore(0);
        m.setStatus(MatchStatus.FINAL);
        pauseClock(m);
        m.setClock(null);
        maybeComplete(m.getTournament());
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
        List<Match> draftKnockout = list.stream().filter(m -> !m.isPublished() && m.getStage() != Stage.LEAGUE).toList();
        if (!draftKnockout.isEmpty() && list.stream().anyMatch(Match::isPublished)) {
            Match d = draftKnockout.stream().filter(m -> !THIRD_PLACE.equals(m.getRound())).findFirst().orElse(draftKnockout.get(0));
            String round = d.getStage() == Stage.SUPER_LEAGUE ? "super league" : d.getRound()
                    + (draftKnockout.stream().anyMatch(m -> THIRD_PLACE.equals(m.getRound())) ? " and 3rd-place match" : "");
            return new ScheduleStateDto("PUBLISH", "Publish " + round,
                    "Draft " + round + ": only Admins can see it. Change any team below (the team it replaces swaps into its place), "
                            + "then publish. Or discard it and draw the " + round + " again.");
        }
        if (list.stream().anyMatch(m -> !m.isPublished())) {
            return new ScheduleStateDto("PUBLISH", "Publish fixtures",
                    "Draft: only Admins can see these fixtures. Check the pools and matches below, edit any match, then publish. "
                            + "Or discard the draft and set up the draw again.");
        }
        List<Match> knockout = list.stream().filter(m -> m.getStage() == Stage.KNOCKOUT).toList();
        if (knockout.isEmpty()) {
            DrawSetup setup = setupOrDefault(t, g, approvedIn(t, g).size());
            List<Match> second = list.stream().filter(m -> m.getStage() == Stage.SUPER_LEAGUE).toList();
            long openFirst = list.stream().filter(m -> m.getStage() == Stage.LEAGUE && m.getStatus() != MatchStatus.FINAL).count();
            String from = standings.formatOf(t, g) == TournamentFormat.LEAGUE
                    ? "the top " + setup.firstStageQualifiers(TournamentFormat.LEAGUE) + " of the table"
                    : "the top " + setup.getPerPool() + " of each pool"
                            + (setup.getBestOthers() > 0 ? " and the best " + setup.getBestOthers() + " of the rest" : "");
            if (setup.getSecondLeagueTeams() > 0 && second.isEmpty()) {
                return new ScheduleStateDto(openFirst == 0 ? "NEXT_ROUND" : "WAIT", "Draw super league",
                        openFirst == 0 ? "All league games are final: " + from + " play the super league."
                                : openFirst + " league game" + (openFirst == 1 ? "" : "s") + " left before the super league can be drawn.");
            }
            long open = second.isEmpty() ? openFirst : second.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
            String league = second.isEmpty() ? "league" : "super league";
            if (setup.getKnockoutTeams() == 0) {
                return open == 0 ? new ScheduleStateDto("NONE", "", "All " + league + " games are final: the table decides the winner.")
                        : new ScheduleStateDto("WAIT", "No knockout", open + " " + league + " game" + (open == 1 ? "" : "s")
                                + " left. The " + league + " table decides the winner.");
            }
            String stage = ScheduleGenerator.roundName(setup.getKnockoutTeams()).toLowerCase(java.util.Locale.ROOT);
            String seededFrom = second.isEmpty() ? from : "the top " + setup.getKnockoutTeams() + " of the super league";
            return new ScheduleStateDto(open == 0 ? "NEXT_ROUND" : "WAIT", "Draw " + stage,
                    open == 0 ? "All " + league + " games are final: seed the " + stage + " from " + seededFrom + "."
                            : open + " " + league + " game" + (open == 1 ? "" : "s") + " left before the " + stage + " can be drawn.");
        }
        int round = knockout.stream().mapToInt(Match::getBracketRound).max().orElse(1);
        List<Match> current = knockout.stream().filter(m -> m.getBracketRound() == round).toList();
        long open = current.stream().filter(m -> m.getStatus() != MatchStatus.FINAL).count();
        String name = current.stream().map(Match::getRound).filter(x -> !THIRD_PLACE.equals(x)).findFirst().orElse(current.get(0).getRound());
        if ("Final".equals(name)) {
            boolean third = current.stream().anyMatch(m -> THIRD_PLACE.equals(m.getRound()));
            return open == 0 ? new ScheduleStateDto("NONE", "", "The final" + (third ? " and 3rd-place match are" : " is") + " done.")
                    : new ScheduleStateDto("WAIT", "Next round", (third ? "Final and 3rd-place match" : "Final") + " still to play.");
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
                g == null ? null : g.getBornOnOrAfter(), plan(t, g), nextAction(t, g, mine), standings.formatOf(t, g));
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
        int homeTimeouts = 0;
        int awayTimeouts = 0;
        for (MatchEvent e : evs) {
            if (e.getType() == EventType.TIMEOUT) {
                if (e.getSide() == Side.home) homeTimeouts++;
                else awayTimeouts++;
            }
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
                m.getRound(), m.getStage(), m.getPool(), m.getBracketRound(), m.getCourt(), m.getScheduledAt(), m.getStatus(), m.getPeriod(),
                m.getStatus() == MatchStatus.LIVE ? clockText(remainingMs(m)) : m.getClock(),
                RegistrationService.ref(m.getHomeTeam()), RegistrationService.ref(m.getAwayTeam()), m.getHomeScore(),
                m.getAwayScore(), homeFouls, awayFouls, new PeriodScores(home, away),
                scorer == null ? null : scorer.getId().toString(), scorer == null ? null : scorer.getName(), m.getVersion(),
                m.getWalkoverWinner(),
                m.getAgeGroup() == null ? null : m.getAgeGroup().getId().toString(),
                m.getAgeGroup() == null ? null : m.getAgeGroup().getName(), m.isPublished(),
                m.getClockStartedAt() != null, remainingMs(m), periodMs(m, m.getPeriod()), homeTimeouts, awayTimeouts,
                m.getAgeGroup() != null && m.getAgeGroup().isPlayerStats(), m.getTournament().isCustom());
    }

    // ---------- Game clock ----------

    /** Overtime periods are 5 minutes. */
    static final long OVERTIME_MS = 5 * 60_000L;

    static long periodMs(Match m, int period) {
        int periods = m.getTournament().getRules().getPeriods();
        if (period > periods) return OVERTIME_MS;
        return m.getTournament().getRules().getPeriodMinutes() * 60_000L;
    }

    /** Time left right now: the stored value, minus the time it has been running. */
    static long remainingMs(Match m) {
        long left = m.getClockRemainingMs() == null ? periodMs(m, Math.max(1, m.getPeriod())) : m.getClockRemainingMs();
        if (m.getClockStartedAt() != null) left -= java.time.Duration.between(m.getClockStartedAt(), java.time.Instant.now()).toMillis();
        return Math.max(0, left);
    }

    static String clockText(long ms) {
        long secs = (ms + 999) / 1000;
        return String.format("%d:%02d", secs / 60, secs % 60);
    }

    private static void pauseClock(Match m) {
        if (m.getClockStartedAt() == null) return;
        m.setClockRemainingMs(remainingMs(m));
        m.setClockStartedAt(null);
    }

    /** The assigned scorer or an Admin runs the clock; every screen follows it. */
    @Transactional
    public MatchDto clock(AuthUser me, UUID matchId, ClockRequest in) {
        Match m = require(matchId);
        if (!m.isPublished()) throw ApiException.conflict("Publish the fixtures before scoring this match");
        requireCanScore(me, m);
        if (m.getStatus() == MatchStatus.FINAL) throw ApiException.conflict("Match is already final");
        if (m.getWalkoverWinner() != null) throw ApiException.conflict("Match was a walkover");
        switch (in.action()) {
            case START -> {
                if (m.getStatus() == MatchStatus.SCHEDULED) start(m);
                if (m.getClockStartedAt() == null) {
                    m.setClockRemainingMs(remainingMs(m));
                    if (m.getClockRemainingMs() > 0) m.setClockStartedAt(java.time.Instant.now());
                }
            }
            case PAUSE -> pauseClock(m);
            case SET -> {
                if (in.remainingMs() == null) throw ApiException.badRequest("remainingMs is required");
                boolean running = m.getClockStartedAt() != null;
                m.setClockRemainingMs(Math.min(in.remainingMs(), periodMs(m, Math.max(1, m.getPeriod()))));
                m.setClockStartedAt(running ? java.time.Instant.now() : null);
            }
            case PERIOD -> {
                if (in.period() == null) throw ApiException.badRequest("period is required");
                if (m.getStatus() == MatchStatus.SCHEDULED) start(m);
                m.setPeriod(in.period());
                m.setClockStartedAt(null);
                m.setClockRemainingMs(periodMs(m, in.period()));
            }
        }
        m.setClock(clockText(remainingMs(m)));
        afterCommit(() -> live.publish(matchId, "clock"));
        return toDto(m);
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
