import clsx from 'clsx';
import { Link } from 'react-router-dom';
import type { TournamentResult } from '../api/types';

export type Place = 'champion' | 'runnerUp' | 'third';

/** Champion or runner-up of any competition in the tournament. */
export function placeOf(results: TournamentResult[] | undefined, teamId: string): Place | undefined {
  for (const r of results ?? []) {
    if (r.champion?.id === teamId) return 'champion';
    if (r.runnerUp?.id === teamId) return 'runnerUp';
    if (r.third?.id === teamId) return 'third';
  }
  return undefined;
}

export const PLACE_LABEL: Record<Place, string> = { champion: '🏆 Champion', runnerUp: '🥈 Runner-up', third: '🥉 3rd place' };

/** Card styles for a team that finished first or second. */
export const placeCard: Record<Place, string> = {
  champion: 'border-gold/70 bg-gold-soft',
  runnerUp: 'border-silver/50 bg-silver-soft',
  third: 'border-bronze/50 bg-bronze-soft',
};

export function PlaceBadge({ place }: { place: Place }) {
  return (
    <span className={clsx('whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold', place === 'champion' ? 'bg-gold text-accent-on' : place === 'runnerUp' ? 'bg-silver text-accent-on' : 'bg-bronze text-accent-on')}>
      {PLACE_LABEL[place]}
    </span>
  );
}

/** Champion, runner-up and 3rd place of each competition. Undecided ones say so. */
export function Podium({ results, tournamentId }: { results: TournamentResult[]; tournamentId: string }) {
  return (
    <div className="grid gap-3 px-5 md:grid-cols-2">
      {results.map((r) => (
        <div key={r.ageGroupId ?? 'all'} className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold">{r.ageGroupName ?? 'Tournament'}</span>
            {r.finalMatchId && (
              <Link to={`/t/${tournamentId}/m/${r.finalMatchId}`} className="text-[13px] font-bold text-accent">
                ★ The Final
              </Link>
            )}
          </div>
          {r.champion ? (
            <>
              <div className={clsx('flex items-center gap-3 rounded-control border px-3 py-2.5', placeCard.champion)}>
                <span className="text-2xl" aria-hidden="true">🏆</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gold">Champion</span>
                  <span className="truncate text-base font-extrabold">{r.champion.name}</span>
                </div>
                {r.winnerScore != null && <span className="num text-xl font-extrabold text-gold">{r.winnerScore}</span>}
              </div>
              {r.runnerUp && (
                <div className={clsx('flex items-center gap-3 rounded-control border px-3 py-2.5', placeCard.runnerUp)}>
                  <span className="text-2xl" aria-hidden="true">🥈</span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-silver">Runner-up</span>
                    <span className="truncate text-base font-bold">{r.runnerUp.name}</span>
                  </div>
                  {r.runnerUpScore != null && <span className="num text-xl font-extrabold text-silver">{r.runnerUpScore}</span>}
                </div>
              )}
              {r.third && (
                <div className={clsx('flex items-center gap-3 rounded-control border px-3 py-2.5', placeCard.third)}>
                  <span className="text-2xl" aria-hidden="true">🥉</span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-bronze">3rd place</span>
                    <span className="truncate text-base font-bold">{r.third.name}</span>
                  </div>
                </div>
              )}
              {r.walkover && <span className="text-xs text-muted">Final won by walkover.</span>}
            </>
          ) : (
            <p className="text-sm text-muted">{r.finalMatchId ? 'Decided in the Final.' : 'Not decided yet.'}</p>
          )}
        </div>
      ))}
    </div>
  );
}
