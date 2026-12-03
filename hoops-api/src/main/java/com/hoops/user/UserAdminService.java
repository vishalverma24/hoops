package com.hoops.user;

import com.hoops.common.ApiException;
import com.hoops.security.AuthUser;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin: list, add and remove accounts. */
@Service
@Transactional(readOnly = true)
public class UserAdminService {
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public UserAdminService(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    /** teams: roster places (not rejected); scorerIn: tournaments they're a scorer in. */
    public record AdminUserDto(String id, String name, String email, Role role, Instant createdAt, long teams, long scorerIn,
                               String phone, boolean captain, boolean scorer) {}

    public record NewUser(@NotBlank @Size(min = 2, max = 80) String name, @NotBlank @Email String email,
                          @NotBlank @Size(min = 8, max = 72) String password, @NotNull Role role,
                          @Pattern(regexp = "^([0-9]{10})?$", message = "Phone number must be 10 digits") String phone,
                          Boolean captain, Boolean scorer) {}

    /** Admin ticks or unticks the captain / scorer flags, or changes the phone. Null = leave as is. */
    public record UpdateUser(Boolean captain, Boolean scorer,
                             @Pattern(regexp = "^([0-9]{10})?$", message = "Phone number must be 10 digits") String phone) {}

    public List<AdminUserDto> list(String q) {
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return users.findAllByOrderByNameAsc().stream()
                .filter(u -> needle.isEmpty() || u.getName().toLowerCase(Locale.ROOT).contains(needle) || u.getEmail().contains(needle))
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public AdminUserDto add(NewUser in) {
        String email = in.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmailIgnoreCase(email)) throw ApiException.conflict("That email already has an account");
        AppUser u = new AppUser(in.name().trim(), email, encoder.encode(in.password()), in.role());
        u.setPhone(in.phone() == null || in.phone().isBlank() ? null : in.phone());
        if (in.captain() != null) u.setCaptain(in.captain());
        if (in.scorer() != null) u.setScorer(in.scorer() || in.role() == Role.SCORER);
        return toDto(users.save(u));
    }

    @Transactional
    public AdminUserDto update(UUID id, UpdateUser in) {
        AppUser u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        if (in.captain() != null) u.setCaptain(in.captain());
        if (in.scorer() != null) u.setScorer(in.scorer());
        if (in.phone() != null) u.setPhone(in.phone().isBlank() ? null : in.phone());
        return toDto(u);
    }

    /**
     * Deletes the account. Roster entries keep the player's name (no login), matches they were scoring lose their
     * scorer, and they're taken off every tournament's scorer list. You can't remove yourself or the last Admin.
     */
    @Transactional
    public void remove(AuthUser me, UUID id) {
        if (id.equals(me.id())) throw ApiException.conflict("You can't remove your own account");
        AppUser u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        if (u.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
            throw ApiException.conflict("Keep at least one Admin");
        }
        users.detachFromRosters(id);
        users.unassignFromGames(id);
        users.delete(u);  // tournament_scorer rows go with it (on delete cascade)
    }

    private AdminUserDto toDto(AppUser u) {
        return new AdminUserDto(u.getId().toString(), u.getName(), u.getEmail(), u.getRole(), u.getCreatedAt(),
                users.rosterCount(u.getId()), users.scorerInCount(u.getId()), u.getPhone(), u.isCaptain(), u.isScorer());
    }
}
