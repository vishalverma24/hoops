import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDeleteTournament } from '../api/hooks';

/** Admin only. Asks again on the page (no browser pop-up) before permanently deleting the tournament. */
export function DeleteTournament({ id, name, teams, matches }: { id: string; name: string; teams: number; matches: number }) {
  const del = useDeleteTournament();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);

  return (
    <section className="card mx-5 flex flex-col gap-3 border-live/40 p-5 md:mx-8">
      <div>
        <h2 className="text-base font-extrabold">Delete tournament</h2>
        <p className="text-sm text-muted">Removes the tournament for everyone. Player and scorer accounts are kept.</p>
      </div>

      {!asking ? (
        <div>
          <button type="button" className="min-h-tap rounded-control border border-live px-4 text-sm font-bold text-live" onClick={() => setAsking(true)}>
            Delete tournament…
          </button>
        </div>
      ) : (
        <div role="alertdialog" aria-labelledby="del-title" className="flex flex-col gap-3 rounded-[10px] bg-live/10 p-4">
          <p id="del-title" className="text-sm font-bold">
            Delete “{name}” permanently? This also deletes {teams} team{teams === 1 ? '' : 's'}, their rosters,
            {' '}{matches} match{matches === 1 ? '' : 'es'} and all scores. It can't be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-tap rounded-control bg-live px-4 text-sm font-bold text-bg"
              disabled={del.isPending}
              onClick={() => del.mutate(id, { onSuccess: () => navigate('/admin', { replace: true }) })}
            >
              {del.isPending ? 'Deleting…' : 'Yes, delete permanently'}
            </button>
            <button type="button" className="btn-ghost" disabled={del.isPending} onClick={() => setAsking(false)}>Cancel</button>
          </div>
          {del.error && <p role="alert" className="text-sm font-semibold text-live">{(del.error as Error).message}</p>}
        </div>
      )}
    </section>
  );
}
