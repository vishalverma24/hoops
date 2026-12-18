import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMyStats, useProfile, useUpdateProfile } from '../api/hooks';
import { jerseyLabel, type Profile as ProfileData } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { EditPlayerForm } from '../components/EditPlayerForm';
import { PhoneInput } from '../components/PlayerFields';
import { BackHeader, QueryState, SectionTitle } from '../components/ui';
import { Profile as StatsView } from './PlayerPage';

type Tab = 'details' | 'stats';

/** /me/profile — the signed-in person's account, their teams (jersey etc. editable), and their stats. */
export default function ProfilePage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'stats' ? 'stats' : 'details';
  const q = useProfile();
  // Their number on each team ("#7", or "#7 / #23" when it differs between teams).
  const jersey = jerseyLabel(q.data?.entries.map((e) => e.player.jerseyNo) ?? []);
  return (
    <QueryState isLoading={q.isLoading} error={q.error}>
      {q.data && (
        <div className="pb-8">
          <BackHeader title={`${jersey ? `${jersey} ` : ''}${q.data.name}`}
            subtitle={[q.data.email, jersey ? `Jersey ${jersey}` : null].filter(Boolean).join(' · ')} />
          <div role="tablist" aria-label="Profile" className="flex gap-1.5 px-5">
            {(['details', 'stats'] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t}
                onClick={() => setParams(new URLSearchParams(t === 'details' ? '' : `tab=${t}`), { replace: true })}
                className={clsx('whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-bold',
                  tab === t ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink')}>
                {t === 'details' ? 'Profile' : 'Stats'}
              </button>
            ))}
          </div>
          {tab === 'details' ? <Details p={q.data} /> : <MyStats />}
        </div>
      )}
    </QueryState>
  );
}

function Details({ p }: { p: ProfileData }) {
  const { rename } = useAuth();
  const update = useUpdateProfile();
  const [name, setName] = useState(p.name);
  const [phone, setPhone] = useState(p.phone ?? '');
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const changed = name.trim() !== p.name || phone !== (p.phone ?? '');

  function onSave(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    update.mutate({ name: name.trim(), phone: phone || undefined }, {
      onSuccess: (r) => { rename(r.name); setSaved(true); },
    });
  }

  return (
    <>
      <SectionTitle>Account</SectionTitle>
      <form onSubmit={onSave} className="card mx-5 flex flex-col gap-3 p-4">
        <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
          Name
          <input className="input" required minLength={2} maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
          Email (your username)
          <input className="input cursor-not-allowed opacity-70" type="email" value={p.email} readOnly disabled
            title="Your email is your login and links your stats: it can't be changed" />
        </label>
        <div className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
          Phone
          <PhoneInput value={phone} onChange={(v) => { setPhone(v); setSaved(false); }} required={false} />
        </div>
        <span className="text-xs text-muted">Your email can't be changed. A new name also shows on your teams.</span>
        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={!changed || update.isPending}>{update.isPending ? 'Saving…' : 'Save'}</button>
          {saved && <span className="text-sm font-semibold text-success">Saved</span>}
        </div>
        {update.error && <p role="alert" className="text-sm font-semibold text-live">{(update.error as Error).message}</p>}
      </form>

      <SectionTitle>My teams</SectionTitle>
      {p.entries.length === 0 && <p className="px-5 text-sm text-muted">You're not on a team yet.</p>}
      <ul className="px-5">
        {p.entries.map((e) => editing === e.player.id ? (
          <li key={e.player.id}>
            <EditPlayerForm player={e.player} tournamentId={e.tournamentId} label="Your" onDone={() => setEditing(null)} />
          </li>
        ) : (
          <li key={e.player.id} className="flex items-center gap-3 border-b border-line py-2">
            <span className="num w-10 text-center text-lg font-extrabold text-home" title="Jersey number">
              {e.player.jerseyNo != null ? `#${e.player.jerseyNo}` : '–'}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <Link to={`/t/${e.tournamentId}/team?team=${e.teamId}`} className="truncate text-[15px] font-bold hover:text-accent">
                {e.teamName}
                {e.captain && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-extrabold text-accent-on">C</span>}
              </Link>
              <span className="truncate text-xs text-muted">
                {[e.tournamentName, e.ageGroupName, e.player.position, e.teamStatus === 'PENDING' ? 'awaiting approval' : null].filter(Boolean).join(' · ')}
              </span>
            </div>
            <button type="button" className="min-h-tap px-2 text-[13px] font-semibold text-accent" onClick={() => setEditing(e.player.id)}>Edit</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function MyStats() {
  const q = useMyStats();
  return (
    <QueryState isLoading={q.isLoading} error={q.error}>
      {q.data && (q.data.games.length > 0 || q.data.tournaments.length > 0
        ? <StatsView p={q.data} mine embedded />
        : <p className="px-5 pt-5 text-sm text-muted">No stats yet. They're kept in categories where the organiser turned player stats on.</p>)}
    </QueryState>
  );
}
