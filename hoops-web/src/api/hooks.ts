import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { api, liveUrl, USE_MOCKS } from './client';
import * as mock from './mock';
import type {
  Branding,
  EditPlayer,
  Profile,
  UpdateProfile,
  AdminTournamentDashboard,
  Match,
  MatchEvent,
  MatchRosters,
  MyTeam,
  NewScorer,
  NewTournament,
  Registration,
  RegistrationRequest,
  Standing,
  Tournament,
  TournamentTeam,
  Side,
  Scorer,
  NewPlayer,
  Player,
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
  TournamentResult,
  Qualifiers,
  BoxScore,
  StatLine,
  PlayerProfile,
  NewCustomMatch,
  AddCustomPlayer,
} from './types';

/** Query keys in one place so invalidation stays consistent. */
export const qk = {
  tournaments: ['tournaments'] as const,
  tournament: (tid: string) => ['tournament', tid] as const,
  branding: (tid: string) => ['tournament', tid, 'branding'] as const,
  tMatches: (tid: string) => ['tournament', tid, 'matches'] as const,
  tTeams: (tid: string) => ['tournament', tid, 'teams'] as const,
  standings: (tid: string) => ['tournament', tid, 'standings'] as const,
  results: (tid: string) => ['tournament', tid, 'results'] as const,
  players: (tid: string, group?: string | null) => ['tournament', tid, 'players', group ?? ''] as const,
  boxScore: (matchId: string) => ['match', matchId, 'boxscore'] as const,
  player: (key: string) => ['player', key] as const,
  myStats: ['me', 'stats'] as const,
  profile: ['me', 'profile'] as const,
  liveMatches: ['matches', 'live'] as const,
  match: (id: string) => ['match', id] as const,
  events: (id: string) => ['match', id, 'events'] as const,
  myRegistrations: ['me', 'registrations'] as const,
  myTeam: (tid: string) => ['me', 'team', tid] as const,
  scorerMatches: ['scorer', 'matches'] as const,
  adminTournament: (tid: string) => ['admin', 'tournament', tid] as const,
  rosters: (mid: string) => ['match', mid, 'rosters'] as const,
};

// ---------- Public (Viewer) ----------

/** Live first, then finished, then upcoming. */
const STATUS_ORDER: Record<Tournament['status'], number> = { IN_PROGRESS: 0, COMPLETED: 1, PUBLISHED: 2, DRAFT: 3 };

/**
 * Tournament list order: live → finished → upcoming; inside each, by start date.
 * Live and finished: latest start first. Upcoming: the soonest first.
 */
export function sortTournaments(list: Tournament[]): Tournament[] {
  return [...list].sort((a, b) => {
    const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (s !== 0) return s;
    const d = a.startDate.localeCompare(b.startDate); // ISO dates sort as text
    const upcoming = a.status === 'PUBLISHED' || a.status === 'DRAFT';
    return (upcoming ? d : -d) || a.name.localeCompare(b.name);
  });
}

export function useTournaments() {
  return useQuery({
    queryKey: qk.tournaments,
    queryFn: () =>
      USE_MOCKS ? mock.delay(mock.db.tournaments.filter((t) => t.status !== 'DRAFT')) : api<Tournament[]>('/public/tournaments'),
    select: sortTournaments,
  });
}

export function useTournament(tid: string) {
  return useQuery({
    queryKey: qk.tournament(tid),
    queryFn: async () => {
      if (!USE_MOCKS) return api<Tournament>(`/public/tournaments/${tid}`);
      const t = mock.db.tournaments.find((x) => x.id === tid);
      if (!t) throw new Error('Tournament not found');
      return mock.delay(t);
    },
    enabled: !!tid,
  });
}

export function useTournamentMatches(tid: string) {
  return useQuery({
    queryKey: qk.tMatches(tid),
    queryFn: () =>
      USE_MOCKS
        ? mock.delay(mock.db.matches.filter((m) => m.tournamentId === tid).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)))
        : api<Match[]>(`/public/tournaments/${tid}/matches`),
    // Keep live scores moving on list pages, signed in or not.
    refetchInterval: (q) => (q.state.data?.some((m) => m.status === 'LIVE') ? 10_000 : false),
  });
}

