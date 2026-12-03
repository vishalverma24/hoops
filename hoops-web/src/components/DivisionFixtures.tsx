import { useState } from 'react';
import { useNextRound } from '../api/hooks';
import { DrawSetupPanel } from './DrawSetupPanel';
import { ageGroupRule, type Division, type Tournament } from '../api/types';

/** Draw controls for one competition (an age group, or the whole tournament). */
export function DivisionFixtures({ tournament, d, titled }: { tournament: Tournament; d: Division; titled: boolean }) {
  const next = useNextRound(tournament.id);
  const [setup, setSetup] = useState(false);
  const group = d.ageGroupId ?? null;
  const error = next.error as Error | null;

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          {titled && (
            <span className="text-[15px] font-extrabold">
              {d.name}
              <span className="ml-2 text-xs font-semibold text-muted">{ageGroupRule(d)}</span>
            </span>
          )}
          <span className="text-xs text-muted">{d.plan.teams} approved team{d.plan.teams === 1 ? '' : 's'}</span>
        </div>
        {d.next.action === 'DRAW' && !setup && (
          <button className="btn-primary" disabled={d.plan.teams < 4} onClick={() => setSetup(true)}>Set up draw</button>
        )}
        {(d.next.action === 'NEXT_ROUND' || d.next.action === 'WAIT') && (
          <button className="btn-primary" disabled={next.isPending || d.next.action === 'WAIT'} onClick={() => next.mutate(group)}>
            {next.isPending ? 'Drawing…' : d.next.label}
          </button>
        )}
      </div>

      {d.next.action === 'DRAW' && setup ? (
        <DrawSetupPanel tournament={tournament} d={d} onClose={() => setSetup(false)} />
      ) : d.next.action === 'DRAW' ? (
        <div className="rounded-[10px] bg-raised px-3.5 py-3 text-sm">
          Suggested: {d.plan.summary}.
          <p className="mt-1 text-xs text-muted">Set up the draw to choose pools, who qualifies, the knockout size and the schedule.</p>
        </div>
      ) : (
        d.next.hint && <p className="text-sm text-muted">{d.next.hint}</p>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-live">{error.message}</p>}
    </div>
  );
}
