import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { qk, useFinalizeMatch, useMatch, useMatchEvents, useMatchRosters, useTournament } from '../api/hooks';
import type { EventType, MatchEvent, Player, Side } from '../api/types';
import { BackIcon, UndoIcon } from '../components/Icons';
import { QueryState, sideSoftBg, sideText } from '../components/ui';
import { enqueue, flush, pendingCount } from '../lib/eventQueue';
import { deriveFromEvents, eventLabel, FOUL_OUT_LIMIT, periodLabel, pointsFor } from '../lib/scoring';

/** Baskets are 2 and 3, free throws 1, on both courts. */
const BIG: { type: EventType; label: string }[] = [
  { type: 'FG2', label: '+2' },
  { type: 'FG3', label: '+3' },
  { type: 'FT_MADE', label: 'FT ✓' },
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
  const rosters = useMatchRosters(matchId);
  const finalizeMatch = useFinalizeMatch(matchId);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  // Events recorded in this session, newest last. The base score comes from the server snapshot.
  const [local, setLocal] = useState<MatchEvent[]>([]);
  const [side, setSide] = useState<Side>('home');
  const [playerId, setPlayerId] = useState<string | null>(null);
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

  const m = match.data;
  const roster: Record<Side, Player[]> = useMemo(
    () => ({ home: rosters.data?.home ?? [], away: rosters.data?.away ?? [] }),
    [rosters.data],
  );

  const derived = useMemo(() => deriveFromEvents(local, period, gameType), [local, period, gameType]);
  const homeScore = (m?.homeScore ?? 0) + derived.score.home;
  const awayScore = (m?.awayScore ?? 0) + derived.score.away;
  const fouls: Record<Side, number> = {
    home: (m && period === m.period ? m.homeFouls : 0) + derived.teamFoulsThisPeriod.home,
    away: (m && period === m.period ? m.awayFouls : 0) + derived.teamFoulsThisPeriod.away,
  };
  const playerFouls = (p: Player) => (p.fouls ?? 0) + (derived.playerFouls[p.id] ?? 0);

  const last = local[local.length - 1] ?? serverEvents.data?.[0];
  const selected = roster[side].find((p) => p.id === playerId);
  const needsPlayer = (t: EventType) => t !== 'TIMEOUT';

  function record(type: EventType) {
    if (!m || finalised) return;
    if (needsPlayer(type) && !selected) return;
    const key = uid();
    const e: MatchEvent = {
      id: key,
      idempotencyKey: key,
      matchId: m.id,
      side,
      type,
      period,
      playerId: needsPlayer(type) ? selected?.id : undefined,
      playerName: needsPlayer(type) ? selected?.name : undefined,
      jerseyNo: needsPlayer(type) ? (selected?.jerseyNo ?? undefined) : undefined,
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
    if (!window.confirm(`Finalise ${m.home.shortCode} ${homeScore} – ${awayScore} ${m.away.shortCode}? Only an Admin can change it after this.`)) return;
    setError(null);
    const left = await flush(); // make sure every event reached the server first
    if (left > 0) {
      setError(`${left} event(s) still waiting to sync. Check your connection and try again.`);
      return;
    }
    finalizeMatch.mutate(m.version, {
      onSuccess: () => {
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
                  onClick={() => {
                    setSide(s);
                    setPlayerId(null);
                  }}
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

            {/* Players on court */}
            <p className="section-title px-4 pb-1.5 pt-3.5">On court · pick player</p>
            <div className="grid grid-cols-5 gap-2 px-4">
              {rosters.isLoading && <p className="col-span-5 text-sm text-muted">Loading players…</p>}
              {rosters.data && roster[side].length === 0 && <p className="col-span-5 text-sm text-muted">No approved players on this team.</p>}
              {roster[side].map((p) => {
                const f = playerFouls(p);
                const out = f >= FOUL_OUT_LIMIT;
                const active = p.id === playerId;
                return (
                  <button
                    key={p.id}
                    disabled={out}
                    onClick={() => setPlayerId(p.id)}
                    aria-pressed={active}
                    aria-label={`#${p.jerseyNo} ${p.name}, ${f} fouls${out ? ', fouled out' : ''}`}
                    className={clsx(
                      'flex h-16 flex-col items-center justify-center gap-0.5 rounded-control border-2',
                      active ? (side === 'home' ? 'border-home bg-home text-accent-on' : 'border-away bg-away text-accent-on') : 'border-line bg-surface',
                      f === FOUL_OUT_LIMIT - 1 && !active && 'border-live/60',
                    )}
                  >
                    <span className="num text-xl font-extrabold leading-none">{p.jerseyNo}</span>
                    <span className={clsx('text-[10px] font-semibold', active ? '' : f >= FOUL_OUT_LIMIT - 1 ? 'text-live' : 'text-muted')}>
                      {p.name.split(' ').slice(-1)[0]} · {f}F
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Event buttons */}
            <div className="grid grid-cols-3 gap-2.5 px-4 pt-4">
              {BIG.map((b) => (
                <button
                  key={b.type}
                  onClick={() => record(b.type)}
                  disabled={!selected || finalised}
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
                  disabled={(needsPlayer(b.type) && !selected) || finalised}
                  className={clsx(
                    'h-[60px] rounded-[14px] border text-[15px] font-bold transition active:scale-95 disabled:opacity-40',
                    b.danger ? 'border-live/50 bg-live-soft text-live' : 'border-line bg-surface',
                  )}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {!selected && !finalised && <p className="px-4 pt-2 text-center text-xs text-muted">Pick a player first (Timeout doesn't need one).</p>}

            <div className="flex-1" />

            {/* Last event + undo */}
            <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-[14px] border border-line bg-surface py-2.5 pl-3.5 pr-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[11px] text-muted">
                  Last event · {pending > 0 ? `${pending} waiting to sync` : 'synced'}
                </span>
                <span className="truncate text-sm font-bold">
                  {last ? `${eventLabel(last.type, gameType)}${last.jerseyNo ? ` · #${last.jerseyNo} ${last.playerName ?? ''}` : ''}${pointsFor(last.type, gameType) ? ` (+${pointsFor(last.type, gameType)})` : ''}` : 'No events yet'}
                </span>
              </div>
              <button onClick={undo} disabled={local.length === 0 || finalised} className="btn-ghost gap-1.5">
                <UndoIcon width={18} height={18} /> Undo
              </button>
            </div>
            {error && <p role="alert" className="px-4 pt-3 text-center text-sm font-semibold text-live">{error}</p>}
            <div className="px-4 pt-3">
              <button onClick={finalise} disabled={finalised || finalizeMatch.isPending} className="btn-primary w-full">
                {finalised ? 'Match finalised' : 'Finalise match'}
              </button>
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
