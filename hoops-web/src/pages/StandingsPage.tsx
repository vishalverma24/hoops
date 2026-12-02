import clsx from 'clsx';
import { useStandings, useTournamentMatches } from '../api/hooks';
import type { Match, Standing } from '../api/types';
import { AgeGroupTabs, useAgeGroupFilter } from '../components/AgeGroupTabs';
import MatchRow from '../components/MatchRow';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

function Table({ rows }: { rows: Standing[] }) {
  const showWo = rows.some((s) => s.walkovers > 0);
  return (
    <div className="mx-3 overflow-x-auto md:mx-5">
      <table className="num w-full border-collapse text-sm">
        <caption className="sr-only">Standings</caption>
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
            <th className="w-8 px-1 py-2 text-left">#</th>
            <th className="px-1 py-2 text-left">Team</th>
            <th className="px-1 py-2 text-right">P</th>
            <th className="px-1 py-2 text-right">W</th>
            <th className="px-1 py-2 text-right">L</th>
            {showWo && <th className="px-1 py-2 text-right" title="Walkover wins">WO</th>}
            <th className="hidden px-1 py-2 text-right sm:table-cell">PF</th>
            <th className="hidden px-1 py-2 text-right sm:table-cell">PA</th>
            <th className="px-1 py-2 text-right" title="Points scored per game">PPG</th>
            <th className="px-1 py-2 text-right" title="+/- per game">+/-</th>
            <th className="px-1 py-2 text-right text-accent">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.teamId} className={clsx('border-t border-line', s.qualifies && 'shadow-[inset_3px_0_0_rgb(var(--success))]')}>
              <td className="py-3 pl-2 pr-1 text-muted">{s.rank}</td>
              <td className="px-1 py-3 font-bold">{s.teamName}</td>
              <td className="px-1 py-3 text-right">{s.played}</td>
              <td className="px-1 py-3 text-right">{s.won}</td>
              <td className="px-1 py-3 text-right">{s.lost}</td>
              {showWo && <td className="px-1 py-3 text-right">{s.walkovers}</td>}
              <td className="hidden px-1 py-3 text-right sm:table-cell">{s.pointsFor}</td>
              <td className="hidden px-1 py-3 text-right sm:table-cell">{s.pointsAgainst}</td>
              <td className="px-1 py-3 text-right">{s.ppg.toFixed(1)}</td>
              <td className={clsx('px-1 py-3 text-right font-bold', s.plusMinusPerGame >= 0 ? 'text-success' : 'text-live')}>
                {s.plusMinusPerGame > 0 ? `+${s.plusMinusPerGame.toFixed(1)}` : s.plusMinusPerGame < 0 ? `−${Math.abs(s.plusMinusPerGame).toFixed(1)}` : '0.0'}
              </td>
              <td className="px-1 py-3 text-right text-base font-extrabold">{s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Knockout rounds in order, each with its games. */
function Bracket({ matches }: { matches: Match[] }) {
  const knockout = matches.filter((m) => m.stage === 'KNOCKOUT');
  const rounds = [...new Set(knockout.map((m) => m.bracketRound ?? 1))].sort((a, b) => a - b);
  if (rounds.length === 0) return null;
  return (
    <>
      {rounds.map((r) => {
        const games = knockout.filter((m) => (m.bracketRound ?? 1) === r);
        return (
          <section key={r}>
            <SectionTitle>{games[0].round}</SectionTitle>
            <div className="grid gap-3 px-5 md:grid-cols-2">
              {games.map((m) => <MatchRow key={m.id} m={m} />)}
            </div>
          </section>
        );
      })}
    </>
  );
}

/** League: one table. League + Knockout: a table per pool, then the bracket. Knockout: the bracket only. */
export default function StandingsPage() {
  const { tournament } = useTournamentContext();
  const [group, setGroup] = useAgeGroupFilter(tournament, true);
  const standings = useStandings(tournament.id, group);
  const allMatches = useTournamentMatches(tournament.id);
  const matches = { ...allMatches, data: allMatches.data?.filter((m) => !group || m.ageGroupId === group) };
  const rows = standings.data ?? [];
  const pools = [...new Set(rows.map((s) => s.pool).filter((p): p is string => !!p))].sort();
  const isKnockout = tournament.format === 'KNOCKOUT';
  const hasBracket = (matches.data ?? []).some((m) => m.stage === 'KNOCKOUT');
  const qualifying = rows.filter((s) => s.qualifies).length;

  return (
    <div className="pt-2">
      <AgeGroupTabs tournament={tournament} value={group} onChange={setGroup} />
      <QueryState isLoading={standings.isLoading || matches.isLoading} error={standings.error ?? matches.error}>
        {!isKnockout && (
          <>
            {rows.length === 0 && <p className="px-5 pt-4 text-sm text-muted">The table appears once the fixtures are drawn.</p>}
            {pools.length > 0
              ? pools.map((p) => (
                  <section key={p}>
                    <SectionTitle>Pool {p}</SectionTitle>
                    <Table rows={rows.filter((s) => s.pool === p)} />
                  </section>
                ))
              : rows.length > 0 && <div className="pt-4"><Table rows={rows} /></div>}

            {rows.length > 0 && (
              <div className="card mx-5 mt-4 flex flex-col gap-1.5 p-3.5 text-xs text-muted">
                {qualifying > 0 && (
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-success" />
                    {pools.length > 1 ? `Top ${qualifying / pools.length} of each pool go to the quarter-final` : `Top ${qualifying} go to the quarter-final`}
                  </span>
                )}
                <span>Win {tournament.rules.pointsWin} · Loss {tournament.rules.pointsLoss} · Ties: points per game (PPG), then +/- per game</span>
                <span>Walkover (WO): +{tournament.rules.pointsWin} to the team that showed up; not counted as played</span>
              </div>
            )}
          </>
        )}

        {(isKnockout || hasBracket) && (
          <>
            {isKnockout && !hasBracket && <p className="px-5 pt-4 text-sm text-muted">The bracket appears once the fixtures are drawn.</p>}
            <Bracket matches={matches.data ?? []} />
          </>
        )}
      </QueryState>
    </div>
  );
}
