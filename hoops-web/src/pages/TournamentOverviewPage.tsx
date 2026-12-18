import { Link } from 'react-router-dom';
import { useBranding, useTournamentMatches, useTournamentResults, useTournamentScorers } from '../api/hooks';
import { FORMAT_LABEL, GAME_TYPE_LABEL, ageGroupLabel, formatPrize } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import MatchRow from '../components/MatchRow';
import { Podium } from '../components/Podium';
import { useTournamentContext } from '../components/TournamentLayout';
import { SectionTitle, StatusPill } from '../components/ui';
import { formatDate, formatDateRange } from '../lib/scoring';

export default function TournamentOverviewPage() {
  const { tournament: t, myRegistrations } = useTournamentContext();
  const canAddGroup = t.ageGroups.length > 0 && myRegistrations.length > 0 && myRegistrations.length < 2;
  const { role } = useAuth();
  const matches = useTournamentMatches(t.id);
  const scorers = useTournamentScorers(t.id);
  const results = useTournamentResults(t.id);
  const sponsors = useBranding(t.id).data?.sponsors ?? [];
  const decided = (results.data ?? []).filter((r) => r.champion);
  const live = matches.data?.filter((m) => m.status === 'LIVE') ?? [];
  const next = matches.data?.filter((m) => m.status === 'SCHEDULED').slice(0, 3) ?? [];

  const facts: [string, string][] = [
    ['Court', GAME_TYPE_LABEL[t.gameType]],
    ['Format', t.ageGroups.length
      ? t.ageGroups.map((g) => `${g.name}: ${g.format ? FORMAT_LABEL[g.format] : 'after registration'}`).join(' · ')
      : t.status === 'PUBLISHED' && t.registrationOpen ? 'Decided after registration' : FORMAT_LABEL[t.format]],
    ['Dates', formatDateRange(t.startDate, t.endDate)],
    ['Venue', t.venue],
    ['Courts', String(t.courts ?? 2)],
    ...(t.ageGroups.length
      ? ([['Age groups', t.ageGroups.map((g) => ageGroupLabel(g)).join(' · ')]] as [string, string][])
      : []),
    ...(t.prizePool ? ([['Prize pool', formatPrize(t.prizePool)]] as [string, string][]) : []),
    ['Teams', t.ageGroups.length
      ? t.ageGroups.map((g) => `${g.name} ${g.teamCount ?? 0}/${g.maxTeams ?? t.maxTeams}`).join(' · ')
      : `${t.teamCount} of ${t.maxTeams}`],
    ['Game', t.rules.periods === 1 ? `${t.rules.periodMinutes} min` : `${t.rules.periods} × ${t.rules.periodMinutes} min`],
    ['Points', `Win ${t.rules.pointsWin} · Loss ${t.rules.pointsLoss}`],
    ['Roster', `Up to ${t.rules.maxPlayers} players per team`],
    ...(t.registrationDeadline ? ([['Registration closes', formatDate(t.registrationDeadline)]] as [string, string][]) : []),
  ];

  return (
    <div>
      {/* Registration call to action */}
      {t.registrationOpen && (
        <div className="card mx-5 mt-5 flex flex-wrap items-center justify-between gap-3 border-accent/40 bg-accent-soft p-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-base font-extrabold">Registration is open</span>
            <span className="text-[13px] text-muted">{t.ageGroups.length ? `${t.ageGroups.length} age groups` : `${t.maxTeams - t.teamCount} team spots left`}{t.registrationDeadline ? ` · closes ${formatDate(t.registrationDeadline)}` : ''}</span>
          </div>
          {(role === 'PLAYER' || role === 'SCORER') && myRegistrations.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {myRegistrations.map((r) => (
                <StatusPill key={r.id} status={r.status}
                  label={`${r.teamName}${r.ageGroupName ? ` · ${r.ageGroupName}` : ''} · ${r.status.toLowerCase()}`} />
              ))}
              {canAddGroup && <Link to={`/t/${t.id}/register`} className="btn-ghost">Register in another age group</Link>}
            </div>
          ) : role === 'PLAYER' || role === 'SCORER' ? (
            <Link to={`/t/${t.id}/register`} className="btn-primary">Register</Link>
          ) : role === 'VIEWER' ? (
            <Link to="/login" state={{ from: `/t/${t.id}/register` }} className="btn-primary">Sign in to register</Link>
          ) : null}
        </div>
      )}

      {decided.length > 0 && (
        <>
          <SectionTitle action={<Link to="results" className="text-[13px] font-bold text-accent">All results</Link>}>Winners</SectionTitle>
          <Podium results={decided} tournamentId={t.id} />
        </>
      )}

      {live.length > 0 && (
        <>
          <SectionTitle>Live now</SectionTitle>
          <div className="grid gap-3 px-5 md:grid-cols-2">{live.map((m) => <MatchRow key={m.id} m={m} />)}</div>
        </>
      )}

      <SectionTitle action={<Link to="matches" className="text-[13px] font-bold text-accent">All matches</Link>}>Next up</SectionTitle>
      <div className="grid gap-3 px-5 md:grid-cols-2">
        {next.map((m) => <MatchRow key={m.id} m={m} />)}
        {matches.data && next.length === 0 && <p className="text-sm text-muted">The schedule hasn't been published yet.</p>}
      </div>

      <SectionTitle>About</SectionTitle>
      <dl className="card mx-5 grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5">
            <dt className="text-xs font-semibold text-muted">{k}</dt>
            <dd className="text-sm font-bold">{v}</dd>
          </div>
        ))}
      </dl>

      {role === 'ADMIN' && (<>
      <SectionTitle>Scorers · admin only</SectionTitle>
      <div className="card mx-5 mb-6 p-4">
        {scorers.data && scorers.data.length === 0 ? (
          <p className="text-sm text-muted">No scorers added yet.</p>
        ) : (
          <ul className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {(scorers.data ?? []).map((s) => {
              const total = matches.data?.filter((m) => m.scorerId === s.id).length ?? 0;
              const left = matches.data?.filter((m) => m.scorerId === s.id && m.status !== 'FINAL').length ?? 0;
              return (
                <li key={s.id} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-extrabold text-accent">
                    {s.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{s.name}</p>
                    <p className="text-xs text-muted">
                      {total === 0 ? 'No matches yet' : `${total} match${total === 1 ? '' : 'es'}${left ? ` · ${left} to go` : ''}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </>)}

      {sponsors.length > 0 && (
        <>
          <SectionTitle>Sponsors &amp; partners</SectionTitle>
          <ul className="flex flex-wrap items-center gap-3 px-5 pb-8">
            {sponsors.map((src, i) => (
              <li key={i} className="flex h-20 w-36 items-center justify-center rounded-card border border-line bg-surface p-2.5">
                <img src={src} alt={`Sponsor ${i + 1}`} loading="lazy" className="max-h-full max-w-full object-contain" />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
