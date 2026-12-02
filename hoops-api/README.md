# hoops-api

Spring Boot 3.5 · Java 21 · PostgreSQL (Neon) · Flyway · JWT · SSE. Backend for `hoops-web`.

## Run locally (TEST database)

```bash
brew install maven                 # once
cp .env.example .env               # Neon "test" branch: direct JDBC URL, user, password
./run-local.sh                     # http://localhost:8080
```

- Swagger UI: http://localhost:8080/swagger-ui.html
- Health: http://localhost:8080/actuator/health
- On first start Flyway creates the tables and the **test** profile seeds demo data.
  Demo logins (password `password123`): `admin@hoops.test`, `scorer@hoops.test`, `captain@hoops.test`, `player@hoops.test`.
- No Neon? `docker compose up -d` and point `TEST_DB_URL` at `jdbc:postgresql://localhost:5432/hoops_test` (user/pass `hoops`).

Tests (pure JUnit, no database needed): `mvn test`

## Profiles = databases

| Profile | Database | Demo data | Used by |
| --- | --- | --- | --- |
| `test` (default) | Neon branch `test` via `TEST_DB_URL`, `TEST_DB_USERNAME`, `TEST_DB_PASSWORD` | yes | your laptop |
| `prod` | Neon branch `main` via `PROD_DB_URL`, `PROD_DB_USERNAME`, `PROD_DB_PASSWORD` | no | Render |

Other env vars: `JWT_SECRET` (32+ chars, required in prod), `CORS_ORIGINS` (comma separated, patterns ok),
`ADMIN_EMAIL` + `ADMIN_PASSWORD` (creates the first Admin), `APP_ZONE` (default `Asia/Kolkata`), `PORT`.

## Structure

```
com.hoops
  api/          Dto (all JSON shapes) + controllers: Public, Player, Scorer, Admin, Root
  security/     JWT issue/parse, filter, SecurityConfig (URL rules + CORS), CurrentUser
  user/         AppUser, Role, AuthController (login, signup)
  tournament/   Tournament, TournamentRules (embedded), TournamentService
  team/         Team, TeamMember (= registration), RegistrationService
  match/        Match (table "game"), MatchEvent, MatchService, ScheduleGenerator, LiveService (SSE)
  standings/    StandingsCalculator (pure) + StandingsService
  seed/         AdminBootstrap (all profiles), DemoDataSeeder (test only)
resources/db/migration/V1__init.sql   schema (Flyway)
```

## Rules the code enforces

- Roles: ADMIN, SCORER, PLAYER; anonymous = Viewer. Captain is `team_member.captain`, scoped to one team.
- A scorer may only write to matches where `game.scorer_id` is them (Admin may write to any).
- Only a team's captain (or Admin) approves join requests; only Admin approves new teams.
- Score and fouls come from `game_event`; `POST /matches/{id}/events` is idempotent on `Idempotency-Key`.
- Standings are computed from FINAL games on every read (points, then point difference, then points scored).
- First event on a scheduled game makes it LIVE and moves the tournament to IN_PROGRESS (registration closes).

## Deploy

See `../DEPLOY.md`. Render builds the `Dockerfile` (profile `prod`).
