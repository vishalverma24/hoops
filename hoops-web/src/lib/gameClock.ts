import { useEffect, useState } from 'react';
import type { Match } from '../api/types';

/** m:ss, or s.t under a minute. */
export function formatClock(ms: number): string {
  if (ms < 60_000) {
    const tenths = Math.ceil(ms / 100);
    return `${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  const secs = Math.ceil(ms / 1000);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

/**
 * Time left on the game clock, ticking on screen while it runs. The server sends the time left when the match
 * was fetched (fetchedAt = the query's dataUpdatedAt); the screen counts down from there.
 */
export function useClockMs(m: Match | null | undefined, fetchedAt: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  const running = !!m?.clockRunning && m.status === 'LIVE';
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);
  if (!m || m.status !== 'LIVE') return null;
  const left = m.clockRemainingMs ?? m.periodMs ?? null;
  if (left == null) return null;
  return running ? Math.max(0, left - Math.max(0, now - fetchedAt)) : left;
}
