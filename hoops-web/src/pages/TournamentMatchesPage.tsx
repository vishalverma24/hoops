import { Link } from 'react-router-dom';
import { useTournamentMatches } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import MatchRow from '../components/MatchRow';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

export default function TournamentMatchesPage() {
  const { tournament } = useTournamentContext();
  const { data: all, isLoading, error } = useTournamentMatches(tournament.id);
  const { user, role } = useAuth();
  const [group, setGroup] = useAgeGroupFilter(tournament, false);
  const data = all?.filter((m) => !group || m.ageGroupId === group);

  const canScore = (scorerId?: string) => role === 'ADMIN' || (role === 'SCORER' && scorerId === user?.id);
  const groups = [
    { title: 'Live', items: data?.filter((m) => m.status === 'LIVE') ?? [] },
    { title: 'Upcoming', items: data?.filter((m) => m.status === 'SCHEDULED') ?? [] },
    { title: 'Results', items: [...(data?.filter((m) => m.status === 'FINAL') ?? [])].reverse() },
  ];

  return (
    <QueryState isLoading={isLoading} error={error}>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} allowAll />
      {data?.length === 0 && <p className="p-5 text-sm text-muted">No matches yet. The Admin publishes the schedule once registration closes.</p>}
      {groups.map((g) =>
        g.items.length === 0 ? null : (
          <section key={g.title}>
            <SectionTitle>{g.title}</SectionTitle>
            <div className="grid gap-3 px-5 md:grid-cols-2">
              {g.items.map((m) => (
                <MatchRow
                  key={m.id}
                  m={m}
                  action={
                    m.status !== 'FINAL' && canScore(m.scorerId) ? (
                      <Link to={`/t/${m.tournamentId}/m/${m.id}/score`} className="btn-primary px-3">Score</Link>
                    ) : undefined
                  }
                />
              ))}
            </div>
          </section>
        ),
      )}
    </QueryState>
  );
}
