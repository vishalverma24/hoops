import { useState } from 'react';
import { useGenerateSchedule, usePreviewDraw } from '../api/hooks';
import { FORMAT_LABEL, KNOCKOUT_SIZES, type Division, type DrawPreview, type DrawRequest, type Tournament, type TournamentFormat } from '../api/types';

const ROUND_NAME: Record<number, string> = { 2: 'Final', 4: 'Semi-final', 8: 'Quarter-final', 16: 'Pre-quarter (Round of 16)', 32: 'Round of 32' };

const FORMAT_HINT: Record<TournamentFormat, string> = {
  LEAGUE: 'Everyone plays everyone in one table. Then choose what the top teams play next.',
  KNOCKOUT: 'Straight bracket from the first game; the top seeds get byes if needed.',
  LEAGUE_KNOCKOUT: 'Pools play round robin; the best of each pool (and the best of the rest) go through to the next stage.',
};

/** Sensible starting settings for a format and this many teams. */
function defaults(format: TournamentFormat, teams: number, courts: number): DrawRequest {
  const sizes = [...KNOCKOUT_SIZES].sort((a, b) => b - a);
  const fit = (n: number) => sizes.find((x) => x <= n) ?? 4;
  if (format === 'KNOCKOUT') return { format, courts, thirdPlace: false };
  if (format === 'LEAGUE') return { format, courts, knockoutTeams: fit(Math.min(teams, 8)), secondLeagueTeams: 0, thirdPlace: false };
  const pools = Math.max(1, Math.round(teams / 4));
  const ko = fit(Math.max(4, pools * 2));
  const perPool = Math.max(1, Math.floor(ko / pools));
  return { format, courts, pools, perPool, bestOthers: Math.max(0, ko - pools * perPool), knockoutTeams: ko, secondLeagueTeams: 0, thirdPlace: false };
}

