// In-memory sample data so the UI runs before the backend exists (VITE_USE_MOCKS=true).
// Mutations (create tournament, register, assign scorer…) change this store,
// so the flow works end to end until you refresh the page.
import type {
  AdminTournamentDashboard,
  Match,
  NewScorer,
  MatchEvent,
  MyTeam,
  NewTournament,
  Player,
  Registration,
  RegistrationRequest,
  Scorer,
  Standing,
  Tournament,
  TournamentRules,
  TournamentTeam,
  User,
  SchedulePlan,
  NewPlayer,
  Division,
  AgeGroup,
  AgeGroupInput,
  UpdateTournament,
  AdminUser,
  NewUser,
  UpdateUser,
  DrawRequest,
  DrawPreview,
  EditMatch,
  AdminPlayer,
} from './types';

export const mockUsers: Record<string, User> = {
  ADMIN: { id: 'u1', name: 'Vishal (Admin)', email: 'admin@hoops.test', role: 'ADMIN' },
  SCORER: { id: 'u2', name: 'Arjun M.', email: 'scorer@hoops.test', role: 'SCORER' },
  CAPTAIN: { id: 'u3', name: 'Karan Shah', email: 'captain@hoops.test', role: 'PLAYER' },
  PLAYER: { id: 'u4', name: 'Aarav Mehta', email: 'player@hoops.test', role: 'PLAYER' },
};

const DEFAULT_RULES: TournamentRules = {
  periods: 4, periodMinutes: 10, pointsWin: 2, pointsLoss: 1, teamFoulBonus: 5, minPlayers: 5, maxPlayers: 12,
};

const T = (id: string, name: string, shortCode: string) => ({ id, name, shortCode });
const RR = T('rr', 'Riverside Rockets', 'RR');
const NH = T('nh', 'Northside Hawks', 'NH');
const HK = T('hk', 'Harbor Kings', 'HK');
const VV = T('vv', 'Valley Vipers', 'VV');
const EE = T('ee', 'Eastgate Eagles', 'EE');
const MM = T('mm', 'Metro Mavericks', 'MM');
const LL = T('ll', 'Lakeside Lions', 'LL');
const HT = T('ht', 'Hilltop Titans', 'HT');
const CU = T('cu', 'City United', 'CU');
const SA = T('sa', 'St. Andrews', 'SA');

const scorers: Scorer[] = [
  { id: 'u2', name: 'Arjun M.', email: 'scorer@hoops.test' },
  { id: 's2', name: 'Priya N.', email: 'scorer2@hoops.test' },
  { id: 's3', name: 'Sana K.', email: 'sana@hoops.test' },
];

function makeMatch(p: Partial<Match> & Pick<Match, 'id' | 'tournamentId' | 'tournamentName' | 'home' | 'away' | 'scheduledAt'>): Match {
  return {
    round: 'Round 1', court: 'Court 1', status: 'SCHEDULED', period: 0, homeScore: 0, awayScore: 0,
    homeFouls: 0, awayFouls: 0, periodScores: { home: [], away: [] }, version: 1, ...p,
  };
}

const SL = { tournamentId: 'sl26', tournamentName: 'Summer League 2026' };
const CC = { tournamentId: 'cc', tournamentName: 'College Cup' };

