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

export type TournamentFormat = 'LEAGUE' | 'KNOCKOUT' | 'GROUPS_KNOCKOUT';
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
}

export interface NewTournament {
  name: string;
  format: TournamentFormat;
  startDate: string;
  endDate: string;
  venue: string;
  maxTeams: number;
  registrationDeadline: string;
  rules: TournamentRules;
}

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  LEAGUE: 'League',
  KNOCKOUT: 'Knockout',
  GROUPS_KNOCKOUT: 'Groups + Knockout',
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
}

export type RegistrationMode = 'CREATE_TEAM' | 'JOIN_TEAM';

export interface RegistrationRequest {
  mode: RegistrationMode;
  teamName?: string; // CREATE_TEAM
  shortCode?: string; // CREATE_TEAM
  teamId?: string; // JOIN_TEAM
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
}

// ---------- Matches ----------

export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'FINAL';
export type Side = 'home' | 'away';

export interface Match {
  id: string;
  tournamentId: string;
  tournamentName: string;
  round: string;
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
}

export interface Player {
  id: string;
  name: string;
  jerseyNo: number;
  position: string;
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
}

// ---------- Admin ----------

export interface Scorer {
  id: string;
  name: string;
}

export interface NewScorer {
  name: string;
  email: string;
  password: string;
}

export interface AdminTournamentDashboard {
  tournament: Tournament;
  kpis: { matchesToday: number; live: number; missingResults: number; unassignedScorers: number; pendingRegistrations: number };
  matches: Match[];
  registrations: Registration[];
  scorers: Scorer[];
}
