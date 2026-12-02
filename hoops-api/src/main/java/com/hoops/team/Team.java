package com.hoops.team;

import com.hoops.tournament.Tournament;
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

/** A team inside one tournament. Created by a player (its captain); approved by the Admin. */
@Entity
@Table(name = "team")
@Getter
@Setter
@NoArgsConstructor
public class Team {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Tournament tournament;

    private String name;
    private String shortCode;

    @Enumerated(EnumType.STRING)
    private RegistrationStatus status = RegistrationStatus.PENDING;

    /** The age group this team plays in; null when the tournament has no age groups. */
    @ManyToOne
    private com.hoops.tournament.AgeGroup ageGroup;

    /** Pool letter (A, B, ...) once the schedule is drawn; null in a plain league or knockout. */
    private String pool;

    /** Knockout seed (1 = top). Random draw in a knockout, pool finish in League + Knockout. */
    private Integer seed;

    private Instant createdAt = Instant.now();

    public Team(Tournament tournament, String name, String shortCode, RegistrationStatus status) {
        this.tournament = tournament;
        this.name = name;
        this.shortCode = shortCode;
        this.status = status;
    }
}
