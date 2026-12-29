import clsx from 'clsx';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { qk, useAddCustomPlayer, useBoxScore, useFinalizeMatch, useGameClock, useMatch, useMatchEvents, useMatchStream, useTournament } from '../api/hooks';
import type { ClockAction } from '../api/hooks';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import type { EventType, MatchEvent, Side } from '../api/types';
import { BackIcon, UndoIcon } from '../components/Icons';
import { OverlayLinks } from '../components/OverlayLinks';
import { QueryState, sideSoftBg, sideText } from '../components/ui';
import { cancel, enqueue, flush, pendingCount, pendingFor, subscribe, takeError } from '../lib/eventQueue';
import { formatClock, useClockMs } from '../lib/gameClock';
import { eventLabel, periodLabel, pointsFor } from '../lib/scoring';

/** +1, +2, +3: points as scored, on both courts. */
const BIG: { type: EventType; label: string }[] = [
  { type: 'FT_MADE', label: '+1' },
  { type: 'FG2', label: '+2' },
  { type: 'FG3', label: '+3' },
];

/** "Under 19 Team 07" → "Team 07" in the console: the category is already known. */
function teamName(name: string, ageGroupName?: string | null): string {
  if (!ageGroupName) return name;
  const i = name.toLowerCase().indexOf(ageGroupName.toLowerCase());
  if (i < 0) return name;
  const stripped = (name.slice(0, i) + name.slice(i + ageGroupName.length)).replace(/\s{2,}/g, ' ').replace(/^[\s·-]+|[\s·-]+$/g, '');
  return stripped || name;
}
/** Only scoring (+1 +2 +3), fouls and timeouts are recorded. */
const SMALL: { type: EventType; label: string; danger?: boolean }[] = [
  { type: 'FOUL', label: 'Foul', danger: true },
  { type: 'TIMEOUT', label: 'Timeout' },
];

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function ScorerConsolePage() {
  const { tournamentId = '', matchId = '' } = useParams();
  const { user } = useAuth();
  const match = useMatch(matchId);
  const tournament = useTournament(tournamentId);
  const gameType = tournament.data?.gameType ?? 'FULL_COURT';
  const periods = tournament.data?.rules.periods ?? 4;
  const bonus = tournament.data?.rules.teamFoulBonus ?? 5;
  const serverEvents = useMatchEvents(matchId);
  const finalizeMatch = useFinalizeMatch(matchId);
  const clock = useGameClock(matchId);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState<Side>('home');
  const [confirmFinal, setConfirmFinal] = useState(false);
  // Events tapped on this device, newest last: what Undo takes back.
  const [mine, setMine] = useState<MatchEvent[]>([]);
  const [, setTick] = useState(0);

  const m = match.data ?? null;
  const finalised = m?.status === 'FINAL';
  useMatchStream(matchId, !!m && !finalised);

  // Every accepted event: refetch the server's score. Rejections are shown to the scorer.
  useEffect(
    () =>
      subscribe((synced) => {
        setTick((t) => t + 1);
        if (synced) {
          qc.invalidateQueries({ queryKey: qk.match(matchId) });
          qc.invalidateQueries({ queryKey: qk.events(matchId) });
        }
        const msg = takeError(matchId);
        if (msg) setError(msg);
      }),
    [qc, matchId],
  );
  useEffect(() => {
    void flush();
  }, []);

  // One scorer per match: the assigned scorer records events; with nobody assigned, an Admin can.
  const isAdmin = user?.role === 'ADMIN';
  const isScorer = !!m?.scorerId && m.scorerId === user?.id;
  const canScore = !!m && !finalised && (isScorer || (!m.scorerId && isAdmin));
  const canClock = !!m && !finalised && (isScorer || isAdmin);
  // The basket that ended the game (3x3 reaches 21) can still be taken back by the scorer: the game goes back to live.
  const canUndo = canScore || (!!m && finalised && (isScorer || (!m.scorerId && isAdmin)));

  // The score on screen = the server's score + events still on their way to it.
  const period = Math.max(1, m?.period ?? 1);
  const pending = pendingFor(matchId, match.dataUpdatedAt);
  const delta = { home: 0, away: 0 } as Record<Side, number>;
  const foulDelta = { home: 0, away: 0 } as Record<Side, number>;
  for (const op of pending) {
    const e = op.kind === 'add' ? op.event : op.side && op.type ? { side: op.side, type: op.type, period: op.period ?? 0 } : null;
    if (!e) continue;
    const sign = op.kind === 'add' ? 1 : -1;
    delta[e.side] += sign * pointsFor(e.type, gameType);
    if (e.type === 'FOUL' && e.period === period) foulDelta[e.side] += sign;
  }
  const homeScore = (m?.homeScore ?? 0) + delta.home;
  const awayScore = (m?.awayScore ?? 0) + delta.away;
  const fouls: Record<Side, number> = { home: (m?.homeFouls ?? 0) + foulDelta.home, away: (m?.awayFouls ?? 0) + foulDelta.away };
  const timeouts: Record<Side, number> = { home: m?.homeTimeouts ?? 0, away: m?.awayTimeouts ?? 0 };
  for (const op of pending) {
    if (op.kind === 'add' && op.event.type === 'TIMEOUT') timeouts[op.event.side] += 1;
    if (op.kind === 'delete' && op.type === 'TIMEOUT' && op.side) timeouts[op.side] -= 1;
  }
  const is3x3 = gameType === 'HALF_COURT';
  const waiting = pendingCount(matchId);

  // Game clock, ticking on screen. When it runs out, stop it.
  const clockMs = useClockMs(m, match.dataUpdatedAt);
  const running = !!m?.clockRunning;
  useEffect(() => {
    if (canClock && running && clockMs === 0 && !clock.isPending) clock.mutate({ action: 'PAUSE' });
  }, [canClock, running, clockMs, clock]);
  function runClock(body: { action: ClockAction; remainingMs?: number; period?: number }) {
    setError(null);
    clock.mutate(body, { onError: (e) => setError((e as Error).message) });
  }

  // What Undo takes back: this device's last event, else the newest one on the server not already being undone.
  const undoing = new Set(pending.filter((o) => o.kind === 'delete').map((o) => (o.kind === 'delete' ? o.eventId : '')));
  const myLast = mine[mine.length - 1];
  const serverLast = serverEvents.data?.find((e) => !undoing.has(e.id) && !undoing.has(e.idempotencyKey));
  const last = myLast ?? serverLast;

  // Players of the side being scored, with their points so far (from the box score).
  // Only in categories where the Admin turned player stats on; elsewhere scoring is by team.
  const box = useBoxScore(matchId, !!m?.playerStats);
  // In jersey order (players without a number last), so chips don't move around as points change.
  const roster = [...((m?.playerStats ? (side === 'home' ? box.data?.home.players : box.data?.away.players) : undefined) ?? [])]
    .sort((a, b) => (a.jerseyNo ?? 1000) - (b.jerseyNo ?? 1000) || a.name.localeCompare(b.name));
  const [playerId, setPlayerId] = useState<string | null>(null);
  useEffect(() => setPlayerId(null), [side]);
  const player = roster.find((p) => p.memberId === playerId) ?? null;
  // Player stats on: every basket must go to a player. Fouls without one are team fouls; timeouts are the team's.
  const needsPlayer = !!m?.playerStats && !player;

  function record(type: EventType) {
    if (needsPlayer && pointsFor(type, gameType) > 0) return; // a basket needs a player when stats are on
    if (!m || !canScore) return;
    const key = uid();
    const e: MatchEvent = {
      id: key,
      idempotencyKey: key,
      matchId: m.id,
      side,
      type,
      period,
      clock: clockMs == null ? undefined : formatClock(clockMs),
      createdAt: new Date().toISOString(),
      // Baskets go to the picked player; so do fouls, except in 3x3 where only team fouls are kept.
      ...(player && (type !== 'TIMEOUT' && !(type === 'FOUL' && is3x3))
        ? { playerId: player.memberId ?? undefined, playerName: player.name, jerseyNo: player.jerseyNo ?? undefined }
        : {}),
    };
    setError(null);
    setMine((xs) => [...xs, e]);
    enqueue({ kind: 'add', event: e });
    if (navigator.vibrate) navigator.vibrate(15);
  }

  function undo() {
    if (!last || !canUndo) return;
    if (myLast) {
      setMine((xs) => xs.slice(0, -1));
      if (cancel(myLast.idempotencyKey)) return; // never left this device
    }
    enqueue({
      kind: 'delete',
      matchId,
      eventId: myLast ? myLast.idempotencyKey : last.id,
      reason: 'Undo by scorer',
      side: last.side,
      type: last.type,
      period: last.period,
    });
  }

  async function finalise() {
    if (!m) return;
    if (homeScore === awayScore) {
      setError('Scores are tied: play overtime before finalising.');
      return;
    }
    setConfirmFinal(false);
    setError(null);
    const left = await flush(); // make sure every event reached the server first
    if (left > 0) {
      setError(`${left} event(s) still waiting to sync. Check your connection and try again.`);
      return;
    }
    finalizeMatch.mutate(m.version, {
      onSuccess: () => {
        setMine([]);
        qc.invalidateQueries({ queryKey: qk.events(m.id) });
      },
      onError: (e) => setError((e as Error).message),
    });
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col bg-bg pb-4">
      {match.error instanceof ApiError && match.error.status === 404 && (
        <div className="card m-5 flex flex-col gap-3 p-5 text-sm">
          <p className="font-bold">This match can't be scored yet.</p>
          <p className="text-muted">It's still a draft fixture. Publish the fixtures on the Admin page, then the console opens and the assigned scorer sees it under Score.</p>
          <Link to={user?.role === 'ADMIN' ? `/admin/t/${tournamentId}` : '/scorer'} className="btn-ghost self-start">Back</Link>
        </div>
      )}
      <QueryState isLoading={match.isLoading} error={match.error instanceof ApiError && match.error.status === 404 ? null : match.error}>
        {m && (
          <>
            {/* Score header */}
            <div className="flex items-center justify-between border-b border-line bg-surface px-3 py-3">
              <Link to={`/t/${tournamentId}/m/${m.id}`} aria-label="Exit scorer" className="flex h-11 w-11 items-center justify-center rounded-control hover:bg-raised">
                <BackIcon />
              </Link>
              {(['home', 'away'] as Side[]).map((s, i) => (
                <div key={s} className={clsx('flex w-20 flex-col items-center', i === 1 && 'order-last')}>
                  <span className={clsx('text-xs font-extrabold', sideText[s])}>{m[s].shortCode}</span>
                  <span className={clsx('num text-[36px] font-extrabold leading-tight', sideText[s])}>{s === 'home' ? homeScore : awayScore}</span>
                  <span className={clsx('text-[11px] font-semibold', fouls[s] >= bonus ? 'text-accent' : 'text-muted')}>
                    Fouls {fouls[s]}{fouls[s] >= bonus ? ' · Bonus' : ''}
                  </span>
                  <span className="text-[11px] font-semibold text-muted">Timeouts {timeouts[s]}</span>
                </div>
              ))}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button aria-label="Previous period" disabled={!canClock || period <= 1 || clock.isPending} onClick={() => runClock({ action: 'PERIOD', period: period - 1 })} className="h-9 w-9 rounded-[10px] border border-line text-lg font-bold disabled:opacity-30">‹</button>
                  <span className="w-11 text-center text-xl font-extrabold">{periodLabel(period, periods)}</span>
                  <button aria-label="Next period" disabled={!canClock || clock.isPending} onClick={() => runClock({ action: 'PERIOD', period: period + 1 })} className="h-9 w-9 rounded-[10px] border border-line text-lg font-bold disabled:opacity-30">›</button>
                </div>
                <span className={clsx('text-[11px] font-extrabold', finalised ? 'text-success' : m.status === 'LIVE' ? 'text-live' : 'text-muted')}>
                  {finalised ? 'FINAL' : m.status === 'LIVE' ? '● LIVE' : 'NOT STARTED'}
                </span>
              </div>
            </div>

            {/* Game clock: everyone watching sees it tick. The scorer or an Admin starts and pauses it. */}
            {!finalised && (
              <div className="mx-4 mt-3.5 flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-2.5">
                <span className={clsx('num flex-1 text-[40px] font-extrabold leading-none', running ? 'text-ink' : 'text-muted')} aria-live="off">
                  {formatClock(clockMs ?? m.periodMs ?? (tournament.data?.rules.periodMinutes ?? 10) * 60_000)}
                </span>
                {canClock && (
                  <>
                    <button
                      onClick={() => runClock({ action: 'SET', remainingMs: m.periodMs ?? (tournament.data?.rules.periodMinutes ?? 10) * 60_000 })}
                      disabled={clock.isPending || running}
                      className="btn-ghost px-3 text-sm"
                    >
                      Reset
                    </button>
                    <button
                      onClick={() => runClock({ action: running ? 'PAUSE' : 'START' })}
                      disabled={clock.isPending || (!running && clockMs === 0)}
                      className={clsx('min-h-[48px] w-28 rounded-control text-base font-extrabold', running ? 'border-2 border-live text-live' : 'bg-accent text-accent-on')}
                    >
                      {running ? 'Pause' : m.status === 'LIVE' ? 'Start' : 'Tip off'}
                    </button>
                  </>
                )}
              </div>
            )}
            {is3x3 && !finalised && (
              <p className="mx-4 mt-2 text-center text-xs font-semibold text-muted">
                {period > periods ? 'Overtime: the first team to score 2 points wins.' : 'First to 21 wins. Tied at full time: overtime, first to 2 points.'}
              </p>
            )}
            {!canScore && !finalised && (
              <p className="mx-4 mt-3 rounded-[12px] bg-raised px-3 py-2 text-center text-sm font-semibold text-muted">
                {m.scorerId ? 'Another scorer is scoring this match. ' : 'No scorer is assigned to this match. '}
                {canClock ? 'You can run the clock.' : 'You can watch it here.'}
              </p>
            )}

            {/* Team toggle */}
            <div className="mx-4 mt-3.5 grid grid-cols-2 gap-2">
              {(['home', 'away'] as Side[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSide(s)}
                  disabled={!canScore}
                  aria-pressed={side === s}
                  className={clsx(
                    'min-h-[48px] rounded-control border-2 text-[15px] font-extrabold',
                    side === s ? clsx(sideSoftBg[s], sideText[s], s === 'home' ? 'border-home' : 'border-away') : 'border-line bg-surface text-muted',
                  )}
                >
                  {teamName(m[s].name, m.ageGroupName)}
                </button>
              ))}
            </div>

            {/* Player: pick who did it, then the action. Stats follow the player's email everywhere. */}
            {canScore && roster.length > 0 && (
              <div className="mx-4 mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Player">
                {roster.map((p) => (
                  <button key={p.memberId} type="button" role="radio" aria-checked={playerId === p.memberId}
                    onClick={() => setPlayerId(playerId === p.memberId ? null : p.memberId ?? null)}
                    aria-label={`${p.jerseyNo != null ? `Number ${p.jerseyNo}, ` : ''}${p.name}, ${p.points} points`}
                    className={clsx('flex min-h-[44px] items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-bold',
                      playerId === p.memberId ? clsx('border-transparent text-accent-on', side === 'home' ? 'bg-home' : 'bg-away') : 'border-line bg-surface text-ink')}>
                    <span className={clsx('num flex h-8 min-w-[2rem] items-center justify-center rounded-full px-1.5 text-[15px] font-extrabold',
                      playerId === p.memberId ? 'bg-black/20' : side === 'home' ? 'bg-home-soft text-home' : 'bg-away-soft text-away')}>
                      {p.jerseyNo ?? '–'}
                    </span>
                    {p.name}
                    <span className="num text-xs opacity-80">{p.points} pts</span>
                  </button>
                ))}
              </div>
            )}
            {canScore && m.playerStats && (player ? (
              <p className="mx-4 mt-1.5 text-sm font-bold">
                Scoring for <span className={side === 'home' ? 'text-home' : 'text-away'}>{player.jerseyNo != null ? `#${player.jerseyNo} ` : ''}{player.name}</span>
              </p>
            ) : roster.length > 0 ? (
              <p className="mx-4 mt-1.5 text-sm font-bold text-live">Pick the player first: +1 +2 +3 need a player.{is3x3 ? '' : ' Fouls without one count as team fouls.'}</p>
            ) : (
              <p className="mx-4 mt-1.5 text-xs font-semibold text-muted">{box.isLoading ? 'Loading players…' : m.custom ? 'No players on this team yet: add them below.' : 'No players on this team yet: the captain needs to add them before baskets can be scored.'}</p>
            ))}

            {/* Custom match: the Admin adds a player who turned up late, straight into the team being scored. */}
            {m.custom && m.playerStats && isAdmin && !finalised && (
              <AddPlayer matchId={m.id} side={side} teamName={m[side].name} count={roster.length}
                onAdded={(id) => setPlayerId(id)} />
            )}

            {/* Event buttons */}
            <div className="grid grid-cols-3 gap-2.5 px-4 pt-4">
              {BIG.map((b) => (
                <button
                  key={b.type}
                  onClick={() => record(b.type)}
                  disabled={!canScore || needsPlayer}
                  title={needsPlayer ? 'Pick the player who scored first' : undefined}
                  className={clsx(
                    'h-[84px] rounded-card text-[30px] font-extrabold text-accent-on transition active:scale-95 disabled:opacity-40',
                    side === 'home' ? 'bg-home' : 'bg-away',
                  )}
                >
                  {b.label}
                </button>
              ))}
              {SMALL.map((b) => (
                <button
                  key={b.type}
                  onClick={() => record(b.type)}
                  disabled={!canScore}
                  className={clsx(
                    'h-[60px] rounded-[14px] border text-[15px] font-bold transition active:scale-95 disabled:opacity-40',
                    b.danger ? 'border-live/50 bg-live-soft text-live' : 'border-line bg-surface',
                  )}
                >
                  {b.type === 'FOUL' ? (!is3x3 && player ? `Foul · ${player.jerseyNo != null ? `#${player.jerseyNo}` : player.name}` : 'Team foul') : b.label}
                </button>
              ))}
            </div>
            {canScore && <p className="px-4 pt-2 text-center text-xs text-muted">Scoring for {teamName(m[side].name, m.ageGroupName)}. Tap a team above to switch.</p>}

            <div className="flex-1" />

            {/* Last event + undo */}
            <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-[14px] border border-line bg-surface py-2.5 pl-3.5 pr-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[11px] text-muted">
                  Last event · {waiting > 0 ? `${waiting} waiting to sync` : 'synced'}
                </span>
                <span className="truncate text-sm font-bold">
                  {last ? `${m[last.side].shortCode} · ${eventLabel(last.type, gameType)}${pointsFor(last.type, gameType) ? ` (+${pointsFor(last.type, gameType)})` : ''}` : 'No events yet'}
                </span>
              </div>
              <button onClick={undo} disabled={!last || !canUndo} className="btn-ghost gap-1.5">
                <UndoIcon width={18} height={18} /> Undo
              </button>
            </div>
            {error && <p role="alert" className="px-4 pt-3 text-center text-sm font-semibold text-live">{error}</p>}
            <div className="px-4 pt-3">
              {confirmFinal && !finalised ? (
                <div role="alertdialog" className="flex flex-col gap-2 rounded-[14px] border border-accent/40 bg-accent-soft p-3">
                  <p className="text-sm font-bold">
                    Finalise {m.home.shortCode} {homeScore} – {awayScore} {m.away.shortCode}? Only an Admin can change it after this.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => setConfirmFinal(false)} className="btn-ghost">Cancel</button>
                    <button onClick={finalise} disabled={finalizeMatch.isPending} className="btn-primary">Yes, finalise</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmFinal(true)} disabled={finalised || !canClock || finalizeMatch.isPending} className="btn-primary w-full">
                  {finalised ? 'Match finalised' : 'Finalise match'}
                </button>
              )}
            </div>
            <OverlayLinks m={m} />
          </>
        )}
      </QueryState>
    </div>
  );
}

