import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { qk, useFinalizeMatch, useMatch, useMatchEvents, useTournament } from '../api/hooks';
import type { EventType, Match, MatchEvent, Side } from '../api/types';
import { BackIcon, UndoIcon } from '../components/Icons';
import { QueryState, sideSoftBg, sideText } from '../components/ui';
import { enqueue, flush, pendingCount } from '../lib/eventQueue';
import { deriveFromEvents, eventLabel, periodLabel, pointsFor } from '../lib/scoring';

/** Baskets are 2 and 3, free throws 1, on both courts. */
const BIG: { type: EventType; label: string }[] = [
  { type: 'FG2', label: '+2' },
  { type: 'FG3', label: '+3' },
  { type: 'FT_MADE', label: '+1' },
];
const SMALL: { type: EventType; label: string; danger?: boolean }[] = [
  { type: 'MISS', label: 'Miss' },
  { type: 'FT_MISS', label: 'FT miss' },
  { type: 'FOUL', label: 'Foul', danger: true },
  { type: 'REBOUND', label: 'Rebound' },
  { type: 'ASSIST', label: 'Assist' },
  { type: 'TURNOVER', label: 'Turnover' },
  { type: 'STEAL', label: 'Steal' },
  { type: 'BLOCK', label: 'Block' },
  { type: 'TIMEOUT', label: 'Timeout' },
];

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function ScorerConsolePage() {
  const { tournamentId = '', matchId = '' } = useParams();
  const match = useMatch(matchId);
  const tournament = useTournament(tournamentId);
  const gameType = tournament.data?.gameType ?? 'FULL_COURT';
  const periods = tournament.data?.rules.periods ?? 4;
  const bonus = tournament.data?.rules.teamFoulBonus ?? 5;
  const serverEvents = useMatchEvents(matchId);
  const finalizeMatch = useFinalizeMatch(matchId);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  // Events recorded in this session, newest last. The base score comes from the server snapshot.
  const [local, setLocal] = useState<MatchEvent[]>([]);
  const [side, setSide] = useState<Side>('home');
  const [confirmFinal, setConfirmFinal] = useState(false);
  // The server's score when the console opened (or when the match was finalised). Events tapped here are added on top.
  // Not updated by later refetches: those already include this session's events, which would count them twice.
  const [base, setBase] = useState<Match | null>(null);
  useEffect(() => {
    if (match.data && !base) setBase(match.data);
  }, [match.data, base]);
  const [period, setPeriod] = useState<number>(0);
  const [pending, setPending] = useState(pendingCount());
  const [finalised, setFinalised] = useState(false);

  useEffect(() => {
    if (match.data && period === 0) setPeriod(Math.max(1, match.data.period));
  }, [match.data, period]);

  useEffect(() => {
    const id = setInterval(() => setPending(pendingCount()), 2000);
    return () => clearInterval(id);
  }, []);

  const m = base;
  const derived = useMemo(() => deriveFromEvents(local, period, gameType), [local, period, gameType]);
  const homeScore = (m?.homeScore ?? 0) + derived.score.home;
  const awayScore = (m?.awayScore ?? 0) + derived.score.away;
  const fouls: Record<Side, number> = {
    home: (m && period === m.period ? m.homeFouls : 0) + derived.teamFoulsThisPeriod.home,
    away: (m && period === m.period ? m.awayFouls : 0) + derived.teamFoulsThisPeriod.away,
  };

  const last = local[local.length - 1] ?? serverEvents.data?.[0];
  // Scoring is by team only. Events can carry a player (the API keeps playerId/playerName/jerseyNo) for
  // per-player stats later; the console doesn't ask for one.
  function record(type: EventType) {
    if (!m || finalised) return;
    const key = uid();
    const e: MatchEvent = {
      id: key,
      idempotencyKey: key,
      matchId: m.id,
      side,
      type,
      period,
      createdAt: new Date().toISOString(),
    };
    setLocal((xs) => [...xs, e]);
    enqueue({ kind: 'add', event: e });
    if (navigator.vibrate) navigator.vibrate(15);
  }

  function undo() {
    const e = local[local.length - 1];
    if (!e || finalised) return;
    setLocal((xs) => xs.slice(0, -1));
    enqueue({ kind: 'delete', matchId: e.matchId, eventId: e.id, reason: 'Undo by scorer' });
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
      onSuccess: (finalMatch) => {
        // The final score from the server already includes every event: stop adding this session's on top.
        setLocal([]);
        if (finalMatch) setBase(finalMatch);
        setFinalised(true);
        qc.invalidateQueries({ queryKey: qk.events(m.id) });
      },
      onError: (e) => setError((e as Error).message),
    });
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col bg-bg pb-4">
      <QueryState isLoading={match.isLoading} error={match.error}>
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
                </div>
              ))}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button aria-label="Previous period" onClick={() => setPeriod((p) => Math.max(1, p - 1))} className="h-9 w-9 rounded-[10px] border border-line text-lg font-bold">‹</button>
                  <span className="w-11 text-center text-xl font-extrabold">{periodLabel(period, periods)}</span>
                  <button aria-label="Next period" onClick={() => setPeriod((p) => p + 1)} className="h-9 w-9 rounded-[10px] border border-line text-lg font-bold">›</button>
                </div>
                <span className={clsx('text-[11px] font-extrabold', finalised ? 'text-success' : 'text-live')}>{finalised ? 'FINAL' : '● LIVE'}</span>
              </div>
            </div>

            {/* Team toggle */}
            <div className="mx-4 mt-3.5 grid grid-cols-2 gap-2">
              {(['home', 'away'] as Side[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSide(s)}
                  aria-pressed={side === s}
                  className={clsx(
                    'min-h-[48px] rounded-control border-2 text-[15px] font-extrabold',
                    side === s ? clsx(sideSoftBg[s], sideText[s], s === 'home' ? 'border-home' : 'border-away') : 'border-line bg-surface text-muted',
                  )}
                >
                  {m[s].name}
                </button>
              ))}
            </div>

            {/* Event buttons */}
            <div className="grid grid-cols-3 gap-2.5 px-4 pt-4">
              {BIG.map((b) => (
                <button
                  key={b.type}
                  onClick={() => record(b.type)}
                  disabled={finalised}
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
                  disabled={finalised}
                  className={clsx(
                    'h-[60px] rounded-[14px] border text-[15px] font-bold transition active:scale-95 disabled:opacity-40',
                    b.danger ? 'border-live/50 bg-live-soft text-live' : 'border-line bg-surface',
                  )}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {!finalised && <p className="px-4 pt-2 text-center text-xs text-muted">Scoring for {m[side].name}. Tap a team above to switch.</p>}

            <div className="flex-1" />

            {/* Last event + undo */}
            <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-[14px] border border-line bg-surface py-2.5 pl-3.5 pr-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[11px] text-muted">
                  Last event · {pending > 0 ? `${pending} waiting to sync` : 'synced'}
                </span>
                <span className="truncate text-sm font-bold">
                  {last ? `${m[last.side].shortCode} · ${eventLabel(last.type, gameType)}${pointsFor(last.type, gameType) ? ` (+${pointsFor(last.type, gameType)})` : ''}` : 'No events yet'}
                </span>
              </div>
              <button onClick={undo} disabled={local.length === 0 || finalised} className="btn-ghost gap-1.5">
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
                <button onClick={() => setConfirmFinal(true)} disabled={finalised || finalizeMatch.isPending} className="btn-primary w-full">
                  {finalised ? 'Match finalised' : 'Finalise match'}
                </button>
              )}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
