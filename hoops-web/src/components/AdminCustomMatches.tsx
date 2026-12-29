import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomMatches, useDeleteCustomMatch } from '../api/hooks';
import { QueryState, StatusPill } from './ui';
import { formatStamp, formatTime } from '../lib/scoring';

/** Admin → Custom matches: one-off games set up by typing team and player names. */
export function AdminCustomMatches() {
  const { data, isLoading, error } = useCustomMatches();
  const del = useDeleteCustomMatch();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-extrabold">Custom matches</h1>
          <p className="text-sm text-muted">One-off games: type two team names and the players' names (no email or phone), then score.</p>
        </div>
        <Link to="/admin/custom/new" className="btn-primary">New custom match</Link>
      </div>

      <QueryState isLoading={isLoading} error={error}>
        {data && data.length === 0 ? (
          <div className="card p-5 text-sm text-muted">No custom matches yet.</div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="num w-full whitespace-nowrap text-sm">
              <thead>
                <tr className="text-left text-xs font-bold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Match</th><th className="px-4">Score</th><th className="px-4">Court</th>
                  <th className="px-4">Started</th><th className="px-4">Status</th><th className="px-4" />
                </tr>
              </thead>
              <tbody>
                {data?.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="px-4 py-3.5">
                      <div className="font-bold">{m.home.name} vs {m.away.name}</div>
                      {m.tournamentName !== `${m.home.name} vs ${m.away.name}` && <div className="text-xs text-muted">{m.tournamentName}</div>}
                    </td>
                    <td className="px-4 font-bold">{m.status === 'SCHEDULED' ? '–' : `${m.homeScore} – ${m.awayScore}`}</td>
                    <td className="px-4">{m.court}</td>
                    <td className="px-4">{formatStamp(m.scheduledAt)} {formatTime(m.scheduledAt)}</td>
                    <td className="px-4"><StatusPill status={m.status} /></td>
                    <td className="px-4 text-right">
                      <div className="flex items-center justify-end gap-3">
                        {m.status !== 'FINAL' && <Link to={`/t/${m.tournamentId}/m/${m.id}/score`} className="font-bold text-accent">Score</Link>}
                        <Link to={`/t/${m.tournamentId}/m/${m.id}`} className="font-bold text-accent">View</Link>
                        {confirm === m.id ? (
                          <>
                            <button onClick={() => setConfirm(null)} className="font-bold text-muted">Keep</button>
                            <button disabled={del.isPending}
                              onClick={() => del.mutate(m.id, { onSuccess: () => setConfirm(null), onError: (e) => setErr((e as Error).message) })}
                              className="font-bold text-live">Yes, delete</button>
                          </>
                        ) : (
                          <button onClick={() => { setErr(null); setConfirm(m.id); }} className="font-bold text-muted hover:text-live">Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
      {err && <p role="alert" className="text-sm font-semibold text-live">{err}</p>}
    </>
  );
}
