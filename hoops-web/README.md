# Hoops — web frontend

React 18 + TypeScript + Vite + Tailwind. Mobile-first, for the basketball tournament app.
One theme: **dark court**. Home team **orange #F97316**, away team **blue #60A5FA**.

## Run it

```bash
npm install
cp .env.example .env        # talks to the API on localhost:8080 through the Vite proxy
npm run dev                 # http://localhost:5173
```

Start the API first (`../hoops-api/run-local.sh`). Demo logins on the TEST database use password `password123`:
`admin@hoops.test`, `scorer@hoops.test`, `captain@hoops.test`, `player@hoops.test`.

No backend handy? Set `VITE_USE_MOCKS=true` in `.env` for in-memory sample data with one-tap demo logins.
In production (Vercel) set `VITE_API_URL=https://<your-api>.onrender.com` and `VITE_USE_MOCKS=false`.

## Screens and routes

Everything runs through a tournament. The only screens outside one are the lists that lead into a tournament.

| Route | Screen | Role |
| --- | --- | --- |
| `/` | Tournaments: live now, registration open, all | Everyone |
| `/t/:tid` | Tournament overview: register call to action, next matches, rules | Everyone |
| `/t/:tid/matches` | Live, upcoming, results | Everyone (Score button for the assigned scorer) |
| `/t/:tid/standings` | Standings | Everyone |
| `/t/:tid/teams` | Approved teams (Admin also sees pending) | Everyone |
| `/t/:tid/m/:mid` | Live match: scoreboard, period scores, play-by-play (SSE) | Everyone |
| `/t/:tid/m/:mid/score` | Scorer console (full screen) | Assigned scorer, Admin |
| `/t/:tid/register` | Register: create a team (become captain) or join one | Player |
| `/t/:tid/team` | My team in this tournament | Player |
| `/t/:tid/team/roster` | Roster manager | Captain of that team |
| `/me` | My tournaments (registrations and status) | Player |
| `/scorer` | My matches across all tournaments | Scorer |
| `/admin` | All tournaments | Admin |
| `/admin/t/new` | Create tournament (details + rules) | Admin |
| `/admin/t/:tid` | Manage tournament: approve teams, assign scorers, matches | Admin |
| `/login` | Sign in (demo buttons in mock mode) | — |

Demo flow (mock mode or the TEST database): sign in as **Admin**, create a tournament → sign out, sign in as **Player**, register a team
for it → sign in as **Admin** again and approve it. Data resets on page refresh.

## Where things live

```
src/
  api/          client.ts (fetch + JWT), hooks.ts (TanStack Query), types.ts, mock.ts
  auth/         AuthContext (role, isCaptain), RequireRole guard, tokenStore
  components/   AppShell (top nav desktop, bottom tabs phone), ui.tsx, Icons.tsx
  lib/          scoring.ts (points, fouls, derived score), eventQueue.ts (offline outbox)
  pages/        one file per screen
  index.css     theme tokens as CSS variables
```

## Theme tokens

All colours are CSS variables in `src/index.css` and exposed to Tailwind in `tailwind.config.js`
(`bg-bg`, `bg-surface`, `text-ink`, `text-muted`, `bg-accent`, `text-home`, `text-away`, `text-live`…).
Change a colour in one place and the whole app follows.

| Token | Hex | Used for |
| --- | --- | --- |
| bg | #0F1115 | Page background |
| surface | #1A1D24 | Cards, bars |
| raised | #24272F | Inputs, pressed states |
| line | #2A2E37 | Borders |
| ink / muted | #F5F5F4 / #A1A1AA | Text |
| accent | #F97316 | Buttons, active tabs, links |
| home | #F97316 | Home team score, avatar, play-by-play |
| away | #60A5FA | Away team score, avatar, play-by-play |
| live | #FCA5A5 | Live badges, fouls, errors |
| success | #86EFAC | Wins, approved, qualified |

## Backend endpoints this expects

```
POST   /api/v1/auth/login
GET    /api/v1/public/tournaments
GET    /api/v1/public/tournaments/{tid}
GET    /api/v1/public/tournaments/{tid}/matches
GET    /api/v1/public/tournaments/{tid}/teams
GET    /api/v1/public/tournaments/{tid}/standings
GET    /api/v1/public/matches?status=LIVE
GET    /api/v1/public/matches/{mid}            GET /api/v1/public/matches/{mid}/events
GET    /api/v1/public/matches/{mid}/live       (SSE: events "score" and "event")

POST   /api/v1/tournaments/{tid}/registrations          (player: create or join team)
GET    /api/v1/me/registrations
GET    /api/v1/me/tournaments/{tid}/team
POST   /api/v1/me/tournaments/{tid}/team/invites        (captain)
POST   /api/v1/me/tournaments/{tid}/team/requests/{id}  (captain approves join / jersey)

GET    /api/v1/scorer/matches                           (assigned, all tournaments)
POST   /api/v1/matches/{mid}/events                     (Idempotency-Key header)
DELETE /api/v1/matches/{mid}/events/{eventId}
POST   /api/v1/matches/{mid}/finalize                   (body: { version })

POST   /api/v1/admin/tournaments
GET    /api/v1/admin/tournaments/{tid}/dashboard
POST   /api/v1/admin/tournaments/{tid}/registrations/{id}   (approve / reject team)
PUT    /api/v1/admin/matches/{mid}/scorer
```

## Deploy (free)

Vercel: see `../DEPLOY.md`. `vercel.json` sets the build and rewrites every path to `index.html` so deep links work.
