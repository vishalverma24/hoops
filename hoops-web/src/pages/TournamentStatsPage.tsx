import { useTournamentPlayers } from '../api/hooks';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import { PlayerStatsTable } from '../components/StatTables';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

/** Player stats for the tournament, one category at a time. */
export default function TournamentStatsPage() {
  const { tournament } = useTournamentContext();
  const [group, setGroup] = useAgeGroupFilter(tournament, true);
  const players = useTournamentPlayers(tournament.id, group);
  return (
    <>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} />
      <SectionTitle>Player stats</SectionTitle>
      <QueryState isLoading={players.isLoading} error={players.error}>
        <PlayerStatsTable rows={players.data ?? []} caption="Player stats" />
        <p className="px-5 pb-6 pt-3 text-xs text-muted">Live and finished games. Tap a column to sort, a player for their stats across every tournament.</p>
      </QueryState>
    </>
  );
}
