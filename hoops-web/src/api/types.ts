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
  /** Cash prize pool in rupees; absent = not announced. */
  prizePool?: number | null;
  /** A built-in logo path ("/logos/agra.webp") or an uploaded image (data URL); absent = none. */
  logo?: string | null;
  /** A one-off custom match (stored as its own tiny tournament); not shown with tournaments. */
  custom?: boolean;
  progressLabel: string;
  /** Courts the venue has (default for the draw). */
  courts: number;
  /** Each age group is its own competition. Empty = one competition for everyone. */
  ageGroups: AgeGroup[];
}

export type Gender = 'OPEN' | 'BOYS' | 'GIRLS';
export const GENDER_LABEL: Record<Gender, string> = { OPEN: 'Open', BOYS: 'Boys', GIRLS: 'Girls' };

/** One category: an age group, optionally boys or girls only, with its own teams, draw and team limit. */
export interface AgeGroup {
  id: string;
  name: string;
  /** Players must be born on or after this date (YYYY-MM-DD). Absent = no limit (Senior). */
  bornOnOrAfter?: string | null;
  gender?: Gender;
  /** This category's team limit; absent = the tournament's. */
  maxTeams?: number | null;
  /** Approved teams in it. */
  teamCount?: number;
  /** Captains can register in this category (the tournament-wide switch must be open too). */
  registrationOpen?: boolean;
  /** League / knockout / both: set when this category is drawn; absent until then. */
  format?: TournamentFormat | null;
  /** Scorers credit each event to a player; box scores and player stats are kept. */
  playerStats?: boolean;
}

export interface AgeGroupInput {
  name: string;
  bornOnOrAfter?: string | null;
  gender?: Gender;
  maxTeams?: number | null;
  /** Leave out to keep as is. */
  registrationOpen?: boolean;
  /** Keep stats per player in this category. Leave out to keep as is (new categories: off). */
  playerStats?: boolean;
}

/** "Under 19" + Girls → "Under 19 Girls"; switching gender swaps the ending. */
export function categoryName(name: string, gender: Gender = 'OPEN'): string {
  const base = name.replace(/\s+(Boys|Girls)$/i, '').trim();
  return gender === 'OPEN' ? base : `${base} ${GENDER_LABEL[gender]}`;
}

/** ₹1,00,000 */
export function formatPrize(rupees: number): string {
  return '₹' + rupees.toLocaleString('en-IN');
}

/**
 * Suggested groups when creating a tournament, with cutoffs worked out from the start year
 * (Under 14 in 2027 → born on or after 1 Jan 2013). The Admin can edit, remove or add.
 */
export function defaultAgeGroups(startDate: string): AgeGroupInput[] {
  const year = Number(startDate.slice(0, 4)) || new Date().getFullYear();
  const cutoff = (years: number) => `${year - years}-01-01`;
  return [
    { name: 'Under 14', bornOnOrAfter: cutoff(14) },
    { name: 'Under 16', bornOnOrAfter: cutoff(16) },
    { name: 'Under 19', bornOnOrAfter: cutoff(19) },
    { name: 'Senior', bornOnOrAfter: null },
  ];
}

/** "01/01/2013" (dd/mm/yyyy) */
export function formatFullDate(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function ageGroupRule(g: { bornOnOrAfter?: string | null }): string {
  return g.bornOnOrAfter ? `born on or after ${formatFullDate(g.bornOnOrAfter)}` : 'any age';
}

export function ageGroupLabel(g: { name: string; bornOnOrAfter?: string | null }): string {
  return `${g.name} (${ageGroupRule(g)})`;
}

/** Can someone born on this date (YYYY-MM-DD) play in the group? */
export function fitsAgeGroup(g: { bornOnOrAfter?: string | null } | undefined, dob: string): boolean {
  return !g?.bornOnOrAfter || !dob || dob >= g.bornOnOrAfter;
}

export interface NewTournament {
  name: string;
  gameType: GameType;
  /** Chosen per category at the draw (after registration); this is only a default. */
  format?: TournamentFormat;
  startDate: string;
  endDate: string;
  venue: string;
  maxTeams: number;
  registrationDeadline: string;
  rules: TournamentRules;
  ageGroups: AgeGroupInput[];
  /** Courts the venue has, 1–8. */
  courts: number;
  /** Cash prize pool in rupees; null = not announced. */
  prizePool?: number | null;
  /** A built-in logo path ("/logos/agra.webp") or an uploaded image (data URL); absent = none. */
  logo?: string | null;
  /** Wide banner for the tournament page (uploaded image). Update: absent = keep, "" = remove. */
  banner?: string | null;
  /** Sponsor / partner logos, up to 6. Update: absent = keep, [] = remove all. */
  sponsors?: string[];
}

/** Admin edits a tournament's details; age groups are edited separately. */
export type UpdateTournament = Omit<NewTournament, 'ageGroups' | 'registrationDeadline'> & { registrationDeadline?: string };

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
  /** Date of birth, YYYY-MM-DD. Decides age-group eligibility. */
  dob: string;
  /** Players added while registering the team (more can be added later). */
  players?: NewPlayer[];
}