/** Box score of one game: refreshed with the live score. */
/** Only for categories that keep player stats (match.playerStats). */
export function useBoxScore(matchId: string, enabled = true) {
  return useQuery({
    queryKey: qk.boxScore(matchId),
    queryFn: () => api<BoxScore>(`/public/matches/${matchId}/boxscore`),
    enabled: !USE_MOCKS && !!matchId && enabled,
    refetchInterval: (q) => (q.state.data ? 10_000 : false),
  });
}

/** Player stats of a tournament (one category, or all). */
export function useTournamentPlayers(tid: string, group?: string | null, enabled = true) {
  return useQuery({
    queryKey: qk.players(tid, group),
    enabled,
    queryFn: () => (USE_MOCKS ? mock.delay([] as StatLine[]) : api<StatLine[]>(`/public/tournaments/${tid}/players${groupQuery(group)}`)),
  });
}

/** A player across every tournament. */
export function usePlayerProfile(key: string) {
  return useQuery({
    queryKey: qk.player(key),
    queryFn: () => api<PlayerProfile>(`/public/players/${key}`),
    enabled: !USE_MOCKS && !!key,
  });
}

/** The signed-in player's own stats. */
export function useMyStats(enabled = true) {
  return useQuery({
    queryKey: qk.myStats,
    queryFn: () => api<PlayerProfile>('/me/stats'),
    enabled: enabled && !USE_MOCKS,
  });
}

/** Champion and runner-up of each competition, once decided. */
export function useTournamentResults(tid: string) {
  return useQuery({
    queryKey: qk.results(tid),
    queryFn: () => (USE_MOCKS ? mock.delay([] as TournamentResult[]) : api<TournamentResult[]>(`/public/tournaments/${tid}/results`)),
  });
}

/** The tournament's scorers (names only). */
/** The tournament's scorers. Admin only: scorers aren't shown to anyone else. */
export function useTournamentScorers(tid: string) {
  const { role } = useAuth();
  return useQuery({
    queryKey: [...qk.tournament(tid), 'scorers'],
    queryFn: () => (USE_MOCKS ? mock.delay(mock.publicScorers(tid)) : api<Scorer[]>(`/admin/tournaments/${tid}/scorers`)),
    enabled: !!tid && role === 'ADMIN',
  });
}

/** Every player on every roster (captains too). Admin only. */
export function useAdminPlayers(q: string, tournamentId: string) {
  return useQuery({
    queryKey: ['admin', 'players', q, tournamentId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (tournamentId) params.set('tournamentId', tournamentId);
      const qs = params.toString();
      return USE_MOCKS ? mock.delay(mock.adminPlayers(q, tournamentId)) : api<AdminPlayer[]>(`/admin/players${qs ? `?${qs}` : ''}`);
    },
  });
}

export function useTournamentTeams(tid: string) {
  return useQuery({
    queryKey: qk.tTeams(tid),
    queryFn: () => (USE_MOCKS ? mock.delay(mock.db.teams[tid] ?? []) : api<TournamentTeam[]>(`/public/tournaments/${tid}/teams`)),
  });
}

/** Table of one competition: an age group (default: the first), or the whole tournament when it has none. */
/** Combined qualifying leaderboard across pools. */
export function useQualifiers(tid: string, group?: string | null, enabled = true) {
  return useQuery({
    queryKey: [...qk.standings(tid), 'qualifiers', group ?? ''],
    enabled,
    queryFn: () =>
      USE_MOCKS
        ? mock.delay<Qualifiers>({ poolsComplete: false, qualify: 0, perPool: 0, bestOthers: 0, rows: [] })
        : api<Qualifiers>(`/public/tournaments/${tid}/qualifiers${groupQuery(group)}`),
  });
}

/** The super league table (second league for the top teams): empty until it's drawn and published. */
export function useSuperLeague(tid: string, group?: string | null) {
  return useQuery({
    queryKey: [...qk.standings(tid), 'super', group ?? ''],
    queryFn: () => (USE_MOCKS ? mock.delay<Standing[]>([]) : api<Standing[]>(`/public/tournaments/${tid}/super-league${groupQuery(group)}`)),
  });
}

export function useStandings(tid: string, group?: string | null) {
  return useQuery({
    queryKey: [...qk.standings(tid), group ?? ''],
    queryFn: () =>
      USE_MOCKS
        ? mock.delay(mock.db.standings[tid] ?? [])
        : api<Standing[]>(`/public/tournaments/${tid}/standings${groupQuery(group)}`),
  });
}

