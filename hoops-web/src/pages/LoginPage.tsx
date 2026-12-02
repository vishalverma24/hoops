import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { USE_MOCKS } from '../api/client';
import { homeFor, useAuth } from '../auth/AuthContext';

/** Sign in for every role; "Create account" makes a Player account (scorers are added by the Admin). */
export default function LoginPage() {
  const { login, signup, loginAs } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = mode === 'signin' ? await login(email, password) : await signup({ name: name.trim(), email: email.trim(), password });
      navigate(from ?? homeFor(u), { replace: true });
    } catch (err) {
      setError((err as Error).message || (mode === 'signin' ? 'Wrong email or password.' : "Couldn't create the account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 px-5 py-10">
      <div className="flex flex-col gap-1">
        <h1 className="text-[28px] font-extrabold">{mode === 'signin' ? 'Sign in' : 'Create player account'}</h1>
        <p className="text-sm text-muted">
          {mode === 'signin' ? "For admins, scorers and players. Viewers don't need an account." : 'Then register for a tournament: create a team or join one.'}
        </p>
      </div>

      <div role="tablist" className="grid grid-cols-2 rounded-control bg-raised p-1">
        {(['signin', 'signup'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={clsx('min-h-tap rounded-[9px] text-sm font-bold', mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted')}
          >
            {m === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {mode === 'signup' && (
          <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
            Your name
            <input className="input" autoComplete="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
          Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
          Password
          <input
            className="input"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required={!USE_MOCKS}
            minLength={mode === 'signup' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-live">{error}</p>}
        <button className="btn-primary mt-2" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
        {busy && <p className="text-center text-xs text-muted">First request after a quiet spell can take up to a minute while the free server wakes up.</p>}
      </form>

      {USE_MOCKS && (
        <div className="card flex flex-col gap-2 p-4">
          <p className="section-title">Demo mode · sign in as</p>
          <div className="grid grid-cols-2 gap-2">
            {(['ADMIN', 'SCORER', 'CAPTAIN', 'PLAYER'] as const).map((k) => (
              <button
                key={k}
                className="btn-ghost"
                onClick={() => {
                  const u = loginAs(k);
                  navigate(from ?? homeFor(u), { replace: true });
                }}
              >
                {k[0] + k.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
