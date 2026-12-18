import { useState, type FormEvent } from 'react';
import { useEditPlayer } from '../api/hooks';
import type { Player } from '../api/types';
import { fromPlayer, PlayerFields, toEditPlayer, type PlayerDraft } from './PlayerFields';

/** Edit a roster entry in place: everything but the email, which is the player's username. */
export function EditPlayerForm({ player, tournamentId, minDob, label = 'Player', onDone }: {
  player: Player;
  tournamentId?: string;
  /** The age group's "born on or after" date, if any. */
  minDob?: string | null;
  label?: string;
  onDone: () => void;
}) {
  const [f, setF] = useState<PlayerDraft>(() => fromPlayer(player));
  const edit = useEditPlayer(tournamentId);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    edit.mutate({ id: player.id, ...toEditPlayer(f) }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={onSubmit} className="card my-2 flex flex-col gap-3 p-4">
      <span className="text-[13px] font-bold text-muted">Edit {player.name}</span>
      <PlayerFields value={f} onChange={setF} minDob={minDob} label={label} emailLocked />
      <span className="-mt-1 text-xs text-muted">The email is the player's username and can't be changed.</span>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary" disabled={edit.isPending}>{edit.isPending ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
      </div>
      {edit.error && <p role="alert" className="text-sm font-semibold text-live">{(edit.error as Error).message}</p>}
    </form>
  );
}
