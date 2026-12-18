import { useTournamentPlayers } from '../api/hooks';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import { PlayerStatsTable } from '../components/StatTables';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

/** Player stats for the tournament, one category at a time: only categories where the Admin turned them on. */
export default function TournamentStatsPage() {
  const { tournament: full } = useTournamentContext();
  const tournament = { ...full, ageGroups: full.ageGroups.filter((g) => g.playerStats) };
  const [group, setGroup] = useAgeGroupFilter(tournament, true);
  const players = useTournamentPlayers(tournament.id, group, tournament.ageGroups.length > 0);
  if (tournament.ageGroups.length === 0) {
    return <p className="px-5 py-6 text-sm text-muted">Player stats aren't kept in this tournament.</p>;
  }
  return (
    <>
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} />
      <SectionTitle>Player stats</SectionTitle>
      <QueryState isLoading={players.isLoading} error={players.error}>
        <PlayerStatsTable rows={players.data ?? []} caption="Player stats" fouls={tournament.gameType !== 'HALF_COURT'} />
        <p className="px-5 pb-6 pt-3 text-xs text-muted">Live and finished games. Tap a column to sort, a player for their stats across every tournament.</p>
      </QueryState>
    </>
  );
}