export const db = {
  tournaments: [
    {
      id: 'sl26', name: 'Summer League 2026', shortCode: 'SL', gameType: 'FULL_COURT', format: 'LEAGUE', status: 'IN_PROGRESS',
      startDate: '2026-11-07', endDate: '2026-12-19', venue: 'Andheri Sports Complex', teamCount: 8, maxTeams: 8,
      registrationOpen: false, rules: DEFAULT_RULES, progressLabel: 'Round 4 of 7', ageGroups: [],
    },
    {
      id: 'cc', name: 'College Cup', shortCode: 'CC', gameType: 'FULL_COURT', format: 'KNOCKOUT', status: 'PUBLISHED',
      startDate: '2026-12-12', endDate: '2026-12-20', venue: 'University Gym', teamCount: 2, maxTeams: 16,
      registrationOpen: true, registrationDeadline: '2026-12-05', rules: { ...DEFAULT_RULES, periodMinutes: 8 }, progressLabel: 'Registration open',
      ageGroups: [
        { id: 'cc-u16', name: 'Under 16', bornOnOrAfter: '2010-01-01' },
        { id: 'cc-u19', name: 'Under 19', bornOnOrAfter: '2007-01-01' },
        { id: 'cc-sr', name: 'Senior', bornOnOrAfter: null },
      ],
    },
    {
      id: 'm3', name: 'Monsoon 3x3', shortCode: '3X', gameType: 'HALF_COURT', format: 'LEAGUE_KNOCKOUT', status: 'COMPLETED',
      startDate: '2026-07-10', endDate: '2026-07-24', venue: 'Bandra Courts', teamCount: 12, maxTeams: 12,
      registrationOpen: false, rules: { ...DEFAULT_RULES, periods: 1, periodMinutes: 10 }, progressLabel: 'Completed', ageGroups: [],
    },
  ] as Tournament[],

  teams: {
    sl26: [RR, NH, HK, VV, EE, MM, LL, HT].map((t, i) => ({ ...t, captainName: ['Karan Shah', 'Dev Rao', 'Ali Khan', 'Jay Shetty', 'Sam Paul', 'Ravi Das', 'Kunal Jain', 'Amit Roy'][i], playerCount: 10, status: 'APPROVED' as const })),
    cc: [
      { ...CU, captainName: 'Rahul Verma', playerCount: 9, status: 'APPROVED' as const },
      { ...SA, captainName: 'Leo Dsouza', playerCount: 8, status: 'APPROVED' as const },
    ],
    m3: [],
  } as Record<string, TournamentTeam[]>,

  matches: [
    makeMatch({ ...SL, id: 'm1', round: 'Round 4', court: 'Court 1', scheduledAt: '2026-11-28T13:00:00+05:30', status: 'LIVE', period: 3, clock: '4:12', home: RR, away: NH, homeScore: 58, awayScore: 52, homeFouls: 3, awayFouls: 5, periodScores: { home: [18, 22, 18], away: [20, 17, 15] }, scorerId: 'u2', scorerName: 'Arjun M.' }),
    makeMatch({ ...SL, id: 'm0', round: 'Round 4', court: 'Court 2', scheduledAt: '2026-11-28T10:00:00+05:30', status: 'FINAL', period: 4, home: HK, away: VV, homeScore: 71, awayScore: 64, periodScores: { home: [17, 20, 16, 18], away: [15, 14, 19, 16] }, scorerId: 's2', scorerName: 'Priya N.' }),
    makeMatch({ ...SL, id: 'm2', round: 'Round 4', court: 'Court 1', scheduledAt: '2026-11-28T16:00:00+05:30', home: EE, away: MM, scorerId: 'u2', scorerName: 'Arjun M.' }),
    makeMatch({ ...SL, id: 'm3', round: 'Round 4', court: 'Court 2', scheduledAt: '2026-11-28T18:30:00+05:30', home: LL, away: HT }),
    makeMatch({ ...SL, id: 'm9', round: 'Round 5', court: 'Court 2', scheduledAt: '2026-12-05T16:00:00+05:30', home: RR, away: HK }),
    makeMatch({ ...CC, id: 'c1', round: 'Round of 16', court: 'Main court', scheduledAt: '2026-12-12T10:00:00+05:30', home: CU, away: SA, scorerId: 'u2', scorerName: 'Arjun M.' }),
  ] as Match[],

  standings: {
    sl26: [
      [RR, 3, 0, 41], [NH, 2, 1, 18], [HK, 2, 1, 9], [EE, 2, 1, 2],
      [VV, 1, 2, -6], [MM, 1, 2, -14], [LL, 1, 2, -19], [HT, 0, 3, -31],
    ].map(([t, w, l, d], i): Standing => {
      const team = t as typeof RR;
      const won = w as number;
      const lost = l as number;
      const diff = d as number;
      return {
        rank: i + 1, teamId: team.id, teamName: team.name, played: won + lost, won, lost,
        pointsFor: 200 + diff, pointsAgainst: 200, diff, points: won * 3, qualifies: i < 8,
        walkovers: 0, ppg: Math.round(((200 + diff) / (won + lost)) * 10) / 10,
        plusMinusPerGame: Math.round((diff / (won + lost)) * 10) / 10,
      };
    }),
  } as Record<string, Standing[]>,

  registrations: [
    { id: 'r-cap', tournamentId: 'sl26', tournamentName: 'Summer League 2026', teamId: 'rr', teamName: 'Riverside Rockets', playerName: 'Karan Shah', mode: 'CREATE_TEAM', status: 'APPROVED', createdAt: '2026-10-20T10:00:00Z' },
    { id: 'r-ply', tournamentId: 'sl26', tournamentName: 'Summer League 2026', teamId: 'rr', teamName: 'Riverside Rockets', playerName: 'Aarav Mehta', mode: 'JOIN_TEAM', status: 'APPROVED', createdAt: '2026-10-22T10:00:00Z' },
    { id: 'r-x1', tournamentId: 'cc', tournamentName: 'College Cup', teamName: 'Westside Wolves', playerName: 'Nikhil P.', mode: 'CREATE_TEAM', status: 'PENDING', createdAt: '2026-11-27T10:00:00Z' },
  ] as Registration[],
};

