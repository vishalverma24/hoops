# Hoops — basketball tournament app

Web + mobile-friendly app to run basketball tournaments: create tournaments, register teams, score matches live,
and show standings. This folder (`hoops-web`) is the **frontend**; the backend is `../hoops-api` (Spring Boot, see its
CLAUDE.md). Deployment: `../DEPLOY.md` (Vercel + Render + Neon, free tiers).

Owner: senior Java backend developer. Explain frontend/React concepts briefly when they come up; skip Java basics.

## Commands

```bash
npm install
cp .env.example .env     # real API via Vite proxy → http://localhost:8080 (run ../hoops-api/run-local.sh)
npm run dev              # http://localhost:5173
# VITE_USE_MOCKS=true in .env → in-memory sample data, no backend needed
npm run typecheck        # run after every change
npm run build
```

Run `npm run typecheck` before saying a change is done.

## Stack

- React 18, TypeScript (strict, noUnusedLocals), Vite 5, Tailwind 3, React Router 6, TanStack Query 5, clsx
- No UI library, no icon library: icons are inline SVG in `src/components/Icons.tsx`
- Backend: Spring Boot 3.5 (Java 21), PostgreSQL on Neon (branch `main` = prod, `test` = test), Flyway, JWT, SSE
- Hosting (free): frontend on Vercel (`vercel.json`), API on Render (`../render.yaml`), DB on Neon

## Product decisions (already agreed — don't change without asking)

1. **Everything runs through a tournament.** Routes live under `/t/:tournamentId/...`. The only screens outside a
   tournament are lists that lead into one: `/` (tournaments), `/me` (player), `/scorer`, `/admin`.
