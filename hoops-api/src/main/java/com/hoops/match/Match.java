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

    @Enumerated(EnumType.STRING)
    private Stage stage = Stage.LEAGUE;

    /** League games inside a pool (League + Knockout). */
    private String pool;

    /** Knockout only: round number (1 = first) and position in that round, used to pair winners. */
    private Integer bracketRound;
    private Integer bracketSlot;

    /** The age group (competition) this game belongs to; null when the tournament has no age groups. */
    @ManyToOne
    private com.hoops.tournament.AgeGroup ageGroup;

    /** Walkover: the side that turned up. The game is final, 0-0, and not counted as played. */
    @Enumerated(EnumType.STRING)
    private Side walkoverWinner;
    private String court;
    private OffsetDateTime scheduledAt;

    @Enumerated(EnumType.STRING)
    private MatchStatus status = MatchStatus.SCHEDULED;

    private int period;
    private String clock;

    /** Game clock: ms left when last paused or set; null means a full period. */
    private Long clockRemainingMs;

    /** When the clock was last started; null while paused. */
    private java.time.Instant clockStartedAt;

    @ManyToOne(optional = false)
    private Team homeTeam;

    @ManyToOne(optional = false)
    private Team awayTeam;

    private int homeScore;
    private int awayScore;

    @ManyToOne
    private AppUser scorer;

    /** False while the drawn fixtures are a draft that only Admins can see. */
    private boolean published = true;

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
