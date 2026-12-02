import { Link, useParams } from 'react-router-dom';
import { useAdminTournament, useAssignScorer, useDecideRegistration, useGenerateSchedule, useSetRegistrationOpen } from '../api/hooks';
import { BackHeader, Kpi, QueryState, StatusPill } from '../components/ui';
import { formatDay, formatTime, periodLabel } from '../lib/scoring';

/** Admin view of one tournament: registrations to approve, matches, scorer assignments. */
export default function AdminTournamentPage() {
  const { tournamentId = '' } = useParams();
  const { data, isLoading, error } = useAdminTournament(tournamentId);
  const decide = useDecideRegistration(tournamentId);
  const assign = useAssignScorer(tournamentId);
  const setOpen = useSetRegistrationOpen(tournamentId);
  const schedule = useGenerateSchedule(tournamentId);
  const actionError = (setOpen.error ?? schedule.error ?? decide.error ?? assign.error) as Error | null;

  const pending = data?.registrations.filter((r) => r.status === 'PENDING') ?? [];

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && (
        <div className="flex flex-col gap-6 pb-8">
          <BackHeader
            to="/admin"
            title={data.tournament.name}
            subtitle={`${data.tournament.teamCount}/${data.tournament.maxTeams} teams · ${data.tournament.registrationOpen ? 'registration open' : 'registration closed'}`}
            right={<Link to={`/t/${data.tournament.id}`} className="btn-ghost">Public page</Link>}
          />

          <div className="grid grid-cols-2 gap-4 px-5 md:px-8 lg:grid-cols-5">
            <Kpi label="Pending registrations" value={data.kpis.pendingRegistrations} tone="accent" />
            <Kpi label="Matches today" value={data.kpis.matchesToday} />
            <Kpi label="Live now" value={data.kpis.live} tone="live" />
            <Kpi label="Missing results" value={data.kpis.missingResults} tone="accent" />
            <Kpi label="No scorer yet" value={data.kpis.unassignedScorers} />
          </div>

          <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">Registrations · {pending.length} pending</h2>
              <div className="flex gap-2">
                {data.tournament.status === 'PUBLISHED' && (
                  <button className="btn-ghost" disabled={setOpen.isPending} onClick={() => setOpen.mutate(!data.tournament.registrationOpen)}>
                    {data.tournament.registrationOpen ? 'Close registration' : 'Reopen registration'}
                  </button>
                )}
                {data.matches.length === 0 && (
                  <button
                    className="btn-primary"
                    disabled={schedule.isPending}
                    onClick={() => {
                      if (window.confirm('Generate the schedule from the approved teams? This also closes registration.')) schedule.mutate();
                    }}
                  >
                    {schedule.isPending ? 'Generating…' : 'Generate schedule'}
                  </button>
                )}
              </div>
            </div>
            {actionError && <p role="alert" className="text-sm font-semibold text-live">{actionError.message}</p>}
            {data.registrations.length === 0 && <p className="text-sm text-muted">No registrations yet.</p>}
            {data.registrations.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-[10px] bg-raised px-3.5 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-bold">{r.teamName}</span>
                  <span className="text-xs text-muted">
                    {r.mode === 'CREATE_TEAM' ? `New team · captain ${r.playerName}` : `${r.playerName} joining`} · {formatDay(r.createdAt)}
                  </span>
                </div>
                {r.status === 'PENDING' && r.mode === 'CREATE_TEAM' ? (
                  <>
                    <button onClick={() => decide.mutate({ id: r.id, approve: false })} className="btn-ghost">Reject</button>
                    <button onClick={() => decide.mutate({ id: r.id, approve: true })} className="btn-primary">Approve</button>
                  </>
                ) : r.status === 'PENDING' ? (
                  <span className="text-xs text-muted">Captain approves</span>
                ) : (
                  <StatusPill status={r.status} />
                )}
              </div>
            ))}
          </section>

          <section className="card mx-5 px-2 pb-1 pt-2 md:mx-8">
            <h2 className="p-3 text-base font-extrabold">Matches and scorers</h2>
            {data.matches.length === 0 ? (
              <p className="px-3 pb-4 text-sm text-muted">No matches yet. Approve teams, then generate the schedule.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="num w-full whitespace-nowrap text-sm">
                  <thead>
                    <tr className="text-left text-xs font-bold uppercase tracking-wide text-muted">
                      <th className="px-3 py-2.5">When</th><th className="px-3">Match</th><th className="px-3">Court</th>
                      <th className="px-3">Scorer</th><th className="px-3">Status</th><th className="px-3">Score</th><th className="px-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.matches.map((m) => (
                      <tr key={m.id} className="border-t border-line">
                        <td className="px-3 py-3">{formatDay(m.scheduledAt)} · {formatTime(m.scheduledAt)}</td>
                        <td className="px-3 font-bold">
                          <span className="text-home">{m.home.name}</span> <span className="text-muted">vs</span> <span className="text-away">{m.away.name}</span>
                        </td>
                        <td className="px-3">{m.court}</td>
                        <td className="px-3">
                          {m.status === 'FINAL' ? (
                            m.scorerName ?? '–'
                          ) : (
                            <select
                              aria-label={`Scorer for ${m.home.name} vs ${m.away.name}`}
                              className="input min-h-[36px] w-40 py-1 text-sm"
                              value={m.scorerId ?? ''}
                              onChange={(e) => assign.mutate({ matchId: m.id, scorerId: e.target.value })}
                            >
                              <option value="" disabled>Assign scorer</option>
                              {data.scorers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                          )}
                        </td>
                        <td className="px-3">
                          <StatusPill status={m.status} label={m.status === 'LIVE' ? `Live · ${periodLabel(m.period)}` : undefined} />
                        </td>
                        <td className="px-3 font-extrabold">{m.status === 'SCHEDULED' ? <span className="text-muted">–</span> : `${m.homeScore}–${m.awayScore}`}</td>
                        <td className="px-3 text-[13px] font-bold">
                          {m.status === 'FINAL' ? (
                            <button className="text-accent">Correct result</button>
                          ) : (
                            <Link to={`/t/${m.tournamentId}/m/${m.id}/score`} className="text-accent">Open console</Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </QueryState>
  );
}
