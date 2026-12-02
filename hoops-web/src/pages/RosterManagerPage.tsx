import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAddPlayer, useMyTeam, useRemovePlayer } from '../api/hooks';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';
import { PHONE_PATTERN, POSITIONS } from './RegisterPage';
import { ageGroupLabel, ageGroupRule, fitsAgeGroup } from '../api/types';

const EMPTY = { name: '', phone: '', dob: '', jerseyNo: '', position: '' };

/** Captain's roster: add players by name and phone (no account needed), remove before the tournament starts. */
export default function RosterManagerPage() {
  const { tournament } = useTournamentContext();
  const { data, isLoading, error } = useMyTeam(tournament.id);
  const add = useAddPlayer(tournament.id);
  const remove = useRemovePlayer(tournament.id);
  const [f, setF] = useState(EMPTY);
  const [confirming, setConfirming] = useState<string | null>(null);

  const full = !!data && data.players.length >= data.maxPlayers;
  const min = tournament.rules.minPlayers;
  const today = new Date().toISOString().slice(0, 10);
  const dobError = f.dob && data?.ageGroup && !fitsAgeGroup(data.ageGroup, f.dob)
    ? `${data.ageGroup.name} is for players ${ageGroupRule(data.ageGroup)}.` : null;

  function onAdd(e: FormEvent) {
    e.preventDefault();
    add.mutate(
      { name: f.name.trim(), phone: f.phone.trim(), dob: f.dob, jerseyNo: f.jerseyNo ? Number(f.jerseyNo) : undefined, position: f.position || undefined },
      { onSuccess: () => setF(EMPTY) },
    );
  }

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && !data.youAreCaptain && <Navigate to=".." relative="path" replace />}
      {data?.youAreCaptain && (
        <div className="pb-8">
          <h2 className="px-5 pt-5 text-lg font-extrabold">Manage roster · {data.team.name}</h2>
          <p className="px-5 text-sm text-muted">
            {data.ageGroup ? `${ageGroupLabel(data.ageGroup)} · ` : ''}
            {tournament.gameType === 'HALF_COURT' ? '3x3' : 'Full court'}: {min}–{data.maxPlayers} players including you.
            {data.players.length < min && ` Add ${min - data.players.length} more to play.`}
          </p>

          {data.rosterLocked ? (
            <div className="mx-5 mt-3 rounded-[10px] bg-accent-soft px-3.5 py-2.5 text-xs font-semibold text-accent">
              The tournament has started, so the roster is locked. Ask the Admin for changes.
            </div>
          ) : (
            <form onSubmit={onAdd} className="card mx-5 mt-4 flex flex-col gap-3 p-4">
              <span className="text-[13px] font-bold text-muted">Add a player</span>
              <input className="input" required maxLength={80} placeholder="Full name" aria-label="Player name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="input" required type="tel" inputMode="tel" pattern={PHONE_PATTERN} placeholder="Phone number" aria-label="Player phone number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                <label className="flex items-center gap-2 text-[13px] font-bold text-muted">
                  <span className="shrink-0">Born</span>
                  <input className="input" required type="date" min={data.ageGroup?.bornOnOrAfter ?? undefined} max={today}
                    aria-label="Player date of birth" value={f.dob} onChange={(e) => setF({ ...f, dob: e.target.value })} />
                </label>
              </div>
              <div className="grid grid-cols-[1fr_1fr_auto] gap-3">
                <input className="input" type="number" min={0} max={99} placeholder="Jersey #" aria-label="Jersey number (optional)" value={f.jerseyNo} onChange={(e) => setF({ ...f, jerseyNo: e.target.value })} />
                <select className="input" aria-label="Position (optional)" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>
                  <option value="">Position —</option>
                  {POSITIONS.map((p) => <option key={p}>{p}</option>)}
                </select>
                <button type="submit" className="btn-primary" disabled={add.isPending || full || !!dobError}>{add.isPending ? 'Adding…' : 'Add'}</button>
              </div>
              {full && <p className="text-xs font-semibold text-muted">Roster is full.</p>}
              {dobError && <p role="alert" className="text-sm font-semibold text-live">{dobError}</p>}
              {(add.error || remove.error) && (
                <p role="alert" className="text-sm font-semibold text-live">{((add.error ?? remove.error) as Error).message}</p>
              )}
            </form>
          )}

          <SectionTitle>Players · {data.players.length} of {data.maxPlayers}</SectionTitle>
          <ul className="px-5">
            {data.players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-line py-1.5">
                <span className="num w-8 text-lg font-extrabold text-home">{p.jerseyNo ?? '–'}</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold">
                    {p.name}
                    {p.isCaptain && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-accent-on">C</span>}
                  </span>
                  <span className="text-xs text-muted">{[p.age != null ? `${p.age} yrs` : null, p.position, p.phone].filter(Boolean).join(' · ') || ' '}</span>
                </div>
                {p.isCaptain ? (
                  <span className="py-3 text-xs text-muted">You</span>
                ) : data.rosterLocked ? null : confirming === p.id ? (
                  <span className="flex items-center gap-3 text-[13px] font-bold">
                    <button type="button" className="min-h-tap text-live" disabled={remove.isPending}
                      onClick={() => remove.mutate(p.id, { onSuccess: () => setConfirming(null) })}>
                      {remove.isPending ? 'Removing…' : 'Yes, remove'}
                    </button>
                    <button type="button" className="min-h-tap text-muted" onClick={() => setConfirming(null)}>Cancel</button>
                  </span>
                ) : (
                  <button type="button" className="min-h-tap px-2 text-[13px] font-semibold text-live" onClick={() => setConfirming(p.id)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </QueryState>
  );
}
