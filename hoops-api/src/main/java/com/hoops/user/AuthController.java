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

    public AuthController(UserRepository users, PasswordEncoder encoder, JwtService jwt,
                          com.hoops.team.TeamMemberRepository members) {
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
}
