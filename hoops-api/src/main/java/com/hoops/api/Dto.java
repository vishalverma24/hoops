package com.hoops.api;

import com.hoops.match.EventType;
import com.hoops.match.MatchStatus;
import com.hoops.match.Side;
import com.hoops.match.Stage;
import com.hoops.team.RegistrationStatus;
import com.hoops.tournament.Gender;
import com.hoops.tournament.GameType;
import com.hoops.tournament.TournamentFormat;
import com.hoops.tournament.TournamentRules;
import com.hoops.tournament.TournamentStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Request and response shapes. Field names match hoops-web/src/api/types.ts exactly:
 * change one, change the other.
 */
public final class Dto {
    private Dto() {}

    // ---------- Tournament ----------

    public record TournamentDto(String id, String name, String shortCode, GameType gameType, TournamentFormat format,
                                TournamentStatus status,
                                LocalDate startDate, LocalDate endDate, String venue, long teamCount, int maxTeams,
                                boolean registrationOpen, LocalDate registrationDeadline, TournamentRules rules,
                                String progressLabel, List<AgeGroupDto> ageGroups, int courts, Long prizePool,
                                String logo, /* a one-off custom match, not a real tournament */ boolean custom) {}

    /** maxTeams: this category's limit (null = the tournament's); teamCount: approved teams in it. */
    /** format: league / knockout / both, set when this category is drawn; null until then. */
    public record AgeGroupDto(String id, String name, LocalDate bornOnOrAfter, Gender gender, Integer maxTeams, long teamCount,
                              boolean registrationOpen, TournamentFormat format, boolean playerStats) {}

    /** bornOnOrAfter: players must be born on or after this date; null = no limit, e.g. Senior. */
    /** registrationOpen: null = leave as is (new categories start open). */
    /** playerStats: record stats per player in this category; null = leave as is (new categories: off). */
    public record AgeGroupInput(@NotBlank @Size(max = 40) String name, LocalDate bornOnOrAfter, Gender gender,
                                @Min(2) @Max(64) Integer maxTeams, Boolean registrationOpen, Boolean playerStats) {}

    public record NewTournament(@NotBlank @Size(min = 3, max = 80) String name, GameType gameType,
                                TournamentFormat format,
                                @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                                @NotBlank @Size(max = 120) String venue, @Min(8) @Max(64) int maxTeams,
                                LocalDate registrationDeadline, @Valid @NotNull TournamentRules rules,
                                @Valid @Size(max = 12) List<AgeGroupInput> ageGroups, @Min(1) @Max(8) Integer courts,
                                @Min(0) Long prizePool, @Size(max = 400_000, message = "Logo image is too big") String logo,
                                @Size(max = 800_000, message = "Banner image is too big") String banner,
                                @Size(max = 6, message = "Up to 6 sponsor logos") List<@Size(max = 400_000, message = "A sponsor logo is too big") String> sponsors) {}

    /**
     * Admin's draw settings for one competition. League + Knockout: pools, perPool qualifiers from each pool and
     * bestOthers from the combined standings must add up to knockoutTeams (4, 8, 16 or 32). League: the top
     * knockoutTeams of the table. Knockout: every team, byes as needed. poolOf: teamId → pool letter from the preview
     * (leave it out for a random draw).
     */
    public record DrawRequest(@Min(0) @Max(8) Integer pools, @Min(0) @Max(8) Integer perPool, @Min(0) @Max(16) Integer bestOthers,
                              Integer knockoutTeams, @Min(1) @Max(8) int courts, LocalTime firstGame,
                              @Min(1) @Max(300) Integer slotMinutes, @Min(0) @Max(30) Integer roundGapDays,
                              LocalDate startDate, Map<String, String> poolOf, TournamentFormat format,
                              /* Second league for the top N of the first stage (0/null = none). */ @Min(0) @Max(32) Integer secondLeagueTeams,
                              /* 3rd-place match between the semi-final losers. */ Boolean thirdPlace) {}

    public record PoolDto(String name, List<TeamRef> teams) {}

    /** What the draw would look like. problems: why it can't be confirmed yet (empty = ready). */
    public record DrawPreviewDto(List<PoolDto> pools, Map<String, String> poolOf, int teams, int knockoutTeams,
                                 int leagueGames, int knockoutGames, String summary, List<String> problems) {}

