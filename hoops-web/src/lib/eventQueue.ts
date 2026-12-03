import { api, ApiError, USE_MOCKS } from '../api/client';
import type { EventType, MatchEvent, Side } from '../api/types';

/**
 * Offline-safe outbox for the scorer console. Events are saved to localStorage first, then sent in order.
 * Each add carries an idempotencyKey so a retry after a dropped connection never double-counts a basket.
 *
 * The console shows the server's score plus whatever is still on its way (see pendingFor), so the screen and
 * the server never drift apart:
 *  - a network or server error (5xx) keeps the op and retries later;
 *  - a rejection (4xx: not your match, match final, ...) drops the op, so one bad event can't block the rest,
 *    and the reason is shown to the scorer.
 */
const KEY = 'hoops-outbox';

export type Op =
  | { kind: 'add'; event: MatchEvent }
  | { kind: 'delete'; matchId: string; eventId: string; reason: string; side?: Side; type?: EventType; period?: number };

/** An op the server has accepted, kept until a fresh copy of the match has been fetched. */
interface Settled {
  op: Op;
  at: number;
}

let settled: Settled[] = [];
let lastError: { matchId: string; message: string } | null = null;
const listeners = new Set<(synced: boolean) => void>();

function read(): Op[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Op[];
  } catch {
    return [];
  }
}

function write(ops: Op[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ops));
  } catch {
    /* storage full or blocked */
  }
}

function emit(synced: boolean) {
  listeners.forEach((l) => l(synced));
}

const matchOf = (op: Op) => (op.kind === 'add' ? op.event.matchId : op.matchId);

/** Called with synced=true when the server accepted an op (time to refetch the match), false for other changes. */
export function subscribe(listener: (synced: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function enqueue(op: Op) {
  write([...read(), op]);
  emit(false);
  void flush();
}

/** Takes an add back out of the outbox before it was sent. Returns false if it has already gone. */
export function cancel(idempotencyKey: string): boolean {
  const ops = read();
  const i = ops.findIndex((o) => o.kind === 'add' && o.event.idempotencyKey === idempotencyKey);
  // The head of the queue may be in flight right now: let it go and delete it instead.
  if (i < 0 || (i === 0 && flushing)) return false;
  write(ops.filter((_, j) => j !== i));
  emit(false);
  return true;
}

export function pendingCount(matchId?: string): number {
  return read().filter((o) => !matchId || matchOf(o) === matchId).length;
}

/**
 * Ops for this match the given server copy doesn't include yet: everything still in the outbox, plus ops the
 * server accepted after that copy was fetched (fetchedAt = the query's dataUpdatedAt).
 */
export function pendingFor(matchId: string, fetchedAt: number): Op[] {
  const waiting = read().filter((o) => matchOf(o) === matchId);
  const recent = settled.filter((s) => s.at > fetchedAt && matchOf(s.op) === matchId).map((s) => s.op);
  return [...recent, ...waiting];
}

/** The last rejection for this match, cleared once read. */
export function takeError(matchId: string): string | null {
  if (!lastError || lastError.matchId !== matchId) return null;
  const msg = lastError.message;
  lastError = null;
  return msg;
}

let flushing = false;

export async function flush(): Promise<number> {
  if (USE_MOCKS) {
    write([]);
    return 0;
  }
  if (flushing) return pendingCount();
  flushing = true;
  try {
    let ops = read();
    while (ops.length > 0 && navigator.onLine) {
      const op = ops[0];
      try {
        if (op.kind === 'add') {
          await api(`/matches/${op.event.matchId}/events`, {
            method: 'POST',
            body: op.event,
            headers: { 'Idempotency-Key': op.event.idempotencyKey },
          });
        } else {
          await api(`/matches/${op.matchId}/events/${op.eventId}`, { method: 'DELETE', body: { reason: op.reason } });
        }
        settled = [...settled.filter((s) => Date.now() - s.at < 60_000), { op, at: Date.now() }];
      } catch (e) {
        const rejected = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
        // Deleting something that is already gone is fine.
        const alreadyGone = rejected && op.kind === 'delete' && (e as ApiError).status === 404;
        if (!rejected) return read().length; // offline or server trouble: retry later
        if (!alreadyGone) lastError = { matchId: matchOf(op), message: (e as Error).message };
      }
      // Re-read: cancel() may have changed the queue while the request was out.
      ops = read();
      if (ops[0] && JSON.stringify(ops[0]) === JSON.stringify(op)) ops = ops.slice(1);
      write(ops);
      emit(true);
    }
    return ops.length;
  } finally {
    flushing = false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flush());
  // Retry anything left behind by a dropped connection.
  setInterval(() => {
    if (read().length > 0) void flush();
  }, 5000);
}
