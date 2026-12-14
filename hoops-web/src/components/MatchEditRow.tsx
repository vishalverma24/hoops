import { useState } from 'react';
import { useEditMatch, useQualifiers } from '../api/hooks';
import type { Match } from '../api/types';

/** Admin edits a match that hasn't started: court and who plays. */
export function MatchEditRow({ tournamentId, m, teams, colSpan, onDone }: {
  tournamentId: string;
  m: Match;
  /** Approved teams of the same competition. */
  teams: { id: string; name: string }[];
  colSpan: number;
  onDone: () => void;
}) {
  const edit = useEditMatch(tournamentId);
  // Knockout games: only teams that qualified from the pools (they have a seed). A straight knockout has no
  // qualifying table: every approved team is in it.
  const knockout = m.stage === 'KNOCKOUT';
  const qualifiers = useQualifiers(tournamentId, m.ageGroupId ?? null, knockout);
  const qualified = new Set((qualifiers.data?.rows ?? []).filter((r) => r.seed != null).map((r) => r.teamId));
  const choices = knockout && qualified.size > 0 ? teams.filter((x) => qualified.has(x.id)) : teams;
  const [court, setCourt] = useState(m.court);
  const [home, setHome] = useState(m.home.id);
  const [away, setAway] = useState(m.away.id);
  const options = choices.some((x) => x.id === m.home.id) ? choices : [{ id: m.home.id, name: m.home.name }, { id: m.away.id, name: m.away.name }, ...choices];

  return (
    <tr className="bg-raised/60">
      <td colSpan={colSpan} className="px-3 py-3">
        <form
          className="flex flex-wrap items-end gap-3 whitespace-normal"
          onSubmit={(e) => {
            e.preventDefault();
            edit.mutate({ id: m.id, court: court.trim(), homeTeamId: home, awayTeamId: away }, { onSuccess: onDone });
          }}
        >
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
              Knockout draw: only qualified teams are listed. The team you replace swaps into the picked team's place (its game, or its bye), so every team stays in the bracket once.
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