/** Registrations that belong to the demo user (keyed by player name in mock mode). */
export function registrationsFor(user: User | null): Registration[] {
  if (!user) return [];
  return db.registrations.filter((r) => r.playerName === user.name);
}

export const mockRoster: Record<string, Player[]> = {
  rr: [
    { id: 'p5', name: 'Karan Shah', jerseyNo: 5, position: 'PG', isCaptain: true, fouls: 2 },
    { id: 'p23', name: 'Aarav Mehta', jerseyNo: 23, position: 'SG', isCaptain: false, fouls: 1 },
    { id: 'p8', name: 'Vikram Nair', jerseyNo: 8, position: 'SF', isCaptain: false, fouls: 0 },
    { id: 'p14', name: 'Rohan Das', jerseyNo: 14, position: 'PF', isCaptain: false, fouls: 4 },
    { id: 'p31', name: 'Neel Joshi', jerseyNo: 31, position: 'C', isCaptain: false, fouls: 1 },
  ],
  nh: [
    { id: 'n4', name: 'Dev Rao', jerseyNo: 4, position: 'PG', isCaptain: true, fouls: 1 },
    { id: 'n7', name: 'Sahil Iyer', jerseyNo: 7, position: 'SG', isCaptain: false, fouls: 2 },
    { id: 'n11', name: 'Ravi Kapoor', jerseyNo: 11, position: 'SF', isCaptain: false, fouls: 3 },
    { id: 'n21', name: 'Om Patil', jerseyNo: 21, position: 'PF', isCaptain: false, fouls: 0 },
    { id: 'n33', name: 'Ishan Gill', jerseyNo: 33, position: 'C', isCaptain: false, fouls: 1 },
  ],
};

const ev = (id: string, side: 'home' | 'away', type: MatchEvent['type'], clock: string, playerName?: string, jerseyNo?: number, note?: string): MatchEvent => ({
  id, idempotencyKey: id, matchId: 'm1', side, type, period: 3, clock, playerName, jerseyNo, note, createdAt: new Date().toISOString(),
});

export const mockEvents: MatchEvent[] = [
  ev('e5', 'home', 'FG3', '4:12', 'A. Mehta', 23),
  ev('e4', 'away', 'FOUL', '4:38', 'R. Kapoor', 11, 'Team foul 5 · bonus'),
  ev('e3', 'away', 'FG2', '5:02', 'S. Iyer', 7, 'Assist #4 D. Rao'),
  ev('e2', 'home', 'FT_MADE', '5:31', 'K. Shah', 5),
  ev('e1', 'away', 'TIMEOUT', '6:10'),
];

/** Demo: the signed-in captain's team in a tournament. */
function captainTeamId(tid: string): string | undefined {
  return db.registrations.find((r) => r.tournamentId === tid && r.mode === 'CREATE_TEAM' && r.teamId)?.teamId;
}

export function addPlayer(tid: string, input: NewPlayer): Player {
  const teamId = captainTeamId(tid) ?? 'rr';
  const p: Player = { id: `p-${Date.now()}`, name: input.name, jerseyNo: input.jerseyNo ?? null, position: input.position || null, phone: input.phone, dob: input.dob, isCaptain: false };
  (mockRoster[teamId] ??= []).push(p);
  return p;
}

