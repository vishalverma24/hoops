import clsx from 'clsx';
import { Link, useSearchParams } from 'react-router-dom';
import { useMyTeam } from '../api/hooks';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle, TeamAvatar } from '../components/ui';
import { formatDay, formatTime } from '../lib/scoring';

/** The player's team inside this tournament. */
export default function MyTeamPage() {
  const { tournament, myRegistrations } = useTournamentContext();
  const [params, setParams] = useSearchParams();
  const teamId = params.get('team') ?? myRegistrations[0]?.teamId ?? null;
  const { data, isLoading, error } = useMyTeam(tournament.id, teamId);
  const canAddGroup = tournament.registrationOpen && tournament.ageGroups.length > 0 && myRegistrations.length < 2;

  return (
    <QueryState isLoading={isLoading} error={error}>
      {(myRegistrations.length > 1 || canAddGroup) && (
        <div className="flex flex-wrap items-center gap-1.5 px-5 pt-4">
          {myRegistrations.length > 1 && myRegistrations.map((r) => (
            <button key={r.id} onClick={() => setParams(new URLSearchParams(`team=${r.teamId}`), { replace: true })}
              aria-pressed={r.teamId === teamId}
              className={clsx('rounded-full border px-3.5 py-2 text-[13px] font-bold',
                r.teamId === teamId ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink')}>
              {r.teamName}{r.ageGroupName ? ` · ${r.ageGroupName}` : ''}
            </button>
          ))}
          {canAddGroup && (
            <Link to={`/t/${tournament.id}/register`} className="rounded-full border border-dashed border-line px-3.5 py-2 text-[13px] font-bold text-accent">
              + Register in another age group
            </Link>
          )}
        </div>
      )}
      {!data ? (
        <div className="card m-5 flex flex-col items-start gap-3 p-5">
          <p className="text-sm font-semibold">You're not on a team in this tournament.</p>
          {tournament.registrationOpen && <Link to={`/t/${tournament.id}/register`} className="btn-primary">Register</Link>}
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-3.5 p-5">
            <TeamAvatar team={data.team} side="home" size="lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="truncate text-xl font-extrabold">{data.team.name}</h2>
              <span className="text-[13px] text-muted">{data.standingLabel}{data.youAreCaptain ? ' · you are captain' : ''}</span>
            </div>
          </div>

          {data.youAreCaptain && (
            <div className="card mx-5 flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-extrabold">
                  {data.players.length} of {data.maxPlayers} players
                  {data.players.length < tournament.rules.minPlayers && ` · add ${tournament.rules.minPlayers - data.players.length} more to play`}
                </span>
                <span className="text-xs text-muted">
                  {data.rosterLocked ? 'The roster is locked now the tournament has started.' : 'As captain you add and remove your players. They don\'t need an account.'}
                </span>
              </div>
              {!data.rosterLocked && <Link to={`roster?team=${data.team.id}`} className="btn-primary">Add / remove players</Link>}
            </div>
          )}

          {data.nextMatch && (
            <>
              <SectionTitle>Next match</SectionTitle>
              <Link to={`/t/${tournament.id}/m/${data.nextMatch.id}`} className="card mx-5 flex items-center justify-between p-4 hover:border-accent">
                <div className="flex flex-col gap-1">
                  <span className="text-base font-bold">vs {data.nextMatch.opponent}</span>
                  <span className="text-[13px] text-muted">{data.nextMatch.round} · {data.nextMatch.court}</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-lg font-extrabold">{formatDay(data.nextMatch.scheduledAt)}</span>
                  <span className="text-[13px] font-bold text-accent">{formatTime(data.nextMatch.scheduledAt)}</span>
                </div>
              </Link>
            </>
          )}

          {data.players.length > 0 && (
            <>
              <SectionTitle>Roster · {data.players.length} players</SectionTitle>
              <ul className="px-5">
                {data.players.map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 border-b border-line py-2.5 ${p.isYou ? '-mx-5 bg-surface px-5' : ''}`}>
                    <span className="num w-9 text-lg font-extrabold text-home">{p.jerseyNo ?? '–'}</span>
                    <span className="flex-1 text-[15px] font-bold">
                      {p.name} {p.isYou && <span className="text-xs font-medium text-muted">(you)</span>}
                    </span>
                    {p.isCaptain && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-extrabold text-accent-on" title="Captain">C</span>}
                    <span className="w-8 text-right text-[13px] text-muted">{p.position}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </QueryState>
  );
}