/** Captain adds a player to the roster by name: no account needed, position optional. */
export interface NewPlayer {
  name: string;
  phone: string;
  /** Date of birth, YYYY-MM-DD. */
  dob: string;
  jerseyNo?: number;
  position?: string;
  /** The player's username (their account email, now or later): links their stats everywhere. */
  email?: string;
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
  dob?: string | null;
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
  /** LEAGUE: pools / first table; SUPER_LEAGUE: second league for the top teams; KNOCKOUT: the bracket. */
  stage?: 'LEAGUE' | 'SUPER_LEAGUE' | 'KNOCKOUT';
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
  /** False while it's a drafted fixture only Admins can see. */
  published?: boolean;
  /** Game clock, kept by the server. clockRemainingMs is the time left when this copy was fetched. */
  /** Timeouts each team has called in this match. */
  homeTimeouts?: number;
  /** This match's category keeps player stats: score by player, box score. */
  playerStats?: boolean;
  /** A custom match: the Admin can add players while it's on. */
  custom?: boolean;
  awayTimeouts?: number;
  clockRunning?: boolean;
  clockRemainingMs?: number | null;
  /** Length of the current period (overtime is 5 minutes). */
  periodMs?: number;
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
  dob?: string | null;
  isCaptain: boolean;
  fouls?: number;
  isYou?: boolean;
  /** Only for the captain's own roster view. */
  email?: string | null;
  /** Public id of the player's stats page. */
  playerKey?: string;
}

/** A roster entry's details as edited by the captain or the player. No email: it's the login and can't change. */
export interface EditPlayer {
  name: string;
  /** null = no number. */
  jerseyNo?: number | null;
  position?: string;
  phone: string;
  dob: string;
}

/** One team the signed-in person is on; player is their roster entry. */
export interface ProfileEntry {
  tournamentId: string;
  tournamentName: string;
  teamId: string;
  teamName: string;
  ageGroupName?: string | null;
  captain: boolean;
  teamStatus: RegistrationStatus;
  player: Player;
}

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  /** Public id of their stats page. */
  playerKey?: string | null;
  entries: ProfileEntry[];
}

export interface UpdateProfile {
  name: string;
  phone?: string;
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

export const ROLE_LABEL: Record<Exclude<Role, 'VIEWER'>, string> = { ADMIN: 'Admin', SCORER: 'Scorer', PLAYER: 'Player' };

/** An account, as the Admin sees it. teams: roster places; scorerIn: tournaments they score in. */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Exclude<Role, 'VIEWER'>;
  createdAt: string;
  teams: number;
  scorerIn: number;
  phone?: string | null;
  /** Teams they registered: whoever registers a team is its captain. */
  captainOf: number;
}

/** A roster entry as the Admin sees it. hasAccount: the player has a HoopNation login (they're also under Users). */
export interface AdminPlayer {
  id: string;
  name: string;
  phone?: string | null;
  dob?: string | null;
  age?: number | null;
  jerseyNo?: number | null;
  position?: string | null;
  captain: boolean;
  hasAccount: boolean;
  email?: string | null;
  teamId: string;
  teamName: string;
  teamStatus: RegistrationStatus;
  tournamentId: string;
  tournamentName: string;
  ageGroupName?: string | null;
}

export interface NewUser {
  name: string;
  email: string;
  password: string;
  role: Exclude<Role, 'VIEWER'>;
  /** Optional, 10 digits. */
  phone?: string;
}

export interface UpdateUser {
  phone?: string;
}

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

/**
 * The Admin's draw settings for one competition, as a chain of stages:
 * first stage (pools, one table, or a straight knockout) → optional super league for the top N
 * (secondLeagueTeams; for pools it must equal pools × perPool + bestOthers) → optional knockout of
 * knockoutTeams (2 = Final … 32; 0 = none, the last table decides) → optional 3rd-place match.
 */
export interface DrawRequest {
  pools?: number;
  perPool?: number;
  bestOthers?: number;
  knockoutTeams?: number;
  courts: number;
  /** Fixtures are dated, not timed: leave these out. */
  firstGame?: string;
  slotMinutes?: number;
  roundGapDays?: number;
  /** YYYY-MM-DD */
  startDate?: string;
  /** teamId → pool letter, from the preview (omit for a random draw). */
  poolOf?: Record<string, string>;
  /** League, knockout or both for this category. */
  format?: TournamentFormat;
  /** Super league for the top N after the first stage; 0 / absent = none. */
  secondLeagueTeams?: number;
  /** 3rd-place match between the semi-final losers. */
  thirdPlace?: boolean;
}

export interface DrawPreview {
  pools: { name: string; teams: TeamRef[] }[];
  poolOf: Record<string, string>;
  teams: number;
  knockoutTeams: number;
  leagueGames: number;
  knockoutGames: number;
  summary: string;
  /** Why it can't be drawn yet; empty = ready. */
  problems: string[];
}

