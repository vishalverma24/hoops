import clsx from 'clsx';
import { useStandings } from '../api/hooks';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState } from '../components/ui';

export default function StandingsPage() {
  const { tournament } = useTournamentContext();
  const standings = useStandings(tournament.id);

  return (
    <div className="pt-4">

      <QueryState isLoading={standings.isLoading} error={standings.error}>
        {standings.data?.length === 0 && <p className="px-5 pb-2 text-sm text-muted">Standings appear after the first result.</p>}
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
                <th className="hidden px-1 py-2 text-right sm:table-cell">PF</th>
                <th className="hidden px-1 py-2 text-right sm:table-cell">PA</th>
                <th className="px-1 py-2 text-right">Diff</th>
                <th className="px-1 py-2 text-right text-accent">Pts</th>
              </tr>
            </thead>
            <tbody>
              {standings.data?.map((s) => (
                <tr key={s.teamId} className={clsx('border-t border-line', s.qualifies && 'shadow-[inset_3px_0_0_rgb(var(--success))]')}>
                  <td className="py-3 pl-2 pr-1 text-muted">{s.rank}</td>
                  <td className="px-1 py-3 font-bold">{s.teamName}</td>
                  <td className="px-1 py-3 text-right">{s.played}</td>
                  <td className="px-1 py-3 text-right">{s.won}</td>
                  <td className="px-1 py-3 text-right">{s.lost}</td>
                  <td className="hidden px-1 py-3 text-right sm:table-cell">{s.pointsFor}</td>
                  <td className="hidden px-1 py-3 text-right sm:table-cell">{s.pointsAgainst}</td>
                  <td className={clsx('px-1 py-3 text-right font-bold', s.diff >= 0 ? 'text-success' : 'text-live')}>
                    {s.diff > 0 ? `+${s.diff}` : s.diff < 0 ? `−${Math.abs(s.diff)}` : '0'}
                  </td>
                  <td className="px-1 py-3 text-right text-base font-extrabold">{s.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card mx-5 mt-4 flex flex-col gap-1.5 p-3.5 text-xs text-muted">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-success" />Top 4 qualify for playoffs</span>
          <span>Win {tournament.rules.pointsWin} pts · Loss {tournament.rules.pointsLoss} pt · Ties broken by head-to-head, then point difference</span>
        </div>
      </QueryState>
    </div>
  );
}
