package com.hoops.team;

import com.hoops.user.AppUser;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A player's place on a team in one tournament. Doubles as their registration:
 * captain = true means they created the team (Admin approves the team);
 * captain = false means they asked to join (the captain approves them).
 */
@Entity
@Table(name = "team_member")
@Getter
@Setter
@NoArgsConstructor
public class TeamMember {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Team team;

    @ManyToOne(optional = false)
    private AppUser user;

    private Integer jerseyNo;
    private String position;
    private boolean captain;

    @Enumerated(EnumType.STRING)
    private RegistrationStatus status = RegistrationStatus.PENDING;

    private Instant createdAt = Instant.now();

    public TeamMember(Team team, AppUser user, Integer jerseyNo, String position, boolean captain, RegistrationStatus status) {
        this.team = team;
        this.user = user;
        this.jerseyNo = jerseyNo;
        this.position = position;
        this.captain = captain;
        this.status = status;
    }

    /** What the player sees as their registration status. */
    public RegistrationStatus registrationStatus() {
        return captain ? team.getStatus() : status;
    }
}