function groupQuery(group?: string | null): string {
  return group ? `?group=${encodeURIComponent(group)}` : '';
}

export function useLiveMatches() {
  return useQuery({
    queryKey: qk.liveMatches,
    queryFn: () =>
      USE_MOCKS ? mock.delay(mock.db.matches.filter((m) => m.status === 'LIVE')) : api<Match[]>('/public/matches?status=LIVE'),
    refetchInterval: 30_000,
  });
}

export function useMatch(matchId: string) {
  return useQuery({
    queryKey: qk.match(matchId),
    queryFn: async () => {
      if (!USE_MOCKS) return api<Match>(`/public/matches/${matchId}`);
      const m = mock.db.matches.find((x) => x.id === matchId);
      if (!m) throw new Error('Match not found');
      return mock.delay(m);
    },
    // Live pushes come over SSE; this is the safety net if the stream drops (mobile data, proxies).
    refetchInterval: (q) => (q.state.data?.status === 'LIVE' ? 5_000 : false),
  });
}

export function useMatchEvents(matchId: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.events(matchId),
    queryFn: () =>
      USE_MOCKS
        ? mock.delay(matchId === 'm1' ? mock.mockEvents : [])
        : api<MatchEvent[]>(`/public/matches/${matchId}/events`),
    refetchInterval: () => (qc.getQueryData<Match>(qk.match(matchId))?.status === 'LIVE' ? 5_000 : false),
  });
}

/** Both teams' players with fouls in this match, for the scorer console. */
export function useMatchRosters(matchId: string) {
  return useQuery({
    queryKey: qk.rosters(matchId),
    queryFn: async () => {
      if (!USE_MOCKS) return api<MatchRosters>(`/public/matches/${matchId}/rosters`);
      const m = mock.db.matches.find((x) => x.id === matchId);
      return mock.delay<MatchRosters>({ home: mock.mockRoster[m?.home.id ?? ''] ?? [], away: mock.mockRoster[m?.away.id ?? ''] ?? [] });
    },
  });
}

export function useFinalizeMatch(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (version: number) =>
      USE_MOCKS ? mock.delay(mock.finalizeMatch(matchId)) : api<Match>(`/matches/${matchId}/finalize`, { method: 'POST', body: { version } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.match(matchId) });
      qc.invalidateQueries({ queryKey: qk.scorerMatches });
      qc.invalidateQueries({ queryKey: qk.liveMatches });
      qc.invalidateQueries({ queryKey: ['tournament'] }); // results, standings, match lists
    },
  });
}

export type ClockAction = 'START' | 'PAUSE' | 'SET' | 'PERIOD';

/** Start / pause / set the game clock or change period. The assigned scorer or an Admin. */
export function useGameClock(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { action: ClockAction; remainingMs?: number; period?: number }) =>
      USE_MOCKS
        ? mock.delay(mock.db.matches.find((x) => x.id === matchId) as Match)
        : api<Match>(`/matches/${matchId}/clock`, { method: 'POST', body }),
    onSuccess: (m) => {
      if (m) qc.setQueryData(qk.match(matchId), m);
      qc.invalidateQueries({ queryKey: qk.liveMatches });
    },
  });
}

/**
 * Subscribes to the SSE stream for a live match and refreshes the score and
 * play-by-play whenever the server pushes. EventSource reconnects by itself.
 */
export function useMatchStream(matchId: string, enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled || USE_MOCKS || typeof EventSource === 'undefined') return;
    const es = new EventSource(liveUrl(matchId));
    const refresh = () => {
      qc.invalidateQueries({ queryKey: qk.match(matchId) });
      qc.invalidateQueries({ queryKey: qk.events(matchId) });
      qc.invalidateQueries({ queryKey: qk.boxScore(matchId) });
    };
    es.addEventListener('hello', refresh); // (re)connected: catch up on anything missed
    es.addEventListener('score', refresh);
    es.addEventListener('clock', () => qc.invalidateQueries({ queryKey: qk.match(matchId) }));
    es.addEventListener('event', refresh);
    es.onmessage = refresh;
    return () => es.close();
  }, [matchId, enabled, qc]);
}