/**
 * Admin sets up one category's draw, after registration, as a chain of stages: the first stage (pools, one league
 * or a straight knockout), then optionally a super league for the teams that go through, then a knockout of any
 * size (or none: the table decides), plus an optional 3rd-place match. Also courts.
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
    secondLeagueTeams: 0,
    thirdPlace: false,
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
  const set = (patch: Partial<DrawRequest>) => setS((x) => {
    const n = { ...x, ...patch };
    // Pools + super league: everyone who goes through plays in it, so its size follows the pool settings.
    if (n.format === 'LEAGUE_KNOCKOUT' && (n.secondLeagueTeams ?? 0) > 0) {
      n.secondLeagueTeams = Math.max(1, (n.pools ?? 0) * (n.perPool ?? 0) + (n.bestOthers ?? 0));
    }
    return n;
  });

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
  const superOn = (s.secondLeagueTeams ?? 0) > 0;
  // Pools send `sum` teams on: into the super league if there is one, else into the knockout.
  const poolTarget = superOn ? (s.secondLeagueTeams ?? 0) : k;
  function setSuper(on: boolean) {
    const n = on ? (pooled ? sum : Math.min(Math.max(4, k || 6), Math.max(3, d.plan.teams - 1))) : 0;
    // Keep the knockout possible: no bigger than the super league.
    const fitIn = (m: number) => [...KNOCKOUT_SIZES].reverse().find((x) => x <= m) ?? 0;
    // On: keep the knockout no bigger than the super league. Off after pools: a knockout is needed again.
    const ko = on ? (k > n ? fitIn(n) : k) : pooled && k === 0 ? Math.max(fitIn(sum), 2) : k;
    set({ secondLeagueTeams: n, knockoutTeams: ko, thirdPlace: ko >= 4 && !!s.thirdPlace });
  }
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
          </div>
          <p className={`text-sm font-semibold ${sum === poolTarget ? 'text-success' : 'text-live'}`}>
            {s.pools} pool{s.pools === 1 ? '' : 's'} × {s.perPool} + {s.bestOthers} best of the rest = {sum} go through
            {sum === poolTarget ? ` ✓ ${superOn ? 'super league' : ROUND_NAME[k] ?? ''}` : ` (the ${superOn ? 'super league' : 'knockout'} needs ${poolTarget})`}
          </p>
          <p className="text-xs text-muted">
            Best of the rest: from the teams that didn't qualify directly, ranked by place in their pool, then points,
            points per game and +/- per game.
          </p>
        </fieldset>
      )}

      {format !== 'KNOCKOUT' && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[13px] font-bold text-muted">After the {pooled ? 'pools' : 'league'}</legend>

          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5" checked={superOn} onChange={(e) => setSuper(e.target.checked)} />
            <span>
              <span className="font-bold">Super league</span>
              <span className="block text-xs text-muted">The teams that go through play each other once more in a new table.</span>
            </span>
          </label>
          {superOn && !pooled && (
            <div className="grid grid-cols-2 gap-3 sm:w-1/2">
              <Num label="Top of the table in the super league" min={3} max={Math.max(3, d.plan.teams - 1)} value={s.secondLeagueTeams ?? 3}
                onChange={(secondLeagueTeams) => set({ secondLeagueTeams })} />
            </div>
          )}
          {superOn && pooled && (
            <p className="text-xs font-semibold text-success">All {sum} teams that go through play the super league.</p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:w-1/2">
            <KnockoutSelect
              value={k}
              allowNone={pooled ? superOn : true}
              label={superOn ? 'Then from the super league' : pooled ? 'Then the knockout' : 'Then from the table'}
              onChange={(knockoutTeams) => set({ knockoutTeams, thirdPlace: knockoutTeams >= 4 && !!s.thirdPlace })}
            />
          </div>
          {k === 0 && (
            <p className="text-xs text-muted">No knockout: the {superOn ? 'super league' : 'league'} table decides the winner, runner-up and 3rd place.</p>
          )}
        </fieldset>
      )}

      {format === 'KNOCKOUT' && (
        <p className="text-sm text-muted">All {d.plan.teams} approved teams go into the bracket; the top seeds get byes if needed.</p>
      )}

      {(format === 'KNOCKOUT' || k >= 4) && (
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5" checked={!!s.thirdPlace} onChange={(e) => set({ thirdPlace: e.target.checked })} />
          <span>
            <span className="font-bold">3rd-place match</span>
            <span className="block text-xs text-muted">The two semi-final losers play for 3rd, drawn together with the Final.</span>
          </span>
        </label>
      )}

      <StageChain format={format} pools={s.pools ?? 0} superTeams={superOn ? s.secondLeagueTeams ?? 0 : 0} knockout={format === 'KNOCKOUT' ? 0 : k}
        third={!!s.thirdPlace && (format === 'KNOCKOUT' || k >= 4)} teams={d.plan.teams} />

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

function KnockoutSelect({ value, onChange, label = 'Knockout', allowNone = false }: { value: number; onChange: (v: number) => void; label?: string; allowNone?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-bold text-muted">
      {label}
      <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {allowNone && <option value={0}>No knockout · the table decides</option>}
        {KNOCKOUT_SIZES.map((n) => <option key={n} value={n}>{n === 2 ? 'Top 2' : `Top ${n}`} · {ROUND_NAME[n]}</option>)}
      </select>
    </label>
  );
}

/** The stages at a glance: Pools → Super league → Semi-final → Final (+ 3rd place). */
function StageChain({ format, pools, superTeams, knockout, third, teams }: {
  format: TournamentFormat; pools: number; superTeams: number; knockout: number; third: boolean; teams: number;
}) {
  const steps: string[] = [];
  if (format === 'LEAGUE_KNOCKOUT') steps.push(`${pools} pool${pools === 1 ? '' : 's'}`);
  else if (format === 'LEAGUE') steps.push(`League of ${teams}`);
  else steps.push(`Knockout of ${teams}`);
  if (superTeams > 0) steps.push(`Super league of ${superTeams}`);
  if (format !== 'KNOCKOUT') {
    for (let n = knockout; n >= 2; n /= 2) steps.push(ROUND_NAME[n]?.replace(' (Round of 16)', '') ?? `Round of ${n}`);
    if (knockout === 0) steps.push('Table decides');
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
      <span className="text-muted">Stages:</span>
      {steps.map((x, i) => (
        <span key={`${x}-${i}`} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true" className="text-muted">→</span>}
          <span className="rounded-full border border-line bg-surface px-2.5 py-1">{x}</span>
        </span>
      ))}
      {third && <span className="rounded-full border border-bronze/50 bg-bronze-soft px-2.5 py-1">+ 3rd place</span>}
    </div>
  );
}
