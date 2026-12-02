package com.hoops.seed;

import com.hoops.match.EventType;
import com.hoops.match.Match;
import com.hoops.match.MatchEvent;
import com.hoops.match.MatchEventRepository;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.match.ScheduleGenerator;
import com.hoops.match.Side;
import com.hoops.team.RegistrationStatus;
import com.hoops.team.Team;
import com.hoops.team.TeamMember;
import com.hoops.team.TeamMemberRepository;
import com.hoops.team.TeamRepository;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import com.hoops.tournament.TournamentRepository;
import com.hoops.tournament.TournamentRules;
import com.hoops.tournament.TournamentStatus;
import com.hoops.user.AppUser;
import com.hoops.user.Role;
import com.hoops.user.UserRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * TEST database only (app.seed-demo=true): fills an empty database with demo users,
 * a league in progress (results, one live game) and a cup open for registration.
 * Every demo account's password is "password123".
 */
@Slf4j
@Component
@Order(2)
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
public class DemoDataSeeder implements ApplicationRunner {
    static final String DEMO_PASSWORD = "password123";

    private final UserRepository users;
    private final TournamentRepository tournaments;
    private final TeamRepository teams;
    private final TeamMemberRepository members;
    private final MatchRepository matches;
    private final MatchEventRepository events;
    private final PasswordEncoder encoder;
    private final ZoneId zone;
    private String hash;

    public DemoDataSeeder(UserRepository users, TournamentRepository tournaments, TeamRepository teams,
                          TeamMemberRepository members, MatchRepository matches, MatchEventRepository events,
                          PasswordEncoder encoder, @Value("${app.zone}") String zone) {
        this.users = users;
        this.tournaments = tournaments;
        this.teams = teams;
        this.members = members;
        this.matches = matches;
        this.events = events;
        this.encoder = encoder;
        this.zone = ZoneId.of(zone);
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (tournaments.count() > 0) return;
        hash = encoder.encode(DEMO_PASSWORD);

        AppUser admin = users.findByEmailIgnoreCase("admin@hoops.test").orElseGet(() -> user("Vishal (Admin)", "admin@hoops.test", Role.ADMIN));
        AppUser scorer = user("Arjun M.", "scorer@hoops.test", Role.SCORER);
        AppUser scorer2 = user("Priya N.", "scorer2@hoops.test", Role.SCORER);
        AppUser captain = user("Karan Shah", "captain@hoops.test", Role.PLAYER);
        AppUser player = user("Aarav Mehta", "player@hoops.test", Role.PLAYER);

        // ---- Summer League: 8 teams, 3 rounds played, round 4 today with one live game ----
        LocalDate today = LocalDate.now(zone);
        Tournament league = tournament("Summer League 2026", "SL", TournamentFormat.LEAGUE, TournamentStatus.IN_PROGRESS,
                today.minusWeeks(3), today.plusWeeks(3), "Andheri Sports Complex", 8, false, null);
        league.getScorers().add(scorer);   // both demo scorers work the league; only Arjun the cup
        league.getScorers().add(scorer2);
        tournaments.save(league);
        String[][] leagueTeams = {
                {"Riverside Rockets", "RR"}, {"Northside Hawks", "NH"}, {"Harbor Kings", "HK"}, {"Valley Vipers", "VV"},
                {"Eastgate Eagles", "EE"}, {"Metro Mavericks", "MM"}, {"Lakeside Lions", "LL"}, {"Hilltop Titans", "HT"}};
        List<Team> lt = new ArrayList<>();
        for (int i = 0; i < leagueTeams.length; i++) {
            Team t = teams.save(new Team(league, leagueTeams[i][0], leagueTeams[i][1], RegistrationStatus.APPROVED));
            lt.add(t);
            AppUser cap = i == 0 ? captain : user(firstNames[i] + " " + lastNames[i], "captain" + (i + 1) + "@demo.test", Role.PLAYER);
            members.save(new TeamMember(t, cap, 4 + i, "PG", true, RegistrationStatus.APPROVED));
            if (i == 0) members.save(new TeamMember(t, player, 23, "SG", false, RegistrationStatus.APPROVED));
            for (int p = 0; p < (i == 0 ? 4 : 5); p++) {
                String name = firstNames[(i * 5 + p + 3) % firstNames.length] + " " + lastNames[(i * 3 + p + 1) % lastNames.length];
                AppUser u = user(name, leagueTeams[i][1].toLowerCase(Locale.ROOT) + (p + 1) + "@demo.test", Role.PLAYER);
                members.save(new TeamMember(t, u, 10 + p * 3 + i % 3, positions[p % positions.length], false, RegistrationStatus.APPROVED));
            }
        }
        // one pending join request for the demo captain to approve
        members.save(new TeamMember(lt.get(0), user("Kabir Sen", "kabir@demo.test", Role.PLAYER), 2, "G", false, RegistrationStatus.PENDING));

        Map<Integer, Integer> slot = new HashMap<>();
        int n = 0;
        for (var p : ScheduleGenerator.roundRobin(lt)) {
            int i = slot.merge(p.round(), 1, Integer::sum) - 1;
            var at = league.getStartDate().plusWeeks(p.round() - 1L).atTime(LocalTime.of(10, 0).plusMinutes(90L * (i / 2))).atZone(zone).toOffsetDateTime();
            Match m = new Match(league, "Round " + p.round(), "Court " + (i % 2 + 1), at, p.home(), p.away());
            m.setScorer(i % 2 == 0 ? scorer : scorer2);
            if (p.round() <= 3) {
                m.setStatus(MatchStatus.FINAL);
                m.setPeriod(4);
                m.setHomeScore(58 + (n * 7) % 23);
                m.setAwayScore(52 + (n * 11) % 25);
                if (m.getHomeScore() == m.getAwayScore()) m.setHomeScore(m.getHomeScore() + 2);
            }
            Match saved = matches.save(m);
            if (p.round() == 4 && i == 0) liveGame(saved, scorer);
            n++;
        }

        // ---- College Cup: knockout, registration open, 2 teams so far ----
        Tournament cup = tournament("College Cup", "CC", TournamentFormat.KNOCKOUT, TournamentStatus.PUBLISHED,
                today.plusWeeks(2), today.plusWeeks(3), "University Gym", 16, true, today.plusWeeks(1));
        cup.getScorers().add(scorer);
        tournaments.save(cup);
        String[][] cupTeams = {{"City United", "CU"}, {"St. Andrews", "SA"}};
        for (int i = 0; i < cupTeams.length; i++) {
            Team t = teams.save(new Team(cup, cupTeams[i][0], cupTeams[i][1], RegistrationStatus.APPROVED));
            members.save(new TeamMember(t, user("Cup Captain " + (i + 1), "cup" + (i + 1) + "@demo.test", Role.PLAYER), 7, "PG", true, RegistrationStatus.APPROVED));
        }

        log.info("Demo data ready. Sign in with admin@hoops.test / scorer@hoops.test / captain@hoops.test / player@hoops.test, password {}",
                DEMO_PASSWORD);
        if (!admin.getEmail().equals("admin@hoops.test")) log.info("Existing admin kept: {}", admin.getEmail());
    }

