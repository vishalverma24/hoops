import { useState, type FormEvent } from 'react';
import { useAddScorer, useRemoveScorer } from '../api/hooks';
import type { Scorer } from '../api/types';

/**
 * Scorers belong to a tournament. Adding an email that already has a scorer account reuses it
 * (one login across tournaments); a new email needs a temporary password the Admin shares.
 */
export function TournamentScorers({ tournamentId, scorers }: { tournamentId: string; scorers: Scorer[] }) {
  const add = useAddScorer(tournamentId);
  const remove = useRemoveScorer(tournamentId);
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [done, setDone] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setDone(null);
    add.mutate(
      { name: f.name.trim(), email: f.email.trim(), password: f.password || undefined },
      {
        onSuccess: (s) => {
          setDone(`${s.name} can now score this tournament's matches you assign.`);
          setF({ name: '', email: '', password: '' });
        },
      },
    );
  }

  function onRemove(s: Scorer) {
    if (window.confirm(`Remove ${s.name} from this tournament? Their unfinished matches here lose their scorer.`)) {
      remove.mutate(s.id);
    }
  }

  return (
    <section className="card mx-5 flex flex-col gap-4 p-5 md:mx-8">
      <div>
        <h2 className="text-base font-extrabold">Scorers</h2>
        <p className="text-sm text-muted">Only scorers added here (and Admins) can be assigned this tournament's matches.</p>
      </div>

      {scorers.length === 0 ? (
        <p className="text-sm text-muted">No scorers yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {scorers.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-bold">{s.name}</p>
                {s.email && <p className="truncate text-xs text-muted">{s.email}</p>}
              </div>
              <button className="text-[13px] font-bold text-live" disabled={remove.isPending} onClick={() => onRemove(s)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input className="input" required placeholder="Name" aria-label="Scorer name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" required type="email" placeholder="Email" aria-label="Scorer email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className="input" minLength={8} type="text" placeholder="Password (new scorer only)" aria-label="Temporary password for a new scorer" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn-primary" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add scorer'}</button>
      </form>
      <p className="-mt-2 text-xs text-muted">Already a scorer in another tournament? Just enter their name and email; they keep the same login.</p>
      {done && <p className="text-sm font-semibold text-success">{done}</p>}
      {(add.error || remove.error) && (
        <p role="alert" className="text-sm font-semibold text-live">{((add.error ?? remove.error) as Error).message}</p>
      )}
    </section>
  );
}
