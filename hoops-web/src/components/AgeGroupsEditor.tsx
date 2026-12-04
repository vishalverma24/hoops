import { useState } from 'react';
import { DateInput } from './DateInput';
import { useAddAgeGroup, useRemoveAgeGroup, useUpdateAgeGroup } from '../api/hooks';
import { ageGroupRule, categoryName, GENDER_LABEL, type AgeGroup, type Gender } from '../api/types';

/**
 * Admin: rename age groups and update their "born on or after" dates after the tournament is created.
 * manage: also add new groups and remove groups nobody has registered in.
 */
export function AgeGroupsEditor({ tournamentId, groups, manage }: { tournamentId: string; groups: AgeGroup[]; manage?: boolean }) {
  if (groups.length === 0 && !manage) return null;
  return (
    <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
      <div>
        <h2 className="text-base font-extrabold">Categories</h2>
        <p className="text-sm text-muted">
          Each category is its own competition with its own team limit and draw; boys and girls of the same age are separate
          categories. Players must be born on or after the group's date; leave it empty for any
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
  const [gender, setGender] = useState<Gender>(g.gender ?? 'OPEN');
  const [limit, setLimit] = useState(g.maxTeams == null ? '' : String(g.maxTeams));
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== g.name || (date || null) !== (g.bornOnOrAfter ?? null) || gender !== (g.gender ?? 'OPEN')
    || (limit === '' ? null : Number(limit)) !== (g.maxTeams ?? null);
  const error = (update.error ?? remove.error) as Error | null;

  return (
    <li className="flex flex-col gap-1.5">
      <form
        className="grid grid-cols-2 items-center gap-2 md:grid-cols-[1fr_110px_150px_96px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          update.mutate(
            { id: g.id, name: name.trim(), bornOnOrAfter: date || null, gender, maxTeams: limit === '' ? null : Number(limit) },
            { onSuccess: () => setSaved(true) },
          );
        }}
      >
        <input className="input col-span-2 md:col-span-1" required maxLength={40} aria-label="Category name" value={name}
          onChange={(e) => { setName(e.target.value); setSaved(false); }} />
        <select className="input" aria-label={`${g.name}: boys or girls`} value={gender}
          onChange={(e) => { const v = e.target.value as Gender; setGender(v); setName((n) => categoryName(n, v)); setSaved(false); }}>
          {(Object.keys(GENDER_LABEL) as Gender[]).map((k) => <option key={k} value={k}>{GENDER_LABEL[k]}</option>)}
        </select>
        <DateInput aria-label={`${g.name}: born on or after`} title="Born on or after (empty = any age)"
          value={date} onChange={(v) => { setDate(v); setSaved(false); }} />
        <input className="input" type="number" min={2} max={64} placeholder="Default" title="Max teams in this category (empty = the tournament's default)"
          aria-label={`${g.name}: max teams`} value={limit} onChange={(e) => { setLimit(e.target.value); setSaved(false); }} />
        <button className="btn-primary" disabled={!changed || update.isPending}>{update.isPending ? 'Saving…' : 'Save'}</button>
      </form>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>{saved && !changed ? 'Saved · ' : ''}Now: {ageGroupRule({ bornOnOrAfter: date || null })} · {g.teamCount ?? 0} approved team{g.teamCount === 1 ? '' : 's'}</span>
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
  const [gender, setGender] = useState<Gender>('OPEN');
  const [limit, setLimit] = useState('');
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3">
      <form
        className="grid grid-cols-2 items-center gap-2 md:grid-cols-[1fr_110px_150px_96px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(
            { name: name.trim(), bornOnOrAfter: date || null, gender, maxTeams: limit === '' ? null : Number(limit) },
            { onSuccess: () => { setName(''); setDate(''); setGender('OPEN'); setLimit(''); } },
          );
        }}
      >
        <input className="input col-span-2 md:col-span-1" required maxLength={40} placeholder="New category, e.g. Under 19 Girls" aria-label="New category name"
          value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" aria-label="New category: boys or girls" value={gender}
          onChange={(e) => { const v = e.target.value as Gender; setGender(v); setName((n) => (n ? categoryName(n, v) : n)); }}>
          {(Object.keys(GENDER_LABEL) as Gender[]).map((k) => <option key={k} value={k}>{GENDER_LABEL[k]}</option>)}
        </select>
        <DateInput aria-label="New category: born on or after" title="Born on or after (empty = any age)"
          value={date} onChange={setDate} />
        <input className="input" type="number" min={2} max={64} placeholder="Default" title="Max teams (empty = the tournament's default)"
          aria-label="New category: max teams" value={limit} onChange={(e) => setLimit(e.target.value)} />
        <button className="btn-ghost" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add'}</button>
      </form>
      {add.error && <p role="alert" className="text-sm font-semibold text-live">{(add.error as Error).message}</p>}
    </div>
  );
}
