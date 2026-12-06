import { Link } from 'react-router-dom';
import { useTournamentMatches } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import MatchRow from '../components/MatchRow';
import { downloadFixturesPdf } from '../lib/fixturesPdf';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

export default function TournamentMatchesPage() {
  const { tournament } = useTournamentContext();
  const { data: all, isLoading, error } = useTournamentMatches(tournament.id);
  const { user, role } = useAuth();
  const [group, setGroup] = useAgeGroupFilter(tournament, false);
  const data = all?.filter((m) => !group || m.ageGroupId === group);

  const canScore = (scorerId?: string) => role === 'ADMIN' || (!!user && scorerId === user.id);
  const groups = [
    { title: 'Live', items: data?.filter((m) => m.status === 'LIVE') ?? [] },
    { title: 'Upcoming', items: data?.filter((m) => m.status === 'SCHEDULED') ?? [] },
  ];
  const played = data?.filter((m) => m.status === 'FINAL').length ?? 0;

  return (
    <QueryState isLoading={isLoading} error={error}>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} allowAll />
      {(all?.length ?? 0) > 0 && (
        <div className="flex justify-end px-5 pt-3">
          <button type="button" className="btn-ghost" onClick={() => downloadFixturesPdf(tournament, all ?? [], group ?? null)}>
            Download fixtures PDF{group ? ` · ${tournament.ageGroups.find((g) => g.id === group)?.name ?? ''}` : ''}
          </button>
        </div>
      )}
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
      {played > 0 && (
        <p className="px-5 pb-6 pt-5 text-sm text-muted">
          {played} game{played === 1 ? '' : 's'} played. <Link to={`/t/${tournament.id}/results`} className="font-bold text-accent">See results</Link>
        </p>
      )}
    </QueryState>
  );
}
