import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, USE_MOCKS } from '../api/client';
import { useMatch, useMatchStream, useTournament } from '../api/hooks';
import type { Match } from '../api/types';
import { formatClock, useClockMs } from '../lib/gameClock';
import { tournamentLogo } from '../lib/logos';
import { periodLabel } from '../lib/scoring';

/**
 * Live-stream scorebug for PRISM Live Studio / OBS (add it as a "Web" / browser source; the background is transparent).
 *   /overlay/m/:matchId                       one match
 *   /overlay/t/:tournamentId?court=Court%201  whatever is being played on that court: set it once, it follows every game
 * Options: ?pos=tl|tc|tr|bl|bc|br (corner, default tl) · ?scale=1.5 (size) · ?logo=0 (hide the tournament logo).
 * Updates live from the server (same stream as the public live-score page), clock ticking on screen.
 */
export default function OverlayPage() {
  const { matchId = '' } = useParams();
  useTransparentPage();
  return <Scorebug matchId={matchId} />;
}

/** Follows a court: the game being played there now, else the next one on it. Nothing shows between games. */
export function CourtOverlayPage() {
  const { tournamentId = '' } = useParams();
  const [params] = useSearchParams();
  const court = (params.get('court') ?? '').trim().toLowerCase();
  useTransparentPage();
  const games = useQuery({
    queryKey: ['overlay-court', tournamentId],
    queryFn: () => (USE_MOCKS ? Promise.resolve([] as Match[]) : api<Match[]>(`/public/tournaments/${tournamentId}/matches`)),
    refetchInterval: 10_000, // pick up the next game when it starts
  });
  const pick = useMemo(() => {
    const onCourt = (games.data ?? []).filter((m) => !court || (m.court ?? '').trim().toLowerCase() === court);
    const live = onCourt.filter((m) => m.status === 'LIVE').sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
    if (live.length) return live[0];
    return onCourt.filter((m) => m.status === 'SCHEDULED' && !m.walkoverWinner).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  }, [games.data, court]);
  return pick ? <Scorebug key={pick.id} matchId={pick.id} /> : null;
}

const POS: Record<string, string> = {
  tl: 'left-0 top-0 origin-top-left',
  tc: 'left-1/2 top-0 -translate-x-1/2 origin-top',
  tr: 'right-0 top-0 origin-top-right',
  bl: 'left-0 bottom-0 origin-bottom-left',
  bc: 'left-1/2 bottom-0 -translate-x-1/2 origin-bottom',
  br: 'right-0 bottom-0 origin-bottom-right',
};

function Scorebug({ matchId }: { matchId: string }) {
  const [params] = useSearchParams();
  const pos = POS[params.get('pos') ?? 'tl'] ?? POS.tl;
  const scale = Math.min(4, Math.max(0.5, Number(params.get('scale')) || 1));
  const showLogo = params.get('logo') !== '0';

  const match = useMatch(matchId);
  const m = match.data;
  useMatchStream(matchId, !!m && m.status !== 'FINAL');
  const tournament = useTournament(m?.tournamentId ?? '');
  const t = tournament.data;
  const periods = t?.rules.periods ?? 4;
  const bonus = t?.rules.teamFoulBonus ?? 5;
  const clockMs = useClockMs(m, match.dataUpdatedAt);
  if (!m) return null;

  const logo = showLogo && t ? tournamentLogo(t) : null;
  const status = m.status === 'FINAL' ? 'FINAL' : m.status === 'LIVE' ? periodLabel(m.period, periods) : 'UP NEXT';
  const clock = m.status === 'LIVE' && clockMs != null ? formatClock(clockMs) : null;

  return (
    <div className={clsx('fixed m-6', pos)} style={{ transform: `${pos.includes('-translate-x-1/2') ? 'translateX(-50%) ' : ''}scale(${scale})` }}>
      <div className="flex items-stretch overflow-hidden rounded-2xl text-white shadow-[0_8px_30px_rgba(0,0,0,0.45)]"
        style={{ background: 'rgba(12,14,19,0.92)', fontFamily: 'Inter, system-ui, sans-serif' }}>
        {logo && (
          <div className="flex items-center px-2.5">
            <img src={logo} alt="" className="h-11 w-11 rounded-full object-cover" />
          </div>
        )}
        <TeamCell side="home" name={m.home.shortCode || m.home.name} score={m.homeScore} fouls={m.homeFouls} timeouts={m.homeTimeouts ?? 0} bonus={bonus} />
        <TeamCell side="away" name={m.away.shortCode || m.away.name} score={m.awayScore} fouls={m.awayFouls} timeouts={m.awayTimeouts ?? 0} bonus={bonus} />
        <div className="flex min-w-[96px] flex-col items-center justify-center px-3.5" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <span className={clsx('text-[11px] font-extrabold uppercase tracking-[0.14em]', m.status === 'FINAL' ? 'text-gold' : 'text-white/70')}>{status}</span>
          {clock && (
            <span className={clsx('text-[26px] font-extrabold leading-tight', !m.clockRunning && 'text-white/60')} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {clock}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** One team: colour bar, short name, score (pops when it changes), timeouts used and team fouls this period. */
function TeamCell({ side, name, score, fouls, timeouts, bonus }: {
  side: 'home' | 'away'; name: string; score: number; fouls: number; timeouts: number; bonus: number;
}) {
  const [pop, setPop] = useState(false);
  const prev = useRef(score);
  useEffect(() => {
    if (score === prev.current) return;
    prev.current = score;
    setPop(true);
    const id = setTimeout(() => setPop(false), 700);
    return () => clearTimeout(id);
  }, [score]);
  const inBonus = fouls >= bonus;
  return (
    <div className="flex items-center gap-3 py-2 pl-0 pr-3.5" style={{ borderRight: '1px solid rgba(255,255,255,0.08)' }}>
      <span className={clsx('w-1.5 self-stretch', side === 'home' ? 'bg-home' : 'bg-away')} />
      <div className="flex flex-col">
        <span className="max-w-[140px] truncate text-[19px] font-extrabold uppercase leading-tight tracking-wide">{name}</span>
        <span className="flex items-center gap-2 text-[11px] font-bold text-white/70" style={{ fontVariantNumeric: 'tabular-nums' }}>
          <span>TO {timeouts}</span>
          <span>FOULS {fouls}</span>
          {inBonus && <span className="rounded bg-live px-1 text-[10px] font-extrabold text-white">BONUS</span>}
        </span>
      </div>
      <span className={clsx('min-w-[2ch] text-right text-[34px] font-extrabold leading-none transition-transform duration-300',
        pop ? (side === 'home' ? 'scale-125 text-home' : 'scale-125 text-away') : 'scale-100')}
        style={{ fontVariantNumeric: 'tabular-nums' }}>
        {score}
      </span>
    </div>
  );
}

/** Overlays sit on top of video: no page background, no scrollbars. */
function useTransparentPage() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('overlay-mode');
    return () => root.classList.remove('overlay-mode');
  }, []);
}