// ---------- Player ----------

export function useMyRegistrations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...qk.myRegistrations, user?.id],
    enabled: !!user,
    queryFn: () => (USE_MOCKS ? mock.delay(mock.registrationsFor(user)) : api<Registration[]>('/me/registrations')),
  });
}

export function useRegister(tid: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (req: RegistrationRequest) => {
      if (!USE_MOCKS) return api<Registration>(`/tournaments/${tid}/registrations`, { method: 'POST', body: req });
      if (!user) throw new Error('Sign in first');
      return mock.delay(mock.register(user, tid, req));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myRegistrations });
      qc.invalidateQueries({ queryKey: qk.tTeams(tid) });
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
    },
  });
}

/** teamId picks one of the player's teams (they can have one per age group, up to 2); without it, their first. */
export function useMyTeam(tid: string, teamId?: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...qk.myTeam(tid), user?.id, teamId ?? ''],
    enabled: !!user,
    queryFn: () =>
      USE_MOCKS
        ? mock.delay(mock.myTeamFor(user, tid))
        : api<MyTeam | null>(`/me/tournaments/${tid}/team${teamId ? `?teamId=${encodeURIComponent(teamId)}` : ''}`),
  });
}

/** Captain adds a player by name (no account needed). */
export function useAddPlayer(tid: string, teamId?: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewPlayer) =>
      USE_MOCKS
        ? mock.delay(mock.addPlayer(tid, input))
        : api<Player>(`/me/tournaments/${tid}/team/players${teamId ? `?teamId=${encodeURIComponent(teamId)}` : ''}`, { method: 'POST', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myTeam(tid) });
      qc.invalidateQueries({ queryKey: qk.tTeams(tid) });
    },
  });
}

/** Captain (any player on their team) or the player themself edits a roster entry. The email can't change. */
export function useEditPlayer(tid?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: EditPlayer & { id: string }) => api<Player>(`/me/players/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      if (tid) {
        qc.invalidateQueries({ queryKey: qk.myTeam(tid) });
        qc.invalidateQueries({ queryKey: qk.tTeams(tid) });
      }
      qc.invalidateQueries({ queryKey: qk.profile });
    },
  });
}

/** The signed-in person's account and every team they're on. */
export function useProfile() {
  return useQuery({ queryKey: qk.profile, queryFn: () => api<Profile>('/me/profile'), enabled: !USE_MOCKS });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfile) => api<Profile>('/me/profile', { method: 'PUT', body: input }),
    onSuccess: (p) => {
      qc.setQueryData(qk.profile, p);
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

/** Captain removes a player from the roster. */
export function useRemovePlayer(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      USE_MOCKS ? mock.delay(mock.removePlayer(tid, memberId)) : api<void>(`/me/tournaments/${tid}/team/players/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myTeam(tid) });
      qc.invalidateQueries({ queryKey: qk.tTeams(tid) });
    },
  });
}

export function useResolveTeamRequest(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      USE_MOCKS
        ? mock.delay(undefined)
        : api<void>(`/me/tournaments/${tid}/team/requests/${id}`, { method: 'POST', body: { approve } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myTeam(tid) }),
  });
}

// ---------- Scorer ----------

/** Matches assigned to the signed-in scorer, across every tournament. */
export function useScorerMatches(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...qk.scorerMatches, user?.id],
    enabled: !!user && enabled,
    queryFn: () =>
      USE_MOCKS
        ? mock.delay(
            mock.db.matches
              .filter((m) => (user?.role === 'ADMIN' || m.scorerId === user?.id) && m.status !== 'FINAL')
              .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
          )
        : api<Match[]>('/scorer/matches'),
  });
}

// ---------- Admin ----------

export function useCreateTournament() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewTournament) =>
      USE_MOCKS ? mock.delay(mock.createTournament(input)) : api<Tournament>('/admin/tournaments', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tournaments }),
  });
}

