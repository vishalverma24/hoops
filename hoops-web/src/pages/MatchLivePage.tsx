import clsx from 'clsx';
import { Link, useParams } from 'react-router-dom';
import { useBoxScore, useMatch, useMatchStream, useTournament } from '../api/hooks';
import { isFinal, type Side } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BackHeader, QueryState, SectionTitle, sideText, StatusPill, TeamAvatar } from '../components/ui';
import { BoxScoreTables } from '../components/StatTables';
import { formatClock, useClockMs } from '../lib/gameClock';
import { periodLabel } from '../lib/scoring';

export default function MatchLivePage() {
  const { tournamentId = '', matchId = '' } = useParams();
  const match = useMatch(matchId);
  const tournament = useTournament(tournamentId);
  const periods = tournament.data?.rules.periods ?? 4;
  const bonus = tournament.data?.rules.teamFoulBonus ?? 5;
  const { role, user } = useAuth();
  // Follow the match from before tip-off too, so the page goes live by itself.
  useMatchStream(matchId, !!match.data && match.data.status !== 'FINAL');

  const m = match.data;
  const box = useBoxScore(matchId, !!match.data?.playerStats);
  const clockMs = useClockMs(m, match.dataUpdatedAt);

  return (
    <QueryState isLoading={match.isLoading} error={match.error}>
      {m && (
        <div>
          <div className="sticky top-16 z-10 border-b border-line bg-surface pb-5">
            <BackHeader
              to={`/t/${tournamentId}/matches`}
              title={`${m.tournamentName}`}
              subtitle={`${isFinal(m) ? '★ Final' : m.round} · ${m.court}`}
              right={
                (role === 'ADMIN' || (!!user && m.scorerId === user.id)) && m.status !== 'FINAL' ? (
                  <Link to={`/t/${tournamentId}/m/${m.id}/score`} className="btn-primary">Score</Link>
                ) : undefined
              }
            />
            <div className="grid grid-cols-3 items-center px-4 pt-2">
              {(['home', 'away'] as Side[]).map((side, i) => {
                const team = m[side];
                const fouls = side === 'home' ? m.homeFouls : m.awayFouls;
                return (
                  <div key={side} className={clsx('flex flex-col items-center gap-1.5', i === 1 && 'order-3')}>
                    <TeamAvatar team={team} side={side} />
                    <span className={clsx('text-center text-[13px] font-bold', sideText[side])}>{team.name}</span>
                    <span className={clsx('text-[11px] font-semibold', fouls >= bonus ? 'text-accent' : 'text-muted')}>
                      Fouls {fouls}{fouls >= bonus ? ' · Bonus' : ''}
                    </span>
                    <span className="text-[11px] font-semibold text-muted">
                      Timeouts {side === 'home' ? m.homeTimeouts ?? 0 : m.awayTimeouts ?? 0}
                    </span>
                  </div>
                );
              })}
              <div className="order-2 flex flex-col items-center gap-1.5">
                <span className="num text-[44px] font-extrabold leading-none tracking-tight" aria-label={`${m.home.name} ${m.homeScore}, ${m.away.name} ${m.awayScore}`}>
                  <span className="text-home">{m.homeScore}</span>
                  <span className="px-1.5 text-muted">–</span>
                  <span className="text-away">{m.awayScore}</span>
                </span>
                <StatusPill status={m.status} label={m.status === 'LIVE' ? `Live · ${periodLabel(m.period, periods)}` : undefined} />
                {clockMs != null && (
                  <span className={clsx('num text-2xl font-extrabold', m.clockRunning ? 'text-ink' : 'text-muted')}>
                    {formatClock(clockMs)}
                    {!m.clockRunning && <span className="ml-1.5 align-middle text-[11px] font-bold">PAUSED</span>}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Period scores */}
          <div className="overflow-x-auto px-5 pt-4">
            <table className="num w-full text-center text-[13px]">
              <thead>
                <tr className="text-[11px] font-bold text-muted">
                  <th className="py-1 text-left">TEAM</th>
                  {Array.from({ length: Math.max(periods, m.periodScores.home.length) }, (_, i) => i + 1).map((p) => <th key={p}>{periodLabel(p, periods)}</th>)}
                  <th>T</th>
                </tr>
              </thead>
              <tbody>
                {(['home', 'away'] as Side[]).map((side) => (
                  <tr key={side}>
                    <td className={clsx('py-1.5 text-left font-extrabold', sideText[side])}>{m[side].shortCode}</td>
                    {Array.from({ length: Math.max(periods, m.periodScores.home.length) }, (_, i) => i).map((i) => (
                      <td key={i} className={m.periodScores[side][i] === undefined ? 'text-muted' : ''}>{m.periodScores[side][i] ?? '–'}</td>
                    ))}
                    <td className="font-extrabold">{side === 'home' ? m.homeScore : m.awayScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {m.playerStats && box.data && m.status !== 'SCHEDULED' && (
            <>
              <SectionTitle>Box score</SectionTitle>
              <BoxScoreTables box={box.data} fouls={tournament.data?.gameType !== 'HALF_COURT'} />
            </>
          )}

          {m.status === 'LIVE' && (
            <p className="flex items-center justify-center gap-2 py-4 text-xs text-muted">
              <span className="h-2 w-2 rounded-full bg-success" />Updating live
            </p>
          )}
        </div>
      )}
    </QueryState>
  );
}