export function removePlayer(tid: string, memberId: string): void {
  const teamId = captainTeamId(tid) ?? 'rr';
  mockRoster[teamId] = (mockRoster[teamId] ?? []).filter((p) => p.id !== memberId);
}

export function myTeamFor(user: User | null, tournamentId: string): MyTeam | null {
  const reg = registrationsFor(user).find((r) => r.tournamentId === tournamentId);
  if (!reg || !user) return null;
  if (reg.status !== 'APPROVED' || !reg.teamId) {
    return {
      tournamentId, team: { id: reg.teamId ?? 'pending', name: reg.teamName, shortCode: reg.teamName.slice(0, 2).toUpperCase() },
      youAreCaptain: reg.mode === 'CREATE_TEAM', standingLabel: 'Waiting for Admin approval', players: [],
      pendingRequests: [], rosterLocked: false, maxPlayers: 12,
    };
  }
  const team = db.teams[tournamentId]?.find((t) => t.id === reg.teamId);
  const players = (mockRoster[reg.teamId] ?? []).map((p) => ({ ...p, isYou: p.name === user.name }));
  return {
    tournamentId,
    team: team ?? { id: reg.teamId, name: reg.teamName, shortCode: '??' },
    youAreCaptain: reg.mode === 'CREATE_TEAM',
    standingLabel: '1st · 3-0',
    nextMatch: { id: 'm9', opponent: 'Harbor Kings', round: 'Round 5', court: 'Court 2', scheduledAt: '2026-12-05T16:00:00+05:30' },
    players,
    pendingRequests: [],
    rosterLocked: false,
    maxPlayers: 12,
  };
}

export function createTournament(input: NewTournament): Tournament {
  const base = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 't';
  const id = db.tournaments.some((t) => t.id === base) ? `${base}-${Date.now() % 1000}` : base;
  const shortCode = input.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
  const t: Tournament = {
    ...input, format: input.format ?? 'LEAGUE_KNOCKOUT', id, shortCode, status: 'PUBLISHED', teamCount: 0, registrationOpen: true, progressLabel: 'Registration open',
    ageGroups: input.ageGroups.map((g, i) => ({ id: `${id}-g${i}`, name: g.name, bornOnOrAfter: g.bornOnOrAfter ?? null })),
  };
  db.tournaments.unshift(t);
  db.teams[id] = [];
  db.standings[id] = [];
  return t;
}

export function register(user: User, tournamentId: string, req: RegistrationRequest): Registration {
  const t = db.tournaments.find((x) => x.id === tournamentId);
  if (!t) throw new Error('Tournament not found');
  const joinTeam = req.mode === 'JOIN_TEAM' ? db.teams[tournamentId]?.find((x) => x.id === req.teamId) : undefined;
  const reg: Registration = {
    id: `r-${Date.now()}`, tournamentId, tournamentName: t.name, teamId: joinTeam?.id, teamName: joinTeam?.name ?? req.teamName ?? 'New team',
    playerName: user.name, mode: req.mode, status: 'PENDING', createdAt: new Date().toISOString(),
  };
  db.registrations.push(reg);
  if (req.mode === 'CREATE_TEAM') {
    db.teams[tournamentId] = [
      ...(db.teams[tournamentId] ?? []),
      { id: `team-${Date.now()}`, name: reg.teamName, shortCode: (req.shortCode || reg.teamName.slice(0, 2)).toUpperCase(), captainName: user.name, playerCount: 1, status: 'PENDING' },
    ];
  }
  return reg;
}

export function decideRegistration(id: string, approve: boolean) {
  const reg = db.registrations.find((r) => r.id === id);
  if (!reg) return;
  reg.status = approve ? 'APPROVED' : 'REJECTED';
  const team = db.teams[reg.tournamentId]?.find((t) => t.name === reg.teamName);
  if (team && reg.mode === 'CREATE_TEAM') {
    team.status = reg.status;
    reg.teamId = team.id;
    if (approve) {
      const t = db.tournaments.find((x) => x.id === reg.tournamentId);
      if (t) t.teamCount += 1;
    }
  }
}

export function assignScorer(matchId: string, scorerId: string) {
  const m = db.matches.find((x) => x.id === matchId);
  const s = scorers.find((x) => x.id === scorerId);
  if (m) {
    m.scorerId = s?.id;
    m.scorerName = s?.name;
  }
}

