package com.hoops.security;

import com.hoops.user.Role;
import java.util.UUID;

/** The signed-in user, taken from the JWT. Put in the SecurityContext as the principal. */
public record AuthUser(UUID id, String name, Role role) {
    public boolean isAdmin() {
        return role == Role.ADMIN;
    }
}
