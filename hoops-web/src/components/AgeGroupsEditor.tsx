import { useState } from 'react';
import { useUpdateAgeGroup } from '../api/hooks';
import { ageGroupRule, type AgeGroup } from '../api/types';

/** Admin: rename age groups and update their "born on or after" dates after the tournament is created. */
export function AgeGroupsEditor({ tournamentId, groups }: { tournamentId: string; groups: AgeGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
      <div>
        <h2 className="text-base font-extrabold">Age groups</h2>
        <p className="text-sm text-muted">
          Players must be born on or after the group's date. Leave the date empty for any age. Teams already registered
          aren't re-checked when you change a date.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {groups.map((g) => <Row key={g.id} tournamentId={tournamentId} g={g} />)}
      </ul>
    </section>
  );
}

function Row({ tournamentId, g }: { tournamentId: string; g: AgeGroup }) {
  const update = useUpdateAgeGroup(tournamentId);
  const [name, setName] = useState(g.name);
  const [date, setDate] = useState(g.bornOnOrAfter ?? '');
  const [saved, setSaved] = useState(false);
  const changed = name.trim() !== g.name || (date || null) !== (g.bornOnOrAfter ?? null);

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
      <span className="text-xs text-muted">
        {saved && !changed ? 'Saved · ' : ''}Now: {ageGroupRule({ bornOnOrAfter: date || null })}
      </span>
      {update.error && <p role="alert" className="text-sm font-semibold text-live">{(update.error as Error).message}</p>}
    </li>
  );
}