export function adminDashboard(tournamentId: string): AdminTournamentDashboard | null {
  const tournament = db.tournaments.find((t) => t.id === tournamentId);
  if (!tournament) return null;
  const matches = db.matches.filter((m) => m.tournamentId === tournamentId).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const registrations = db.registrations.filter((r) => r.tournamentId === tournamentId);
  const today = new Date().toISOString().slice(0, 10);
  return {
    tournament,
    kpis: {
      matchesToday: matches.filter((m) => m.scheduledAt.slice(0, 10) === today).length,
      live: matches.filter((m) => m.status === 'LIVE').length,
      missingResults: matches.filter((m) => m.status === 'SCHEDULED' && new Date(m.scheduledAt) < new Date(Date.now() - 3 * 3600e3)).length,
      unassignedScorers: matches.filter((m) => m.status !== 'FINAL' && !m.scorerId).length,
      pendingRegistrations: registrations.filter((r) => r.status === 'PENDING').length,
    },
    matches,
    registrations,
    scorers: [...scorersOf(tournamentId), { id: 'u1', name: 'Vishal (Admin)' }],
    tournamentScorers: scorersOf(tournamentId),
    divisions: (tournament.ageGroups.length ? tournament.ageGroups : [null]).map((g): Division => {
      const teams = (db.teams[tournamentId] ?? []).filter((x) => x.status === 'APPROVED' && (x.ageGroupId ?? null) === (g?.id ?? null)).length;
      const mine = matches.filter((m) => (m.ageGroupId ?? null) === (g?.id ?? null));
      return {
        ageGroupId: g?.id ?? null,
        name: g?.name ?? tournament.name,
        bornOnOrAfter: g?.bornOnOrAfter ?? null,
        plan: mockPlan(tournament.format, teams),
        format: tournament.format,
        next: mine.length === 0
          ? { action: 'DRAW' as const, label: 'Draw fixtures', hint: 'Closes registration and draws the fixtures from the approved teams.' }
          : { action: 'NONE' as const, label: '', hint: '' },
      };
    }),
  };
}

/** Rough copy of ScheduleGenerator.plan in the API, for demo mode only. */
function mockPlan(format: Tournament['format'], teams: number): SchedulePlan {
  const pools = format !== 'LEAGUE_KNOCKOUT' ? 1 : teams <= 32 ? 4 : 8;
  const poolSizes = Array.from({ length: pools }, (_, i) => Math.floor(teams / pools) + (i < teams % pools ? 1 : 0));
  const summary =
    teams < 8 ? `Needs at least 8 approved teams (${teams} so far)`
    : format === 'LEAGUE' ? `${teams} teams, one table, then the top 8 play the quarter-final`
    : format === 'KNOCKOUT' ? `${teams} teams, random draw into a bracket through to the final`
    : `${teams} teams, random draw into ${pools} pools, then the top ${8 / pools} of each play the quarter-final`;
  return { teams, pools, poolSizes, qualifiersPerPool: format === 'LEAGUE' ? 8 : format === 'LEAGUE_KNOCKOUT' ? 8 / pools : 0, bracketSize: 8, leagueMatches: 0, knockoutMatches: 7, summary };
}

export function nextRound(_tid: string, _group?: string | null): Match[] {
  return [];
}

export function walkover(matchId: string, winner: 'home' | 'away'): Match | undefined {
  const m = db.matches.find((x) => x.id === matchId);
  if (m) {
    m.walkoverWinner = winner;
    m.status = 'FINAL';
    m.homeScore = 0;
    m.awayScore = 0;
  }
  return m;
}

export function finalizeMatch(matchId: string): Match | undefined {
  const m = db.matches.find((x) => x.id === matchId);
  if (m) m.status = 'FINAL';
  return m;
}

export function setRegistrationOpen(tid: string, open: boolean): Tournament | undefined {
  const t = db.tournaments.find((x) => x.id === tid);
  if (t) {
    t.registrationOpen = open;
    t.progressLabel = open ? 'Registration open' : 'Schedule coming soon';
  }
  return t;
}

