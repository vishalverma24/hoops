import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminTournament, useAssignScorer, useDecideRegistration, useGenerateSchedule, useNextRound, useSetRegistrationOpen, useWalkover } from '../api/hooks';
import { FORMAT_LABEL, GAME_TYPE_LABEL } from '../api/types';
import { TournamentScorers } from '../components/TournamentScorers';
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
  const next = useNextRound(tournamentId);
  const walkover = useWalkover(tournamentId);
  const [woFor, setWoFor] = useState<{ id: string; side: 'home' | 'away' } | null>(null);
  const actionError = (setOpen.error ?? schedule.error ?? next.error ?? decide.error ?? assign.error ?? walkover.error) as Error | null;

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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="text-base font-extrabold">Fixtures</h2>
                <span className="text-xs text-muted">
                  {GAME_TYPE_LABEL[data.tournament.gameType]} · {FORMAT_LABEL[data.tournament.format]}
                </span>
              </div>
              {data.next.action === 'DRAW' && (
                <button
                  className="btn-primary"
                  disabled={schedule.isPending || data.plan.teams < 2}
                  onClick={() => {
                    if (window.confirm(`Draw the fixtures now?\n\n${data.plan.summary}\n\nThis closes registration. Teams approved later won't be included.`)) schedule.mutate();
                  }}
                >
                  {schedule.isPending ? 'Drawing…' : data.next.label}
                </button>
              )}
              {(data.next.action === 'NEXT_ROUND' || data.next.action === 'WAIT') && (
                <button className="btn-primary" disabled={next.isPending || data.next.action === 'WAIT'} onClick={() => next.mutate()}>
                  {next.isPending ? 'Drawing…' : data.next.label}
                </button>
              )}
            </div>
            {data.next.action === 'DRAW' ? (
              <div className="rounded-[10px] bg-raised px-3.5 py-3 text-sm">
                <span className="font-bold">With {data.plan.teams} approved team{data.plan.teams === 1 ? '' : 's'} now: </span>
                {data.plan.summary}.
                {data.plan.pools > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {data.plan.poolSizes.map((n, i) => (
                      <span key={i} className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold">
                        Pool {String.fromCharCode(65 + i)} · {n} teams
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-xs text-muted">Pools and pairings are a random draw. The plan updates as you approve teams.</p>
              </div>
            ) : (
              data.next.hint && <p className="text-sm text-muted">{data.next.hint}</p>
            )}
            {(schedule.error || next.error) && (
              <p role="alert" className="text-sm font-semibold text-live">{((schedule.error ?? next.error) as Error).message}</p>
            )}
          </section>

          <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">Registrations · {pending.length} pending</h2>
              <div className="flex gap-2">
                {data.tournament.status === 'PUBLISHED' && (
                  <button className="btn-ghost" disabled={setOpen.isPending} onClick={() => setOpen.mutate(!data.tournament.registrationOpen)}>
                    {data.tournament.registrationOpen ? 'Close registration' : 'Reopen registration'}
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
                    {r.mode === 'CREATE_TEAM' ? `New team · captain ${r.playerName}` : `${r.playerName} joining`}{r.age != null ? ` · ${r.age} yrs` : ''}{r.phone ? ` · ${r.phone}` : ''} · {formatDay(r.createdAt)}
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

          <TournamentScorers tournamentId={tournamentId} scorers={data.tournamentScorers} />

          <section className="card mx-5 px-2 pb-1 pt-2 md:mx-8">
            <h2 className="p-3 text-base font-extrabold">Matches and scorers</h2>
            {data.matches.length === 0 ? (
              <p className="px-3 pb-4 text-sm text-muted">No matches yet. Approve teams, then draw the fixtures.</p>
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
                              <option value="" disabled>{data.scorers.length ? 'Assign scorer' : 'Add a scorer first'}</option>
                              {data.scorers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                          )}
                        </td>
                        <td className="px-3">
                          <StatusPill status={m.status} label={m.walkoverWinner ? 'Walkover' : m.status === 'LIVE' ? `Live · ${periodLabel(m.period)}` : undefined} />
                        </td>
                        <td className="px-3 font-extrabold">
                          {m.walkoverWinner ? (
                            <span className={m.walkoverWinner === 'home' ? 'text-home' : 'text-away'}>W/O {m.walkoverWinner === 'home' ? m.home.name : m.away.name}</span>
                          ) : m.status === 'SCHEDULED' ? <span className="text-muted">–</span> : `${m.homeScore}–${m.awayScore}`}
                        </td>
                        <td className="px-3 text-[13px] font-bold">
                          {m.status === 'SCHEDULED' && woFor?.id !== m.id && (
                            <select
                              aria-label={`Walkover for ${m.home.name} vs ${m.away.name}`}
                              className="input mr-3 min-h-[36px] w-36 py-1 text-sm"
                              value=""
                              disabled={walkover.isPending}
                              onChange={(e) => setWoFor({ id: m.id, side: e.target.value as 'home' | 'away' })}
                            >
                              <option value="" disabled>Walkover…</option>
                              <option value="home">{m.home.name} showed up</option>
                              <option value="away">{m.away.name} showed up</option>
                            </select>
                          )}
                          {m.status === 'SCHEDULED' && woFor?.id === m.id && (
                            <span className="mr-3 inline-flex items-center gap-3">
                              <span className="text-muted">W/O to {woFor.side === 'home' ? m.home.name : m.away.name}?</span>
                              <button
                                type="button"
                                className="text-live"
                                disabled={walkover.isPending}
                                onClick={() => walkover.mutate({ matchId: m.id, winner: woFor.side }, { onSuccess: () => setWoFor(null) })}
                              >
                                {walkover.isPending ? 'Saving…' : 'Confirm'}
                              </button>
                              <button type="button" className="text-muted" onClick={() => setWoFor(null)}>Cancel</button>
                            </span>
                          )}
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
