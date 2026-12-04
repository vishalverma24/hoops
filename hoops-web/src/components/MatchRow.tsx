import clsx from 'clsx';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { isFinal, type Match } from '../api/types';
import { formatClock, useClockMs } from '../lib/gameClock';
import { formatDay, formatTime, periodLabel } from '../lib/scoring';
import { StatusPill } from './ui';

/** The game clock on a list card, ticking while it runs. */
function LiveLabel({ m }: { m: Match }) {
  const receivedAt = useMemo(() => Date.now(), [m]); // a new object arrives with each refetch
  const ms = useClockMs(m, receivedAt);
  const clock = ms != null ? formatClock(ms) : m.clock ?? '';
  return <StatusPill status="LIVE" label={`${periodLabel(m.period)}${clock ? ` · ${clock}` : ''}`} />;
}

/** One match as a tappable card. Home team orange, away blue. The Final gets a star. */
export default function MatchRow({ m, showTournament, action }: { m: Match; showTournament?: boolean; action?: ReactNode }) {
  const played = m.status !== 'SCHEDULED' && !m.walkoverWinner;
  const final = isFinal(m);
  const winner = m.status === 'FINAL' ? (m.walkoverWinner ?? (m.homeScore > m.awayScore ? 'home' : m.awayScore > m.homeScore ? 'away' : null)) : null;
  return (
    <div className={clsx('card flex items-stretch overflow-hidden', final && 'border-gold/70 ring-1 ring-gold/30')}>
      <Link to={`/t/${m.tournamentId}/m/${m.id}`} className="flex min-w-0 flex-1 flex-col gap-2 p-4 hover:bg-raised/50">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
          <span className="truncate">
            {showTournament ? `${m.tournamentName} · ` : ''}{m.ageGroupName ? `${m.ageGroupName} · ` : ''}{m.pool ? `Pool ${m.pool} · ` : ''}
            {final ? <span className="font-extrabold text-gold">★ Final</span> : m.round} · {m.court}
          </span>
          {m.status === 'LIVE' ? (
            <LiveLabel m={m} />
          ) : m.walkoverWinner ? (
            <StatusPill status="FINAL" label="Walkover" />
          ) : m.status === 'FINAL' ? (
            <StatusPill status="FINAL" />
          ) : (
            <span className="whitespace-nowrap font-bold text-ink">{formatDay(m.scheduledAt)} · {formatTime(m.scheduledAt)}</span>
          )}
        </div>
        {(['home', 'away'] as const).map((s) => (
          <div key={s} className="flex items-center justify-between gap-2">
            <span className={clsx('truncate text-[15px]', s === 'home' ? 'text-home' : 'text-away', winner === s ? 'font-black' : winner ? 'font-medium' : 'font-bold')}>
              {final && winner === s && <span aria-label="Champion">🏆 </span>}
              {m[s].name}
            </span>
            {m.walkoverWinner && <span className="text-xs font-bold text-muted">{m.walkoverWinner === s ? 'W/O win' : 'no show'}</span>}
            {played && (
              <span className={clsx('num text-2xl font-extrabold leading-none', s === 'home' ? 'text-home' : 'text-away')}>
                {s === 'home' ? m.homeScore : m.awayScore}
              </span>
            )}
          </div>
        ))}
      </Link>
      {action && <div className="flex items-center border-l border-line px-3">{action}</div>}
    </div>
  );
}
