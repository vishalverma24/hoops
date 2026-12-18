import type { EditPlayer, NewPlayer, Player } from '../api/types';
import { DateInput } from './DateInput';

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

/** A player being typed in: everything as text until it's sent. */
export interface PlayerDraft {
  name: string;
  phone: string;
  dob: string;
  jerseyNo: string;
  position: string;
  email: string;
}

export const EMPTY_PLAYER: PlayerDraft = { name: '', phone: '', dob: '', jerseyNo: '', position: '', email: '' };

export function toNewPlayer(d: PlayerDraft): NewPlayer {
  return {
    name: d.name.trim(),
    phone: d.phone,
    dob: d.dob,
    jerseyNo: d.jerseyNo ? Number(d.jerseyNo) : undefined,
    position: d.position || undefined,
    email: d.email.trim().toLowerCase() || undefined,
  };
}

/** A roster entry, ready to edit. */
export function fromPlayer(p: Player): PlayerDraft {
  return {
    name: p.name, phone: p.phone ?? '', dob: p.dob ?? '', jerseyNo: p.jerseyNo == null ? '' : String(p.jerseyNo),
    position: p.position ?? '', email: p.email ?? '',
  };
}

export function toEditPlayer(d: PlayerDraft): EditPlayer {
  return { name: d.name.trim(), phone: d.phone, dob: d.dob, jerseyNo: d.jerseyNo ? Number(d.jerseyNo) : null, position: d.position || undefined };
}

/** 10-digit phone number: digits only, nothing else can be typed. */
export function PhoneInput({ value, onChange, required = true, label = 'Phone number' }: {
  value: string; onChange: (v: string) => void; required?: boolean; label?: string;
}) {
  return (
    <input
      className="input"
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      required={required}
      pattern="[0-9]{10}"
      maxLength={10}
      title="10-digit phone number"
      placeholder="10-digit phone"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
    />
  );
}

/** Name, phone and date of birth (required); email (required where the category keeps player stats); jersey and position. */
export function PlayerFields({ value, onChange, minDob, label = 'Player', emailRequired = false, emailLocked = false }: {
  value: PlayerDraft;
  onChange: (v: PlayerDraft) => void;
  /** The age group's "born on or after" date, if any. */
  minDob?: string | null;
  label?: string;
  /** The category keeps player stats: the email links the player's stats to their account. */
  emailRequired?: boolean;
  /** Editing an existing player: the email is their username and can't change. */
  emailLocked?: boolean;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const set = (patch: Partial<PlayerDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <input className="input" required maxLength={80} placeholder="Full name" aria-label={`${label} name`}
        value={value.name} onChange={(e) => set({ name: e.target.value })} />
      {emailLocked ? (
        <input className="input cursor-not-allowed opacity-70" type="email" readOnly disabled aria-label={`${label} email (can't be changed)`}
          title="The email is the player's username and can't be changed" value={value.email || 'No email'} />
      ) : (
        <input className="input" type="email" required={emailRequired} maxLength={254} autoComplete="off"
          placeholder={emailRequired ? 'Email (their username for stats)' : 'Email (optional)'}
          aria-label={`${label} email`} title="The player's email: they sign in with it and their stats follow them across tournaments"
          value={value.email} onChange={(e) => set({ email: e.target.value })} />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <PhoneInput value={value.phone} onChange={(phone) => set({ phone })} label={`${label} phone number`} />
        <label className="flex items-center gap-2 text-[13px] font-bold text-muted">
          <span className="shrink-0">Born</span>
          <div className="min-w-0 flex-1">
            <DateInput required min={minDob ?? undefined} max={today} aria-label={`${label} date of birth`}
              value={value.dob} onChange={(dob) => set({ dob })} />
          </div>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <input className="input" type="number" min={0} max={99} placeholder="Jersey # (optional)" aria-label={`${label} jersey number (optional)`}
          value={value.jerseyNo} onChange={(e) => set({ jerseyNo: e.target.value })} />
        <select className="input" aria-label={`${label} position (optional)`} value={value.position} onChange={(e) => set({ position: e.target.value })}>
          <option value="">Position (optional)</option>
          {POSITIONS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
    </div>
  );
}
