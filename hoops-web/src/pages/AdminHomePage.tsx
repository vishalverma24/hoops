import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useCreateScorer, useTournaments } from '../api/hooks';
import { GAME_TYPE_LABEL, FORMAT_LABEL } from '../api/types';
import { QueryState, StatusPill, tournamentPill } from '../components/ui';
import { formatDateRange } from '../lib/scoring';

/** Admin entry point: pick a tournament to manage, or create one. */
export default function AdminHomePage() {
  const { data, isLoading, error } = useTournaments();

  return (
    <div className="flex flex-col gap-5 px-5 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-extrabold">Tournaments</h1>
          <p className="text-sm text-muted">Create a tournament, then manage its teams, schedule and scorers.</p>
        </div>
        <Link to="/admin/t/new" className="btn-primary">New tournament</Link>
      </div>

      <QueryState isLoading={isLoading} error={error}>
        <div className="card overflow-x-auto">
          <table className="num w-full whitespace-nowrap text-sm">
            <thead>
              <tr className="text-left text-xs font-bold uppercase tracking-wide text-muted">
                <th className="px-4 py-3">Tournament</th><th className="px-4">Format</th><th className="px-4">Dates</th>
                <th className="px-4">Teams</th><th className="px-4">Status</th><th className="px-4" />
              </tr>
            </thead>
            <tbody>
              {data?.map((t) => (
                <tr key={t.id} className="border-t border-line">
                  <td className="px-4 py-3.5 font-bold">{t.name}</td>
                  <td className="px-4">{GAME_TYPE_LABEL[t.gameType]} · {FORMAT_LABEL[t.format]}</td>
                  <td className="px-4">{formatDateRange(t.startDate, t.endDate)}</td>
                  <td className="px-4">{t.teamCount}/{t.maxTeams}</td>
                  <td className="px-4"><StatusPill status={tournamentPill(t)} label={t.registrationOpen ? 'Open' : undefined} /></td>
                  <td className="px-4 text-right">
                    <Link to={`/admin/t/${t.id}`} className="font-bold text-accent">Manage</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </QueryState>

      <AddScorer />
    </div>
  );
}

/** Scorers can't sign themselves up: the Admin creates their account and shares the password. */
function AddScorer() {
  const create = useCreateScorer();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [done, setDone] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate(f, {
      onSuccess: (s) => {
        setDone(`${s.name} can now sign in and score matches you assign.`);
        setF({ name: '', email: '', password: '' });
      },
    });
  }

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-base font-extrabold">Add a scorer</h2>
        <p className="text-sm text-muted">Scorers can score any tournament; you assign them per match.</p>
      </div>
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input className="input" required placeholder="Name" aria-label="Scorer name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" required type="email" placeholder="Email" aria-label="Scorer email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className="input" required minLength={8} type="text" placeholder="Temporary password (8+)" aria-label="Temporary password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn-primary" disabled={create.isPending}>{create.isPending ? 'Adding…' : 'Add scorer'}</button>
      </form>
      {done && <p className="text-sm font-semibold text-success">{done}</p>}
      {create.error && <p role="alert" className="text-sm font-semibold text-live">{(create.error as Error).message}</p>}
    </section>
  );
}
