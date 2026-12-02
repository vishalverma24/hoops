import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { MatchStatus, Side, TeamRef, Tournament } from '../api/types';
import { BackIcon } from './Icons';

/** Team colour: home is always orange, away always blue (both themes). */
export const sideText: Record<Side, string> = { home: 'text-home', away: 'text-away' };
export const sideSoftBg: Record<Side, string> = { home: 'bg-home-soft', away: 'bg-away-soft' };
export const sideBar: Record<Side, string> = { home: 'bg-home', away: 'bg-away' };

export function TeamAvatar({ team, side, size = 'md' }: { team: TeamRef; side: Side; size?: 'sm' | 'md' | 'lg' }) {
  const dims = { sm: 'h-9 w-9 text-xs', md: 'h-12 w-12 text-sm', lg: 'h-14 w-14 text-lg' }[size];
  return (
    <div
      aria-hidden="true"
      className={clsx('flex shrink-0 items-center justify-center rounded-full font-extrabold', dims, sideSoftBg[side], sideText[side])}
    >
      {team.shortCode}
    </div>
  );
}

export type PillStatus = MatchStatus | 'UPCOMING' | 'DONE' | 'UNASSIGNED' | 'OPEN' | 'PENDING' | 'APPROVED' | 'REJECTED';

/** One pill for a tournament: Live while in progress, Registration open, Upcoming, Done. */
export function tournamentPill(t: Tournament): PillStatus {
  if (t.status === 'IN_PROGRESS') return 'LIVE';
  if (t.status === 'COMPLETED') return 'DONE';
  return t.registrationOpen ? 'OPEN' : 'UPCOMING';
}

export function StatusPill({ status, label }: { status: PillStatus; label?: string }) {
  const styles: Record<string, string> = {
    LIVE: 'bg-live-soft text-live',
    FINAL: 'bg-success-soft text-success',
    DONE: 'bg-raised text-muted',
    SCHEDULED: 'bg-raised text-muted',
    UPCOMING: 'bg-raised text-muted',
    UNASSIGNED: 'bg-accent-soft text-accent',
    OPEN: 'bg-accent-soft text-accent',
    PENDING: 'bg-accent-soft text-accent',
    APPROVED: 'bg-success-soft text-success',
    REJECTED: 'bg-live-soft text-live',
  };
  const text = label ?? ({ LIVE: 'Live', FINAL: 'Final', SCHEDULED: 'Scheduled', UPCOMING: 'Upcoming', DONE: 'Done', UNASSIGNED: 'Unassigned', OPEN: 'Registration open', PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' } as Record<PillStatus, string>)[status];
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide', styles[status])}>
      {status === 'LIVE' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" />}
      {text}
    </span>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-5 pb-2.5 pt-6">
      <h2 className="section-title">{children}</h2>
      {action}
    </div>
  );
}

export function BackHeader({ title, subtitle, to = -1 as const, right }: { title: string; subtitle?: string; to?: string | -1; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-1 px-3 pb-2 pt-4">
      {to === -1 ? (
        <button onClick={() => history.back()} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-control hover:bg-raised">
          <BackIcon />
        </button>
      ) : (
        <Link to={to} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-control hover:bg-raised">
          <BackIcon />
        </Link>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="truncate text-xl font-extrabold">{title}</h1>
        {subtitle && <span className="text-[13px] text-muted">{subtitle}</span>}
      </div>
      {right}
    </div>
  );
}

/** Loading / error wrapper for TanStack Query results. */
export function QueryState({ isLoading, error, children }: { isLoading: boolean; error: unknown; children: ReactNode }) {
  if (isLoading)
    return (
      <div className="space-y-3 p-5" aria-busy="true" aria-live="polite">
        <div className="h-24 animate-pulse rounded-card bg-raised" />
        <div className="h-16 animate-pulse rounded-card bg-raised" />
        <div className="h-16 animate-pulse rounded-card bg-raised" />
        <p className="pt-2 text-center text-sm text-muted">Loading… if the server was asleep this can take up to 30 seconds.</p>
      </div>
    );
  if (error)
    return (
      <div role="alert" className="m-5 rounded-card border border-live/40 bg-live-soft p-4 text-sm font-semibold text-live">
        Couldn't load this. Check your connection and try again.
      </div>
    );
  return <>{children}</>;
}

export function Kpi({ label, value, tone = 'ink' }: { label: string; value: number | string; tone?: 'ink' | 'live' | 'accent' }) {
  const color = { ink: 'text-ink', live: 'text-live', accent: 'text-accent' }[tone];
  return (
    <div className="card flex flex-col gap-1.5 p-[18px]">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      <span className={clsx('num text-[32px] font-extrabold leading-none', color)}>{value}</span>
    </div>
  );
}
