import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMyRegistrations, useRegister, useTournament, useTournamentTeams } from '../api/hooks';
import type { RegistrationMode } from '../api/types';
import { BackHeader, QueryState, StatusPill } from '../components/ui';
import { formatDate } from '../lib/scoring';

const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

export default function RegisterPage() {
  const { tournamentId = '' } = useParams();
  const tournament = useTournament(tournamentId);
  const teams = useTournamentTeams(tournamentId);
  const regs = useMyRegistrations();
  const register = useRegister(tournamentId);

  const [mode, setMode] = useState<RegistrationMode>('CREATE_TEAM');
  const [teamName, setTeamName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [teamId, setTeamId] = useState('');
  const [jerseyNo, setJerseyNo] = useState('');
  const [position, setPosition] = useState('PG');

  const t = tournament.data;
  const existing = regs.data?.find((r) => r.tournamentId === tournamentId && r.status !== 'REJECTED');
  const joinable = (teams.data ?? []).filter((x) => x.status === 'APPROVED');
  const full = !!t && t.teamCount >= t.maxTeams;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    register.mutate({
      mode,
      teamName: mode === 'CREATE_TEAM' ? teamName.trim() : undefined,
      shortCode: mode === 'CREATE_TEAM' ? shortCode.trim() : undefined,
      teamId: mode === 'JOIN_TEAM' ? teamId : undefined,
      jerseyNo: jerseyNo ? Number(jerseyNo) : undefined,
      position,
    });
  }

  const done = register.data ?? existing;

  return (
    <QueryState isLoading={tournament.isLoading || regs.isLoading} error={tournament.error}>
      {t && (
        <div className="mx-auto max-w-xl">
          <BackHeader to={`/t/${t.id}`} title={`Register · ${t.name}`} subtitle={t.registrationDeadline ? `Closes ${formatDate(t.registrationDeadline)}` : undefined} />

          {done ? (
            <div className="card m-5 flex flex-col items-start gap-3 p-5">
              <StatusPill status={done.status} />
              <h2 className="text-lg font-extrabold">
                {done.mode === 'CREATE_TEAM' ? `${done.teamName} is registered` : `Request sent to ${done.teamName}`}
              </h2>
              <p className="text-sm text-muted">
                {done.status === 'APPROVED'
                  ? 'You are in. Check your team page for the schedule.'
                  : done.mode === 'CREATE_TEAM'
                    ? "The Admin reviews new teams. You'll be the captain once it's approved, and can then invite players."
                    : 'The team captain approves join requests. You will see the status under My tournaments.'}
              </p>
              <div className="flex gap-2">
                <Link to="/me" className="btn-primary">My tournaments</Link>
                <Link to={`/t/${t.id}`} className="btn-ghost">Back to tournament</Link>
              </div>
            </div>
          ) : !t.registrationOpen ? (
            <p className="card m-5 p-5 text-sm font-semibold">Registration for this tournament is closed.</p>
          ) : (
            <form onSubmit={onSubmit} className="flex flex-col gap-5 p-5">
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="section-title mb-2">How are you joining?</legend>
                {(['CREATE_TEAM', 'JOIN_TEAM'] as const).map((m) => (
                  <label
                    key={m}
                    className={clsx(
                      'card flex cursor-pointer flex-col gap-1 p-4',
                      mode === m ? 'border-2 border-accent bg-accent-soft' : '',
                      m === 'CREATE_TEAM' && full && 'opacity-50',
                    )}
                  >
                    <input type="radio" name="mode" value={m} checked={mode === m} disabled={m === 'CREATE_TEAM' && full} onChange={() => setMode(m)} className="sr-only" />
                    <span className="text-[15px] font-extrabold">{m === 'CREATE_TEAM' ? 'Create a team' : 'Join a team'}</span>
                    <span className="text-xs text-muted">
                      {m === 'CREATE_TEAM' ? (full ? 'No team spots left' : "You'll be the captain") : `${joinable.length} teams registered`}
                    </span>
                  </label>
                ))}
              </fieldset>

              {mode === 'CREATE_TEAM' ? (
                <div className="grid grid-cols-[1fr_96px] gap-3">
                  <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                    Team name
                    <input className="input" required minLength={3} maxLength={40} value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Riverside Rockets" />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                    Short code
                    <input className="input uppercase" required maxLength={3} value={shortCode} onChange={(e) => setShortCode(e.target.value)} placeholder="RR" />
                  </label>
                </div>
              ) : (
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Team
                  <select className="input" required value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                    <option value="" disabled>Pick a team</option>
                    {joinable.map((x) => (
                      <option key={x.id} value={x.id}>{x.name} · captain {x.captainName} · {x.playerCount}/{t.rules.maxPlayers}</option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Preferred jersey #
                  <input className="input" type="number" min={0} max={99} value={jerseyNo} onChange={(e) => setJerseyNo(e.target.value)} placeholder="23" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Position
                  <select className="input" value={position} onChange={(e) => setPosition(e.target.value)}>
                    {POSITIONS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
              </div>

              {register.error && <p role="alert" className="text-sm font-semibold text-live">Couldn't register. {(register.error as Error).message}</p>}
              <button className="btn-primary" disabled={register.isPending}>
                {register.isPending ? 'Sending…' : mode === 'CREATE_TEAM' ? 'Register team' : 'Send join request'}
              </button>
            </form>
          )}
        </div>
      )}
    </QueryState>
  );
}
