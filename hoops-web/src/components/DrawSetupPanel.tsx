import { useState } from 'react';
import { useGenerateSchedule, usePreviewDraw } from '../api/hooks';
import { FORMAT_LABEL, KNOCKOUT_SIZES, type Division, type DrawPreview, type DrawRequest, type Tournament, type TournamentFormat } from '../api/types';

const ROUND_NAME: Record<number, string> = { 2: 'Final', 4: 'Semi-final', 8: 'Quarter-final', 16: 'Round of 16', 32: 'Round of 32' };

const FORMAT_HINT: Record<TournamentFormat, string> = {
  LEAGUE: 'Everyone plays everyone in one table; the top teams then play a knockout.',
  KNOCKOUT: 'Straight bracket from the first game; the top seeds get byes if needed.',
  LEAGUE_KNOCKOUT: 'Pools play round robin; the best of each pool (and the best of the rest) go to the knockout.',
};

/** Sensible starting settings for a format and this many teams. */
function defaults(format: TournamentFormat, teams: number, courts: number): DrawRequest {
  const sizes = [...KNOCKOUT_SIZES].sort((a, b) => b - a);
  const fit = (n: number) => sizes.find((x) => x <= n) ?? 4;
  if (format === 'KNOCKOUT') return { format, courts };
  if (format === 'LEAGUE') return { format, courts, knockoutTeams: fit(Math.min(teams, 8)) };
  const pools = Math.max(1, Math.round(teams / 4));
  const ko = fit(Math.max(4, pools * 2));
  const perPool = Math.max(1, Math.floor(ko / pools));
  return { format, courts, pools, perPool, bestOthers: Math.max(0, ko - pools * perPool), knockoutTeams: ko };
}

/**
 * Admin sets up one category's draw, after registration: the format (league, knockout or both), pools and who
 * qualifies, knockout size, and courts.
 * Preview shows a random pool draw; any team can be moved to another pool before confirming.
 */
