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
 * captain = false means the captain added them to the roster by name.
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

    /** The player's account. Null for players the captain added by name. */
    @ManyToOne
    private AppUser user;

    /** Name shown on the roster and score sheet. */
    private String name;

    /** Contact number. Only the team's captain and Admins see it. */
    private String phone;

    /** Age in years, for entries made before dates of birth were asked. Only the captain and Admins see it. */
    private Integer age;

    /** Date of birth: decides age-group eligibility. Only the team's captain and Admins see it. */
    private java.time.LocalDate dob;

    /** Age today from the date of birth, or the age stored for older entries. */
    public Integer currentAge() {
        return dob != null ? java.time.Period.between(dob, java.time.LocalDate.now()).getYears() : age;
    }

    private Integer jerseyNo;
    private String position;
    private boolean captain;

    /** The player's email = their account's username: links their stats across teams and tournaments. Lowercase. */
    private String email;

    @Enumerated(EnumType.STRING)
    private RegistrationStatus status = RegistrationStatus.PENDING;

    private Instant createdAt = Instant.now();

    public TeamMember(Team team, AppUser user, Integer jerseyNo, String position, boolean captain, RegistrationStatus status) {
        this.team = team;
        this.user = user;
        this.name = user.getName();
        this.email = user.getEmail() == null ? null : user.getEmail().toLowerCase(java.util.Locale.ROOT);
        this.jerseyNo = jerseyNo;
        this.position = position;
        this.captain = captain;
        this.status = status;
    }

    /** A player the captain adds by name: on the roster straight away, no account needed. */
    public static TeamMember named(Team team, String name, String phone, java.time.LocalDate dob, Integer jerseyNo, String position) {
        TeamMember m = new TeamMember();
        m.dob = dob;
        m.team = team;
        m.name = name;
        m.phone = phone;
        m.jerseyNo = jerseyNo;
        m.position = position;
        m.captain = false;
        m.status = RegistrationStatus.APPROVED;
        return m;
    }

    /** Sets the player's email and, when an account with that email exists, links it. */
    public void linkEmail(String email, AppUser account) {
        this.email = email;
        if (account != null && this.user == null) this.user = account;
    }

    /** An account was created with this player's email: link it. */
    public void linkUser(AppUser account) {
        if (this.user == null) this.user = account;
    }

    public boolean isUser(java.util.UUID userId) {
        return user != null && user.getId().equals(userId);
    }

    /** What the player sees as their registration status. */
    public RegistrationStatus registrationStatus() {
        return captain ? team.getStatus() : status;
    }
}
