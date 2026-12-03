package com.hoops.user;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "app_user")
@Getter
@Setter
@NoArgsConstructor
public class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String name;
    private String email;
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    private Role role;

    private Instant createdAt = Instant.now();

    /** 10-digit contact number. Set when they register a team, or by an Admin. */
    private String phone;

    /** Captains a team in some tournament (set when they register a team; Admin can change it). */
    private boolean captain;

    /** Scores matches (set when added to a tournament's scorers or created as a scorer; Admin can change it). */
    private boolean scorer;

    public AppUser(String name, String email, String passwordHash, Role role) {
        this.name = name;
        this.email = email.toLowerCase().trim();
        this.passwordHash = passwordHash;
        this.role = role;
        this.scorer = role == Role.SCORER;
    }
}