/** Admin changes a match that hasn't started. */
export interface EditMatch {
  /** Optional: fixtures are just who plays whom. */
  date?: string;
  /** Optional: fixtures are dated, not timed. */
  time?: string;
  court: string;
  homeTeamId?: string;
  awayTeamId?: string;
}

export const KNOCKOUT_SIZES = [2, 4, 8, 16, 32] as const;

/** One competition's draw: how it works out now, and what its schedule button does next. */
export interface Division {
  ageGroupId?: string | null;
  name: string;
  bornOnOrAfter?: string | null;
  plan: SchedulePlan;
  next: ScheduleState;
  /** This category's format: chosen at its draw; before that, the suggested default. */
  format: TournamentFormat;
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
  /** PUBLISH: drafted fixtures waiting for the Admin to check and publish. */
  action: 'DRAW' | 'PUBLISH' | 'NEXT_ROUND' | 'WAIT' | 'NONE';
  label: string;
  hint: string;
}

/** Champion and runner-up of one competition (an age group, or the whole tournament). Nulls until decided. */
export interface TournamentResult {
  ageGroupId?: string | null;
  ageGroupName?: string | null;
  champion?: TeamRef | null;
  runnerUp?: TeamRef | null;
  finalMatchId?: string | null;
  winnerScore?: number | null;
  runnerUpScore?: number | null;
  walkover: boolean;
  /** 3rd place: winner of the 3rd-place match, or 3rd in the table when a league decides. */
  third?: TeamRef | null;
}

/** The Final of a knockout gets a star. */
export const isFinal = (m: { stage?: string; round: string }) => m.stage === 'KNOCKOUT' && m.round === 'Final';

/** The 3rd-place match between the semi-final losers. */
export const THIRD_PLACE = '3rd place';

/** One team on the combined qualifying leaderboard. seed: its knockout seed if it qualifies; how: why. */
export interface QualifierRow {
  seed?: number | null;
  teamId: string;
  teamName: string;
  pool?: string | null;
  poolRank: number;
  played: number;
  won: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  ppg: number;
  plusMinusPerGame: number;
  how?: string | null;
  /** Table points (win/loss points). */
  points: number;
}

export interface Qualifiers {
  /** Every pool game is final; until then the board is provisional. */
  poolsComplete: boolean;
  qualify: number;
  perPool: number;
  bestOthers: number;
  rows: QualifierRow[];
}

/** One player's numbers (or a team's). games: games their team has played. */
export interface StatLine {
  playerKey?: string | null;
  memberId?: string | null;
  name: string;
  jerseyNo?: number | null;
  teamName?: string | null;
  games: number;
  points: number;
  ones: number;
  twos: number;
  threes: number;
  misses: number;
  rebounds: number;
  assists: number;
  steals: number;
  blocks: number;
  fouls: number;
  turnovers: number;
}

export interface TeamBox {
  teamId: string;
  teamName: string;
  players: StatLine[];
  /** Events the scorer recorded without a player. */
  teamOnly: StatLine;
  totals: StatLine;
}

export interface BoxScore {
  matchId: string;
  home: TeamBox;
  away: TeamBox;
}

export interface SeasonLine {
  tournamentId: string;
  tournamentName: string;
  category?: string | null;
  line: StatLine;
}

export interface GameLine {
  matchId: string;
  tournamentId: string;
  tournamentName: string;
  round: string;
  opponent: string;
  /** "W 21–15", "L 12–21" or "Live 8–6". */
  result: string;
  line: StatLine;
}

export interface PlayerProfile {
  playerKey: string;
  name: string;
  hasAccount: boolean;
  career: StatLine;
  tournaments: SeasonLine[];
  games: GameLine[];
}

/** A player's jersey number(s) across their teams: "#7", or "#7 / #23" when they differ; "" when none. */
export function jerseyLabel(nums: (number | null | undefined)[]): string {
  const distinct = [...new Set(nums.filter((n): n is number => n != null))];
  return distinct.map((n) => `#${n}`).join(' / ');
}

/** Per game, one decimal. */
export const perGame = (total: number, games: number) => (games > 0 ? (total / games).toFixed(1) : '0.0');

/** A tournament's banner and sponsor logos (fetched separately: they're big). */
export interface Branding {
  banner?: string | null;
  sponsors: string[];
}

// ---------- Custom matches ----------

/** At least 3 players a team in 3x3, 5 in 5x5; up to 12. */
export const CUSTOM_MIN_PLAYERS: Record<GameType, number> = { HALF_COURT: 3, FULL_COURT: 5 };
export const CUSTOM_MAX_PLAYERS = 12;

export interface CustomPlayer {
  name: string;
  jerseyNo?: number | null;
}

export interface CustomTeam {
  name: string;
  shortCode?: string;
  players: CustomPlayer[];
}

/** A one-off game set up by the Admin: team names and player names only. */
export interface NewCustomMatch {
  title?: string;
  gameType: GameType;
  periods?: number;
  periodMinutes?: number;
  court?: string;
  venue?: string;
  playerStats?: boolean;
  home: CustomTeam;
  away: CustomTeam;
}

export interface AddCustomPlayer {
  side: Side;
  name: string;
  jerseyNo?: number | null;
}
