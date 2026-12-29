import clsx from 'clsx';
import { Link, useSearchParams } from 'react-router-dom';
import { useTournaments } from '../api/hooks';
import { GAME_TYPE_LABEL } from '../api/types';
import { AdminCustomMatches } from '../components/AdminCustomMatches';
import { AdminPlayers } from '../components/AdminPlayers';
import { AdminUsers } from '../components/AdminUsers';
import { QueryState, StatusPill, tournamentPill } from '../components/ui';
import { formatDateRange } from '../lib/scoring';

/** Admin entry point: pick a tournament to manage, or create one. */
export default function AdminHomePage() {
  const { data, isLoading, error } = useTournaments();
  const [params, setParams] = useSearchParams();
  const p = params.get('tab');
  const tab = p === 'users' || p === 'players' || p === 'custom' ? p : 'tournaments';

  return (
    <div className="flex flex-col gap-5 px-5 py-6 md:px-8">
      <div role="tablist" aria-label="Admin" className="flex flex-wrap gap-1.5">
        {(['tournaments', 'custom', 'players', 'users'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k}
            onClick={() => setParams(new URLSearchParams(k === 'tournaments' ? '' : `tab=${k}`), { replace: true })}
            className={clsx('rounded-full px-4 py-2.5 text-sm font-bold', tab === k ? 'bg-accent text-accent-on' : 'text-muted hover:text-ink')}>
            {k === 'tournaments' ? 'Tournaments' : k === 'custom' ? 'Custom matches' : k === 'players' ? 'Players' : 'Users'}
          </button>
        ))}
      </div>

      {tab === 'users' ? <AdminUsers /> : tab === 'players' ? <AdminPlayers /> : tab === 'custom' ? <AdminCustomMatches /> : (<>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-extrabold">Tournaments</h1>
          <p className="text-sm text-muted">Create a tournament, then manage its teams, scorers and schedule from inside it.</p>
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
                  <td className="px-4">{GAME_TYPE_LABEL[t.gameType]}</td>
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
      </>)}
    </div>
  );
}