    /** Admin changes a match that hasn't started: when, where, and (optionally) who plays. */
    /** time: optional; fixtures are dated, not timed. */
    public record EditMatch(LocalDate date, LocalTime time, @NotBlank @Size(max = 40) String court,
                            String homeTeamId, String awayTeamId) {}

    /** Admin edits a tournament's details. Age groups are edited separately. */
    public record UpdateTournament(@NotBlank @Size(min = 3, max = 80) String name, GameType gameType,
                                   TournamentFormat format,
                                   @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                                   @NotBlank @Size(max = 120) String venue, @Min(8) @Max(64) int maxTeams,
                                   LocalDate registrationDeadline, @Valid @NotNull TournamentRules rules,
                                   @Min(1) @Max(8) Integer courts, @Min(0) Long prizePool,
                                   @Size(max = 400_000, message = "Logo image is too big") String logo,
                                   /* null = leave as is; "" = remove */ @Size(max = 800_000, message = "Banner image is too big") String banner,
                                   /* null = leave as is; [] = remove all */
                                   @Size(max = 6, message = "Up to 6 sponsor logos") List<@Size(max = 400_000, message = "A sponsor logo is too big") String> sponsors) {}

    /** A tournament's banner and sponsor logos: fetched on their own so tournament lists stay small. */
    public record BrandingDto(String banner, List<String> sponsors) {}

    public record OpenRegistration(boolean open) {}

    // ---------- Teams and registration ----------

    public record TeamRef(String id, String name, String shortCode) {}

    /**
     * Result of one competition (an age group, or the whole tournament). champion and runnerUp are set once it is
     * decided: by the Final, or for a League by the table once every game is played. finalMatchId: the Final, if any.
     */
    public record ResultDto(String ageGroupId, String ageGroupName, TeamRef champion, TeamRef runnerUp,
                            String finalMatchId, Integer winnerScore, Integer runnerUpScore, boolean walkover,
                            /* 3rd place: from the 3rd-place match, or the last table when a league decides. */ TeamRef third) {}

    public record TournamentTeamDto(String id, String name, String shortCode, String captainName, long playerCount,
                                    RegistrationStatus status, String ageGroupId) {}

    public enum RegistrationMode { CREATE_TEAM, JOIN_TEAM }

    public record RegistrationRequest(@NotNull RegistrationMode mode, @Size(max = 60) String teamName,
                                      @Size(max = 3) String shortCode, String teamId, String ageGroupId,
                                      @Min(0) @Max(99) Integer jerseyNo, @Size(max = 4) String position,
                                      @NotBlank @Pattern(regexp = "^[0-9]{10}$", message = "Phone number must be 10 digits") String phone,
                                      @NotNull @Past LocalDate dob,
                                      @Valid @Size(max = 20) List<NewPlayer> players) {}

    public record RegistrationDto(String id, String tournamentId, String tournamentName, String teamId, String teamName,
                                  String playerName, RegistrationMode mode, RegistrationStatus status, Instant createdAt,
                                  String phone, Integer age, LocalDate dob, String ageGroupName) {}

    public record Decision(boolean approve) {}

    public record InviteRequest(@NotBlank @Email String email) {}

    /** Captain adds a player by name; jersey and position are optional. */
    /** email: the player's username (their account email, now or later); links their stats everywhere. */
    public record NewPlayer(@NotBlank @Size(max = 80) String name, @Min(0) @Max(99) Integer jerseyNo,
                            @Size(max = 4) String position, @NotBlank @Pattern(regexp = "^[0-9]{10}$", message = "Phone number must be 10 digits") String phone,
                            @NotNull @Past LocalDate dob, @Email(message = "That email doesn't look right") @Size(max = 254) String email) {}

    /** A roster entry's details, edited by the team's captain or the player themself. The email can't change. */
    /** jerseyNo: optional; null clears it. */
    public record EditPlayer(@NotBlank @Size(max = 80) String name, @Min(0) @Max(99) Integer jerseyNo,
                             @Size(max = 4) String position,
                             @NotBlank @Pattern(regexp = "^[0-9]{10}$", message = "Phone number must be 10 digits") String phone,
                             @NotNull @Past LocalDate dob) {}

    // ---------- Profile ----------

