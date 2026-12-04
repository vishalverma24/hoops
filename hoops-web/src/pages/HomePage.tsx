import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveMatches, useTournaments } from '../api/hooks';
import { FORMAT_LABEL, formatPrize } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import MatchRow from '../components/MatchRow';
import { QueryState, SectionTitle, StatusPill, tournamentPill } from '../components/ui';
import { formatDate, formatDateRange } from '../lib/scoring';

/** Entry point: every journey starts by picking a tournament. */
export default function HomePage() {
  const tournaments = useTournaments();
  const live = useLiveMatches();
  const { role } = useAuth();
  const [q, setQ] = useState('');

  const filtered = useMemo(
    () => (tournaments.data ?? []).filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())),
    [tournaments.data, q],
  );
  const open = filtered.filter((t) => t.registrationOpen);
  const rest = filtered.filter((t) => !t.registrationOpen);

  return (
    <div>
      <div className="flex items-center gap-3 px-5 pt-5">
        <label htmlFor="search" className="sr-only">Search tournaments</label>
        <input id="search" className="input rounded-full px-5" placeholder="Search tournaments" value={q} onChange={(e) => setQ(e.target.value)} />
        {role === 'ADMIN' && <Link to="/admin/t/new" className="btn-primary shrink-0">New tournament</Link>}
      </div>

      {(live.data?.length ?? 0) > 0 && (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-live" />Live now</span>
          </SectionTitle>
          <div className="grid gap-3 px-5 md:grid-cols-2">
            {live.data!.map((m) => <MatchRow key={m.id} m={m} showTournament />)}
          </div>
        </>
      )}

      <QueryState isLoading={tournaments.isLoading} error={tournaments.error}>
        {open.length > 0 && (
          <>
            <SectionTitle>Registration open</SectionTitle>
            <TournamentList items={open} showRegister={role === 'PLAYER' || role === 'SCORER' || role === 'VIEWER'} />
          </>
        )}
        <SectionTitle>All tournaments</SectionTitle>
        <TournamentList items={rest} />
        {filtered.length === 0 && <p className="px-5 text-sm text-muted">No tournaments match “{q}”.</p>}
      </QueryState>
    </div>
  );
}

function TournamentList({ items, showRegister }: { items: ReturnType<typeof useTournaments>['data']; showRegister?: boolean }) {
  return (
    <div className="grid gap-2.5 px-5 md:grid-cols-2 lg:grid-cols-3">
      {items?.map((t) => (
        <div key={t.id} className="card flex flex-col">
          <Link to={`/t/${t.id}`} className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-raised/50">
            <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-accent-soft font-extrabold text-accent">
              {t.shortCode}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-bold">{t.name}</span>
              <span className="text-[13px] text-muted">
                {t.gameType === 'HALF_COURT' ? '3x3 · ' : ''}{FORMAT_LABEL[t.format]} · {formatDateRange(t.startDate, t.endDate)}
              </span>
              {(t.prizePool || t.ageGroups.length > 0) && (
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  {!!t.prizePool && (
                    <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-extrabold text-gold">🏆 {formatPrize(t.prizePool)} prize pool</span>
                  )}
                  {t.ageGroups.map((g) => (
                    <span key={g.id} className="rounded-full bg-raised px-2 py-0.5 text-xs font-semibold text-ink">{g.name}</span>
                  ))}
                </span>
              )}
            </div>
            <StatusPill status={tournamentPill(t)} label={t.registrationOpen ? 'Open' : undefined} />
          </Link>
          {showRegister && (
            <Link to={`/t/${t.id}/register`} className="border-t border-line px-4 py-3 text-center text-sm font-extrabold text-accent hover:bg-raised/50">
              Register{t.registrationDeadline ? ` · closes ${formatDate(t.registrationDeadline)}` : ''}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
