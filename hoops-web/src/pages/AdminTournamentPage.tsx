import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminTournament, useAssignScorer, useDecideRegistration, useSetRegistrationOpen, useUpdateAgeGroup, useWalkover } from '../api/hooks';
import { downloadFixturesPdf } from '../lib/fixturesPdf';
import { GAME_TYPE_LABEL, type Match, type Registration, type Tournament } from '../api/types';
import { AgeGroupsEditor } from '../components/AgeGroupsEditor';
import { DeleteTournament } from '../components/DeleteTournament';
import { DivisionFixtures } from '../components/DivisionFixtures';
import { MatchEditRow } from '../components/MatchEditRow';
import { TournamentScorers } from '../components/TournamentScorers';
import { BackHeader, Kpi, QueryState, StatusPill } from '../components/ui';
import { formatDate, formatStamp, periodLabel } from '../lib/scoring';

/** Admin view of one tournament: registrations to approve, matches, scorer assignments. */
export default function AdminTournamentPage() {
  const { tournamentId = '' } = useParams();
  const { data, isLoading, error } = useAdminTournament(tournamentId);
  const decide = useDecideRegistration(tournamentId);
  const assign = useAssignScorer(tournamentId);
  const setOpen = useSetRegistrationOpen(tournamentId);
  const updateGroup = useUpdateAgeGroup(tournamentId);
  const walkover = useWalkover(tournamentId);
  const [woFor, setWoFor] = useState<{ id: string; side: 'home' | 'away' } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const actionError = (setOpen.error ?? decide.error ?? assign.error ?? walkover.error) as Error | null;

  const pending = data?.registrations.filter((r) => r.status === 'PENDING') ?? [];

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && (
        <div className="flex flex-col gap-6 pb-8">
          <BackHeader
            to="/admin"
            title={data.tournament.name}
            subtitle={`${data.tournament.teamCount}/${data.tournament.maxTeams} teams · ${data.tournament.registrationOpen ? 'registration open' : 'registration closed'}`}
            right={
              <div className="flex gap-2">
                <Link to={`/admin/t/${data.tournament.id}/edit`} className="btn-primary">Edit details</Link>
                <Link to={`/t/${data.tournament.id}`} className="btn-ghost">Public page</Link>
              </div>
            }
          />

          <div className="grid grid-cols-2 gap-4 px-5 md:px-8 lg:grid-cols-5">
            <Kpi label="Pending registrations" value={data.kpis.pendingRegistrations} tone="accent" />
            <Kpi label="Matches today" value={data.kpis.matchesToday} />
            <Kpi label="Live now" value={data.kpis.live} tone="live" />
            <Kpi label="Missing results" value={data.kpis.missingResults} tone="accent" />
            <Kpi label="No scorer yet" value={data.kpis.unassignedScorers} />
          </div>

          <AgeGroupsEditor tournamentId={tournamentId} groups={data.tournament.ageGroups} manage />

          <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-base font-extrabold">Fixtures</h2>
              <span className="text-xs text-muted">
                {GAME_TYPE_LABEL[data.tournament.gameType]}
                {data.divisions.length > 1 && ` · ${data.divisions.length} age groups, each its own competition`}
              </span>
            </div>
            {data.divisions.map((d) => (
              <DivisionFixtures key={d.ageGroupId ?? 'all'} tournament={data.tournament} d={d} titled={data.tournament.ageGroups.length > 0} />
            ))}
          </section>

          <section className="card mx-5 flex flex-col gap-3 p-5 md:mx-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">Registrations · {pending.length} pending</h2>
              <div className="flex gap-2">
                {data.tournament.status === 'PUBLISHED' && (
                  <button className="btn-ghost" disabled={setOpen.isPending} onClick={() => setOpen.mutate(!data.tournament.registrationOpen)}>
                    {data.tournament.registrationOpen ? 'Close all registration' : 'Reopen registration'}
                  </button>
                )}

              </div>
            </div>
            {data.tournament.status === 'PUBLISHED' && data.tournament.ageGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs font-bold text-muted">Registration by category:</span>
                {data.tournament.ageGroups.map((g) => {
                  const open = g.registrationOpen !== false;
                  return (
                    <button key={g.id} type="button" disabled={updateGroup.isPending || !data.tournament.registrationOpen}
                      title={!data.tournament.registrationOpen ? 'All registration is closed' : open ? `Close registration for ${g.name}` : `Reopen registration for ${g.name}`}
                      onClick={() => updateGroup.mutate({ id: g.id, name: g.name, bornOnOrAfter: g.bornOnOrAfter ?? null, gender: g.gender, maxTeams: g.maxTeams ?? null, registrationOpen: !open })}
                      className={open && data.tournament.registrationOpen
                        ? 'rounded-full border border-success/50 bg-success-soft px-3 py-1 text-xs font-bold text-success'
                        : 'rounded-full border border-line bg-raised px-3 py-1 text-xs font-bold text-muted'}>
                      {g.name} · {open && data.tournament.registrationOpen ? 'open' : 'closed'}
                    </button>
                  );
                })}
              </div>
            )}
            {data.tournament.ageGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs font-bold text-muted">Player stats:</span>
                {data.tournament.ageGroups.map((g) => {
                  const on = !!g.playerStats;
                  return (
                    <button key={g.id} type="button" disabled={updateGroup.isPending}
                      title={on ? `Stop keeping player stats in ${g.name}` : `Keep player stats in ${g.name}: scorers credit each event to a player`}
                      onClick={() => updateGroup.mutate({ id: g.id, name: g.name, bornOnOrAfter: g.bornOnOrAfter ?? null, gender: g.gender, maxTeams: g.maxTeams ?? null, playerStats: !on })}
                      className={on
                        ? 'rounded-full border border-success/50 bg-success-soft px-3 py-1 text-xs font-bold text-success'
                        : 'rounded-full border border-line bg-raised px-3 py-1 text-xs font-bold text-muted'}>
                      {g.name} · {on ? 'on' : 'off'}
                    </button>
                  );
                })}
              </div>
            )}
            {updateGroup.error && <p role="alert" className="text-sm font-semibold text-live">{(updateGroup.error as Error).message}</p>}
            {actionError && <p role="alert" className="text-sm font-semibold text-live">{actionError.message}</p>}
            {data.registrations.length === 0 && <p className="text-sm text-muted">No registrations yet.</p>}
            {registrationGroups(data.tournament, data.registrations).map(({ name, regs }) => (
              <div key={name ?? 'all'} className="flex flex-col gap-2">
                {name !== null && (
                  <h3 className="flex items-baseline justify-between gap-2 pt-2 text-sm font-extrabold">
                    {name}
                    <span className="text-xs font-semibold text-muted">
                      {regs.filter((r) => r.status === 'APPROVED').length}/{data.tournament.maxTeams} approved
                      {regs.some((r) => r.status === 'PENDING') && ` · ${regs.filter((r) => r.status === 'PENDING').length} pending`}
                    </span>
                  </h3>
                )}
                {name !== null && regs.length === 0 && <p className="text-xs text-muted">No teams yet.</p>}
                {regs.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-[10px] bg-raised px-3.5 py-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-bold">{r.teamName}</span>
                      <span className="text-xs text-muted">
                        {r.mode === 'CREATE_TEAM' ? `New team · captain ${r.playerName}` : `${r.playerName} joining`}{r.age != null ? ` · ${r.age} yrs` : ''}{r.dob ? ` (born ${formatDate(r.dob)})` : ''}{r.phone ? ` · ${r.phone}` : ''} · registered {formatStamp(r.createdAt)}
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
              </div>
            ))}
          </section>

          <TournamentScorers tournamentId={tournamentId} scorers={data.tournamentScorers} />

          <section className="card mx-5 px-2 pb-1 pt-2 md:mx-8">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <h2 className="text-base font-extrabold">Matches and scorers</h2>
              {data.matches.some((m) => m.published !== false) && (
                <button type="button" className="btn-ghost" onClick={() => downloadFixturesPdf(data.tournament, data.matches, null)}>
                  Download fixtures PDF
                </button>
              )}
            </div>
            {data.matches.length === 0 ? (
              <p className="px-3 pb-4 text-sm text-muted">No matches yet. Approve teams, then draw the fixtures.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="num w-full whitespace-nowrap text-sm">
                  <thead>
                    <tr className="text-left text-xs font-bold uppercase tracking-wide text-muted">
                      <th className="px-3 py-2.5">#</th><th className="px-3">Match</th><th className="px-3">Court</th>
                      <th className="px-3">Scorer</th><th className="px-3">Status</th><th className="px-3">Score</th><th className="px-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.matches.map((m, n) => (
                      <Fragment key={m.id}>
                      <tr className="border-t border-line">
                        <td className="px-3 py-3 text-muted">{n + 1}</td>
                        <td className="px-3 font-bold">
                          <span className="text-home">{m.home.name}</span> <span className="text-muted">vs</span> <span className="text-away">{m.away.name}</span>
                          <span className="block text-xs font-semibold text-muted">
                            {[m.ageGroupName, m.pool ? `Pool ${m.pool}` : null, m.round].filter(Boolean).join(' · ')}
                          </span>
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
                          {m.published === false ? (
                            <span className="rounded-full border border-dashed border-accent px-2.5 py-1 text-xs font-bold text-accent">Draft</span>
                          ) : (
                            <StatusPill status={m.status} label={m.walkoverWinner ? 'Walkover' : m.status === 'LIVE' ? `Live · ${periodLabel(m.period)}` : undefined} />
                          )}
                        </td>
                        <td className="px-3 font-extrabold">
                          {m.walkoverWinner ? (
                            <span className={m.walkoverWinner === 'home' ? 'text-home' : 'text-away'}>W/O {m.walkoverWinner === 'home' ? m.home.name : m.away.name}</span>
                          ) : m.status === 'SCHEDULED' ? <span className="text-muted">–</span> : `${m.homeScore}–${m.awayScore}`}
                        </td>
                        <td className="px-3 text-[13px] font-bold">
                          {m.status === 'SCHEDULED' && m.published !== false && woFor?.id !== m.id && (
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
                          {m.status === 'SCHEDULED' && editing !== m.id && (
                            <button type="button" className="mr-3 text-accent" onClick={() => setEditing(m.id)}>Edit</button>
                          )}
                          {m.published === false ? (
                            <span className="text-muted" title="Scorers see and score matches once the fixtures are published">Publish to score</span>
                          ) : m.status === 'FINAL' ? (
                            <button className="text-accent">Correct result</button>
                          ) : (
                            <Link to={`/t/${m.tournamentId}/m/${m.id}/score`} className="text-accent">Open console</Link>
                          )}
                        </td>
                      </tr>
                      {editing === m.id && (
                        <MatchEditRow
                          tournamentId={tournamentId}
                          m={m}
                          colSpan={7}
                          teams={knockoutChoices(data.matches, m) ?? data.registrations
                            .filter((r) => r.mode === 'CREATE_TEAM' && r.status === 'APPROVED' && (r.ageGroupName ?? null) === (m.ageGroupName ?? null))
                            .flatMap((r) => (r.teamId ? [{ id: r.teamId, name: r.teamName }] : []))}
                          onDone={() => setEditing(null)}
                        />
                      )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <DeleteTournament
            id={data.tournament.id}
            name={data.tournament.name}
            teams={new Set(data.registrations.filter((r) => r.mode === 'CREATE_TEAM').map((r) => r.teamId)).size}
            matches={data.matches.length}
          />
        </div>
      )}
    </QueryState>
  );
}

/** Registrations split by age group (one unnamed group when the tournament has none). */
function registrationGroups(t: Tournament, regs: Registration[]): { name: string | null; regs: Registration[] }[] {
  if (t.ageGroups.length === 0) return [{ name: null, regs }];
  const groups: { name: string | null; regs: Registration[] }[] = t.ageGroups.map((g) => ({ name: g.name, regs: regs.filter((r) => r.ageGroupName === g.name) }));
  const other = regs.filter((r) => !t.ageGroups.some((g) => g.name === r.ageGroupName));
  if (other.length) groups.push({ name: 'No age group', regs: other });
  return groups;
}

/**
 * Editing a later knockout round (quarter-final on): only the teams already in that round can be swapped around.
 * Null for pool games and the first knockout round, where any approved team of the competition can come in.
 */
function knockoutChoices(all: Match[], m: Match): { id: string; name: string }[] | null {
  if (m.stage !== 'KNOCKOUT') return null;
  const ko = all.filter((x) => x.stage === 'KNOCKOUT' && (x.ageGroupId ?? null) === (m.ageGroupId ?? null));
  const first = [...ko].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  if (!first || first.round === m.round) return null;
  const seen = new Map<string, string>();
  ko.filter((x) => x.round === m.round).forEach((x) => { seen.set(x.home.id, x.home.name); seen.set(x.away.id, x.away.name); });
  return [...seen].map(([id, name]) => ({ id, name }));
}