    /** Puts a few real events on the first round-4 game so the live screens have something to show. */
    private void liveGame(Match m, AppUser scorer) {
        m.setStatus(MatchStatus.LIVE);
        m.setPeriod(2);
        m.setClock("4:12");
        List<TeamMember> home = members.findByTeamIdAndStatusOrderByJerseyNo(m.getHomeTeam().getId(), RegistrationStatus.APPROVED);
        List<TeamMember> away = members.findByTeamIdAndStatusOrderByJerseyNo(m.getAwayTeam().getId(), RegistrationStatus.APPROVED);
        Object[][] script = {
                {1, Side.home, EventType.FG2, 0}, {1, Side.away, EventType.FG3, 1}, {1, Side.home, EventType.FG3, 1},
                {1, Side.away, EventType.FOUL, 2}, {1, Side.home, EventType.FT_MADE, 2}, {1, Side.away, EventType.FG2, 0},
                {2, Side.home, EventType.FG2, 3}, {2, Side.away, EventType.FG2, 4}, {2, Side.home, EventType.FOUL, 0},
                {2, Side.away, EventType.FT_MADE, 1}, {2, Side.home, EventType.FG3, 1}};
        long t0 = System.currentTimeMillis() - script.length * 60_000L;
        for (int k = 0; k < script.length; k++) {
            int period = (Integer) script[k][0];
            Side side = (Side) script[k][1];
            EventType type = (EventType) script[k][2];
            List<TeamMember> roster = side == Side.home ? home : away;
            TeamMember who = roster.get((Integer) script[k][3] % roster.size());
            MatchEvent e = new MatchEvent();
            e.setMatch(m);
            e.setIdempotencyKey(UUID.randomUUID().toString());
            e.setSide(side);
            e.setType(type);
            e.setPeriod(period);
            e.setMember(who);
            e.setPlayerName(who.getUser().getName());
            e.setJerseyNo(who.getJerseyNo());
            e.setCreatedBy(scorer.getId());
            e.setCreatedAt(java.time.Instant.ofEpochMilli(t0 + k * 60_000L));
            events.save(e);
            m.addPoints(side, type.points(m.getTournament().getGameType()));
        }
        matches.save(m);
    }

    private AppUser user(String name, String email, Role role) {
        return users.findByEmailIgnoreCase(email).orElseGet(() -> users.save(new AppUser(name, email, hash, role)));
    }

    private Tournament tournament(String name, String code, TournamentFormat format, TournamentStatus status, LocalDate start,
                                  LocalDate end, String venue, int maxTeams, boolean open, LocalDate deadline) {
        Tournament t = new Tournament();
        t.setName(name);
        t.setShortCode(code);
        t.setFormat(format);
        t.setStatus(status);
        t.setStartDate(start);
        t.setEndDate(end);
        t.setVenue(venue);
        t.setMaxTeams(maxTeams);
        t.setRegistrationOpen(open);
        t.setRegistrationDeadline(deadline);
        t.setRules(new TournamentRules(4, 10, 3, 0, 5, 5, 12));
        return tournaments.save(t);
    }

    private static final String[] firstNames = {"Karan", "Dev", "Ali", "Jay", "Sam", "Ravi", "Kunal", "Amit", "Vikram", "Rohan",
            "Neel", "Sahil", "Om", "Ishan", "Arnav", "Yash", "Tanmay", "Rahul", "Leo", "Nikhil", "Pranav", "Aditya", "Varun",
            "Siddharth", "Harsh", "Manav", "Rishi", "Aryan", "Kabir", "Zaid", "Farhan", "Mihir", "Parth", "Dhruv", "Ayaan",
            "Reyansh", "Vihaan", "Shaurya", "Atharv", "Krish", "Advait", "Rudra", "Ved", "Laksh"};
    private static final String[] lastNames = {"Shah", "Rao", "Khan", "Shetty", "Paul", "Das", "Jain", "Roy", "Nair", "Joshi",
            "Iyer", "Patil", "Gill", "Bose", "Sen", "Kapoor", "Mehta", "Verma", "Dsouza", "Pillai", "Kulkarni", "Reddy"};
    private static final String[] positions = {"SG", "SF", "PF", "C", "G"};
}
