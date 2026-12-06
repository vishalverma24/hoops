import { useState } from 'react';
import { useDiscardDraft, useNextRound, usePublishSchedule } from '../api/hooks';
import { DrawSetupPanel } from './DrawSetupPanel';
import { ageGroupRule, type Division, type Tournament } from '../api/types';

/** Draw controls for one competition (an age group, or the whole tournament). */
export function DivisionFixtures({ tournament, d, titled }: { tournament: Tournament; d: Division; titled: boolean }) {
  const next = useNextRound(tournament.id);
  const [setup, setSetup] = useState(false);
  const publish = usePublishSchedule(tournament.id);
  const discard = useDiscardDraft(tournament.id);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const group = d.ageGroupId ?? null;
  const error = (next.error ?? publish.error ?? discard.error) as Error | null;
  // "Publish Quarter-final": a drafted knockout round, after the pools are published.
  const knockoutDraft = d.next.action === 'PUBLISH' && d.next.label.startsWith('Publish ') && d.next.label !== 'Publish fixtures';
  const round = knockoutDraft ? d.next.label.slice('Publish '.length) : '';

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
        {d.next.action === 'PUBLISH' && (
          <div className="flex gap-2">
            {!confirmDiscard && (
              <button className="btn-ghost" disabled={discard.isPending} onClick={() => setConfirmDiscard(true)}>Discard draft</button>
            )}
            <button className="btn-primary" disabled={publish.isPending} onClick={() => publish.mutate(group)}>
              {publish.isPending ? 'Publishing…' : d.next.label || 'Publish fixtures'}
            </button>
          </div>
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
      ) : d.next.action === 'PUBLISH' ? (
        <div className="flex flex-col gap-2 rounded-[10px] border border-accent/40 bg-accent-soft px-3.5 py-3 text-sm">
          <span className="font-semibold">{d.next.hint}</span>
          {confirmDiscard && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold">{knockoutDraft ? `Discard the draft ${round} and draw it again later?` : 'Discard these draft fixtures and set up the draw again?'}</span>
              <button className="btn-primary" disabled={discard.isPending}
                onClick={() => discard.mutate(group, { onSuccess: () => { setConfirmDiscard(false); if (!knockoutDraft) setSetup(true); } })}>
                {discard.isPending ? 'Discarding…' : 'Yes, discard'}
              </button>
              <button className="btn-ghost" onClick={() => setConfirmDiscard(false)}>Cancel</button>
            </div>
          )}
        </div>
      ) : (
        d.next.hint && <p className="text-sm text-muted">{d.next.hint}</p>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-live">{error.message}</p>}
    </div>
  );
}
