package com.hoops.api;

import com.hoops.api.Dto.Decision;
import com.hoops.api.Dto.EditPlayer;
import com.hoops.api.Dto.ProfileDto;
import com.hoops.api.Dto.UpdateProfile;
import com.hoops.api.Dto.InviteRequest;
import com.hoops.api.Dto.MyTeamDto;
import com.hoops.api.Dto.NewPlayer;
import com.hoops.api.Dto.PlayerDto;
import com.hoops.api.Dto.RegistrationDto;
import com.hoops.api.Dto.RegistrationRequest;
import com.hoops.security.CurrentUser;
import com.hoops.team.RegistrationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Player (and captain) actions. Captain rights are checked per team in RegistrationService. */
@RestController
@RequestMapping("/api/v1")
public class PlayerController {
    private final RegistrationService registrations;
    private final com.hoops.stats.StatsService stats;

    public PlayerController(RegistrationService registrations, com.hoops.stats.StatsService stats) {
        this.registrations = registrations;
        this.stats = stats;
    }

    @PostMapping("/tournaments/{tid}/registrations")
    @ResponseStatus(HttpStatus.CREATED)
    public RegistrationDto register(@PathVariable UUID tid, @Valid @RequestBody RegistrationRequest req) {
        return registrations.register(CurrentUser.get(), tid, req);
    }

    /** The signed-in player's own stats, across every team and tournament (by their email). */
    @GetMapping("/me/stats")
    public com.hoops.stats.StatsService.PlayerProfileDto myStats() {
        return stats.mine(CurrentUser.get().id());
    }

    /** The signed-in person's account and every team they're on. */
    @GetMapping("/me/profile")
    public ProfileDto profile() {
        return registrations.profile(CurrentUser.get());
    }

    /** Name and phone; the email is the login and can't change. */
    @PutMapping("/me/profile")
    public ProfileDto updateProfile(@Valid @RequestBody UpdateProfile in) {
        return registrations.updateProfile(CurrentUser.get(), in);
    }

    /** Edit a roster entry (not the email): the team's captain, or the player themself. */
    @PutMapping("/me/players/{mid}")
    public PlayerDto editPlayer(@PathVariable UUID mid, @Valid @RequestBody EditPlayer in) {
        return registrations.editPlayer(CurrentUser.get(), mid, in);
    }

    @GetMapping("/me/registrations")
    public List<RegistrationDto> myRegistrations() {
        return registrations.myRegistrations(CurrentUser.get());
    }

    /** 204 when the player is not on a team in this tournament. teamId picks one when they have two (age groups). */
    @GetMapping("/me/tournaments/{tid}/team")
    public ResponseEntity<MyTeamDto> myTeam(@PathVariable UUID tid, @RequestParam(name = "teamId", required = false) String teamId) {
        return registrations.myTeam(CurrentUser.get(), tid, teamId).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    /** Placeholder: email invites are not sent yet. Players join through the tournament page. */
    @PostMapping("/me/tournaments/{tid}/team/invites")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void invite(@PathVariable UUID tid, @Valid @RequestBody InviteRequest req) {
        CurrentUser.get();
    }

    /** Captain adds a player to their roster by name (no account needed). */
    @PostMapping("/me/tournaments/{tid}/team/players")
    @ResponseStatus(HttpStatus.CREATED)
    public PlayerDto addPlayer(@PathVariable UUID tid, @RequestParam(name = "teamId", required = false) String teamId,
                               @Valid @RequestBody NewPlayer in) {
        return registrations.addPlayer(CurrentUser.get(), tid, teamId, in);
    }

    /** Captain removes a player from their roster. */
    @DeleteMapping("/me/tournaments/{tid}/team/players/{mid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removePlayer(@PathVariable UUID tid, @PathVariable UUID mid) {
        registrations.removePlayer(CurrentUser.get(), tid, mid);
    }

    @PostMapping("/me/tournaments/{tid}/team/requests/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decide(@PathVariable UUID tid, @PathVariable UUID id, @RequestBody Decision d) {
        registrations.decideAsCaptain(CurrentUser.get(), tid, id, d.approve());
    }
}
