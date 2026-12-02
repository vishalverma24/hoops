import { useState } from 'react';
import { useAddAgeGroup, useRemoveAgeGroup, useUpdateAgeGroup } from '../api/hooks';
import { ageGroupRule, type AgeGroup } from '../api/types';

/**
 * Admin: rename age groups and update their "born on or after" dates after the tournament is created.
 * manage: also add new groups and remove groups nobody has registered in.
 */
export function AgeGroupsEditor({ tournamentId, groups, manage }: { tournamentId: string; groups: AgeGroup[]; manage?: boolean }) {
  if (groups.length === 0 && !manage) return null;
  return (
    <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
      <div>
        <h2 className="text-base font-extrabold">Age groups</h2>
        <p className="text-sm text-muted">
          Each group is its own competition. Players must be born on or after the group's date; leave it empty for any
          age. Teams already registered aren't re-checked when you change a date.
        </p>
      </div>
      {groups.length === 0 && <p className="text-sm text-muted">No age groups: one open competition.</p>}
      <ul className="flex flex-col gap-3">
        {groups.map((g) => <Row key={g.id} tournamentId={tournamentId} g={g} manage={!!manage} />)}
      </ul>
      {manage && <AddRow tournamentId={tournamentId} />}
    </section>
  );
}

function Row({ tournamentId, g, manage }: { tournamentId: string; g: AgeGroup; manage: boolean }) {
  const update = useUpdateAgeGroup(tournamentId);
  const remove = useRemoveAgeGroup(tournamentId);
  const [name, setName] = useState(g.name);
  const [date, setDate] = useState(g.bornOnOrAfter ?? '');
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== g.name || (date || null) !== (g.bornOnOrAfter ?? null);
  const error = (update.error ?? remove.error) as Error | null;

  return (
    <li className="flex flex-col gap-1.5">
      <form
        className="grid grid-cols-[1fr_160px_auto] items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          update.mutate({ id: g.id, name: name.trim(), bornOnOrAfter: date || null }, { onSuccess: () => setSaved(true) });
        }}
      >
        <input className="input" required maxLength={40} aria-label="Age group name" value={name}
          onChange={(e) => { setName(e.target.value); setSaved(false); }} />
        <input className="input" type="date" aria-label={`${g.name}: born on or after`} title="Born on or after (empty = any age)"
          value={date} onChange={(e) => { setDate(e.target.value); setSaved(false); }} />
        <button className="btn-primary" disabled={!changed || update.isPending}>{update.isPending ? 'Saving…' : 'Save'}</button>
      </form>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>{saved && !changed ? 'Saved · ' : ''}Now: {ageGroupRule({ bornOnOrAfter: date || null })}</span>
        {manage && !confirming && (
          <button type="button" className="font-bold text-live" onClick={() => setConfirming(true)}>Remove group</button>
        )}
        {manage && confirming && (
          <span className="flex items-center gap-3 font-bold">
            <span>Remove {g.name}?</span>
            <button type="button" className="text-live" disabled={remove.isPending} onClick={() => remove.mutate(g.id)}>
              {remove.isPending ? 'Removing…' : 'Yes, remove'}
            </button>
            <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
          </span>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-live">{error.message}</p>}
    </li>
  );
}

function AddRow({ tournamentId }: { tournamentId: string }) {
  const add = useAddAgeGroup(tournamentId);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3">
      <form
        className="grid grid-cols-[1fr_160px_auto] items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate({ name: name.trim(), bornOnOrAfter: date || null }, { onSuccess: () => { setName(''); setDate(''); } });
        }}
      >
        <input className="input" required maxLength={40} placeholder="New group, e.g. Under 12" aria-label="New age group name"
          value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" type="date" aria-label="New age group: born on or after" title="Born on or after (empty = any age)"
          value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn-ghost" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add'}</button>
      </form>
      {add.error && <p role="alert" className="text-sm font-semibold text-live">{(add.error as Error).message}</p>}
    </div>
  );
}