/** Same idea as the backend: single round robin, one round a week, two courts. */
export function previewDraw(tid: string, _group: string | null | undefined, d: DrawRequest): DrawPreview {
  const teams = (db.teams[tid] ?? []).filter((x) => x.status === 'APPROVED');
  const n = teams.length;
  const t = db.tournaments.find((x) => x.id === tid);
  const pools: DrawPreview['pools'] = [];
  const poolOf: Record<string, string> = {};
  if (t?.format === 'LEAGUE_KNOCKOUT' && (d.pools ?? 0) > 0) {
    for (let i = 0; i < (d.pools ?? 0); i++) pools.push({ name: String.fromCharCode(65 + i), teams: [] });
    const given = d.poolOf && teams.every((x) => pools.some((p) => p.name === d.poolOf![x.id]));
    const order = given ? teams : [...teams].sort(() => Math.random() - 0.5);
    order.forEach((x, i) => {
      const name = given ? d.poolOf![x.id] : pools[i % pools.length].name;
      pools.find((p) => p.name === name)!.teams.push({ id: x.id, name: x.name, shortCode: x.shortCode });
      poolOf[x.id] = name;
    });
  }
  const k = d.knockoutTeams ?? 0;
  const problems: string[] = [];
  if (n < 4) problems.push(`Approve at least 4 teams first (${n} approved)`);
  if (t?.format === 'LEAGUE_KNOCKOUT' && (d.pools ?? 0) * (d.perPool ?? 0) + (d.bestOthers ?? 0) !== k) {
    problems.push(`${d.pools} pools × ${d.perPool} + ${d.bestOthers} best of the rest doesn't make ${k}`);
  }
  return { pools, poolOf, teams: n, knockoutTeams: k, leagueGames: 0, knockoutGames: Math.max(k - 1, 0), summary: `${n} teams (demo preview)`, problems };
}

export function editMatch(id: string, input: EditMatch): Match | undefined {
  const m = db.matches.find((x) => x.id === id);
  if (m) {
    if (input.date) m.scheduledAt = new Date(`${input.date}T${input.time ?? '00:00'}:00+05:30`).toISOString();
    m.court = input.court;
  }
  return m;
}

export function generateSchedule(tid: string, _group?: string | null, _draw?: DrawRequest): Match[] {
  const t = db.tournaments.find((x) => x.id === tid);
  const teams = (db.teams[tid] ?? []).filter((x) => x.status === 'APPROVED');
  if (!t || teams.length < 2) throw new Error('Approve at least 2 teams first');
  if (db.matches.some((m) => m.tournamentId === tid)) throw new Error('This tournament already has a schedule');
  const created: Match[] = [];
  let n = 0;
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const at = new Date(`${t.startDate}T10:00:00+05:30`);
      at.setDate(at.getDate() + 7 * Math.floor(n / Math.max(1, Math.floor(teams.length / 2))));
      created.push(makeMatch({ id: `g-${tid}-${n}`, tournamentId: tid, tournamentName: t.name, round: `Round ${Math.floor(n / Math.max(1, Math.floor(teams.length / 2))) + 1}`, court: `Court ${(n % 2) + 1}`, scheduledAt: at.toISOString(), home: teams[i], away: teams[j] }));
      n++;
    }
  }
  db.matches.push(...created);
  t.registrationOpen = false;
  return created;
}

const demoUsers: AdminUser[] = Object.values(mockUsers)
  .filter((u) => u.role !== 'VIEWER')
  .map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role as AdminUser['role'], createdAt: '2026-10-01T10:00:00Z', teams: u.role === 'PLAYER' ? 1 : 0, scorerIn: u.role === 'SCORER' ? 2 : 0, phone: u.role === 'PLAYER' ? '9876543210' : null, captainOf: u.role === 'PLAYER' ? 1 : 0 }));

export function adminUsers(q: string): AdminUser[] {
  const n = q.trim().toLowerCase();
  return demoUsers.filter((u) => !n || u.name.toLowerCase().includes(n) || u.email.includes(n)).sort((a, b) => a.name.localeCompare(b.name));
}

export function addUser(input: NewUser): AdminUser {
  if (demoUsers.some((u) => u.email === input.email.toLowerCase())) throw new Error('That email already has an account');
  const u: AdminUser = { id: `u-${Date.now()}`, name: input.name, email: input.email.toLowerCase(), role: input.role, createdAt: new Date().toISOString(), teams: 0, scorerIn: 0, phone: input.phone || null, captainOf: 0 };
  demoUsers.push(u);
  return u;
}

