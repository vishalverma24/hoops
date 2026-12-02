// Shapes mirror the Spring Boot DTOs. Once springdoc-openapi is in place,
// replace this file with types generated from /v3/api-docs (openapi-typescript).

export type Role = 'ADMIN' | 'SCORER' | 'PLAYER' | 'VIEWER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface SignupRequest {
  name: string;
  email: string;
  password: string;
}

// ---------- Tournament ----------

export type TournamentFormat = 'LEAGUE' | 'KNOCKOUT' | 'LEAGUE_KNOCKOUT';

/** FULL_COURT = 5v5, HALF_COURT = 3x3. Baskets are 1, 2 and 3 on both. */
export type GameType = 'FULL_COURT' | 'HALF_COURT';

export const GAME_TYPE_LABEL: Record<GameType, string> = {
  FULL_COURT: 'Full court (5v5)',
  HALF_COURT: 'Half court (3x3)',
};
export type TournamentStatus = 'DRAFT' | 'PUBLISHED' | 'IN_PROGRESS' | 'COMPLETED';

export interface TournamentRules {
  periods: number;
  periodMinutes: number;
  pointsWin: number;
  pointsLoss: number;
  teamFoulBonus: number;
  minPlayers: number;
  maxPlayers: number;
}

export interface Tournament {
  id: string;
  name: string;
  shortCode: string;
  gameType: GameType;
  format: TournamentFormat;
  status: TournamentStatus;
  startDate: string; // yyyy-mm-dd
  endDate: string;
  venue: string;
  teamCount: number; // approved teams
  maxTeams: number;
  registrationOpen: boolean;
  registrationDeadline?: string;
  rules: TournamentRules;
  progressLabel: string;
  /** Each age group is its own competition. Empty = one competition for everyone. */
  ageGroups: AgeGroup[];
}

export interface AgeGroup {
  id: string;
  name: string;
  /** Oldest allowed age (inclusive). Absent = no limit (Senior). */
  maxAge?: number | null;
}

export interface AgeGroupInput {
  name: string;
  maxAge?: number | null;
}

/** Suggested groups when creating a tournament; the Admin can edit, remove or add. */
export const DEFAULT_AGE_GROUPS: AgeGroupInput[] = [
  { name: 'Under 14', maxAge: 14 },
  { name: 'Under 16', maxAge: 16 },
  { name: 'Under 19', maxAge: 19 },
  { name: 'Senior', maxAge: null },
];

export function ageGroupLabel(g: { name: string; maxAge?: number | null }): string {
  return g.maxAge != null ? `${g.name} (${g.maxAge} & under)` : `${g.name} (any age)`;
}

export interface NewTournament {
  name: string;
  gameType: GameType;
  format: TournamentFormat;
  startDate: string;
  endDate: string;
  venue: string;
  maxTeams: number;
  registrationDeadline: string;
  rules: TournamentRules;
  ageGroups: AgeGroupInput[];
}

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  LEAGUE: 'League',
  KNOCKOUT: 'Knockout',
  LEAGUE_KNOCKOUT: 'League + Knockout',
};

// ---------- Teams and registration ----------

export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TeamRef {
  id: string;
  name: string;
  shortCode: string;
}

export interface TournamentTeam extends TeamRef {
  captainName: string;
  playerCount: number;
  status: RegistrationStatus;
  ageGroupId?: string | null;
}

export type RegistrationMode = 'CREATE_TEAM' | 'JOIN_TEAM';

export interface RegistrationRequest {
  mode: RegistrationMode;
  teamName?: string; // CREATE_TEAM
  shortCode?: string; // CREATE_TEAM
  teamId?: string; // JOIN_TEAM (no longer used)
  /** Required when the tournament has age groups. */
  ageGroupId?: string;
  jerseyNo?: number;
  position?: string;
  /** Required. Only the team's captain and Admins see it. */
  phone: string;
  /** Required, in years. */
  age: number;
}

/** Captain adds a player to the roster by name: no account needed, position optional. */
export interface NewPlayer {
  name: string;
  phone: string;
  age: number;
  jerseyNo?: number;
  position?: string;
}

export interface Registration {
  id: string;
  tournamentId: string;
  tournamentName: string;
  teamId?: string;
  teamName: string;
  playerName: string;
  mode: RegistrationMode;
  status: RegistrationStatus;
  createdAt: string;
  /** Captain's contact number and age (Admins and the player themselves). */
  phone?: string;
  age?: number;
  ageGroupName?: string | null;
}

// ---------- Matches ----------

export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'FINAL';
export type Side = 'home' | 'away';