    /** The signed-in person: account details (email is the username and can't change) and every team they're on. */
    public record ProfileDto(String id, String name, String email, String phone, com.hoops.user.Role role, String playerKey,
                             List<ProfileEntry> entries) {}

    /** One team the person is on. player: their roster entry (jersey, position, phone, date of birth). */
    public record ProfileEntry(String tournamentId, String tournamentName, String teamId, String teamName, String ageGroupName,
                               boolean captain, RegistrationStatus teamStatus, PlayerDto player) {}

    public record UpdateProfile(@NotBlank @Size(min = 2, max = 80) String name,
                                @Pattern(regexp = "^[0-9]{10}$", message = "Phone number must be 10 digits") String phone) {}

    // ---------- Players ----------

    public record PlayerDto(String id, String name, Integer jerseyNo, String position,
                            @JsonProperty("isCaptain") boolean isCaptain, Integer fouls, @JsonProperty("isYou") Boolean isYou,
                            String phone, Integer age, LocalDate dob, String email, String playerKey) {}

    public record RostersDto(List<PlayerDto> home, List<PlayerDto> away) {}

    public record RosterRequestDto(String id, String kind, String title, String detail) {}

    public record NextMatchDto(String id, String opponent, String round, String court, OffsetDateTime scheduledAt) {}

    public record MyTeamDto(String tournamentId, TeamRef team, boolean youAreCaptain, String standingLabel,
                            NextMatchDto nextMatch, List<PlayerDto> players, List<RosterRequestDto> pendingRequests,
                            boolean rosterLocked, int maxPlayers, AgeGroupDto ageGroup) {}

    // ---------- Matches ----------

    public record PeriodScores(List<Integer> home, List<Integer> away) {}

    public record MatchDto(String id, String tournamentId, String tournamentName, String round, Stage stage, String pool,
                           Integer bracketRound, String court,
                           OffsetDateTime scheduledAt, MatchStatus status, int period, String clock, TeamRef home,
                           TeamRef away, int homeScore, int awayScore, int homeFouls, int awayFouls,
                           PeriodScores periodScores, String scorerId, String scorerName, int version,
                           Side walkoverWinner, String ageGroupId, String ageGroupName, boolean published,
                           boolean clockRunning, Long clockRemainingMs, long periodMs, int homeTimeouts, int awayTimeouts,
                           boolean playerStats, /* custom match: the Admin can add players while it's on */ boolean custom) {

        /** For public pages: who scores a match is visible to Admins only. */
        public MatchDto withoutScorerName() {
            return new MatchDto(id, tournamentId, tournamentName, round, stage, pool, bracketRound, court, scheduledAt, status,
                    period, clock, home, away, homeScore, awayScore, homeFouls, awayFouls, periodScores, scorerId, null,
                    version, walkoverWinner, ageGroupId, ageGroupName, published, clockRunning, clockRemainingMs, periodMs,
                    homeTimeouts, awayTimeouts, playerStats, custom);
        }
    }

    /** A roster entry as the Admin sees it. hasAccount: the player has a Hoops login (captains, or registered users). */
    public record AdminPlayerDto(String id, String name, String phone, LocalDate dob, Integer age, Integer jerseyNo,
                                 String position, boolean captain, boolean hasAccount, String email, String teamId,
                                 String teamName, RegistrationStatus teamStatus, String tournamentId, String tournamentName,
                                 String ageGroupName) {}

    /** The side that turned up. */
    public record Walkover(@NotNull Side winner) {}

    public record MatchEventDto(String id, String idempotencyKey, String matchId, Side side, EventType type, int period,
                                String clock, String playerId, String playerName, Integer jerseyNo, String note,
                                Instant createdAt) {}

    /** The scorer console posts its whole local event; unknown fields (id, matchId, createdAt) are ignored. */
    public record NewEvent(@NotNull Side side, @NotNull EventType type, @Min(1) @Max(10) int period,
                           @Size(max = 8) String clock, String playerId, @Size(max = 80) String playerName,
                           Integer jerseyNo, @Size(max = 120) String note, @Size(max = 64) String idempotencyKey) {}

    public record DeleteEvent(String reason) {}

    /** START / PAUSE the game clock, SET it to remainingMs, or PERIOD: move to a period with a fresh clock. */
    public enum ClockAction { START, PAUSE, SET, PERIOD }

