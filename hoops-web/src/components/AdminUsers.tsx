import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import { useAddUser, useAdminUsers, useRemoveUser, useUpdateUser } from '../api/hooks';
import { PasswordInput } from './PasswordInput';
import { PhoneInput } from './PlayerFields';
import { ROLE_LABEL, type AdminUser, type NewUser } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { QueryState } from './ui';

const EMPTY: NewUser = { name: '', email: '', password: '', role: 'PLAYER', phone: '' };
const ROLES = Object.keys(ROLE_LABEL) as NewUser['role'][];

/** Admin: every account, with add and remove (remove asks again on the page). */
export function AdminUsers() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { data, isLoading, error } = useAdminUsers(query);
  const [adding, setAdding] = useState(false);
  const counts = ROLES.map((r) => [r, data?.filter((u) => u.role === r).length ?? 0] as const);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Users</h2>
          <p className="text-sm text-muted">
            {data ? counts.map(([r, n]) => `${n} ${ROLE_LABEL[r].toLowerCase()}${n === 1 ? '' : 's'}`).join(' · ') : 'Every account on Hoops.'}
          </p>
        </div>
        <button className="btn-primary" onClick={() => setAdding((x) => !x)}>{adding ? 'Close' : 'Add user'}</button>
      </div>

      {adding && <AddUserForm onDone={() => setAdding(false)} />}

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <input className="input min-w-0 flex-1" type="search" placeholder="Search by name or email" aria-label="Search users"
          value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setQuery(''); }} />
        <button className="btn-ghost">Search</button>
      </form>

      <QueryState isLoading={isLoading} error={error}>
        <ul className="card divide-y divide-line">
          {(data ?? []).map((u) => <UserRow key={u.id} u={u} />)}
          {data?.length === 0 && <li className="p-4 text-sm text-muted">No users match.</li>}
        </ul>
      </QueryState>
    </section>
  );
}

function UserRow({ u }: { u: AdminUser }) {
  const { user } = useAuth();
  const remove = useRemoveUser();
  const update = useUpdateUser();
  const [confirming, setConfirming] = useState(false);
  const isMe = user?.id === u.id;
  const ties = [u.teams ? `on ${u.teams} team${u.teams === 1 ? '' : 's'}` : null, u.scorerIn ? `scorer in ${u.scorerIn} tournament${u.scorerIn === 1 ? '' : 's'}` : null].filter(Boolean);

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold">{u.name}{isMe && <span className="ml-1.5 text-xs font-semibold text-muted">(you)</span>}</span>
          <span className="truncate text-xs text-muted">
            {u.email}{u.phone ? ` · ${u.phone}` : ''}{ties.length ? ` · ${ties.join(' · ')}` : ''}
          </span>
        </div>
        <label className="flex items-center gap-1.5 text-xs font-bold text-muted" title="Captains a team">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={u.captain} disabled={update.isPending}
            onChange={(e) => update.mutate({ id: u.id, captain: e.target.checked })} />
          Captain
        </label>
        <label className="flex items-center gap-1.5 text-xs font-bold text-muted" title="Scores matches">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={u.scorer} disabled={update.isPending}
            onChange={(e) => update.mutate({ id: u.id, scorer: e.target.checked })} />
          Scorer
        </label>
        <span className={clsx('rounded-full px-2.5 py-1 text-xs font-bold',
          u.role === 'ADMIN' ? 'bg-accent-soft text-accent' : u.role === 'SCORER' ? 'bg-raised text-ink' : 'bg-raised text-muted')}>
          {ROLE_LABEL[u.role]}
        </span>
        {!isMe && !confirming && (
          <button type="button" className="min-h-tap px-2 text-[13px] font-bold text-live" onClick={() => setConfirming(true)}>Remove</button>
        )}
      </div>
      {confirming && (
        <div role="alertdialog" className="flex flex-wrap items-center gap-3 rounded-[10px] bg-live/10 px-3.5 py-3 text-sm">
          <span className="flex-1 font-semibold">
            Remove {u.name}'s account? They can't sign in any more.
            {ties.length > 0 && ' Their name stays on rosters and score sheets; matches they were scoring lose their scorer.'}
          </span>
          <button type="button" className="min-h-tap rounded-control bg-live px-3 text-sm font-bold text-bg" disabled={remove.isPending}
            onClick={() => remove.mutate(u.id)}>
            {remove.isPending ? 'Removing…' : 'Yes, remove'}
          </button>
          <button type="button" className="btn-ghost" disabled={remove.isPending} onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      )}
      {(remove.error || update.error) && (
        <p role="alert" className="text-sm font-semibold text-live">{((remove.error ?? update.error) as Error).message}</p>
      )}
    </li>
  );
}

function AddUserForm({ onDone }: { onDone: () => void }) {
  const add = useAddUser();
  const [f, setF] = useState<NewUser>(EMPTY);
  const [done, setDone] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setDone(null);
    add.mutate({ ...f, name: f.name.trim(), email: f.email.trim(), phone: f.phone || undefined }, {
      onSuccess: (u) => {
        setDone(`${u.name} can now sign in as ${ROLE_LABEL[u.role].toLowerCase()} with ${u.email} and the password you set.`);
        setF(EMPTY);
      },
    });
  }

  return (
    <form onSubmit={onSubmit} className="card flex flex-col gap-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input className="input" required minLength={2} maxLength={80} placeholder="Full name" aria-label="Name"
          value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" required type="email" placeholder="Email" aria-label="Email"
          value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <PasswordInput required minLength={8} maxLength={72} autoComplete="new-password" placeholder="Temporary password (8+)"
          aria-label="Temporary password" value={f.password} onChange={(password) => setF({ ...f, password })} />
        <PhoneInput required={false} label="Phone number (optional)" value={f.phone ?? ''} onChange={(phone) => setF({ ...f, phone })} />
        <select className="input" aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as NewUser['role'] })}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      <p className="text-xs text-muted">
        Share the password with them yourself. Scorers still need adding to a tournament's Scorers list to score its matches.
      </p>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add user'}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Done</button>
      </div>
      {done && <p className="text-sm font-semibold text-success">{done}</p>}
      {add.error && <p role="alert" className="text-sm font-semibold text-live">{(add.error as Error).message}</p>}
    </form>
  );
}
