import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Match } from '../api/types';
import { formatDay, formatTime, periodLabel } from '../lib/scoring';
import { StatusPill } from './ui';

/** One match as a tappable card. Home score orange, away blue. */
export default function MatchRow({ m, showTournament, action }: { m: Match; showTournament?: boolean; action?: ReactNode }) {
  const played = m.status !== 'SCHEDULED';
  return (
    <div className="card flex items-stretch overflow-hidden">
      <Link to={`/t/${m.tournamentId}/m/${m.id}`} className="flex min-w-0 flex-1 flex-col gap-2 p-4 hover:bg-raised/50">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
          <span className="truncate">
            {showTournament ? `${m.tournamentName} · ` : ''}{m.round} · {m.court}
          </span>
          {m.status === 'LIVE' ? (
            <StatusPill status="LIVE" label={`${periodLabel(m.period)} · ${m.clock ?? ''}`} />
          ) : m.status === 'FINAL' ? (
            <StatusPill status="FINAL" />
          ) : (
            <span className="whitespace-nowrap font-bold text-ink">{formatDay(m.scheduledAt)} · {formatTime(m.scheduledAt)}</span>
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="truncate text-[15px] font-bold">{m.home.name}</span>
          {played && <span className="num text-2xl font-extrabold leading-none text-home">{m.homeScore}</span>}
        </div>
        <div className="flex items-center justify-between">
          <span className="truncate text-[15px] font-bold">{m.away.name}</span>
          {played && <span className="num text-2xl font-extrabold leading-none text-away">{m.awayScore}</span>}
        </div>
      </Link>
      {action && <div className="flex items-center border-l border-line px-3">{action}</div>}
    </div>
  );
}
