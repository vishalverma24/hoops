import { useTournamentMatches, useTournamentResults } from '../api/hooks';
import { isFinal } from '../api/types';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import MatchRow from '../components/MatchRow';
import { Podium } from '../components/Podium';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

/** One place for results: champion and runner-up of each competition, then every finished game (Final first). */
export default function TournamentResultsPage() {
  const { tournament } = useTournamentContext();
  const results = useTournamentResults(tournament.id);
  const matches = useTournamentMatches(tournament.id);
  const [group, setGroup] = useAgeGroupFilter(tournament, false);
  const podium = (results.data ?? []).filter((r) => !group || r.ageGroupId === group);
  const finished = [...(matches.data ?? []).filter((m) => m.status === 'FINAL' && (!group || m.ageGroupId === group))]
    .reverse()
    .sort((a, b) => Number(isFinal(b)) - Number(isFinal(a)));

  return (
    <QueryState isLoading={results.isLoading || matches.isLoading} error={results.error ?? matches.error}>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} allowAll />
      {podium.length > 0 && (
        <>
          <SectionTitle>Winners</SectionTitle>
          <Podium results={podium} tournamentId={tournament.id} />
        </>
      )}
      <SectionTitle>Finished games</SectionTitle>
      <div className="grid gap-3 px-5 pb-6 md:grid-cols-2">
        {finished.map((m) => <MatchRow key={m.id} m={m} />)}
        {finished.length === 0 && <p className="text-sm text-muted">No results yet.</p>}
      </div>
    </QueryState>
  );
}
