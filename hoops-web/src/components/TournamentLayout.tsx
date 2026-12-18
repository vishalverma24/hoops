import { TournamentLogo } from './TournamentLogo';
import clsx from 'clsx';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { useMyRegistrations, useTournament, useBranding } from '../api/hooks';
import { type Registration, type Tournament } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatDateRange } from '../lib/scoring';
import { BackIcon } from './Icons';
import { QueryState, StatusPill, tournamentPill } from './ui';

export interface TournamentContext {
  tournament: Tournament;
  /** The signed-in player's (first) registration in this tournament, if any. */
  myRegistration?: Registration;
  /** All of them: one team per age group, up to 2. */
  myRegistrations: Registration[];
}

export function useTournamentContext() {
  return useOutletContext<TournamentContext>();
}

/** Header + tabs shared by every screen inside a tournament. */
export default function TournamentLayout() {
  const { tournamentId = '' } = useParams();
  const { data: tournament, isLoading, error } = useTournament(tournamentId);
  const branding = useBranding(tournamentId);
  const { role } = useAuth();
  const regs = useMyRegistrations();
  const myRegistrations = (regs.data ?? []).filter((r) => r.tournamentId === tournamentId && r.status !== 'REJECTED');
  const myRegistration = myRegistrations[0];

  const tabs = [
    { to: '', label: 'Overview', end: true },
    { to: 'matches', label: 'Matches' },
    { to: 'results', label: 'Results' },
    // Only when at least one category keeps player stats.
    ...(tournament?.ageGroups.some((g) => g.playerStats) ? [{ to: 'stats', label: 'Stats' }] : []),
    { to: 'standings', label: 'Standings' },
    { to: 'teams', label: 'Teams' },
    ...((role === 'PLAYER' || role === 'SCORER') && myRegistration ? [{ to: 'team', label: myRegistrations.length > 1 ? 'My teams' : 'My team' }] : []),
  ];

  return (
    <QueryState isLoading={isLoading} error={error}>
      {tournament && (
        <div>
          <div className="border-b border-line bg-surface">
            {branding.data?.banner && (
              <img src={branding.data.banner} alt={`${tournament.name} banner`} className="aspect-[3/1] max-h-64 w-full object-cover" />
            )}
            <div className="flex items-start gap-1 px-3 pt-4">
              <Link to="/" aria-label="All tournaments" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control hover:bg-raised">
                <BackIcon />
              </Link>
              <TournamentLogo t={tournament} size={56} className="mr-2" />
              <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-extrabold">{tournament.name}</h1>
                  <StatusPill status={tournamentPill(tournament)} />
                </div>
                <span className="text-[13px] text-muted">
                  {tournament.gameType === 'HALF_COURT' ? '3x3 · ' : 'Full court · '}{formatDateRange(tournament.startDate, tournament.endDate)} · {tournament.venue}
                </span>
              </div>
              {role === 'ADMIN' && (
                <Link to={`/admin/t/${tournament.id}`} className="btn-ghost shrink-0">Manage</Link>
              )}
            </div>

            <nav aria-label="Tournament" className="flex gap-1 overflow-x-auto px-4 pb-2 pt-3">
              {tabs.map((t) => (
                <NavLink
                  key={t.label}
                  to={t.to}
                  end={t.end}
                  className={({ isActive }) =>
                    clsx(
                      'whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold',
                      isActive ? 'bg-accent text-accent-on' : 'text-muted hover:text-ink',
                    )
                  }
                >
                  {t.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <Outlet context={{ tournament, myRegistration, myRegistrations } satisfies TournamentContext} />
        </div>
      )}
    </QueryState>
  );
}
