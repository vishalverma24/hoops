import { useState, type FormEvent } from 'react';
import { EMPTY_PLAYER, PhoneInput, PlayerFields, toNewPlayer, type PlayerDraft } from '../components/PlayerFields';
import { DateInput } from '../components/DateInput';
import { Link, useParams } from 'react-router-dom';
import { useMyRegistrations, useRegister, useTournament, useTournamentTeams } from '../api/hooks';
import { ageGroupLabel, ageGroupRule, fitsAgeGroup } from '../api/types';
import { BackHeader, QueryState, StatusPill } from '../components/ui';
import { formatDate } from '../lib/scoring';

import { POSITIONS } from '../components/PlayerFields';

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
  const [players, setPlayers] = useState<PlayerDraft[]>([]);

  const t = tournament.data;
  // A person can register one team per age group, in up to 2 age groups.
  const mine = (regs.data ?? []).filter((r) => r.tournamentId === tournamentId && r.status !== 'REJECTED');
  const usedGroups = new Set(mine.map((r) => r.ageGroupName));
  const canRegisterMore = !!t && t.ageGroups.length > 0 && mine.length > 0 && mine.length < 2;
  const hasGroups = !!t && t.ageGroups.length > 0;
  const group = t?.ageGroups.find((g) => g.id === groupId);
  const approvedIn = (id: string | null) =>
    (teams.data ?? []).filter((x) => x.status === 'APPROVED' && (x.ageGroupId ?? null) === id).length;
  const limitOf = (g: { maxTeams?: number | null }) => g.maxTeams ?? t?.maxTeams ?? 0;
  const full = !!t && (hasGroups ? !!group && approvedIn(group.id) >= limitOf(group) : t.teamCount >= t.maxTeams);
  const ageError = group && dob && !fitsAgeGroup(group, dob) ? `${group.name} is for players ${ageGroupRule(group)}.` : null;
  const today = new Date().toISOString().slice(0, 10);
  const maxExtra = t ? t.rules.maxPlayers - 1 : 0; // the captain is one of the players
  const playerErrors = players.map((p, i) => {
    if (group && p.dob && !fitsAgeGroup(group, p.dob)) return `${p.name || 'This player'} isn't eligible: ${group.name} is for players ${ageGroupRule(group)}.`;
    if (p.phone.length === 10 && p.phone === phone) return `${p.name || 'This player'} has your phone number: each player needs their own.`;
    if (p.phone.length === 10 && players.findIndex((x) => x.phone === p.phone) < i) return `${p.name || 'This player'} has the same phone number as another player above.`;
    return null;
  });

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
      players: players.map(toNewPlayer),
    });
  }

  const done = register.data ?? (mine.length > 0 && !canRegisterMore ? mine[0] : undefined);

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
              {canRegisterMore && (
                <p className="rounded-[10px] bg-accent-soft px-3.5 py-2.5 text-sm font-semibold text-accent">
                  You're registered with {mine[0].teamName}{mine[0].ageGroupName ? ` in ${mine[0].ageGroupName}` : ''}. You can
                  register one more team in another age group.
                </p>
              )}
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
                      <option key={g.id} value={g.id} disabled={usedGroups.has(g.name) || g.registrationOpen === false}>
                        {ageGroupLabel(g)}{usedGroups.has(g.name) ? ' · already registered' : g.registrationOpen === false ? ' · registration closed' : approvedIn(g.id) >= limitOf(g) ? ' · full' : ''}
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
                  <PhoneInput value={phone} onChange={setPhone} label="Your phone number" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Your date of birth
                  <DateInput required min={group?.bornOnOrAfter ?? undefined} max={today} value={dob} onChange={setDob} aria-label="Your date of birth" />
                </label>
              </div>
              <span className="-mt-3 text-xs text-muted">Phone and date of birth are only shown to the Admin.</span>
              {ageError && <p role="alert" className="-mt-2 text-sm font-semibold text-live">{ageError}</p>}

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
                  Jersey # (optional)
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

              <section className="flex flex-col gap-3 border-t border-line pt-5">
                <div>
                  <h2 className="text-base font-extrabold">Your players</h2>
                  <p className="text-sm text-muted">
                    Optional: up to {t.rules.maxPlayers} players including you. You can register on your own and add players later from
                    your team page. Players don't need an account.
                  </p>
                </div>
                {players.map((p, i) => (
                  <div key={i} className="card flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold">Player {i + 2}</span>
                      <button type="button" className="text-[13px] font-bold text-live"
                        onClick={() => setPlayers(players.filter((_, j) => j !== i))}>Remove</button>
                    </div>
                    <PlayerFields label={`Player ${i + 2}`} value={p} minDob={group?.bornOnOrAfter} emailRequired={!!group?.playerStats}
                      onChange={(v) => setPlayers(players.map((x, j) => (j === i ? v : x)))} />
                    {playerErrors[i] && <p role="alert" className="text-sm font-semibold text-live">{playerErrors[i]}</p>}
                  </div>
                ))}
                <button type="button" className="btn-ghost self-start" disabled={players.length >= maxExtra}
                  onClick={() => setPlayers([...players, { ...EMPTY_PLAYER }])}>
                  {players.length >= maxExtra ? 'Roster is full' : `Add player (${players.length + 1} of ${t.rules.maxPlayers})`}
                </button>
              </section>

              {register.error && <p role="alert" className="text-sm font-semibold text-live">Couldn't register. {(register.error as Error).message}</p>}
              <button className="btn-primary" disabled={register.isPending || full || !!ageError || playerErrors.some(Boolean)}>
                {register.isPending ? 'Sending…' : players.length ? `Register team with ${players.length + 1} players` : 'Register team'}
              </button>
            </form>
          )}
        </div>
      )}
    </QueryState>
  );
}