2. **Four roles:** `ADMIN`, `SCORER`, `PLAYER`, `VIEWER` (anonymous). **Captain is not a role**: it's a
   true/false flag on a player's team membership in one tournament (`MyTeam.youAreCaptain`).
   - Admin: creates tournaments, approves new teams, generates the schedule, assigns a scorer per match, corrects results.
   - Scorer: scores only matches assigned to them, across any number of tournaments (`/scorer`).
   - Player: registers through a listed tournament, either **create a team** (becomes captain, Admin approves) or
     **join a team** (that team's captain approves). Captain manages own roster.
   - Viewer: read-only, no login.
3. **No player-specific records/stats for now.** Don't add per-player stats pages.
4. **One theme only: dark.** No light mode, no theme toggle.
   - Home team is always **orange `#F97316`**, away team always **blue `#60A5FA`**.
   - Tokens are CSS variables in `src/index.css` (RGB triplets), mapped in `tailwind.config.js`. Use token
     classes (`bg-bg`, `bg-surface`, `bg-raised`, `border-line`, `text-ink`, `text-muted`, `bg-accent`,
     `text-accent-on`, `text-home`, `bg-home-soft`, `text-away`, `bg-away-soft`, `text-live`, `text-success`).
     **Never hard-code hex colours in components.**
   - Font: Inter; scores and numbers use `font-extrabold` + `.num` (tabular numbers).
5. **Score is derived from match events**, never typed in (`src/lib/scoring.ts`). Points: FG2 = 2, FG3 = 3, FT_MADE = 1.
   5 personal fouls = fouled out; team foul bonus comes from tournament rules.
6. **Scoring must survive bad connections:** events go through the offline outbox (`src/lib/eventQueue.ts`), each
   with a client `idempotencyKey`. Finalising a match sends `version` for optimistic locking.

## Code map

```
src/
  App.tsx                 all routes (tournament-first)
  api/
    types.ts              DTO shapes — mirror the future Spring Boot DTOs
    client.ts             fetch wrapper: /api/v1 prefix, JWT header, ApiError, USE_MOCKS flag
    hooks.ts              every TanStack Query hook + query keys (qk); mock vs real API switch lives here
    mock.ts               in-memory db + mutation helpers (createTournament, register, decideRegistration, assignScorer)
  auth/                   AuthContext (user, role, login, loginAs demo), RequireRole guard, tokenStore
  components/
    AppShell.tsx          header + global nav (desktop top nav, phone bottom tabs), role-based tabs
    TournamentLayout.tsx  tournament header + tabs; provides { tournament, myRegistration } via useTournamentContext()
    MatchRow.tsx          match card (home orange / away blue)
    ui.tsx                StatusPill, tournamentPill, TeamAvatar, SectionTitle, BackHeader, QueryState, Kpi
  lib/scoring.ts          points, fouls, derived score, date/period formatting
  lib/eventQueue.ts       offline outbox for scorer events
  pages/                  one file per screen
```

## Conventions

- New data → add the type in `types.ts`, the hook in `hooks.ts` (with a mock branch), mock data in `mock.ts`.
  Pages never call `fetch` directly.
- Pages inside a tournament get the tournament from `useTournamentContext()`, not by refetching.
- Wrap query results in `<QueryState>` for loading/error states (the free backend can take ~30 s to wake up).
- Mobile-first: works from 360 px wide, tap targets ≥ 44 px (`min-h-tap`), scorer buttons bigger.
- Accessibility: real `<button>`/`<a>`/`<label>`, `aria-label` on icon-only buttons, never colour alone for meaning.
- `RequireRole` only hides UI. The backend must enforce every permission (scorer assigned to match, captain of team).
- Keep components small; no new dependencies without asking.

## API contract the frontend expects

All under `/api/v1`. Public reads need no token.

```
POST /auth/login                    POST /auth/signup (creates a PLAYER)
GET  /public/tournaments            GET /public/tournaments/{tid}
GET  /public/tournaments/{tid}/matches | /teams | /standings
GET  /public/matches?status=LIVE    GET /public/matches/{mid}   GET /public/matches/{mid}/events
GET  /public/matches/{mid}/rosters  GET /public/matches/{mid}/live (SSE, event "score")
POST /tournaments/{tid}/registrations            (player: CREATE_TEAM or JOIN_TEAM)
GET  /me/registrations              GET /me/tournaments/{tid}/team
POST /me/tournaments/{tid}/team/invites          POST /me/tournaments/{tid}/team/requests/{id}
GET  /scorer/matches
POST /matches/{mid}/events          (Idempotency-Key header)   DELETE /matches/{mid}/events/{eventId}
POST /matches/{mid}/finalize        (body { version })
POST /admin/tournaments             GET /admin/tournaments/{tid}/dashboard
POST /admin/tournaments/{tid}/registrations/{id} (approve/reject)   PUT /admin/matches/{mid}/scorer
POST /admin/tournaments/{tid}/registration {open}   POST /admin/tournaments/{tid}/schedule
GET|POST /admin/scorers
```

## Status and next steps

- Done: all screens, wired to the real API (mocks only with VITE_USE_MOCKS=true); sign-up for players;
  admin creates tournaments + scorer accounts, approves teams, closes registration, generates schedule, assigns scorers.
- Placeholders: correct a final result, remove player, box score, email invites.
- Later: PWA install (vite-plugin-pwa), knockout bracket view, upgrade Vite to the current major (npm audit warnings).

## Court types and formats

- Court: Full court (5v5) or Half court (3x3); baskets are 1/2/3 on both. Use `pointsFor(type, gameType)` from
  `lib/scoring.ts`; never hard-code point values.
- Formats: League (table, top 8 to QF), Knockout, League + Knockout (4 pools, top 2 each to QF). Every tournament
  has QF → SF → Final, so at least 8 teams. Pools, byes and brackets are decided when the Admin draws the fixtures.
- Table: win 3, loss 0; ties by PPG, then +/- per game. Walkover (`Match.walkoverWinner`): +3 to the team that
  showed up, not counted as played; admins set it from the admin tournament page.
- Scorers are per tournament: managed in `components/TournamentScorers.tsx` on the admin tournament page
  (`useAddScorer`, `useRemoveScorer`). `dashboard.scorers` = assignable (tournament scorers + Admins),
  `dashboard.tournamentScorers` = the removable list.
- Registration is "Create a team" only. Captains add players on `RosterManagerPage` (name, phone, date of birth required;
  jersey and position optional). Phone/dob never appear on public pages.
- Age groups: set at creation (`defaultAgeGroups(startDate)`: Under 14/16/19 with "born on or after" 1 Jan cutoffs, Senior),
  editable later on the admin page (`AgeGroupsEditor`). Players give a date of birth (`fitsAgeGroup`). Public Matches/Teams/Standings use
  `AgeGroupTabs` + `useAgeGroupFilter` (`?group=` in the URL). Admin draw controls are per group (`DivisionFixtures`).
- Manage → Edit details: `/admin/t/:id/edit` (`EditTournamentPage`, same form as create). Age groups are edited with
  `AgeGroupsEditor` (rendered outside the details form: no nested forms). Confirmations are on-page, never window.confirm.
- Admin home lists all users (`AdminUsers`: search, add with role + temporary password, remove with on-page confirm).
  Players see a Score tab only when they have matches assigned to score.
- Dates show as dd/mm/yyyy (`formatDate`, `formatDay`, `formatStamp`); date fields use `DateInput` (dd/mm/yyyy text +
  calendar button), never a bare `<input type="date">`. Phones use `PhoneInput` (10 digits).
- `RequireRole` passes the parent outlet context through (child pages of TournamentLayout need it). Pages are wrapped
  in `ErrorBoundary` so a crash shows a message, not a blank screen.
- Player fields live in `components/PlayerFields.tsx` (register page rows + roster page). Admin home has
  Tournaments | Users tabs (`?tab=users`); registrations on the admin tournament page are grouped by age group.
- Draw: `DivisionFixtures` → `DrawSetupPanel` (settings, live sum check, preview with move-team selects, confirm).
  Matches are edited inline in the admin table (`MatchEditRow`). All Admin-only.
- Admin home tabs: Tournaments | Players (`AdminPlayers`, every roster entry) | Users. Scorer lists/names show to Admins only.
- Scorer console: team-only scoring (no player picker, no per-player stats on screen). Finalise confirms on the page.
- A player can have teams in 2 age groups: `TournamentContext.myRegistrations`; My team switches with `?team=`,
  roster page uses `?team=`. Password fields use `PasswordInput` (Show / Hide).
- Draw flow: Set up draw → Confirm (draft, Admin-only, "Draft" pills in the matches table) → edit matches → Publish fixtures
  (or Discard draft). Tournament has `courts` (create/edit form; draw default).
- Scorer console keeps the server score from when it opened (`base`) and adds this session's events; after finalising
  it uses the server's final match and clears local events (no double counting). Free throw button reads "+1".

