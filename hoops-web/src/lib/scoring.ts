import type { EventType, GameType, MatchEvent, Side } from '../api/types';

/** Free throw 1, inside the arc 2, beyond it 3, on both courts. Must match EventType.points in the API. */
export function pointsFor(type: EventType, _gameType: GameType = 'FULL_COURT'): number {
  if (type === 'FG2') return 2;
  if (type === 'FG3') return 3;
  if (type === 'FT_MADE') return 1;
  return 0;
}

export function eventLabel(type: EventType, _gameType: GameType = 'FULL_COURT'): string {
  return EVENT_LABEL[type];
}

export const EVENT_LABEL: Record<EventType, string> = {
  FG2: '2PT made',
  FG3: '3PT made',
  FT_MADE: 'Free throw made',
  FT_MISS: 'Free throw missed',
  MISS: 'Missed shot',
  FOUL: 'Foul',
  REBOUND: 'Rebound',
  ASSIST: 'Assist',
  STEAL: 'Steal',
  BLOCK: 'Block',
  TURNOVER: 'Turnover',
  TIMEOUT: 'Timeout',
};

export const FOUL_OUT_LIMIT = 5;
export const TEAM_BONUS_LIMIT = 5;

/** Score, fouls and per-player fouls are always derived from events — never typed in. */
export function deriveFromEvents(events: MatchEvent[], period: number, gameType: GameType = 'FULL_COURT') {
  const score: Record<Side, number> = { home: 0, away: 0 };
  const teamFoulsThisPeriod: Record<Side, number> = { home: 0, away: 0 };
  const playerFouls: Record<string, number> = {};

  for (const e of events) {
    score[e.side] += pointsFor(e.type, gameType);
    if (e.type === 'FOUL') {
      if (e.period === period) teamFoulsThisPeriod[e.side] += 1;
      if (e.playerId) playerFouls[e.playerId] = (playerFouls[e.playerId] ?? 0) + 1;
    }
  }
  return { score, teamFoulsThisPeriod, playerFouls };
}

export function periodLabel(period: number, regulation = 4): string {
  if (period <= 0) return 'Pre-game';
  if (regulation === 1) return period === 1 ? 'Game' : `OT${period - 1}`;
  return period <= regulation ? `Q${period}` : `OT${period - regulation}`;
}

/** Default rules for a new tournament of each court type. 3x3: one 10-minute period, 3–4 players, bonus after 6 team fouls. */
export const DEFAULT_RULES: Record<GameType, { periods: number; periodMinutes: number; pointsWin: number; pointsLoss: number; teamFoulBonus: number; minPlayers: number; maxPlayers: number }> = {
  FULL_COURT: { periods: 4, periodMinutes: 10, pointsWin: 3, pointsLoss: 0, teamFoulBonus: 5, minPlayers: 1, maxPlayers: 12 },
  HALF_COURT: { periods: 1, periodMinutes: 10, pointsWin: 3, pointsLoss: 0, teamFoulBonus: 6, minPlayers: 1, maxPlayers: 4 },
};

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Dates are shown as dd/mm/yyyy everywhere. */
function dmy(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "Sat 06/12/2026" for a match time (in the viewer's time zone). */
export function formatDay(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${dmy(d)}`;
}

/** "06/12/2026" for a calendar date (YYYY-MM-DD). */
export function formatDate(ymd: string): string {
  return dmy(new Date(`${ymd}T00:00:00`));
}

/** "06/12/2026" for a timestamp. */
export function formatStamp(iso: string): string {
  return dmy(new Date(iso));
}

/** "06/12/2026" ↔ "2026-12-06". Returns null when the text isn't a real date. */
export function dmyToIso(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  return `${yyyy}-${mm}-${dd}`;
}

export function isoToDmy(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

export function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} – ${formatDate(end)}`;
}
