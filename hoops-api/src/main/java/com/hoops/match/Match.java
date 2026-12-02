package com.hoops.match;

import com.hoops.team.Team;
import com.hoops.tournament.Tournament;
import com.hoops.user.AppUser;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Stored in table "game" (MATCH is an SQL keyword). Scores are kept in step with game_event rows. */
@Entity
@Table(name = "game")
@Getter
@Setter
@NoArgsConstructor
public class Match {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Tournament tournament;

    private String round;
    private String court;
    private OffsetDateTime scheduledAt;

    @Enumerated(EnumType.STRING)
    private MatchStatus status = MatchStatus.SCHEDULED;

    private int period;
    private String clock;

    @ManyToOne(optional = false)
    private Team homeTeam;

    @ManyToOne(optional = false)
    private Team awayTeam;

    private int homeScore;
    private int awayScore;

    @ManyToOne
    private AppUser scorer;

    @Version
    private int version;

    public Match(Tournament tournament, String round, String court, OffsetDateTime scheduledAt, Team home, Team away) {
        this.tournament = tournament;
        this.round = round;
        this.court = court;
        this.scheduledAt = scheduledAt;
        this.homeTeam = home;
        this.awayTeam = away;
    }

    public Team team(Side side) {
        return side == Side.home ? homeTeam : awayTeam;
    }

    public void addPoints(Side side, int points) {
        if (side == Side.home) homeScore += points;
        else awayScore += points;
    }
}