export function adminPlayers(q: string, tournamentId: string): AdminPlayer[] {
  const out: AdminPlayer[] = [];
  for (const t of db.tournaments) {
    if (tournamentId && t.id !== tournamentId) continue;
    for (const team of db.teams[t.id] ?? []) {
      for (const p of mockRoster[team.id] ?? []) {
        out.push({ id: `${team.id}-${p.id}`, name: p.name, phone: p.phone ?? null, dob: p.dob ?? null, age: p.age ?? null,
          jerseyNo: p.jerseyNo ?? null, position: p.position ?? null, captain: !!p.isCaptain, hasAccount: !!p.isCaptain,
          email: null, teamId: team.id, teamName: team.name, teamStatus: team.status, tournamentId: t.id, tournamentName: t.name });
      }
    }
  }
  const n = q.trim().toLowerCase();
  return out.filter((p) => !n || p.name.toLowerCase().includes(n) || (p.phone ?? '').includes(n) || p.teamName.toLowerCase().includes(n));
}

export function updateUser(id: string, input: UpdateUser): AdminUser | undefined {
  const u = demoUsers.find((x) => x.id === id);
  if (u) Object.assign(u, input);
  return u;
}

export function removeUser(id: string): void {
  const i = demoUsers.findIndex((u) => u.id === id);
  if (i >= 0) demoUsers.splice(i, 1);
}

export function updateTournament(tid: string, input: UpdateTournament): Tournament | undefined {
  const t = db.tournaments.find((x) => x.id === tid);
  if (t) Object.assign(t, input);
  return t;
}

export function addAgeGroup(tid: string, input: AgeGroupInput): AgeGroup | undefined {
  const t = db.tournaments.find((x) => x.id === tid);
  if (!t) return undefined;
  const g = { id: `${tid}-g${Date.now()}`, name: input.name, bornOnOrAfter: input.bornOnOrAfter ?? null };
  t.ageGroups.push(g);
  return g;
}

export function removeAgeGroup(tid: string, gid: string): void {
  const t = db.tournaments.find((x) => x.id === tid);
  if (t) t.ageGroups = t.ageGroups.filter((g) => g.id !== gid);
}

export function updateAgeGroup(tid: string, gid: string, input: AgeGroupInput): AgeGroup | undefined {
  const g = db.tournaments.find((t) => t.id === tid)?.ageGroups.find((x) => x.id === gid);
  if (g) Object.assign(g, { name: input.name, bornOnOrAfter: input.bornOnOrAfter ?? null });
  return g;
}

export function deleteTournament(tid: string): void {
  db.tournaments = db.tournaments.filter((t) => t.id !== tid);
  db.matches = db.matches.filter((m) => m.tournamentId !== tid);
  db.registrations = db.registrations.filter((r) => r.tournamentId !== tid);
  delete db.teams[tid];
  delete db.standings[tid];
}

/** Scorers added to each tournament (demo). */
const tournamentScorers: Record<string, string[]> = { sl26: ['u2', 's2'], cc: ['u2'] };

export function addScorer(tid: string, input: NewScorer): Scorer {
  let s = scorers.find((x) => x.email === input.email);
  if (!s) {
    s = { id: `s-${Date.now()}`, name: input.name, email: input.email };
    scorers.push(s);
  }
  const list = (tournamentScorers[tid] ??= []);
  if (!list.includes(s.id)) list.push(s.id);
  return s;
}

export function removeScorer(tid: string, userId: string): void {
  tournamentScorers[tid] = (tournamentScorers[tid] ?? []).filter((id) => id !== userId);
  db.matches.filter((m) => m.tournamentId === tid && m.status !== 'FINAL' && m.scorerId === userId).forEach((m) => {
    m.scorerId = undefined;
    m.scorerName = undefined;
  });
}

export function publicScorers(tid: string): Scorer[] {
  return scorersOf(tid).map(({ id, name }) => ({ id, name }));
}

function scorersOf(tid: string): Scorer[] {
  return scorers.filter((s) => (tournamentScorers[tid] ?? []).includes(s.id));
}

/** Simulate network latency so loading states are visible in dev. */
export const delay = <T,>(value: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(structuredClone(value)), ms));
