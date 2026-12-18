package com.hoops.tournament;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One competition inside a tournament, e.g. "Under 16" (born on or after 1 Jan 2011) or "Senior" (no limit). */
@Entity
@Table(name = "age_group")
@Getter
@Setter
@NoArgsConstructor
public class AgeGroup {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Tournament tournament;

    private String name;

    /** Players must be born on or after this date. Null = no limit. */
    private LocalDate bornOnOrAfter;

    private int sort;

    /** Boys and girls of the same age are separate categories, each with its own draw. */
    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    private Gender gender = Gender.OPEN;

    /** Team limit for this category; null = the tournament's default. */
    private Integer maxTeams;

    /** Captains can register teams in this category (the tournament-wide switch must be open too). */
    private boolean registrationOpen = true;

    /** Scorers credit each event to a player, and box scores / player stats are kept. Chosen by the Admin per category. */
    private boolean playerStats;

    public AgeGroup(Tournament tournament, String name, LocalDate bornOnOrAfter, int sort) {
        this.tournament = tournament;
        this.name = name;
        this.bornOnOrAfter = bornOnOrAfter;
        this.sort = sort;
    }

    public boolean allows(LocalDate dob) {
        return bornOnOrAfter == null || (dob != null && !dob.isBefore(bornOnOrAfter));
    }

    /** "born on or after 1 Jan 2011", for error messages. */
    public String ruleText() {
        return bornOnOrAfter == null ? "open to any age"
                : "for players born on or after " + bornOnOrAfter.format(java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy", java.util.Locale.ENGLISH));
    }
}
