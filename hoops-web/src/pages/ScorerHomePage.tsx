import { Link } from 'react-router-dom';
import { useScorerMatches } from '../api/hooks';
import type { Match } from '../api/types';
import MatchRow from '../components/MatchRow';
import { QueryState, SectionTitle } from '../components/ui';

/** Every match assigned to this scorer, grouped by tournament. */
export default function ScorerHomePage() {
  const { data, isLoading, error } = useScorerMatches();

  const byTournament = new Map<string, { name: string; matches: Match[] }>();
  for (const m of data ?? []) {
    const g = byTournament.get(m.tournamentId) ?? { name: m.tournamentName, matches: [] };
    g.matches.push(m);
    byTournament.set(m.tournamentId, g);
  }

  return (
    <div>
      <div className="px-5 pt-5">
        <h1 className="text-2xl font-extrabold">My matches</h1>
        <p className="text-sm text-muted">
          {data ? `${data.length} assigned across ${byTournament.size} tournament${byTournament.size === 1 ? '' : 's'}` : ' '}
        </p>
      </div>
      <QueryState isLoading={isLoading} error={error}>
        {data?.length === 0 && <p className="card m-5 p-5 text-sm">No matches to score right now. You'll see a match here once the Admin assigns you to it and publishes the fixtures.</p>}
        {[...byTournament.entries()].map(([tid, g]) => (
          <section key={tid}>
            <SectionTitle action={<Link to={`/t/${tid}`} className="text-[13px] font-bold text-accent">Open tournament</Link>}>{g.name}</SectionTitle>
            <div className="grid gap-3 px-5 md:grid-cols-2">
              {g.matches.map((m) => (
                <MatchRow
                  key={m.id}
                  m={m}
                  action={
                    <Link to={`/t/${tid}/m/${m.id}/score`} className="btn-primary px-3">
                      {m.status === 'LIVE' ? 'Resume' : 'Start'}
                    </Link>
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </QueryState>
    </div>
  );
}
