package com.hoops.user;

import com.hoops.common.ApiException;
import com.hoops.security.JwtService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final UserRepository users;
    private final com.hoops.team.TeamMemberRepository members;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final GoogleTokenVerifier google;

    public AuthController(UserRepository users, PasswordEncoder encoder, JwtService jwt,
                          com.hoops.team.TeamMemberRepository members, GoogleTokenVerifier google) {
        this.google = google;
        this.members = members;
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}

    public record SignupRequest(@NotBlank @Size(min = 2, max = 80) String name, @NotBlank @Email String email,
                                @NotBlank @Size(min = 8, max = 72) String password) {}

    public record UserDto(String id, String name, String email, Role role) {
        public static UserDto of(AppUser u) {
            return new UserDto(u.getId().toString(), u.getName(), u.getEmail(), u.getRole());
        }
    }

    public record AuthResponse(String accessToken, UserDto user) {}

    public record GoogleRequest(@NotBlank String credential) {}

    public record GoogleConfig(String clientId) {}

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        AppUser u = users.findByEmailIgnoreCase(req.email().trim())
                .filter(x -> encoder.matches(req.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Wrong email or password"));
        return new AuthResponse(jwt.issue(u), UserDto.of(u));
    }

    /** Self sign-up always creates a PLAYER. Scorers are created by the Admin. */
    @PostMapping("/signup")
    @Transactional
    public AuthResponse signup(@Valid @RequestBody SignupRequest req) {
        if (users.existsByEmailIgnoreCase(req.email().trim())) throw ApiException.conflict("That email already has an account");
        AppUser u = users.save(new AppUser(req.name().trim(), req.email(), encoder.encode(req.password()), Role.PLAYER));
        // Rosters that already list this email: they're this player now, so their stats follow the account.
        members.findByEmailIgnoreCase(u.getEmail()).forEach(m -> m.linkUser(u));
        return new AuthResponse(jwt.issue(u), UserDto.of(u));
    }

    /** The Google Client ID for the website's "Continue with Google" button; null = Google sign-in is off. */
    @GetMapping("/google")
    public GoogleConfig googleConfig() {
        return new GoogleConfig(google.clientId().isBlank() ? null : google.clientId());
    }

    /**
     * Sign in with Google: the website sends the ID token Google gave it. An account with that email signs in (any
     * role); otherwise a PLAYER account is created, and rosters that list the email link to it, as with sign-up.
     */
    @PostMapping("/google")
    @Transactional
    public AuthResponse google(@Valid @RequestBody GoogleRequest req) {
        GoogleTokenVerifier.GoogleUser g = google.verify(req.credential());
        AppUser u = users.findByEmailIgnoreCase(g.email()).orElseGet(() -> {
            // No password: this account signs in with Google (a random, unknown one keeps password sign-in closed).
            AppUser created = users.save(new AppUser(g.name(), g.email().toLowerCase(java.util.Locale.ROOT),
                    encoder.encode(java.util.UUID.randomUUID().toString()), Role.PLAYER));
            members.findByEmailIgnoreCase(created.getEmail()).forEach(m -> m.linkUser(created));
            return created;
        });
        return new AuthResponse(jwt.issue(u), UserDto.of(u));
    }
}