    public record ClockRequest(@NotNull ClockAction action, @Min(0) Long remainingMs, @Min(1) @Max(10) Integer period) {}

    public record FinalizeRequest(Integer version) {}

    public record StandingDto(int rank, String teamId, String teamName, int played, int won, int lost, int pointsFor,
                              int pointsAgainst, int diff, int points, boolean qualifies, String pool, int walkovers,
                              double ppg, double plusMinusPerGame) {}

    /**
     * One team on the combined qualifying leaderboard. seed: knockout seed if it qualifies (1 = best), else null.
     * how: "Pool winner", "Pool 2nd", ..., "Best of rest", or null when out.
     */
    public record QualifierRow(Integer seed, String teamId, String teamName, String pool, int poolRank, int played, int won,
                               int lost, int pointsFor, int pointsAgainst, double ppg, double plusMinusPerGame, String how,
                               int points) {}

    /** poolsComplete: every pool game is final (until then the board is provisional). qualify: knockout places. */
    public record QualifiersDto(boolean poolsComplete, int qualify, int perPool, int bestOthers, List<QualifierRow> rows) {}

    // ---------- Admin ----------

    public record ScorerDto(String id, String name, String email) {}

    /** Adds a scorer to one tournament. Password is needed only when the email has no account yet. */
    public record NewScorer(@NotBlank @Size(max = 80) String name, @NotBlank @Email String email,
                            @Size(min = 8, max = 72) String password) {}

    public record AssignScorer(@NotBlank String scorerId) {}

    public record KpisDto(long matchesToday, long live, long missingResults, long unassignedScorers,
                          long pendingRegistrations) {}

    /** How the draw works out for the current number of approved teams (see ScheduleGenerator.plan). */
    public record SchedulePlanDto(int teams, int pools, List<Integer> poolSizes, int qualifiersPerPool, int bracketSize,
                                  int leagueMatches, int knockoutMatches, String summary) {}

    /** What the Admin can do next with the schedule: DRAW (first draw), NEXT_ROUND (knockout), or NONE. */
    public record ScheduleStateDto(String action, String label, String hint) {}

    /** scorers: who can be assigned (this tournament's scorers + Admins). tournamentScorers: added to this tournament. */
    /** One competition: an age group, or the whole tournament when it has none (ageGroupId null). */
    /** format: this category's (chosen at the draw; before that, the suggested default). */
    public record DivisionDto(String ageGroupId, String name, LocalDate bornOnOrAfter, SchedulePlanDto plan, ScheduleStateDto next,
                              TournamentFormat format) {}

    // ---------- Custom matches ----------

    /** One player typed in by the Admin: just a name, jersey optional. */
    public record CustomPlayer(@NotBlank(message = "Every player needs a name") @Size(max = 80) String name,
                               @Min(0) @Max(99) Integer jerseyNo) {}

    public record CustomTeam(@NotBlank(message = "Give both teams a name") @Size(max = 60) String name,
                             @Size(max = 3) String shortCode,
                             @Valid @NotNull @Size(max = 12, message = "Up to 12 players per team") List<CustomPlayer> players) {}

    /**
     * A one-off game. gameType: 3x3 (at least 3 players a team) or 5x5 (at least 5). periods / periodMinutes: null = the
     * usual (3x3: one 10-minute period; 5x5: four of 10). playerStats: credit baskets to players (default on).
     */
    public record NewCustomMatch(@Size(max = 80) String title, @NotNull GameType gameType, @Min(1) @Max(4) Integer periods,
                                 @Min(1) @Max(20) Integer periodMinutes, @Size(max = 40) String court,
                                 @Size(max = 120) String venue, Boolean playerStats,
                                 @Valid @NotNull CustomTeam home, @Valid @NotNull CustomTeam away) {}

    /** Admin adds a player to a custom match while it's on. */
    public record AddCustomPlayer(@NotNull Side side, @NotBlank(message = "Type the player's name") @Size(max = 80) String name,
                                  @Min(0) @Max(99) Integer jerseyNo) {}

    public record AdminDashboardDto(TournamentDto tournament, KpisDto kpis, List<MatchDto> matches,
                                    List<RegistrationDto> registrations, List<ScorerDto> scorers,
                                    List<DivisionDto> divisions, List<ScorerDto> tournamentScorers) {}
}
