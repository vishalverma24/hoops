import clsx from 'clsx';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateCustomMatch } from '../api/hooks';
import { CUSTOM_MAX_PLAYERS, CUSTOM_MIN_PLAYERS, GAME_TYPE_LABEL } from '../api/types';
import type { CustomPlayer, GameType, Side } from '../api/types';
import { BackHeader } from '../components/ui';

/** One row as typed: jersey kept as text so the box can be empty. */
interface Row { name: string; jersey: string }
interface TeamForm { name: string; shortCode: string; players: Row[] }

const emptyRows = (n: number): Row[] => Array.from({ length: n }, () => ({ name: '', jersey: '' }));
const newTeam = (gt: GameType): TeamForm => ({ name: '', shortCode: '', players: emptyRows(CUSTOM_MIN_PLAYERS[gt]) });

const DEFAULTS: Record<GameType, { periods: number; minutes: number }> = {
  HALF_COURT: { periods: 1, minutes: 10 },
  FULL_COURT: { periods: 4, minutes: 10 },
};

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-bold text-muted">
      {label}
      {children}
      {hint && <span className="text-xs font-medium">{hint}</span>}
    </label>
  );
}

/**
 * Admin sets up a one-off game: two team names and the players' names (no email or phone needed).
 * 3x3 needs at least 3 players a team, 5x5 at least 5. More players can be added from the scorer console during the game.
 */
