import type { EventType, MatchEvent, Side } from '../api/types';

export const POINTS: Partial<Record<EventType, number>> = { FG2: 2, FG3: 3, FT_MADE: 1 };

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
export function deriveFromEvents(events: MatchEvent[], period: number) {
  const score: Record<Side, number> = { home: 0, away: 0 };
  const teamFoulsThisPeriod: Record<Side, number> = { home: 0, away: 0 };
  const playerFouls: Record<string, number> = {};

  for (const e of events) {
    score[e.side] += POINTS[e.type] ?? 0;
    if (e.type === 'FOUL') {
      if (e.period === period) teamFoulsThisPeriod[e.side] += 1;
      if (e.playerId) playerFouls[e.playerId] = (playerFouls[e.playerId] ?? 0) + 1;
    }
  }
  return { score, teamFoulsThisPeriod, playerFouls };
}

export function periodLabel(period: number, regulation = 4): string {
  if (period <= 0) return 'Pre-game';
  return period <= regulation ? `Q${period}` : `OT${period - regulation}`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatDate(ymd: string): string {
  return new Date(`${ymd}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} – ${formatDate(end)}`;
}