/** Admin edits name, court, format, dates, venue, max teams and rules. */
export function useUpdateTournament(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateTournament) =>
      USE_MOCKS ? mock.delay(mock.updateTournament(tid, input)) : api<Tournament>(`/admin/tournaments/${tid}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tournaments });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.branding(tid) });
    },
  });
}

/** Banner and sponsor logos. They rarely change, so they're kept for an hour without asking again. */
export function useBranding(tid: string | undefined) {
  return useQuery({
    queryKey: qk.branding(tid ?? ''),
    queryFn: () => (USE_MOCKS ? mock.delay({ banner: null, sponsors: [] } as Branding) : api<Branding>(`/public/tournaments/${tid}/branding`)),
    enabled: !!tid,
    staleTime: 60 * 60 * 1000,
  });
}

export function useAddAgeGroup(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AgeGroupInput) =>
      USE_MOCKS ? mock.delay(mock.addAgeGroup(tid, input)) : api<AgeGroup>(`/admin/tournaments/${tid}/age-groups`, { method: 'POST', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
    },
  });
}

export function useRemoveAgeGroup(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gid: string) =>
      USE_MOCKS ? mock.delay(mock.removeAgeGroup(tid, gid)) : api<void>(`/admin/tournaments/${tid}/age-groups/${gid}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
    },
  });
}

export function useAdminTournament(tid: string) {
  return useQuery({
    queryKey: qk.adminTournament(tid),
    queryFn: async () => {
      if (!USE_MOCKS) return api<AdminTournamentDashboard>(`/admin/tournaments/${tid}/dashboard`);
      const d = mock.adminDashboard(tid);
      if (!d) throw new Error('Tournament not found');
      return mock.delay(d);
    },
  });
}

export function useDecideRegistration(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      USE_MOCKS
        ? mock.delay(mock.decideRegistration(id, approve))
        : api<void>(`/admin/tournaments/${tid}/registrations/${id}`, { method: 'POST', body: { approve } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tTeams(tid) });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournaments });
    },
  });
}

export function useAssignScorer(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ matchId, scorerId }: { matchId: string; scorerId: string }) =>
      USE_MOCKS
        ? mock.delay(mock.assignScorer(matchId, scorerId))
        : api<void>(`/admin/matches/${matchId}/scorer`, { method: 'PUT', body: { scorerId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.scorerMatches });
    },
  });
}

export function useSetRegistrationOpen(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (open: boolean) =>
      USE_MOCKS
        ? mock.delay(mock.setRegistrationOpen(tid, open))
        : api<Tournament>(`/admin/tournaments/${tid}/registration`, { method: 'POST', body: { open } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournaments });
    },
  });
}

/** Publish drafted fixtures so everyone can see them. */
export function usePublishSchedule(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (group?: string | null) =>
      USE_MOCKS ? mock.delay([] as Match[]) : api<Match[]>(`/admin/tournaments/${tid}/schedule/publish${groupQuery(group)}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
      qc.invalidateQueries({ queryKey: qk.standings(tid) });
    },
  });
}

/** Throw away drafted fixtures to set up the draw again. */
export function useDiscardDraft(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (group?: string | null) =>
      USE_MOCKS ? mock.delay(undefined) : api<void>(`/admin/tournaments/${tid}/schedule${groupQuery(group)}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.adminTournament(tid) }),
  });
}

/** What the draw would look like (random pools unless poolOf is given). Saves nothing. */
export function usePreviewDraw(tid: string) {
  return useMutation({
    mutationFn: ({ group, draw }: { group?: string | null; draw: DrawRequest }) =>
      USE_MOCKS
        ? mock.delay(mock.previewDraw(tid, group, draw))
        : api<DrawPreview>(`/admin/tournaments/${tid}/schedule/preview${groupQuery(group)}`, { method: 'POST', body: draw }),
  });
}

/** Change a match that hasn't started: date, time, court, teams. */
export function useEditMatch(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: EditMatch & { id: string }) =>
      USE_MOCKS ? mock.delay(mock.editMatch(id, input)) : api<Match>(`/admin/matches/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
    },
  });
}

export function useGenerateSchedule(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ group, draw }: { group?: string | null; draw: DrawRequest }) =>
      USE_MOCKS
        ? mock.delay(mock.generateSchedule(tid, group, draw))
        : api<Match[]>(`/admin/tournaments/${tid}/schedule${groupQuery(group)}`, { method: 'POST', body: draw }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournaments });
    },
  });
}

/** League + Knockout: draw the knockout from the pool tables. Knockout: pair the winners of the last round. */
export function useNextRound(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (group?: string | null) =>
      USE_MOCKS ? mock.delay(mock.nextRound(tid, group)) : api<Match[]>(`/admin/tournaments/${tid}/schedule/next${groupQuery(group)}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
    },
  });
}

