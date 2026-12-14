package com.hoops.match;

import com.hoops.tournament.AgeGroup;
import com.hoops.tournament.Tournament;
import com.hoops.tournament.TournamentFormat;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** How the Admin set up one competition's draw: pools, who qualifies, knockout size and the schedule. */
@Entity
@Table(name = "draw_setup")
@Getter
@Setter
@NoArgsConstructor
public class DrawSetup {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Tournament tournament;

    /** Null when the tournament has no age groups. */
    @ManyToOne
    private AgeGroup ageGroup;

    /** League, knockout or both, chosen for this category at the draw; null = the tournament's (older draws). */
    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    private TournamentFormat format;

    private int pools;
    private int perPool;
    private int bestOthers;
    private int knockoutTeams;
    private int courts = 2;
    private LocalTime firstGame = LocalTime.of(10, 0);
    private int slotMinutes = 90;
    private int roundGapDays = 7;
    private LocalDate startDate;
}
