import { Link } from 'react-router-dom';
import { useMyRegistrations } from '../api/hooks';
import { QueryState, SectionTitle, StatusPill } from '../components/ui';

/** A player's registrations across tournaments. Each one leads into that tournament. */
export default function MyTournamentsPage() {
  const { data, isLoading, error } = useMyRegistrations();

  return (
    <div>
      <SectionTitle action={<Link to="/" className="text-[13px] font-bold text-accent">Find a tournament</Link>}>My tournaments</SectionTitle>
      <QueryState isLoading={isLoading} error={error}>
        <div className="grid gap-2.5 px-5 md:grid-cols-2">
          {data?.map((r) => (
            <Link
              key={r.id}
              to={r.status === 'APPROVED' ? `/t/${r.tournamentId}/team` : `/t/${r.tournamentId}`}
              className="card flex items-center gap-3.5 px-4 py-3.5 hover:border-accent"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-bold">{r.tournamentName}</span>
                <span className="text-[13px] text-muted">
                  {r.teamName} · {r.mode === 'CREATE_TEAM' ? 'captain' : 'player'}
                </span>
              </div>
              <StatusPill status={r.status} />
            </Link>
          ))}
          {data?.length === 0 && (
            <div className="card flex flex-col items-start gap-3 p-5">
              <p className="text-sm font-semibold">You haven't registered for a tournament yet.</p>
              <Link to="/" className="btn-primary">Browse tournaments</Link>
            </div>
          )}
        </div>
      </QueryState>
    </div>
  );
}