/** The other team did not turn up: final, not counted as played, +3 to the team that did. Admin only. */
export function useWalkover(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ matchId, winner }: { matchId: string; winner: Side }) =>
      USE_MOCKS ? mock.delay(mock.walkover(matchId, winner)) : api<Match>(`/admin/matches/${matchId}/walkover`, { method: 'POST', body: { winner } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
      qc.invalidateQueries({ queryKey: qk.standings(tid) });
    },
  });
}

/** Rename an age group or change its "born on or after" date. Admin only. */
export function useUpdateAgeGroup(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: AgeGroupInput & { id: string }) =>
      USE_MOCKS ? mock.delay(mock.updateAgeGroup(tid, id, input)) : api<AgeGroup>(`/admin/tournaments/${tid}/age-groups/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournament(tid) });
    },
  });
}

/** Every account (Admin only), optionally filtered by name or email. */
export function useAdminUsers(q: string) {
  return useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () =>
      USE_MOCKS ? mock.delay(mock.adminUsers(q)) : api<AdminUser[]>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  });
}

export function useAddUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewUser) =>
      USE_MOCKS ? mock.delay(mock.addUser(input)) : api<AdminUser>('/admin/users', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}

/** Tick or untick captain / scorer, or change the phone number. */
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateUser & { id: string }) =>
      USE_MOCKS ? mock.delay(mock.updateUser(id, input)) : api<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

/** Deletes the account; their name stays on rosters and score sheets. */
export function useRemoveUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => (USE_MOCKS ? mock.delay(mock.removeUser(id)) : api<void>(`/admin/users/${id}`, { method: 'DELETE' })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}

/** Permanently deletes a tournament with its teams, matches and scores. Admin only. */
export function useDeleteTournament() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tid: string) =>
      USE_MOCKS ? mock.delay(mock.deleteTournament(tid)) : api<void>(`/admin/tournaments/${tid}`, { method: 'DELETE' }),
    onSuccess: (_d, tid) => {
      qc.removeQueries({ queryKey: qk.adminTournament(tid) });
      qc.removeQueries({ queryKey: qk.tournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tournaments });
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

/** Adds a scorer to this tournament: an existing scorer email is reused, a new one needs a password. */
export function useAddScorer(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewScorer) =>
      USE_MOCKS ? mock.delay(mock.addScorer(tid, input)) : api<Scorer>(`/admin/tournaments/${tid}/scorers`, { method: 'POST', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: [...qk.tournament(tid), 'scorers'] });
    },
  });
}

/** Removes a scorer from this tournament and its unfinished matches. Their account stays. */
export function useRemoveScorer(tid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      USE_MOCKS ? mock.delay(mock.removeScorer(tid, userId)) : api<void>(`/admin/tournaments/${tid}/scorers/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...qk.tournament(tid), 'scorers'] });
      qc.invalidateQueries({ queryKey: qk.adminTournament(tid) });
      qc.invalidateQueries({ queryKey: qk.tMatches(tid) });
    },
  });
}

// ---------- Custom matches (Admin) ----------

export function useCustomMatches() {
  return useQuery({
    queryKey: ['admin', 'custom-matches'],
    enabled: !USE_MOCKS,
    queryFn: () => api<Match[]>('/admin/custom-matches'),
    refetchInterval: 15_000,
  });
}

/** Sets up a one-off game; the result is the match, ready to score. */
export function useCreateCustomMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCustomMatch) => api<Match>('/admin/custom-matches', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'custom-matches'] }),
  });
}

/** Adds a player to one team of a custom match while it's on. */
export function useAddCustomPlayer(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddCustomPlayer) =>
      api<Player>(`/admin/custom-matches/${matchId}/players`, { method: 'POST', body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.rosters(matchId) });
      qc.invalidateQueries({ queryKey: qk.boxScore(matchId) });
      qc.invalidateQueries({ queryKey: qk.match(matchId) });
    },
  });
}

export function useDeleteCustomMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (matchId: string) => api<void>(`/admin/custom-matches/${matchId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'custom-matches'] }),
  });
}
