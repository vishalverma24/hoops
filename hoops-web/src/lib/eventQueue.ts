import { api, USE_MOCKS } from '../api/client';
import type { MatchEvent } from '../api/types';

/**
 * Offline-safe outbox for the scorer console. Events are saved to
 * localStorage first, then POSTed. Each carries an idempotencyKey so a retry
 * after a dropped connection never double-counts a basket.
 */
const KEY = 'hoops-outbox';

type Op = { kind: 'add'; event: MatchEvent } | { kind: 'delete'; matchId: string; eventId: string; reason: string };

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

export function enqueue(op: Op) {
  write([...read(), op]);
  void flush();
}

export function pendingCount(): number {
  return read().length;
}

let flushing = false;

export async function flush(): Promise<number> {
  if (flushing || USE_MOCKS) {
    if (USE_MOCKS) write([]);
    return pendingCount();
  }
  flushing = true;
  try {
    let ops = read();
    while (ops.length > 0 && navigator.onLine) {
      const op = ops[0];
      if (op.kind === 'add') {
        await api(`/matches/${op.event.matchId}/events`, {
          method: 'POST',
          body: op.event,
          headers: { 'Idempotency-Key': op.event.idempotencyKey },
        });
      } else {
        await api(`/matches/${op.matchId}/events/${op.eventId}`, { method: 'DELETE', body: { reason: op.reason } });
      }
      ops = ops.slice(1);
      write(ops);
    }
    return ops.length;
  } catch {
    return pendingCount(); // keep the rest; retried on next 'online' or next tap
  } finally {
    flushing = false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flush());
}
