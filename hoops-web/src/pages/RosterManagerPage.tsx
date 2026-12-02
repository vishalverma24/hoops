import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useInvitePlayer, useMyTeam, useResolveTeamRequest } from '../api/hooks';
import { useTournamentContext } from '../components/TournamentLayout';
import { QueryState, SectionTitle } from '../components/ui';

export default function RosterManagerPage() {
  const { tournament } = useTournamentContext();
  const { data, isLoading, error } = useMyTeam(tournament.id);
  const invite = useInvitePlayer(tournament.id);
  const resolve = useResolveTeamRequest(tournament.id);
  const [email, setEmail] = useState('');
  const [copied, setCopied] = useState(false);

  function onInvite(e: FormEvent) {
    e.preventDefault();
    if (!email.includes('@')) return;
    invite.mutate(email, { onSuccess: () => setEmail('') });
  }

  async function copyLink() {
    // Backend should return a signed, expiring join link: POST /me/team/invite-link
    await navigator.clipboard?.writeText(`${location.origin}/t/${tournament.id}/register?team=${data?.team.id ?? ''}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <QueryState isLoading={isLoading} error={error}>
      {data && !data.youAreCaptain && <Navigate to=".." relative="path" replace />}
      {data?.youAreCaptain && (
        <div>
          <h2 className="px-5 pt-5 text-lg font-extrabold">Manage roster · {data.team.name}</h2>

          {data.rosterLocked && (
            <div className="mx-5 mt-1 rounded-[10px] bg-accent-soft px-3.5 py-2.5 text-xs font-semibold text-accent">
              Tournament has started: removing a player now needs Admin approval.
            </div>
          )}

          <form onSubmit={onInvite} className="flex flex-col gap-2 px-5 pt-4">
            <label htmlFor="invite" className="text-[13px] font-bold text-muted">Invite a player</label>
            <div className="flex gap-2">
              <input id="invite" type="email" required className="input min-w-0 flex-1" placeholder="player@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button type="submit" className="btn-primary" disabled={invite.isPending}>{invite.isPending ? 'Sending…' : 'Invite'}</button>
            </div>
            <button type="button" onClick={copyLink} className="min-h-[40px] rounded-[10px] border border-dashed border-line text-[13px] font-semibold text-muted hover:text-ink">
              {copied ? 'Link copied' : 'Copy invite link'}
            </button>
          </form>

          <SectionTitle>Requests · {data.pendingRequests.length}</SectionTitle>
          <ul className="flex flex-col gap-2 px-5">
            {data.pendingRequests.map((r) => (
              <li key={r.id} className="card flex items-center gap-2.5 px-3.5 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-bold">{r.title}</span>
                  <span className="text-xs text-muted">{r.detail}</span>
                </div>
                {r.kind !== 'INVITE_PENDING' ? (
                  <>
                    <button aria-label="Reject" onClick={() => resolve.mutate({ id: r.id, approve: false })} className="h-11 w-11 rounded-[10px] border border-line text-base font-bold">✕</button>
                    <button aria-label="Approve" onClick={() => resolve.mutate({ id: r.id, approve: true })} className="h-11 w-11 rounded-[10px] bg-success text-base font-bold text-bg">✓</button>
                  </>
                ) : (
                  <button className="btn-ghost text-[13px]">Resend</button>
                )}
              </li>
            ))}
          </ul>

          <SectionTitle>Players · {data.players.length} of {data.maxPlayers}</SectionTitle>
          <ul className="px-5">
            {data.players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-line py-1.5">
                <span className="num w-8 text-lg font-extrabold text-home">{p.jerseyNo}</span>
                <span className="flex-1 text-[15px] font-bold">
                  {p.name}
                  {p.isCaptain && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-accent-on">C</span>}
                </span>
                {p.isCaptain ? (
                  <span className="py-3 text-xs text-muted">You</span>
                ) : (
                  <button className="min-h-tap px-2 text-[13px] font-semibold text-live">
                    {data.rosterLocked ? 'Request removal' : 'Remove'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </QueryState>
  );
}
