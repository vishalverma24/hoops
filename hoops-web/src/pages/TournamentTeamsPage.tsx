import { useTournamentTeams } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, StatusPill } from '../components/ui';

export default function TournamentTeamsPage() {
  const { tournament } = useTournamentContext();
  const { data, isLoading, error } = useTournamentTeams(tournament.id);
  const { role } = useAuth();
  // Viewers see approved teams only; Admin sees pending ones too.
  const teams = (data ?? []).filter((t) => role === 'ADMIN' || t.status === 'APPROVED');

  return (
    <QueryState isLoading={isLoading} error={error}>
      <div className="grid gap-2.5 p-5 md:grid-cols-2 lg:grid-cols-3">
        {teams.map((t) => (
          <div key={t.id} className="card flex items-center gap-3.5 px-4 py-3.5">
            <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised font-extrabold">{t.shortCode}</div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-bold">{t.name}</span>
              <span className="text-[13px] text-muted">Captain {t.captainName} · {t.playerCount} players</span>
            </div>
            {t.status !== 'APPROVED' && <StatusPill status={t.status} />}
          </div>
        ))}
        {teams.length === 0 && <p className="text-sm text-muted">No teams yet{tournament.registrationOpen ? ' — registration is open.' : '.'}</p>}
      </div>
    </QueryState>
  );
}
