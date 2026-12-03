import clsx from 'clsx';
import { useTournamentResults, useTournamentTeams } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import { PlaceBadge, placeCard, placeOf } from '../components/Podium';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, StatusPill } from '../components/ui';

export default function TournamentTeamsPage() {
  const { tournament } = useTournamentContext();
  const { data, isLoading, error } = useTournamentTeams(tournament.id);
  const { role } = useAuth();
  const results = useTournamentResults(tournament.id);
  // Viewers see approved teams only; Admin sees pending ones too.
  const [group, setGroup] = useAgeGroupFilter(tournament, false);
  const groupName = (id?: string | null) => tournament.ageGroups.find((g) => g.id === id)?.name;
  const teams = (data ?? [])
    .filter((t) => role === 'ADMIN' || t.status === 'APPROVED')
    .filter((t) => !group || t.ageGroupId === group)
    // Champions first, then runners-up.
    .map((t) => ({ t, place: placeOf(results.data, t.id) }))
    .sort((a, b) => rank(a.place) - rank(b.place))
    .map(({ t }) => t);

  return (
    <QueryState isLoading={isLoading} error={error}>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} allowAll />
      <div className="grid gap-2.5 p-5 md:grid-cols-2 lg:grid-cols-3">
        {teams.map((t) => {
          const place = placeOf(results.data, t.id);
          return (
          <div key={t.id} className={clsx('card flex items-center gap-3.5 px-4 py-3.5', place && placeCard[place])}>
            <div aria-hidden="true" className={clsx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-extrabold', place === 'champion' ? 'bg-gold text-accent-on' : place === 'runnerUp' ? 'bg-silver text-accent-on' : 'bg-raised')}>{t.shortCode}</div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-bold">{t.name}</span>
              <span className="text-[13px] text-muted">
                {!group && groupName(t.ageGroupId) ? `${groupName(t.ageGroupId)} · ` : ''}Captain {t.captainName} · {t.playerCount} players
              </span>
            </div>
            {place && <PlaceBadge place={place} />}
            {t.status !== 'APPROVED' && <StatusPill status={t.status} />}
          </div>
          );
        })}
        {teams.length === 0 && <p className="text-sm text-muted">No teams yet{tournament.registrationOpen ? ' — registration is open.' : '.'}</p>}
      </div>
    </QueryState>
  );
}

const rank = (p?: string) => (p === 'champion' ? 0 : p === 'runnerUp' ? 1 : 2);
