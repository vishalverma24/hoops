import { useState } from 'react';
import { useAdminPlayers, useTournaments } from '../api/hooks';
import { formatDate } from '../lib/scoring';
import { QueryState, StatusPill } from './ui';

/**
 * Admin: every player on every roster, including captains (who also have an account, so they're under Users too).
 * One row per team the player is on.
 */
export function AdminPlayers() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [tournamentId, setTournamentId] = useState('');
  const tournaments = useTournaments();
  const { data, isLoading, error } = useAdminPlayers(query, tournamentId);
  const people = new Set((data ?? []).map((p) => p.phone ?? p.id)).size;

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-extrabold">Players</h2>
        <p className="text-sm text-muted">
          {data ? `${data.length} roster place${data.length === 1 ? '' : 's'} · ${people} ${people === 1 ? 'person' : 'people'}` : 'Everyone on a team roster.'}
          {' '}Captains also appear under Users, since they have an account.
        </p>
      </div>

      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <input className="input min-w-0 flex-1" type="search" placeholder="Search by name, phone or team" aria-label="Search players"
          value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setQuery(''); }} />
        <select className="input w-auto" aria-label="Tournament" value={tournamentId} onChange={(e) => setTournamentId(e.target.value)}>
          <option value="">All tournaments</option>
          {tournaments.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button className="btn-ghost">Search</button>
      </form>

      <QueryState isLoading={isLoading} error={error}>
        <div className="card overflow-x-auto">
          <table className="num w-full whitespace-nowrap text-sm">
            <thead>
              <tr className="text-left text-xs font-bold uppercase tracking-wide text-muted">
                <th className="px-4 py-3">Player</th><th className="px-4">Phone</th><th className="px-4">Born</th>
                <th className="px-4">Team</th><th className="px-4">Tournament</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <span className="font-bold">{p.name}</span>
                    {p.captain && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-accent-on" title="Captain">C</span>}
                    {p.hasAccount && <span className="ml-1.5 text-xs text-muted" title={p.email ?? undefined}>· has account</span>}
                    {(p.jerseyNo != null || p.position) && (
                      <span className="block text-xs text-muted">{[p.jerseyNo != null ? `#${p.jerseyNo}` : null, p.position].filter(Boolean).join(' · ')}</span>
                    )}
                  </td>
                  <td className="px-4">{p.phone ?? '–'}</td>
                  <td className="px-4">{p.dob ? `${formatDate(p.dob)}${p.age != null ? ` (${p.age})` : ''}` : p.age != null ? `${p.age} yrs` : '–'}</td>
                  <td className="px-4">
                    <span className="mr-2 font-semibold">{p.teamName}</span>
                    {p.teamStatus !== 'APPROVED' && <StatusPill status={p.teamStatus} />}
                  </td>
                  <td className="px-4">{p.tournamentName}{p.ageGroupName ? ` · ${p.ageGroupName}` : ''}</td>
                </tr>
              ))}
              {data?.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-sm text-muted">No players match.</td></tr>}
            </tbody>
          </table>
        </div>
      </QueryState>
    </section>
  );
}
