package com.hoops.tournament;

import com.hoops.api.Dto.NewScorer;
import com.hoops.api.Dto.ScorerDto;
import com.hoops.common.ApiException;
import com.hoops.match.Match;
import com.hoops.match.MatchRepository;
import com.hoops.match.MatchStatus;
import com.hoops.user.AppUser;
import com.hoops.user.Role;
import com.hoops.user.UserRepository;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Scorers belong to tournaments: the Admin adds them per tournament; one account can be in several.
 * A player account can be added too: they keep playing and also score the matches assigned to them
 * (never a match their own team plays in).
 */
@Service
@Transactional(readOnly = true)
public class ScorerService {
    private final TournamentService tournaments;
    private final UserRepository users;
    private final MatchRepository matches;
    private final PasswordEncoder encoder;
    private final TournamentRepository tournamentRepo;

    public ScorerService(TournamentService tournaments, UserRepository users, MatchRepository matches, PasswordEncoder encoder,
                         TournamentRepository tournamentRepo) {
        this.tournaments = tournaments;
        this.users = users;
        this.matches = matches;
        this.encoder = encoder;
        this.tournamentRepo = tournamentRepo;
    }

    public List<ScorerDto> list(UUID tournamentId) {
        return list(tournaments.require(tournamentId));
    }

    /** Public view: names only, no emails. */
    public List<ScorerDto> publicList(UUID tournamentId) {
        return list(tournamentId).stream().map(x -> new ScorerDto(x.id(), x.name(), null)).toList();
    }

    /** The tournament's own scorers. */
    public List<ScorerDto> list(Tournament t) {
        return t.getScorers().stream().sorted(Comparator.comparing(AppUser::getName, String.CASE_INSENSITIVE_ORDER))
                .map(u -> new ScorerDto(u.getId().toString(), u.getName(), u.getEmail())).toList();
    }

    /** Who can be assigned this tournament's matches: its scorers, then Admins. */
    public List<ScorerDto> assignable(Tournament t) {
        return Stream.concat(list(t).stream(), users.findByRoleOrderByName(Role.ADMIN).stream()
                        .map(u -> new ScorerDto(u.getId().toString(), u.getName() + " (Admin)", u.getEmail())))
                .toList();
    }

    public boolean canScore(Tournament t, AppUser u) {
        // Any account added to the tournament's scorers (scorer or player account), or an Admin.
        return u.getRole() == Role.ADMIN || t.getScorers().stream().anyMatch(x -> x.getId().equals(u.getId()));
    }

    /**
     * Adds a scorer to the tournament. An existing scorer account (same email) is reused, so one person
     * keeps one login across tournaments; otherwise a new account is created with the given password.
     */
    @Transactional
    public ScorerDto add(UUID tournamentId, NewScorer in) {
        Tournament t = tournaments.require(tournamentId);
        String email = in.email().trim();
        AppUser u = users.findByEmailIgnoreCase(email).orElse(null);
        if (u == null) {
            if (in.password() == null || in.password().isBlank()) {
                throw ApiException.badRequest("New scorer: set a password (at least 8 characters) to share with them");
            }
            u = users.save(new AppUser(in.name().trim(), email, encoder.encode(in.password()), Role.SCORER));
        } else if (u.getRole() == Role.ADMIN) {
            throw ApiException.conflict("Admins can already score every tournament");
        }
        // An existing player account is fine: they keep playing and can also score here.
        u.setScorer(true);
        UUID uid = u.getId();
        if (t.getScorers().stream().anyMatch(x -> x.getId().equals(uid))) {
            throw ApiException.conflict(u.getName() + " is already a scorer here");
        }
        t.getScorers().add(u);
        return new ScorerDto(u.getId().toString(), u.getName(), u.getEmail());
    }

    /** Removes a scorer from the tournament and unassigns them from its unfinished matches. The account stays. */
    @Transactional
    public void remove(UUID tournamentId, UUID userId) {
        tournaments.require(tournamentId);
        for (Match m : matches.findByTournamentIdOrderByScheduledAt(tournamentId)) {
            if (m.getStatus() != MatchStatus.FINAL && m.getScorer() != null && m.getScorer().getId().equals(userId)) {
                m.setScorer(null);
            }
        }
        // Direct delete of the join row (flushes the unassignments above first).
        if (tournamentRepo.removeScorer(tournamentId, userId) == 0) {
            throw ApiException.notFound("Scorer in this tournament");
        }
    }
}
