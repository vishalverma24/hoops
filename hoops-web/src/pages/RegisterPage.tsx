import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMyRegistrations, useRegister, useTournament, useTournamentTeams } from '../api/hooks';
import { ageGroupLabel, ageGroupRule, fitsAgeGroup } from '../api/types';
import { BackHeader, QueryState, StatusPill } from '../components/ui';
import { formatDate } from '../lib/scoring';

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];
/** Same rule as the API: optional +, then 7–20 digits, spaces, dashes or brackets. */
export const PHONE_PATTERN = '\\+?[0-9 ()\\-]{7,20}';

export default function RegisterPage() {
  const { tournamentId = '' } = useParams();
  const tournament = useTournament(tournamentId);
  const regs = useMyRegistrations();
  const register = useRegister(tournamentId);
  const teams = useTournamentTeams(tournamentId);

  const [teamName, setTeamName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [jerseyNo, setJerseyNo] = useState('');
  const [position, setPosition] = useState('');
  const [groupId, setGroupId] = useState('');

  const t = tournament.data;
  const existing = regs.data?.find((r) => r.tournamentId === tournamentId && r.status !== 'REJECTED');
  const hasGroups = !!t && t.ageGroups.length > 0;
  const group = t?.ageGroups.find((g) => g.id === groupId);
  const approvedIn = (id: string | null) =>
    (teams.data ?? []).filter((x) => x.status === 'APPROVED' && (x.ageGroupId ?? null) === id).length;
  const full = !!t && (hasGroups ? !!group && approvedIn(group.id) >= t.maxTeams : t.teamCount >= t.maxTeams);
  const ageError = group && dob && !fitsAgeGroup(group, dob) ? `${group.name} is for players ${ageGroupRule(group)}.` : null;
  const today = new Date().toISOString().slice(0, 10);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    register.mutate({
      mode: 'CREATE_TEAM',
      ageGroupId: hasGroups ? groupId : undefined,
      teamName: teamName.trim(),
      shortCode: shortCode.trim(),
      phone: phone.trim(),
      dob,
      jerseyNo: jerseyNo ? Number(jerseyNo) : undefined,
      position: position || undefined,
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
                    ? "The Admin reviews new teams. You're the captain: add your players from your team page."
                    : 'You will see the status under My tournaments.'}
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
              <div>
                <h2 className="text-lg font-extrabold">Create a team</h2>
                <p className="text-sm text-muted">
                  {full
                    ? `No team spots left${group ? ` in ${group.name}` : ' in this tournament'}.`
                    : "You'll be the captain. Once the Admin approves the team, you add your players."}
                </p>
              </div>

              {hasGroups && (
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Age group
                  <select className="input" required value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                    <option value="" disabled>Pick an age group</option>
                    {t.ageGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {ageGroupLabel(g)}{approvedIn(g.id) >= t.maxTeams ? ' · full' : ''}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-normal">Every player on the team must fit this age group.</span>
                </label>
              )}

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

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Your phone number
                  <input className="input" type="tel" inputMode="tel" autoComplete="tel" required pattern={PHONE_PATTERN} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Your date of birth
                  <input className="input" type="date" required min={group?.bornOnOrAfter ?? undefined} max={today} value={dob} onChange={(e) => setDob(e.target.value)} />
                </label>
              </div>
              <span className="-mt-3 text-xs text-muted">Phone and date of birth are only shown to the Admin.</span>
              {ageError && <p role="alert" className="-mt-2 text-sm font-semibold text-live">{ageError}</p>}

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Preferred jersey #
                  <input className="input" type="number" min={0} max={99} value={jerseyNo} onChange={(e) => setJerseyNo(e.target.value)} placeholder="23" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Position (optional)
                  <select className="input" value={position} onChange={(e) => setPosition(e.target.value)}>
                    <option value="">—</option>
                    {POSITIONS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
              </div>

              {register.error && <p role="alert" className="text-sm font-semibold text-live">Couldn't register. {(register.error as Error).message}</p>}
              <button className="btn-primary" disabled={register.isPending || full || !!ageError}>
                {register.isPending ? 'Sending…' : 'Register team'}
              </button>
            </form>
          )}
        </div>
      )}
    </QueryState>
  );
}
