import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { perGame, type BoxScore, type StatLine, type TeamBox } from '../api/types';

/** A player's name (the jersey has its own column), linking to their stats everywhere when we know who they are. */
export function PlayerLink({ line, className }: { line: StatLine; className?: string }) {
  const label = line.name;
  return line.playerKey ? (
    <Link to={`/players/${line.playerKey}`} className={clsx('hover:text-accent hover:underline', className)}>{label}</Link>
  ) : (
    <span className={className}>{label}</span>
  );
}

const BOX_COLS: { key: keyof StatLine; label: string; title: string }[] = [
  { key: 'points', label: 'PTS', title: 'Points' },
  { key: 'ones', label: '1P', title: '1-point baskets' },
  { key: 'twos', label: '2P', title: '2-point baskets' },
  { key: 'threes', label: '3P', title: '3-point baskets' },
  { key: 'fouls', label: 'PF', title: 'Fouls' },
];

/** fouls: false in 3x3, where only team fouls are kept. */
function TeamTable({ box, side, fouls }: { box: TeamBox; side: 'home' | 'away'; fouls: boolean }) {
  const cols = BOX_COLS.filter((c) => fouls || c.key !== 'fouls');
  const rows = [...box.players, ...(hasAny(box.teamOnly) ? [box.teamOnly] : [])];
  return (
    <div className="overflow-x-auto">
      <table className="num w-full min-w-[360px] border-collapse text-sm">
        <caption className={clsx('px-1 pb-2 text-left text-[15px] font-extrabold', side === 'home' ? 'text-home' : 'text-away')}>{box.teamName}</caption>
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
            <th className="w-10 px-1 py-2 text-left" title="Jersey number">No.</th>
            <th className="px-1 py-2 text-left">Player</th>
            {cols.map((c) => <th key={c.key} className="px-1 py-2 text-right" title={c.title}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.memberId ?? r.name} className="border-t border-line">
              <td className="px-1 py-2.5 font-extrabold text-muted">{r.memberId && r.jerseyNo != null ? r.jerseyNo : ''}</td>
              <td className="px-1 py-2.5 font-semibold">{r.memberId ? <PlayerLink line={r} /> : <span className="text-muted">Team (no player)</span>}</td>
              {cols.map((c) => (
                <td key={c.key} className={clsx('px-1 py-2.5 text-right', c.key === 'points' && 'font-extrabold')}>{r[c.key] as number}</td>
              ))}
            </tr>
          ))}
          <tr className="border-t-2 border-line font-extrabold">
            <td className="px-1 py-2.5" />
            <td className="px-1 py-2.5">Totals</td>
            {cols.map((c) => <td key={c.key} className="px-1 py-2.5 text-right">{box.totals[c.key] as number}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const hasAny = (l: StatLine) => BOX_COLS.some((c) => (l[c.key] as number) > 0);

/** Both teams' players in one game. */
export function BoxScoreTables({ box, fouls = true }: { box: BoxScore; fouls?: boolean }) {
  return (
    <div className="flex flex-col gap-6 px-5">
      <TeamTable box={box.home} side="home" fouls={fouls} />
      <TeamTable box={box.away} side="away" fouls={fouls} />
    </div>
  );
}

type SortKey = 'points' | 'ppg' | 'ones' | 'twos' | 'threes' | 'fouls' | 'games';
const ALL_STAT_COLS: { key: SortKey; label: string; title: string }[] = [
  { key: 'games', label: 'GP', title: 'Games played' },
  { key: 'points', label: 'PTS', title: 'Points' },
  { key: 'ppg', label: 'PPG', title: 'Points per game' },
  { key: 'ones', label: '1P', title: '1-point baskets' },
  { key: 'twos', label: '2P', title: '2-point baskets' },
  { key: 'threes', label: '3P', title: '3-point baskets' },
  { key: 'fouls', label: 'PF', title: 'Fouls' },
];
const valueOf = (l: StatLine, k: SortKey) => (k === 'ppg' ? (l.games ? l.points / l.games : 0) : l[k]);

/** Players with their totals; tap a column to sort. */
export function PlayerStatsTable({ rows, showTeam = true, caption, fouls = true }: { rows: StatLine[]; showTeam?: boolean; caption?: string; fouls?: boolean }) {
  const STAT_COLS = ALL_STAT_COLS.filter((c) => fouls || c.key !== 'fouls');
  const [sort, setSort] = useState<SortKey>('points');
  const sorted = [...rows].sort((a, b) => valueOf(b, sort) - valueOf(a, sort) || a.name.localeCompare(b.name));
  return (
    <div className="overflow-x-auto px-3 md:px-5">
      <table className="num w-full min-w-[440px] border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
            <th className="w-8 px-1 py-2 text-left" title="Rank">Rk</th>
            <th className="w-10 px-1 py-2 text-left" title="Jersey number">No.</th>
            <th className="px-1 py-2 text-left">Player</th>
            {showTeam && <th className="px-1 py-2 text-left">Team</th>}
            {STAT_COLS.map((c) => (
              <th key={c.key} className="px-1 py-2 text-right" title={c.title} aria-sort={sort === c.key ? 'descending' : undefined}>
                <button type="button" onClick={() => setSort(c.key)} className={clsx('font-bold uppercase', sort === c.key ? 'text-accent' : 'hover:text-ink')}>
                  {c.label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={r.memberId ?? `${r.name}-${i}`} className="border-t border-line">
              <td className="px-1 py-2.5 text-muted">{i + 1}</td>
              <td className="px-1 py-2.5 font-extrabold text-muted">{r.jerseyNo ?? ''}</td>
              <td className="px-1 py-2.5 font-semibold"><PlayerLink line={r} /></td>
              {showTeam && <td className="px-1 py-2.5 text-muted">{r.teamName}</td>}
              {STAT_COLS.map((c) => (
                <td key={c.key} className={clsx('px-1 py-2.5 text-right', sort === c.key && 'font-extrabold text-ink')}>
                  {c.key === 'ppg' ? perGame(r.points, r.games) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr><td colSpan={STAT_COLS.length + 4} className="px-1 py-4 text-muted">No player stats yet. They appear once scorers record baskets by player.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
