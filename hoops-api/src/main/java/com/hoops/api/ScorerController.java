package com.hoops.api;

import com.hoops.api.Dto.ClockRequest;
import com.hoops.api.Dto.DeleteEvent;
import com.hoops.api.Dto.FinalizeRequest;
import com.hoops.api.Dto.MatchDto;
import com.hoops.api.Dto.MatchEventDto;
import com.hoops.api.Dto.NewEvent;
import com.hoops.match.MatchService;
import com.hoops.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Scorer actions. "Is this scorer assigned to this match?" is checked in MatchService. */
@RestController
@RequestMapping("/api/v1")
public class ScorerController {
    private final MatchService matches;

    public ScorerController(MatchService matches) {
        this.matches = matches;
    }

    @GetMapping("/scorer/matches")
    public List<MatchDto> myMatches() {
        return matches.forScorer(CurrentUser.get());
    }

    @PostMapping("/matches/{mid}/events")
    @ResponseStatus(HttpStatus.CREATED)
    public MatchEventDto addEvent(@PathVariable UUID mid, @Valid @RequestBody NewEvent in,
                                  @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return matches.addEvent(CurrentUser.get(), mid, in, key);
    }

    @DeleteMapping("/matches/{mid}/events/{eventId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEvent(@PathVariable UUID mid, @PathVariable String eventId,
                            @RequestBody(required = false) DeleteEvent body) {
        matches.deleteEvent(CurrentUser.get(), mid, eventId);
    }

    /** Start, pause or set the game clock, or move to another period. Assigned scorer or Admin. */
    @PostMapping("/matches/{mid}/clock")
    public MatchDto clock(@PathVariable UUID mid, @Valid @RequestBody ClockRequest in) {
        return matches.clock(CurrentUser.get(), mid, in);
    }

    @PostMapping("/matches/{mid}/finalize")
    public MatchDto finalizeMatch(@PathVariable UUID mid, @RequestBody(required = false) FinalizeRequest body) {
        return matches.finalizeMatch(CurrentUser.get(), mid);
    }
}
