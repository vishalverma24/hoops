import { Link, useParams } from 'react-router-dom';
import { usePlayerProfile } from '../api/hooks';
import { jerseyLabel, perGame, type PlayerProfile } from '../api/types';
import { PlayerStatsTable } from '../components/StatTables';
import { BackHeader, QueryState, SectionTitle } from '../components/ui';

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card flex flex-col items-center gap-0.5 px-3 py-3">
      <span className="num text-2xl font-extrabold">{value}</span>
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</span>
    </div>
  );
}

/** A player's stats across every team and tournament (matched by their email). embedded: inside the Profile page. */
export function Profile({ p, mine, embedded }: { p: PlayerProfile; mine?: boolean; embedded?: boolean }) {
  const c = p.career;
  const jersey = jerseyLabel(p.tournaments.map((s) => s.line.jerseyNo));
  const seasons = p.tournaments.map((s) => ({ ...s.line, name: `${s.tournamentName}${s.category ? ` · ${s.category}` : ''}`, playerKey: null }));
  return (
    <>
      {!embedded && (
        <BackHeader
          title={`${jersey ? `${jersey} ` : ''}${p.name}`}
          subtitle={[jersey ? `Jersey ${jersey}` : null, mine ? 'Your stats in every tournament' : `${p.tournaments.length} tournament${p.tournaments.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
        />
      )}
      <div className="grid grid-cols-3 gap-2.5 px-5 pt-4 sm:grid-cols-6">
        <Tile label="Games" value={c.games} />
        <Tile label="Points" value={c.points} />
        <Tile label="PPG" value={perGame(c.points, c.games)} />
        <Tile label="3-pointers" value={c.threes} />
        <Tile label="2-pointers" value={c.twos} />
        <Tile label="Fouls" value={c.fouls} />
      </div>
      <SectionTitle>By tournament</SectionTitle>
      <PlayerStatsTable rows={seasons} showTeam caption="Stats by tournament" />
      <SectionTitle>Games</SectionTitle>
      <div className="overflow-x-auto px-3 pb-8 md:px-5">
        <table className="num w-full min-w-[480px] border-collapse text-sm">
          <caption className="sr-only">Game log</caption>
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
              <th className="px-1 py-2 text-left">Game</th>
              <th className="px-1 py-2 text-left">Result</th>
              <th className="px-1 py-2 text-right">PTS</th>
              <th className="px-1 py-2 text-right" title="1-point baskets">1P</th>
              <th className="px-1 py-2 text-right" title="2-point baskets">2P</th>
              <th className="px-1 py-2 text-right" title="3-point baskets">3P</th>
              <th className="px-1 py-2 text-right" title="Fouls">PF</th>
            </tr>
          </thead>
          <tbody>
            {p.games.map((g) => (
              <tr key={g.matchId} className="border-t border-line">
                <td className="px-1 py-2.5">
                  <Link to={`/t/${g.tournamentId}/m/${g.matchId}`} className="font-semibold hover:text-accent">vs {g.opponent}</Link>
                  <span className="block text-xs text-muted">{g.tournamentName} · {g.round}</span>
                </td>
                <td className={g.result.startsWith('W') ? 'px-1 py-2.5 font-bold text-success' : g.result.startsWith('L') ? 'px-1 py-2.5 text-muted' : 'px-1 py-2.5 font-bold text-live'}>{g.result}</td>
                <td className="px-1 py-2.5 text-right font-extrabold">{g.line.points}</td>
                <td className="px-1 py-2.5 text-right">{g.line.ones}</td>
                <td className="px-1 py-2.5 text-right">{g.line.twos}</td>
                <td className="px-1 py-2.5 text-right">{g.line.threes}</td>
                <td className="px-1 py-2.5 text-right">{g.line.fouls}</td>
              </tr>
            ))}
            {p.games.length === 0 && <tr><td colSpan={7} className="px-1 py-4 text-muted">No games played yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** /players/:key — anyone can see a player's stats. */
export default function PlayerPage() {
  const { key = '' } = useParams();
  const q = usePlayerProfile(key);
  return (
    <QueryState isLoading={q.isLoading} error={q.error}>
      {q.data && <Profile p={q.data} />}
    </QueryState>
  );
}
