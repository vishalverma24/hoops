package com.hoops.api;

import com.hoops.api.Dto.AdminDashboardDto;
import com.hoops.api.Dto.AdminPlayerDto;
import com.hoops.api.Dto.AgeGroupDto;
import com.hoops.api.Dto.AgeGroupInput;
import com.hoops.api.Dto.AssignScorer;
import com.hoops.api.Dto.Decision;
import com.hoops.api.Dto.DrawPreviewDto;
import com.hoops.api.Dto.DrawRequest;
import com.hoops.api.Dto.EditMatch;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.NewScorer;
import com.hoops.api.Dto.NewTournament;
import com.hoops.api.Dto.OpenRegistration;
import com.hoops.api.Dto.ScorerDto;
import com.hoops.api.Dto.TournamentDto;
import com.hoops.api.Dto.UpdateTournament;
import com.hoops.api.Dto.Walkover;
import com.hoops.match.MatchService;
import com.hoops.team.RegistrationService;
import com.hoops.security.CurrentUser;
import com.hoops.tournament.ScorerService;
import com.hoops.user.UserAdminService;
import com.hoops.user.UserAdminService.AdminUserDto;
import com.hoops.user.UserAdminService.NewUser;
import com.hoops.user.UserAdminService.UpdateUser;
import com.hoops.tournament.TournamentService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin only (enforced in SecurityConfig for /api/v1/admin/**). */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final TournamentService tournaments;
    private final RegistrationService registrations;
    private final MatchService matches;
    private final ScorerService scorers;
    private final UserAdminService userAdmin;
    private final com.hoops.match.CustomMatchService customMatches;

    public AdminController(TournamentService tournaments, RegistrationService registrations, MatchService matches,
                           ScorerService scorers, UserAdminService userAdmin, com.hoops.match.CustomMatchService customMatches) {
        this.customMatches = customMatches;
        this.tournaments = tournaments;
        this.registrations = registrations;
        this.matches = matches;
        this.scorers = scorers;
        this.userAdmin = userAdmin;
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

    // ---------- Custom matches (one-off games: team names + player names) ----------

    @GetMapping("/custom-matches")
    public List<MatchDto> customMatches() {
        return customMatches.list();
    }

    /** Sets up the game: 3x3 needs 3+ players a team, 5x5 needs 5+. Then score it in the scorer console. */
    @PostMapping("/custom-matches")
    @ResponseStatus(HttpStatus.CREATED)
    public MatchDto createCustomMatch(@Valid @RequestBody Dto.NewCustomMatch in) {
        return customMatches.create(in);
    }

    /** Adds a player to one team of a custom match, while it's on. */
    @PostMapping("/custom-matches/{mid}/players")
    @ResponseStatus(HttpStatus.CREATED)
    public Dto.PlayerDto addCustomPlayer(@PathVariable UUID mid, @Valid @RequestBody Dto.AddCustomPlayer in) {
        return customMatches.addPlayer(mid, in);
    }

    @DeleteMapping("/custom-matches/{mid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCustomMatch(@PathVariable UUID mid) {
        customMatches.delete(mid);
    }

    // ---------- Players (everyone on a roster) ----------

    @GetMapping("/players")
    public List<AdminPlayerDto> players(@RequestParam(name = "q", required = false) String q,
                                        @RequestParam(name = "tournamentId", required = false) String tournamentId) {
        return registrations.allPlayers(q, tournamentId);
    }

    // ---------- Users ----------

    @GetMapping("/users")
    public List<AdminUserDto> users(@RequestParam(name = "q", required = false) String q) {
        return userAdmin.list(q);
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminUserDto addUser(@Valid @RequestBody NewUser in) {
        return userAdmin.add(in);
    }

    /** Tick/untick captain and scorer, or change the phone number. */
    @PatchMapping("/users/{uid}")
    public AdminUserDto updateUser(@PathVariable UUID uid, @Valid @RequestBody UpdateUser in) {
        return userAdmin.update(uid, in);
    }

    /** Deletes the account; their name stays on rosters and score sheets. Not yourself, not the last Admin. */
    @DeleteMapping("/users/{uid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeUser(@PathVariable UUID uid) {
        userAdmin.remove(CurrentUser.get(), uid);
    }

    /** Edit the tournament's details (name, court, format, dates, venue, max teams, rules). */
    @PutMapping("/tournaments/{tid}")
    public TournamentDto update(@PathVariable UUID tid, @Valid @RequestBody UpdateTournament in) {
        return tournaments.update(tid, in);
    }

    @PostMapping("/tournaments/{tid}/age-groups")
    @ResponseStatus(HttpStatus.CREATED)
    public AgeGroupDto addAgeGroup(@PathVariable UUID tid, @Valid @RequestBody AgeGroupInput in) {
        return tournaments.addAgeGroup(tid, in);
    }

    @DeleteMapping("/tournaments/{tid}/age-groups/{gid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeAgeGroup(@PathVariable UUID tid, @PathVariable UUID gid) {
        tournaments.removeAgeGroup(tid, gid);
    }

    /** Rename an age group or change its "born on or after" date. */
    @PutMapping("/tournaments/{tid}/age-groups/{gid}")
    public AgeGroupDto updateAgeGroup(@PathVariable UUID tid, @PathVariable UUID gid, @Valid @RequestBody AgeGroupInput in) {
        return tournaments.updateAgeGroup(tid, gid, in);
    }

    /** Permanently deletes a tournament with its teams, matches and scores. The frontend asks twice first. */
    @DeleteMapping("/tournaments/{tid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID tid) {
        tournaments.delete(tid);
    }

    /** What the draw would look like with these settings (random pools unless poolOf is given). Saves nothing. */
    @PostMapping("/tournaments/{tid}/schedule/preview")
    public DrawPreviewDto previewDraw(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group,
                                      @Valid @RequestBody DrawRequest in) {
        return matches.previewDraw(tid, group, in);
    }

    /** Draw the fixtures with the Admin's settings and pools (from the preview). Closes registration. */
    @PostMapping("/tournaments/{tid}/schedule")
    @ResponseStatus(HttpStatus.CREATED)
    public List<MatchDto> schedule(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group,
                                   @Valid @RequestBody DrawRequest in) {
        return matches.generateSchedule(tid, group, in);
    }

    /** Publish the drafted fixtures: everyone can see them from now on. */
    @PostMapping("/tournaments/{tid}/schedule/publish")
    public List<MatchDto> publishSchedule(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group) {
        return matches.publishSchedule(tid, group);
    }

    /** Throw away drafted fixtures (before publishing) to set up the draw again. */
    @DeleteMapping("/tournaments/{tid}/schedule")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void discardDraft(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group) {
        matches.discardDraft(tid, group);
    }

    /** Change a match that hasn't started: date, time, court, teams. */
    @PutMapping("/matches/{mid}")
    public MatchDto editMatch(@PathVariable UUID mid, @Valid @RequestBody EditMatch in) {
        return matches.editMatch(mid, in);
    }

    /** Draw the quarter-final from the table(s), or pair the winners of the last round. ?group= for one age group. */
    @PostMapping("/tournaments/{tid}/schedule/next")
    @ResponseStatus(HttpStatus.CREATED)
    public List<MatchDto> nextRound(@PathVariable UUID tid, @RequestParam(name = "group", required = false) String group) {
        return matches.nextRound(tid, group);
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

    /** Scorers of one tournament. One account can be added to several tournaments. */
    @GetMapping("/tournaments/{tid}/scorers")
    public List<ScorerDto> scorers(@PathVariable UUID tid) {
        return scorers.list(tid);
    }

    /** Adds a scorer to this tournament: reuses an existing scorer account by email, or creates one (password needed). */
    @PostMapping("/tournaments/{tid}/scorers")
    @ResponseStatus(HttpStatus.CREATED)
    public ScorerDto addScorer(@PathVariable UUID tid, @Valid @RequestBody NewScorer in) {
        return scorers.add(tid, in);
    }

    /** Removes the scorer from this tournament (and its unfinished matches). Their account stays. */
    @DeleteMapping("/tournaments/{tid}/scorers/{uid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeScorer(@PathVariable UUID tid, @PathVariable UUID uid) {
        scorers.remove(tid, uid);
    }
}
