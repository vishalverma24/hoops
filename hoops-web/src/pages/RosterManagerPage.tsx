import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAddPlayer, useMyTeam, useRemovePlayer } from '../api/hooks';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';
import { EditPlayerForm } from '../components/EditPlayerForm';
import { EMPTY_PLAYER, PlayerFields, toNewPlayer, type PlayerDraft } from '../components/PlayerFields';
import { ageGroupLabel, ageGroupRule, fitsAgeGroup } from '../api/types';


/** Captain's roster: add players by name and phone (no account needed), edit anyone's details (not the email), remove before the tournament starts. */
export default function RosterManagerPage() {
  const { tournament } = useTournamentContext();
  const [params] = useSearchParams();
  const teamId = params.get('team');
  const { data, isLoading, error } = useMyTeam(tournament.id, teamId);
  const add = useAddPlayer(tournament.id, data?.team.id ?? teamId);
  const remove = useRemovePlayer(tournament.id);
  const [f, setF] = useState<PlayerDraft>({ ...EMPTY_PLAYER });
  const [confirming, setConfirming] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const full = !!data && data.players.length >= data.maxPlayers;
  const dobError = f.dob && data?.ageGroup && !fitsAgeGroup(data.ageGroup, f.dob)
    ? `${data.ageGroup.name} is for players ${ageGroupRule(data.ageGroup)}.` : null;

  function onAdd(e: FormEvent) {
    e.preventDefault();
    add.mutate(
      toNewPlayer(f),
      { onSuccess: () => setF({ ...EMPTY_PLAYER }) },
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
            {tournament.gameType === 'HALF_COURT' ? '3x3' : 'Full court'}: up to {data.maxPlayers} players including you. Add players any time before the tournament starts; edit details (not emails) any time.
          </p>

          {data.rosterLocked ? (
            <div className="mx-5 mt-3 rounded-[10px] bg-accent-soft px-3.5 py-2.5 text-xs font-semibold text-accent">
              The tournament has started, so players can't be added or removed (ask the Admin). You can still edit details like jersey numbers.
            </div>
          ) : (
            <form onSubmit={onAdd} className="card mx-5 mt-4 flex flex-col gap-3 p-4">
              <span className="text-[13px] font-bold text-muted">Add a player</span>
              <PlayerFields value={f} onChange={setF} minDob={data.ageGroup?.bornOnOrAfter} emailRequired={!!data.ageGroup?.playerStats} />
              <button type="submit" className="btn-primary self-start" disabled={add.isPending || full || !!dobError}>
                {add.isPending ? 'Adding…' : 'Add player'}
              </button>
              {full && <p className="text-xs font-semibold text-muted">Roster is full.</p>}
              {dobError && <p role="alert" className="text-sm font-semibold text-live">{dobError}</p>}
              {(add.error || remove.error) && (
                <p role="alert" className="text-sm font-semibold text-live">{((add.error ?? remove.error) as Error).message}</p>
              )}
            </form>
          )}

          <SectionTitle>Players · {data.players.length} of {data.maxPlayers}</SectionTitle>
          <ul className="px-5">
            {data.players.map((p) => editing === p.id ? (
              <li key={p.id}>
                <EditPlayerForm player={p} tournamentId={tournament.id} minDob={data.ageGroup?.bornOnOrAfter} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={p.id} className="flex items-center gap-3 border-b border-line py-1.5">
                <span className="num w-8 text-lg font-extrabold text-home">{p.jerseyNo ?? '–'}</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold">
                    {p.name}
                    {p.isCaptain && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-accent-on">C</span>}
                  </span>
                  <span className="text-xs text-muted">{[p.age != null ? `${p.age} yrs` : null, p.position, p.phone, p.email].filter(Boolean).join(' · ') || ' '}</span>
                </div>
                <button type="button" className="min-h-tap px-2 text-[13px] font-semibold text-accent" onClick={() => { setEditing(p.id); setConfirming(null); }}>Edit</button>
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