export interface Match {
  id: string;
  tournamentId: string;
  tournamentName: string;
  round: string;
  stage?: 'LEAGUE' | 'KNOCKOUT';
  /** League games inside a pool (League + Knockout). */
  pool?: string;
  /** Knockout: 1 = first round. */
  bracketRound?: number;
  court: string;
  scheduledAt: string; // ISO
  status: MatchStatus;
  period: number;
  clock?: string;
  home: TeamRef;
  away: TeamRef;
  homeScore: number;
  awayScore: number;
  homeFouls: number;
  awayFouls: number;
  periodScores: { home: number[]; away: number[] };
  scorerId?: string;
  scorerName?: string;
  version: number; // optimistic locking (@Version on Match)
  /** Walkover: the side that turned up. Final at 0-0, not counted as played. */
  walkoverWinner?: Side;
  ageGroupId?: string | null;
  ageGroupName?: string | null;
}

export interface Standing {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  points: number;
  qualifies: boolean;
  /** Pool letter in League + Knockout; absent for a single table. */
  pool?: string;
  /** Walkover wins: +3 points each, not counted in played, PPG or +/- per game. */
  walkovers: number;
  /** Points scored per game (tiebreak 1). */
  ppg: number;
  /** (Points for − against) per game (tiebreak 2). */
  plusMinusPerGame: number;
}

export interface Player {
  id: string;
  name: string;
  jerseyNo?: number | null;
  position?: string | null;
  /** Only present for the team's captain. */
  phone?: string | null;
  age?: number | null;
  isCaptain: boolean;
  fouls?: number;
  isYou?: boolean;
}

export type EventType =
  | 'FG2'
  | 'FG3'
  | 'FT_MADE'
  | 'FT_MISS'
  | 'MISS'
  | 'FOUL'
  | 'REBOUND'
  | 'ASSIST'
  | 'STEAL'
  | 'BLOCK'
  | 'TURNOVER'
  | 'TIMEOUT';

export interface MatchEvent {
  id: string;
  /** Client-generated; the API ignores duplicates so offline retries are safe. */
  idempotencyKey: string;
  matchId: string;
  side: Side;
  type: EventType;
  period: number;
  clock?: string;
  playerId?: string;
  playerName?: string;
  jerseyNo?: number;
  note?: string;
  createdAt: string;
}

/** Both teams' approved players with their fouls in this match (scorer console). */
export interface MatchRosters {
  home: Player[];
  away: Player[];
}

// ---------- Player's team inside one tournament ----------

export interface RosterRequest {
  id: string;
  kind: 'JERSEY_CHANGE' | 'JOIN_REQUEST' | 'INVITE_PENDING';
  title: string;
  detail: string;
}

export interface MyTeam {
  tournamentId: string;
  team: TeamRef;
  youAreCaptain: boolean;
  standingLabel: string;
  nextMatch?: { id: string; opponent: string; round: string; court: string; scheduledAt: string };
  players: Player[];
  pendingRequests: RosterRequest[];
  rosterLocked: boolean;
  maxPlayers: number;
  ageGroup?: AgeGroup | null;
}

// ---------- Admin ----------

export interface Scorer {
  id: string;
  name: string;
  email?: string;
}

/** Adds a scorer to one tournament. Password only when the email has no account yet. */
export interface NewScorer {
  name: string;
  email: string;
  password?: string;
}

export interface AdminTournamentDashboard {
  tournament: Tournament;
  kpis: { matchesToday: number; live: number; missingResults: number; unassignedScorers: number; pendingRegistrations: number };
  matches: Match[];
  registrations: Registration[];
  /** Who can be assigned a match: this tournament's scorers, then Admins. */
  scorers: Scorer[];
  /** Scorers added to this tournament (removable). */
  tournamentScorers: Scorer[];
  /** One entry per age group, or a single entry (ageGroupId null) when the tournament has none. */
  divisions: Division[];
}

/** One competition's draw: how it works out now, and what its schedule button does next. */
export interface Division {
  ageGroupId?: string | null;
  name: string;
  maxAge?: number | null;
  plan: SchedulePlan;
  next: ScheduleState;
}

export interface SchedulePlan {
  teams: number;
  pools: number;
  poolSizes: number[];
  qualifiersPerPool: number;
  bracketSize: number;
  leagueMatches: number;
  knockoutMatches: number;
  summary: string;
}

/** DRAW: first draw. NEXT_ROUND: draw the knockout / next knockout round. WAIT: games still to finish. NONE: nothing to do. */
export interface ScheduleState {
  action: 'DRAW' | 'NEXT_ROUND' | 'WAIT' | 'NONE';
  label: string;
  hint: string;
}
