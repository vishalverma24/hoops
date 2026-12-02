package com.hoops.api;

import com.hoops.api.Dto.AdminDashboardDto;
import com.hoops.api.Dto.AssignScorer;
import com.hoops.api.Dto.Decision;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.NewScorer;
import com.hoops.api.Dto.NewTournament;
import com.hoops.api.Dto.OpenRegistration;
import com.hoops.api.Dto.ScorerDto;
import com.hoops.api.Dto.TournamentDto;
import com.hoops.api.Dto.Walkover;
import com.hoops.common.ApiException;
import com.hoops.match.MatchService;
import com.hoops.team.RegistrationService;
import com.hoops.tournament.TournamentService;
import com.hoops.user.AppUser;
import com.hoops.user.Role;
import com.hoops.user.UserRepository;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin only (enforced in SecurityConfig for /api/v1/admin/**). */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final TournamentService tournaments;
    private final RegistrationService registrations;
    private final MatchService matches;
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public AdminController(TournamentService tournaments, RegistrationService registrations, MatchService matches,
                           UserRepository users, PasswordEncoder encoder) {
        this.tournaments = tournaments;
        this.registrations = registrations;
        this.matches = matches;
        this.users = users;
        this.encoder = encoder;
    }

    @PostMapping("/tournaments")
    @ResponseStatus(HttpStatus.CREATED)
    public TournamentDto create(@Valid @RequestBody NewTournament in) {
        return tournaments.create(in);
    }

    @GetMapping("/tournaments/{tid}/dashboard")
    public AdminDashboardDto dashboard(@PathVariable UUID tid) {
        return matches.dashboard(tid);
    }

    @PostMapping("/tournaments/{tid}/registrations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decide(@PathVariable UUID tid, @PathVariable UUID id, @RequestBody Decision d) {
        registrations.decideAsAdmin(tid, id, d.approve());
    }

    @PostMapping("/tournaments/{tid}/registration")
    public TournamentDto setRegistration(@PathVariable UUID tid, @RequestBody OpenRegistration body) {
        return tournaments.setRegistrationOpen(tid, body.open());
    }

    @PostMapping("/tournaments/{tid}/schedule")
    @ResponseStatus(HttpStatus.CREATED)
    public List<MatchDto> schedule(@PathVariable UUID tid) {
        return matches.generateSchedule(tid);
    }

    /** League + Knockout: draw the knockout from the pool tables. Knockout: pair the winners of the last round. */
    @PostMapping("/tournaments/{tid}/schedule/next")
    @ResponseStatus(HttpStatus.CREATED)
    public List<MatchDto> nextRound(@PathVariable UUID tid) {
        return matches.nextRound(tid);
    }

    /** The other team did not turn up: final, not counted as played, win points to the team that did. */
    @PostMapping("/matches/{mid}/walkover")
    public MatchDto walkover(@PathVariable UUID mid, @Valid @RequestBody Walkover body) {
        return matches.walkover(mid, body.winner());
    }

    @PutMapping("/matches/{mid}/scorer")
    public MatchDto assignScorer(@PathVariable UUID mid, @Valid @RequestBody AssignScorer body) {
        return matches.assignScorer(mid, UUID.fromString(body.scorerId()));
    }

    @GetMapping("/scorers")
    public List<ScorerDto> scorers() {
        return matches.scorers();
    }

    @PostMapping("/scorers")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ScorerDto createScorer(@Valid @RequestBody NewScorer in) {
        if (users.existsByEmailIgnoreCase(in.email().trim())) throw ApiException.conflict("That email already has an account");
        AppUser u = users.save(new AppUser(in.name().trim(), in.email(), encoder.encode(in.password()), Role.SCORER));
        return new ScorerDto(u.getId().toString(), u.getName());
    }
}