export function DrawSetupPanel({ tournament, d, onClose }: { tournament: Tournament; d: Division; onClose: () => void }) {
  const [format, setFormat] = useState<TournamentFormat>(d.format ?? tournament.format);
  const pooled = format === 'LEAGUE_KNOCKOUT';
  const group = d.ageGroupId ?? null;
  const preview = usePreviewDraw(tournament.id);
  const draw = useGenerateSchedule(tournament.id);

  const [s, setS] = useState<DrawRequest>(() => ({
    format,
    pools: pooled ? d.plan.pools || 2 : undefined,
    perPool: pooled ? d.plan.qualifiersPerPool || 2 : undefined,
    bestOthers: pooled ? 0 : undefined,
    knockoutTeams: format === 'KNOCKOUT' ? undefined : (format === 'LEAGUE' ? d.plan.qualifiersPerPool : d.plan.bracketSize) || 8,
    courts: tournament.courts ?? 2,
  }));
  function chooseFormat(f: TournamentFormat) {
    setFormat(f);
    setS(defaults(f, d.plan.teams, s.courts));
    setResult(null);
  }
  const [result, setResult] = useState<DrawPreview | null>(null);
  const [previewedFor, setPreviewedFor] = useState('');

  const key = (x: DrawRequest) => JSON.stringify({ ...x, poolOf: undefined });
  const stale = !!result && previewedFor !== key(s);
  const set = (patch: Partial<DrawRequest>) => setS((x) => ({ ...x, ...patch }));

  function runPreview(poolOf?: Record<string, string>) {
    const req = { ...s, poolOf };
    preview.mutate({ group, draw: req }, {
      onSuccess: (p) => {
        setResult(p);
        setPreviewedFor(key(s));
      },
    });
  }

  const sum = (s.pools ?? 0) * (s.perPool ?? 0) + (s.bestOthers ?? 0);
  const k = s.knockoutTeams ?? 0;
  const error = (preview.error ?? draw.error) as Error | null;
  const ready = !!result && !stale && result.problems.length === 0;

  return (
    <div className="flex flex-col gap-4 rounded-[12px] border border-accent/40 bg-accent-soft/40 p-4">
      <h4 className="text-[15px] font-extrabold">Set up the draw{d.ageGroupId ? ` · ${d.name}` : ''}</h4>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-bold text-muted">Format for {d.ageGroupId ? d.name : 'this tournament'} · {d.plan.teams} approved teams</legend>
        <div role="radiogroup" className="flex flex-wrap gap-2">
          {(Object.keys(FORMAT_LABEL) as TournamentFormat[]).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => chooseFormat(f)}
              className={format === f
                ? 'rounded-full border border-accent bg-accent px-3.5 py-1.5 text-sm font-bold text-accent-on'
                : 'rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-bold text-muted hover:text-ink'}>
              {FORMAT_LABEL[f]}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{FORMAT_HINT[format]}</p>
      </fieldset>

      {pooled && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[13px] font-bold text-muted">Pools and who qualifies</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Num label="Pools" min={1} max={8} value={s.pools ?? 1} onChange={(pools) => set({ pools })} />
            <Num label="Qualify from each pool" min={1} max={8} value={s.perPool ?? 1} onChange={(perPool) => set({ perPool })} />
            <Num label="Best of the rest" min={0} max={16} value={s.bestOthers ?? 0} onChange={(bestOthers) => set({ bestOthers })} />
            <KnockoutSelect value={k} onChange={(knockoutTeams) => set({ knockoutTeams })} />
          </div>
          <p className={`text-sm font-semibold ${sum === k ? 'text-success' : 'text-live'}`}>
            {s.pools} pool{s.pools === 1 ? '' : 's'} × {s.perPool} + {s.bestOthers} best of the rest = {sum}
            {sum === k ? ` ✓ ${ROUND_NAME[k] ?? ''}` : ` (needs to be ${k})`}
          </p>
          <p className="text-xs text-muted">
            Best of the rest: from the teams that didn't qualify directly, ranked by place in their pool, then points,
            points per game and +/- per game.
          </p>
        </fieldset>
      )}

      {format === 'LEAGUE' && (
        <div className="grid grid-cols-2 gap-3 sm:w-1/2">
          <KnockoutSelect value={k} onChange={(knockoutTeams) => set({ knockoutTeams })} label="Top of the table to the knockout" />
        </div>
      )}

      {format === 'KNOCKOUT' && (
        <p className="text-sm text-muted">All {d.plan.teams} approved teams go into the bracket; the top seeds get byes if needed.</p>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-[13px] font-bold text-muted">Schedule</legend>
        <p className="text-xs text-muted">Fixtures are just who plays whom, on which court; the organiser decides the days and times. Each category is drawn on its own.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Num label="Courts" min={1} max={8} value={s.courts} onChange={(courts) => set({ courts })} />
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={preview.isPending} onClick={() => runPreview(result && result.pools.length === (s.pools ?? 0) ? result.poolOf : undefined)}>
          {preview.isPending ? 'Working…' : result ? (stale ? 'Preview again' : 'Refresh preview') : 'Preview draw'}
        </button>
        {result && pooled && (
          <button type="button" className="btn-ghost" disabled={preview.isPending} onClick={() => runPreview(undefined)}>Shuffle pools</button>
        )}
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
      </div>

      {result && (
        <div className="flex flex-col gap-3">
          {stale && <p className="text-sm font-semibold text-live">Settings changed since this preview: preview again before drawing.</p>}
          <p className="text-sm">{result.summary}</p>
          {result.problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm font-semibold text-live">
              {result.problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}

          {result.pools.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {result.pools.map((pool) => (
                <div key={pool.name} className="rounded-[10px] bg-surface p-3">
                  <h5 className="mb-2 text-sm font-extrabold">Pool {pool.name} · {pool.teams.length}</h5>
                  <ul className="flex flex-col gap-1.5">
                    {pool.teams.map((team) => (
                      <li key={team.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate font-semibold">{team.name}</span>
                        <select
                          aria-label={`Move ${team.name} to another pool`}
                          className="input min-h-[32px] w-20 py-0.5 text-xs"
                          value={pool.name}
                          disabled={preview.isPending || stale}
                          onChange={(e) => runPreview({ ...result.poolOf, [team.id]: e.target.value })}
                        >
                          {result.pools.map((p) => <option key={p.name} value={p.name}>Pool {p.name}</option>)}
                        </select>
                      </li>
                    ))}
                    {pool.teams.length === 0 && <li className="text-xs text-muted">Empty</li>}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-primary"
              disabled={!ready || draw.isPending}
              onClick={() => draw.mutate({ group, draw: { ...s, poolOf: pooled ? result.poolOf : undefined } }, { onSuccess: onClose })}
            >
              {draw.isPending ? 'Drawing…' : 'Confirm draw'}
            </button>
            <span className="text-xs text-muted">Closes registration for the whole tournament. You can still edit any match afterwards.</span>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-live">{error.message}</p>}
    </div>
  );
}

function Num({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-bold text-muted">
      {label}
      <input className="input" type="number" inputMode="numeric" required min={min} max={max} value={value}
        onChange={(e) => onChange(e.target.value === '' ? min : Math.max(min, Math.min(max, Number(e.target.value))))} />
    </label>
  );
}

function KnockoutSelect({ value, onChange, label = 'Knockout' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-bold text-muted">
      {label}
      <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {KNOCKOUT_SIZES.map((n) => <option key={n} value={n}>{n} teams · {ROUND_NAME[n]}</option>)}
      </select>
    </label>
  );
}
