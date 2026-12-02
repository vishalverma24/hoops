package com.hoops.tournament;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "tournament")
@Getter
@Setter
@NoArgsConstructor
public class Tournament {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String name;
    private String shortCode;

    @Enumerated(EnumType.STRING)
    private TournamentFormat format;

    @Enumerated(EnumType.STRING)
    private GameType gameType = GameType.FULL_COURT;

    @Enumerated(EnumType.STRING)
    private TournamentStatus status = TournamentStatus.PUBLISHED;

    private LocalDate startDate;
    private LocalDate endDate;
    private String venue;
    private int maxTeams;
    private boolean registrationOpen = true;
    private LocalDate registrationDeadline;

    @Embedded
    private TournamentRules rules = new TournamentRules();

    private Instant createdAt = Instant.now();
}