/** Custom matches: "+ Add player" to the team being scored, by name (jersey optional). */
function AddPlayer({ matchId, side, teamName, count, onAdded }: {
  matchId: string; side: Side; teamName: string; count: number; onAdded: (playerId: string) => void;
}) {
  const add = useAddCustomPlayer(matchId);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [jersey, setJersey] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setErr(null); }, [side]);
  const full = count >= 12;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setErr(null);
    add.mutate(
      { side, name: name.trim(), jerseyNo: jersey === '' ? null : Number(jersey) },
      {
        onSuccess: (p) => { setName(''); setJersey(''); setOpen(false); onAdded(p.id); },
        onError: (x) => setErr((x as Error).message),
      },
    );
  }

  if (!open) {
    return (
      <div className="mx-4 mt-2">
        <button type="button" onClick={() => setOpen(true)} disabled={full}
          className={clsx('text-sm font-bold', side === 'home' ? 'text-home' : 'text-away', 'disabled:opacity-40')}>
          {full ? `${teamName} has 12 players` : `+ Add player to ${teamName}`}
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="mx-4 mt-2 flex flex-col gap-2 rounded-[14px] border border-line bg-surface p-3">
      <span className="text-xs font-bold text-muted">New player for {teamName}</span>
      <div className="grid grid-cols-[4rem_1fr] gap-2">
        <input className="input num text-center" inputMode="numeric" maxLength={2} placeholder="#" aria-label="Jersey number (optional)"
          value={jersey} onChange={(e) => setJersey(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <input className="input" autoFocus required maxLength={80} placeholder="Player name" aria-label="Player name"
          value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {err && <p role="alert" className="text-xs font-semibold text-live">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => { setOpen(false); setErr(null); }} className="btn-ghost">Cancel</button>
        <button type="submit" disabled={add.isPending || !name.trim()} className="btn-primary">{add.isPending ? 'Adding…' : 'Add'}</button>
      </div>
    </form>
  );
}
