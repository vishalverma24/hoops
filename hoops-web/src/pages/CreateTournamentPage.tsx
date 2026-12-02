import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateTournament } from '../api/hooks';
import { FORMAT_LABEL, type NewTournament, type TournamentFormat } from '../api/types';
import { BackHeader } from '../components/ui';

const addDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

const initial: NewTournament = {
  name: '',
  format: 'LEAGUE',
  startDate: addDays(21),
  endDate: addDays(35),
  venue: '',
  maxTeams: 8,
  registrationDeadline: addDays(14),
  rules: { periods: 4, periodMinutes: 10, pointsWin: 2, pointsLoss: 1, teamFoulBonus: 5, minPlayers: 5, maxPlayers: 12 },
};

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
      {label}
      {children}
      {hint && <span className="text-xs font-medium">{hint}</span>}
    </label>
  );
}

export default function CreateTournamentPage() {
  const [f, setF] = useState<NewTournament>(initial);
  const create = useCreateTournament();
  const navigate = useNavigate();

  const set = <K extends keyof NewTournament>(k: K, v: NewTournament[K]) => setF((x) => ({ ...x, [k]: v }));
  const setRule = (k: keyof NewTournament['rules'], v: number) => setF((x) => ({ ...x, rules: { ...x.rules, [k]: v } }));

  const dateError =
    f.endDate < f.startDate ? 'End date is before the start date.' : f.registrationDeadline > f.startDate ? 'Registration must close before the tournament starts.' : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (dateError) return;
    create.mutate({ ...f, name: f.name.trim(), venue: f.venue.trim() }, { onSuccess: (t) => navigate(`/admin/t/${t.id}`) });
  }

  const num = (v: string) => Math.max(0, Number(v) || 0);

  return (
    <div className="mx-auto max-w-2xl">
      <BackHeader to="/admin" title="New tournament" subtitle="Players can register as soon as it's created." />
      <form onSubmit={onSubmit} className="flex flex-col gap-6 p-5">
        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-base font-extrabold">Details</h2>
          <Field label="Name">
            <input className="input" required minLength={3} maxLength={60} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Winter League 2027" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Format">
              <select className="input" value={f.format} onChange={(e) => set('format', e.target.value as TournamentFormat)}>
                {(Object.keys(FORMAT_LABEL) as TournamentFormat[]).map((k) => <option key={k} value={k}>{FORMAT_LABEL[k]}</option>)}
              </select>
            </Field>
            <Field label="Venue">
              <input className="input" required value={f.venue} onChange={(e) => set('venue', e.target.value)} placeholder="Andheri Sports Complex" />
            </Field>
            <Field label="Start date"><input className="input" type="date" required value={f.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
            <Field label="End date"><input className="input" type="date" required value={f.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>
            <Field label="Max teams"><input className="input" type="number" min={2} max={64} required value={f.maxTeams} onChange={(e) => set('maxTeams', num(e.target.value))} /></Field>
            <Field label="Registration closes"><input className="input" type="date" required value={f.registrationDeadline} onChange={(e) => set('registrationDeadline', e.target.value)} /></Field>
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-base font-extrabold">Rules</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Periods"><input className="input" type="number" min={1} max={4} value={f.rules.periods} onChange={(e) => setRule('periods', num(e.target.value))} /></Field>
            <Field label="Minutes each"><input className="input" type="number" min={1} max={20} value={f.rules.periodMinutes} onChange={(e) => setRule('periodMinutes', num(e.target.value))} /></Field>
            <Field label="Points for win"><input className="input" type="number" min={0} value={f.rules.pointsWin} onChange={(e) => setRule('pointsWin', num(e.target.value))} /></Field>
            <Field label="Points for loss"><input className="input" type="number" min={0} value={f.rules.pointsLoss} onChange={(e) => setRule('pointsLoss', num(e.target.value))} /></Field>
            <Field label="Team foul bonus"><input className="input" type="number" min={1} value={f.rules.teamFoulBonus} onChange={(e) => setRule('teamFoulBonus', num(e.target.value))} /></Field>
            <Field label="Min players"><input className="input" type="number" min={3} value={f.rules.minPlayers} onChange={(e) => setRule('minPlayers', num(e.target.value))} /></Field>
            <Field label="Max players"><input className="input" type="number" min={f.rules.minPlayers} value={f.rules.maxPlayers} onChange={(e) => setRule('maxPlayers', num(e.target.value))} /></Field>
          </div>
        </section>

        {(dateError || create.error) && (
          <p role="alert" className="text-sm font-semibold text-live">{dateError ?? `Couldn't create it. ${(create.error as Error).message}`}</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => navigate('/admin')}>Cancel</button>
          <button className="btn-primary" disabled={create.isPending || !!dateError}>{create.isPending ? 'Creating…' : 'Create and open registration'}</button>
        </div>
      </form>
    </div>
  );
}