export default function CustomMatchPage() {
  const navigate = useNavigate();
  const create = useCreateCustomMatch();
  const [gameType, setGameType] = useState<GameType>('HALF_COURT');
  const [periods, setPeriods] = useState(DEFAULTS.HALF_COURT.periods);
  const [minutes, setMinutes] = useState(DEFAULTS.HALF_COURT.minutes);
  const [title, setTitle] = useState('');
  const [court, setCourt] = useState('Court 1');
  const [venue, setVenue] = useState('');
  const [playerStats, setPlayerStats] = useState(true);
  const [teams, setTeams] = useState<Record<Side, TeamForm>>({ home: newTeam('HALF_COURT'), away: newTeam('HALF_COURT') });
  const [error, setError] = useState<string | null>(null);

  const min = CUSTOM_MIN_PLAYERS[gameType];

  function pickType(gt: GameType) {
    setGameType(gt);
    setPeriods(DEFAULTS[gt].periods);
    setMinutes(DEFAULTS[gt].minutes);
    // Top each team up to the new minimum; extra rows typed already are kept.
    setTeams((t) => {
      const fill = (x: TeamForm) => ({ ...x, players: x.players.length >= CUSTOM_MIN_PLAYERS[gt] ? x.players : [...x.players, ...emptyRows(CUSTOM_MIN_PLAYERS[gt] - x.players.length)] });
      return { home: fill(t.home), away: fill(t.away) };
    });
  }

  function setTeam(side: Side, patch: Partial<TeamForm>) {
    setTeams((t) => ({ ...t, [side]: { ...t[side], ...patch } }));
  }
  function setRow(side: Side, i: number, patch: Partial<Row>) {
    setTeams((t) => ({ ...t, [side]: { ...t[side], players: t[side].players.map((r, j) => (j === i ? { ...r, ...patch } : r)) } }));
  }
  function addRow(side: Side) {
    setTeams((t) => (t[side].players.length >= CUSTOM_MAX_PLAYERS ? t : { ...t, [side]: { ...t[side], players: [...t[side].players, { name: '', jersey: '' }] } }));
  }
  function removeRow(side: Side, i: number) {
    setTeams((t) => ({ ...t, [side]: { ...t[side], players: t[side].players.filter((_, j) => j !== i) } }));
  }

  /** Rows with a name; empty rows are ignored. */
  function filled(side: Side): CustomPlayer[] {
    return teams[side].players
      .filter((r) => r.name.trim())
      .map((r) => ({ name: r.name.trim(), jerseyNo: r.jersey.trim() === '' ? null : Number(r.jersey) }));
  }

  function problem(): string | null {
    for (const side of ['home', 'away'] as Side[]) {
      const label = teams[side].name.trim() || (side === 'home' ? 'Team 1' : 'Team 2');
      if (!teams[side].name.trim()) return `Give ${side === 'home' ? 'Team 1' : 'Team 2'} a name.`;
      const ps = filled(side);
      if (ps.length < min) return `${label} needs at least ${min} players for ${gameType === 'HALF_COURT' ? '3x3' : '5x5'} (has ${ps.length}).`;
      const seen = new Set<number>();
      for (const p of ps) {
        if (p.jerseyNo == null) continue;
        if (seen.has(p.jerseyNo)) return `#${p.jerseyNo} is used twice in ${label}.`;
        seen.add(p.jerseyNo);
      }
    }
    if (teams.home.name.trim().toLowerCase() === teams.away.name.trim().toLowerCase()) return 'The two teams need different names.';
    return null;
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const p = problem();
    setError(p);
    if (p) return;
    create.mutate(
      {
        title: title.trim() || undefined,
        gameType,
        periods,
        periodMinutes: minutes,
        court: court.trim() || undefined,
        venue: venue.trim() || undefined,
        playerStats,
        home: { name: teams.home.name.trim(), shortCode: teams.home.shortCode.trim() || undefined, players: filled('home') },
        away: { name: teams.away.name.trim(), shortCode: teams.away.shortCode.trim() || undefined, players: filled('away') },
      },
      {
        onSuccess: (m) => navigate(`/t/${m.tournamentId}/m/${m.id}/score`),
        onError: (err) => setError((err as Error).message),
      },
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BackHeader to="/admin?tab=custom" title="New custom match" subtitle="A one-off game: type the team names and players, then score it straight away." />
      <form onSubmit={onSubmit} className="flex flex-col gap-6 p-5">
        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-base font-extrabold">Game</h2>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-bold text-muted">Court</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['HALF_COURT', 'FULL_COURT'] as GameType[]).map((g) => (
                <label key={g} className={clsx('flex cursor-pointer flex-col gap-1 rounded-control border-2 p-3.5', gameType === g ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
                  <input type="radio" name="gameType" value={g} checked={gameType === g} onChange={() => pickType(g)} className="sr-only" />
                  <span className="text-[15px] font-extrabold">{GAME_TYPE_LABEL[g]}</span>
                  <span className="text-xs text-muted">At least {CUSTOM_MIN_PLAYERS[g]} players a team</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Match name (optional)" hint="Empty: “Team 1 vs Team 2”">
              <input className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sunday friendly" />
            </Field>
            <Field label="Venue (optional)">
              <input className="input" maxLength={120} value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Stadium Agra" />
            </Field>
            <Field label="Court">
              <input className="input" maxLength={40} value={court} onChange={(e) => setCourt(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Periods">
                <input className="input" type="number" min={1} max={4} required value={periods} onChange={(e) => setPeriods(Math.max(1, Math.min(4, Number(e.target.value) || 1)))} />
              </Field>
              <Field label="Minutes each">
                <input className="input" type="number" min={1} max={20} required value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
              </Field>
            </div>
          </div>
          <label className="flex min-h-tap items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={playerStats} onChange={(e) => setPlayerStats(e.target.checked)} className="h-5 w-5" />
            Player stats: the scorer picks the player for every basket (box score kept)
          </label>
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          {(['home', 'away'] as Side[]).map((side, ti) => {
            const t = teams[side];
            const count = t.players.filter((r) => r.name.trim()).length;
            return (
              <section key={side} className="card flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <h2 className={clsx('text-base font-extrabold', side === 'home' ? 'text-home' : 'text-away')}>Team {ti + 1}</h2>
                  <span className={clsx('text-xs font-bold', count >= min ? 'text-success' : 'text-muted')}>{count}/{min}+ players</span>
                </div>
                <div className="grid grid-cols-[1fr_5rem] gap-2">
                  <input className="input" required maxLength={60} value={t.name} onChange={(e) => setTeam(side, { name: e.target.value })}
                    placeholder={side === 'home' ? 'Agra Hawks' : 'Delhi Kings'} aria-label={`Team ${ti + 1} name`} />
                  <input className="input uppercase" maxLength={3} value={t.shortCode} onChange={(e) => setTeam(side, { shortCode: e.target.value.toUpperCase() })}
                    placeholder="Code" aria-label={`Team ${ti + 1} short code (optional)`} title="Short code on the scoreboard (optional, up to 3 letters)" />
                </div>
                <ol className="flex flex-col gap-2">
                  {t.players.map((r, i) => (
                    <li key={i} className="grid grid-cols-[4.25rem_1fr_2.75rem] gap-2">
                      <input className="input num text-center" inputMode="numeric" maxLength={2} value={r.jersey}
                        onChange={(e) => setRow(side, i, { jersey: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                        placeholder="#" aria-label={`Team ${ti + 1} player ${i + 1} jersey number (optional)`} />
                      <input className="input" maxLength={80} value={r.name} onChange={(e) => setRow(side, i, { name: e.target.value })}
                        placeholder={`Player ${i + 1}${i < min ? '' : ' (optional)'}`} aria-label={`Team ${ti + 1} player ${i + 1} name`} />
                      <button type="button" onClick={() => removeRow(side, i)} disabled={t.players.length <= min}
                        aria-label={`Remove player ${i + 1}`} className="rounded-control border border-line text-lg font-bold text-muted hover:text-live disabled:opacity-30">×</button>
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => addRow(side)} disabled={t.players.length >= CUSTOM_MAX_PLAYERS} className="btn-ghost self-start">
                  + Add player
                </button>
              </section>
            );
          })}
        </div>

        <p className="text-xs text-muted">Only names are needed — no email or phone. Jersey numbers are optional. You can add more players from the scorer console while the game is on (up to {CUSTOM_MAX_PLAYERS} a team).</p>
        {error && <p role="alert" className="text-sm font-semibold text-live">{error}</p>}
        <button type="submit" disabled={create.isPending} className="btn-primary self-start px-6">
          {create.isPending ? 'Setting up…' : 'Create and start scoring'}
        </button>
      </form>
    </div>
  );
}
