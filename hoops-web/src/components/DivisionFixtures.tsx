import { useState } from 'react';
import { useGenerateSchedule, useNextRound } from '../api/hooks';
import type { Division } from '../api/types';

/** Draw controls for one competition (an age group, or the whole tournament). */
export function DivisionFixtures({ tournamentId, d, titled }: { tournamentId: string; d: Division; titled: boolean }) {
  const schedule = useGenerateSchedule(tournamentId);
  const next = useNextRound(tournamentId);
  const [confirmDraw, setConfirmDraw] = useState(false);
  const group = d.ageGroupId ?? null;
  const error = (schedule.error ?? next.error) as Error | null;

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          {titled && (
            <span className="text-[15px] font-extrabold">
              {d.name}
              <span className="ml-2 text-xs font-semibold text-muted">{d.maxAge != null ? `${d.maxAge} & under` : 'any age'}</span>
            </span>
          )}
          <span className="text-xs text-muted">{d.plan.teams} approved team{d.plan.teams === 1 ? '' : 's'}</span>
        </div>
        {d.next.action === 'DRAW' && !confirmDraw && (
          <button className="btn-primary" disabled={schedule.isPending || d.plan.teams < 8} onClick={() => setConfirmDraw(true)}>
            {d.next.label}
          </button>
        )}
        {(d.next.action === 'NEXT_ROUND' || d.next.action === 'WAIT') && (
          <button className="btn-primary" disabled={next.isPending || d.next.action === 'WAIT'} onClick={() => next.mutate(group)}>
            {next.isPending ? 'Drawing…' : d.next.label}
          </button>
        )}
      </div>

      {d.next.action === 'DRAW' ? (
        <div className="rounded-[10px] bg-raised px-3.5 py-3 text-sm">
          {d.plan.summary}.
          {d.plan.pools > 1 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {d.plan.poolSizes.map((n, i) => (
                <span key={i} className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold">
                  Pool {String.fromCharCode(65 + i)} · {n} teams
                </span>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">Pools and pairings are a random draw. The plan updates as you approve teams.</p>
        </div>
      ) : (
        d.next.hint && <p className="text-sm text-muted">{d.next.hint}</p>
      )}

      {confirmDraw && (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-accent/40 bg-accent-soft px-3.5 py-3 text-sm">
          <span className="flex-1 font-semibold">
            {d.next.hint} Teams approved later won't be included.
          </span>
          <button className="btn-primary" disabled={schedule.isPending}
            onClick={() => schedule.mutate(group, { onSuccess: () => setConfirmDraw(false) })}>
            {schedule.isPending ? 'Drawing…' : 'Yes, draw'}
          </button>
          <button className="btn-ghost" disabled={schedule.isPending} onClick={() => setConfirmDraw(false)}>Cancel</button>
        </div>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-live">{error.message}</p>}
    </div>
  );
}
