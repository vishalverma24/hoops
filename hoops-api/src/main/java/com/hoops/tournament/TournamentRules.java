package com.hoops.tournament;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Per-tournament game rules, stored as columns on the tournament table. */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class TournamentRules {
    @Min(1) @Max(4) private int periods = 4;
    @Min(1) @Max(20) private int periodMinutes = 10;
    @Min(0) private int pointsWin = 2;
    @Min(0) private int pointsLoss = 1;
    @Min(1) private int teamFoulBonus = 5;
    @Min(1) private int minPlayers = 5;
    @Min(1) private int maxPlayers = 12;
}
