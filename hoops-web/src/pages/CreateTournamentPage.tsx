import { useState, type FormEvent, type ReactNode } from 'react';
import { DateInput } from '../components/DateInput';
import { useNavigate, useParams } from 'react-router-dom';
import { useAdminTournament, useBranding, useCreateTournament, useUpdateTournament } from '../api/hooks';
import { AgeGroupsEditor } from '../components/AgeGroupsEditor';
import { LogoPicker } from '../components/LogoPicker';
import { BannerPicker, SponsorsPicker } from '../components/BrandingPicker';
import { tournamentLogo } from '../lib/logos';
import clsx from 'clsx';
import { type Branding, categoryName, defaultAgeGroups, GENDER_LABEL, type Gender, GAME_TYPE_LABEL, type GameType, type NewTournament, type Tournament } from '../api/types';
import { DEFAULT_RULES } from '../lib/scoring';
import { BackHeader, QueryState } from '../components/ui';

const addDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

const COURT_HELP: Record<GameType, string> = {
  FULL_COURT: '5 on court · 4 periods',
  HALF_COURT: '3 on court · 1 period',
};

const initial: NewTournament = {
  name: '',
  gameType: 'FULL_COURT',
  format: 'LEAGUE',
  startDate: addDays(21),
  endDate: addDays(35),
  venue: '',
  maxTeams: 8,
  courts: 2,
  registrationDeadline: addDays(14),
  rules: DEFAULT_RULES.FULL_COURT,
  ageGroups: defaultAgeGroups(addDays(21)),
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

export default function CreateTournamentPage() {
  return <TournamentForm />;
}

/** Manage → Edit details: the same form, filled in from the tournament. */
export function EditTournamentPage() {
  const { tournamentId = '' } = useParams();
  const { data, isLoading, error } = useAdminTournament(tournamentId);
  const branding = useBranding(tournamentId);
  return (
    <QueryState isLoading={isLoading || branding.isLoading} error={error ?? branding.error}>
      {data && branding.data && (
        <TournamentForm key={data.tournament.id} edit={{ tournament: data.tournament, drawn: data.matches.length > 0, branding: branding.data }} />
      )}
    </QueryState>
  );
}

function fromTournament(t: Tournament, b: Branding): NewTournament {
  return {
    name: t.name, gameType: t.gameType, format: t.format, startDate: t.startDate, endDate: t.endDate, venue: t.venue,
    maxTeams: t.maxTeams, courts: t.courts ?? 2, registrationDeadline: t.registrationDeadline ?? '', rules: { ...t.rules }, ageGroups: [],
    prizePool: t.prizePool ?? null,
    logo: tournamentLogo(t), // older tournaments: the built-in logo matching their name
    banner: b.banner ?? null,
    sponsors: b.sponsors,
  };
}

function TournamentForm({ edit }: { edit?: { tournament: Tournament; drawn: boolean; branding: Branding } }) {
  const [f, setF] = useState<NewTournament>(() => (edit ? fromTournament(edit.tournament, edit.branding) : initial));
  const create = useCreateTournament();
  const update = useUpdateTournament(edit?.tournament.id ?? '');
  const navigate = useNavigate();
  const locked = !!edit?.drawn; // the court type is fixed once fixtures are drawn
  const saving = create.isPending || update.isPending;
  const saveError = (create.error ?? update.error) as Error | null;

  const set = <K extends keyof NewTournament>(k: K, v: NewTournament[K]) => setF((x) => ({ ...x, [k]: v }));
  const setRule = (k: keyof NewTournament['rules'], v: number) => setF((x) => ({ ...x, rules: { ...x.rules, [k]: v } }));

  const setGroup = (i: number, patch: Partial<NewTournament['ageGroups'][number]>) =>
    setF((x) => ({ ...x, ageGroups: x.ageGroups.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const removeGroup = (i: number) => setF((x) => ({ ...x, ageGroups: x.ageGroups.filter((_, j) => j !== i) }));
  const addGroup = () => setF((x) => ({ ...x, ageGroups: [...x.ageGroups, { name: '', bornOnOrAfter: null, gender: 'OPEN' as Gender, maxTeams: null, playerStats: false }] }));
  const groupNames = f.ageGroups.map((g) => g.name.trim().toLowerCase());
  const groupError = groupNames.some((n, i) => n && groupNames.indexOf(n) !== i) ? 'Two age groups have the same name.' : null;

  const dateError =
    f.endDate < f.startDate ? 'End date is before the start date.' : f.registrationDeadline > f.startDate ? 'Registration must close before the tournament starts.' : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (dateError || groupError) return;
    if (edit) {
      const { ageGroups: _skip, ...details } = f;
      update.mutate(
        // Banner "" and sponsors [] tell the server to remove them (absent would mean "keep").
        { ...details, name: f.name.trim(), venue: f.venue.trim(), registrationDeadline: f.registrationDeadline || undefined,
          banner: f.banner ?? '', sponsors: f.sponsors ?? [] },
        { onSuccess: () => navigate(`/admin/t/${edit.tournament.id}`) },
      );
      return;
    }
    const ageGroups = f.ageGroups
      .map((g) => ({ name: g.name.trim(), bornOnOrAfter: g.bornOnOrAfter || null, gender: g.gender ?? 'OPEN', maxTeams: g.maxTeams || null, playerStats: !!g.playerStats }))
      .filter((g) => g.name);
    create.mutate({ ...f, name: f.name.trim(), venue: f.venue.trim(), ageGroups }, { onSuccess: (t) => navigate(`/admin/t/${t.id}`) });
  }

  const num = (v: string) => Math.max(0, Number(v) || 0);

  return (
    <div className="mx-auto max-w-2xl">
      {edit ? (
        <BackHeader to={`/admin/t/${edit.tournament.id}`} title={`Edit · ${edit.tournament.name}`}
          subtitle={locked ? 'Fixtures are drawn: the court type is fixed. Rule changes apply to games from now on.' : 'Changes show up for everyone straight away.'} />
      ) : (
        <BackHeader to="/admin" title="New tournament" subtitle="Players can register as soon as it's created." />
      )}
      <form onSubmit={onSubmit} className="flex flex-col gap-6 p-5">
        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-base font-extrabold">Details</h2>
          <Field label="Name">
            <input className="input" required minLength={3} maxLength={60} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Winter League 2027" />
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-bold text-muted">Court</legend>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(GAME_TYPE_LABEL) as GameType[]).map((g) => (
                <label
                  key={g}
                  className={clsx(
                    'flex flex-col gap-1 rounded-control border-2 p-3.5',
                    locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                    f.gameType === g ? 'border-accent bg-accent-soft' : 'border-line bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="gameType"
                    value={g}
                    checked={f.gameType === g}
                    disabled={locked}
                    onChange={() => setF((x) => ({ ...x, gameType: g, rules: { ...DEFAULT_RULES[g] } }))}
                    className="sr-only"
                  />
                  <span className="text-[15px] font-extrabold">{GAME_TYPE_LABEL[g]}</span>
                  <span className="text-xs text-muted">{COURT_HELP[g]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Venue">
              <input className="input" required value={f.venue} onChange={(e) => set('venue', e.target.value)} placeholder="Andheri Sports Complex" />
            </Field>
            <Field label="Start date"><DateInput required value={f.startDate} onChange={(v) => set('startDate', v)} aria-label="Start date" /></Field>
            <Field label="End date"><DateInput required value={f.endDate} onChange={(v) => set('endDate', v)} aria-label="End date" /></Field>
            <Field label={f.ageGroups.length ? 'Max teams per category (default)' : 'Max teams'} hint="At least 8: every competition has a quarter-final"><input className="input" type="number" min={8} max={64} required value={f.maxTeams} onChange={(e) => set('maxTeams', num(e.target.value))} /></Field>
            <Field label="Courts" hint="How many courts the venue has; games run on them at the same time"><input className="input" type="number" min={1} max={8} required value={f.courts} onChange={(e) => set('courts', num(e.target.value))} /></Field>
            <Field label="Cash prize pool (₹)" hint="Shown on the tournament card. Leave empty if not announced.">
              <input className="input" type="number" min={0} step={500} inputMode="numeric" placeholder="e.g. 50000"
                value={f.prizePool ?? ''} onChange={(e) => set('prizePool', e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))))} />
            </Field>
            <Field label="Registration closes"><DateInput required={!edit} value={f.registrationDeadline} onChange={(v) => set('registrationDeadline', v)} aria-label="Registration closes" /></Field>
          </div>
        </section>

        <section className="card flex flex-col gap-5 p-5">
          <div>
            <h2 className="text-base font-extrabold">Logo &amp; branding</h2>
            <p className="text-sm text-muted">
              The logo shows large on the tournament card and page. Add a banner and your sponsors' logos to brand the tournament page.
            </p>
          </div>
          <LogoPicker value={f.logo} onChange={(logo) => set('logo', logo)} />
          <BannerPicker value={f.banner} onChange={(banner) => set('banner', banner)} />
          <SponsorsPicker value={f.sponsors ?? []} onChange={(sponsors) => set('sponsors', sponsors)} />
        </section>

        {!edit && (
          <section className="card flex flex-col gap-4 p-5">
            <div>
              <h2 className="text-base font-extrabold">Age groups</h2>
              <p className="text-sm text-muted">
                Each category is its own competition with its own teams, draw, table and final. Run the same age for boys and
                girls by adding it twice with Boys and Girls; each can have its own team limit. Players must be born on or after
                the date. Remove them all for one open competition. Tick Player stats for the categories where scorers should
                credit every point, rebound and assist to a player (box scores, stat leaders, player profiles); every player
                in those categories needs an email.
              </p>
            </div>
            {f.ageGroups.length > 0 && (
              <ul className="flex flex-col gap-2">
                {f.ageGroups.map((g, i) => (
                  <li key={i} className="grid grid-cols-2 items-center gap-2 md:grid-cols-[1fr_110px_150px_96px_auto_auto]">
                    <input className="input col-span-2 md:col-span-1" required maxLength={40} placeholder="Name, e.g. Under 16" aria-label={`Category ${i + 1} name`}
                      value={g.name} onChange={(e) => setGroup(i, { name: e.target.value })} />
                    <select className="input" aria-label={`Category ${i + 1}: boys or girls`} value={g.gender ?? 'OPEN'}
                      onChange={(e) => { const gender = e.target.value as Gender; setGroup(i, { gender, name: g.name ? categoryName(g.name, gender) : g.name }); }}>
                      {(Object.keys(GENDER_LABEL) as Gender[]).map((k) => <option key={k} value={k}>{GENDER_LABEL[k]}</option>)}
                    </select>
                    <DateInput aria-label={`Category ${i + 1}: born on or after`} title="Born on or after (empty = any age)"
                      value={g.bornOnOrAfter ?? ''} onChange={(v) => setGroup(i, { bornOnOrAfter: v || null })} />
                    <input className="input" type="number" min={2} max={64} placeholder={`${f.maxTeams} teams`} title="Max teams in this category (empty = the default above)"
                      aria-label={`Category ${i + 1}: max teams`} value={g.maxTeams ?? ''}
                      onChange={(e) => setGroup(i, { maxTeams: e.target.value === '' ? null : num(e.target.value) })} />
                    <label className="flex min-h-tap items-center gap-2 text-[13px] font-semibold" title="Scorers credit each basket, rebound, assist… to a player. Players then need an email.">
                      <input type="checkbox" checked={!!g.playerStats} onChange={(e) => setGroup(i, { playerStats: e.target.checked })}
                        aria-label={`Category ${i + 1}: player stats`} />
                      Player stats
                    </label>
                    <button type="button" className="min-h-tap px-2 text-[13px] font-bold text-live" onClick={() => removeGroup(i)}
                      aria-label={`Remove ${g.name || 'age group'}`}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-ghost" onClick={addGroup} disabled={f.ageGroups.length >= 12}>Add category</button>
              <span className="text-xs text-muted">The date is "born on or after": a player born on that day can play. Leave it empty for any age. You can change dates later from the admin page.</span>
            </div>
            {groupError && <p role="alert" className="text-sm font-semibold text-live">{groupError}</p>}
          </section>
        )}

        {!edit && (
        <p className="rounded-control bg-raised px-4 py-3 text-sm text-muted">
          <b className="text-ink">Fixtures and pools are drawn later.</b> Once registration closes, the draw uses the final number of
          approved teams (at least 8) to decide pools, byes and the bracket. You'll see a preview before drawing.
          Table: win 3, loss 0; ties go to points per game, then +/- per game.
        </p>
        )}

        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-base font-extrabold">Rules</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Periods"><input className="input" type="number" min={1} max={4} value={f.rules.periods} onChange={(e) => setRule('periods', num(e.target.value))} /></Field>
            <Field label="Minutes each"><input className="input" type="number" min={1} max={20} value={f.rules.periodMinutes} onChange={(e) => setRule('periodMinutes', num(e.target.value))} /></Field>
            <Field label="Team foul bonus"><input className="input" type="number" min={1} value={f.rules.teamFoulBonus} onChange={(e) => setRule('teamFoulBonus', num(e.target.value))} /></Field>
            <Field label="Max players" hint="Per team, including the captain: 3 to 12. A captain can still register alone and add players later.">
              <input className="input" type="number" min={3} max={12} value={f.rules.maxPlayers} onChange={(e) => setRule('maxPlayers', num(e.target.value))} />
            </Field>
          </div>
        </section>

        {(dateError || saveError) && (
          <p role="alert" className="text-sm font-semibold text-live">{dateError ?? `Couldn't save. ${saveError?.message}`}</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => navigate(edit ? `/admin/t/${edit.tournament.id}` : '/admin')}>Cancel</button>
          <button className="btn-primary" disabled={saving || !!dateError || !!groupError}>
            {saving ? 'Saving…' : edit ? 'Save changes' : 'Create and open registration'}
          </button>
        </div>
      </form>
      {edit && (
        <div className="-mx-5 pb-8 md:mx-0">
          <AgeGroupsEditor tournamentId={edit.tournament.id} groups={edit.tournament.ageGroups} manage />
        </div>
      )}
    </div>
  );
}
