import { useState } from 'react';
import { useEditMatch } from '../api/hooks';
import type { Match } from '../api/types';
import { DateInput } from './DateInput';

/** Local date (YYYY-MM-DD) and time (HH:mm) of a match, in the viewer's time zone. */
function parts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` };
}

/** Admin edits a match that hasn't started: date, time, court and who plays. */
export function MatchEditRow({ tournamentId, m, teams, colSpan, onDone }: {
  tournamentId: string;
  m: Match;
  /** Approved teams of the same competition. */
  teams: { id: string; name: string }[];
  colSpan: number;
  onDone: () => void;
}) {
  const edit = useEditMatch(tournamentId);
  const start = parts(m.scheduledAt);
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [court, setCourt] = useState(m.court);
  const [home, setHome] = useState(m.home.id);
  const [away, setAway] = useState(m.away.id);
  const options = teams.some((x) => x.id === m.home.id) ? teams : [{ id: m.home.id, name: m.home.name }, { id: m.away.id, name: m.away.name }, ...teams];

  return (
    <tr className="bg-raised/60">
      <td colSpan={colSpan} className="px-3 py-3">
        <form
          className="flex flex-wrap items-end gap-3 whitespace-normal"
          onSubmit={(e) => {
            e.preventDefault();
            edit.mutate({ id: m.id, date, time, court: court.trim(), homeTeamId: home, awayTeamId: away }, { onSuccess: onDone });
          }}
        >
          <label className="flex w-40 flex-col gap-1 text-xs font-bold text-muted">
            Date
            <DateInput required value={date} onChange={setDate} aria-label="Match date" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            Time
            <input className="input" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className="flex w-28 flex-col gap-1 text-xs font-bold text-muted">
            Court
            <input className="input" required maxLength={40} value={court} onChange={(e) => setCourt(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            Home
            <select className="input" value={home} onChange={(e) => setHome(e.target.value)}>
              {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            Away
            <select className="input" value={away} onChange={(e) => setAway(e.target.value)}>
              {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <button className="btn-primary" disabled={edit.isPending || home === away}>{edit.isPending ? 'Saving…' : 'Save'}</button>
          {m.stage === 'KNOCKOUT' && (
            <p className="w-full text-xs text-muted">
              Knockout draw: the team you replace swaps into the picked team's place (its game, or its bye), so every team stays in the bracket once.
            </p>
          )}
          <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
          {home === away && <p className="w-full text-sm font-semibold text-live">A team can't play itself.</p>}
          {edit.error && <p role="alert" className="w-full text-sm font-semibold text-live">{(edit.error as Error).message}</p>}
        </form>
      </td>
    </tr>
  );
}
