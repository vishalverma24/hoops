# hoops-api — Spring Boot backend for Hoops

Read `../hoops-web/CLAUDE.md` for product decisions (tournament-first, 4 roles, captain flag, dark theme, no player stats).
The JSON contract is `src/main/java/com/hoops/api/Dto.java` ↔ `../hoops-web/src/api/types.ts`. Change both together.

## Commands

```bash
./run-local.sh        # profile test, reads .env (TEST database on Neon)
mvn test              # unit tests
mvn -q package        # build the jar
```

## Conventions

- Java 21, Spring Boot 3.5, Lombok on entities only (`@Getter @Setter @NoArgsConstructor`), records for DTOs.
- Schema changes: add `src/main/resources/db/migration/V<n>__what.sql`. Never edit a migration that has run.
  `ddl-auto` is `none`.
- Services own the rules and permission checks (`requireCanScore`, captain checks); controllers stay thin and
  get the user from `CurrentUser.get()`.
- Throw `ApiException` (`notFound`, `badRequest`, `conflict`, `forbidden`); `GlobalExceptionHandler` returns
  `{ "error", "message" }`. The frontend shows `message` to the user, so write it for humans.
- Publish live updates with `LiveService.publish(matchId, "score")` after commit (see `MatchService.afterCommit`).
- Two databases: profile `test` → Neon branch `test` (demo seed on); profile `prod` → Neon branch `main` (no seed).
  Never point local runs at prod.

## Not done yet

- Email invites (endpoint accepts and ignores), password reset, refresh tokens (access token lasts 7 days).
- Admin "correct result" for FINAL games, knockout rounds after round 1, box score endpoint.
- Integration tests with Testcontainers.

## Court types, formats, the draw and the table

- `Tournament.gameType`: `FULL_COURT` (5v5) or `HALF_COURT` (3x3). Baskets are 1/2/3 on both; points always come
  from `EventType.points(GameType)`, never a fixed value.
- The Admin sets up each competition's draw (`DrawRequest`, saved as `DrawSetup`, V9): pools, qualifiers per pool,
  best of the rest (from non-qualifiers, ranked by pool place, then points, PPG, +/- per game), knockout size
  (4/8/16/32; pools × perPool + bestOthers must equal it), start date, first game, courts, minutes between games,
  days between rounds. `POST .../schedule/preview` shows the draw (random pools, or the Admin's `poolOf`);
  `POST .../schedule` confirms it. `PUT /admin/matches/{mid}` edits a scheduled match (date, time, court, teams).
  Minimum 4 teams (`ScheduleGenerator.MIN_TEAMS`); `ScheduleGenerator.problems` holds the validation. Older notes
  below about fixed 4 pools / always a quarter-final describe the suggested defaults only. `LEAGUE`: one table, top 8 to the QF. `KNOCKOUT`: bracket with byes for top seeds.
  `LEAGUE_KNOCKOUT`: 4 pools, top 2 each to the QF (8 pools, winners only, past 32 teams).
- `POST /admin/tournaments/{tid}/schedule` draws; `POST .../schedule/next` seeds the QF from the table(s), then each
  next round from the winners. Only the Final completes a tournament.
- Table: win 3, loss 0 (fixed). Ties: points scored per game (PPG), then +/- per game, then name.
- Walkover: `POST /admin/matches/{mid}/walkover {winner: home|away}` → FINAL 0-0, `Match.walkoverWinner` set.
  The team that showed up gets +3 and advances; the game is not counted as played, PPG and +/- don't change.
- Scorers belong to tournaments (`tournament_scorer`, `Tournament.scorers`, `ScorerService`). Admin adds them with
  `POST /admin/tournaments/{tid}/scorers` (existing scorer email is reused, a new one needs a password) and removes
  with `DELETE .../scorers/{uid}` (unassigns their unfinished matches there). Only the tournament's scorers or an
  Admin can be assigned its matches.
- Registration: only CREATE_TEAM (JOIN_TEAM is rejected). The captain adds players by name with
  `POST /me/tournaments/{tid}/team/players` (no account needed; `TeamMember.user` is null, `TeamMember.name` is shown)
  and removes them with `DELETE .../players/{mid}` (kept as REJECTED). Phone and date of birth are required, position optional;
  phone/dob/age are returned only to the team's captain and Admins (`RegistrationService.player(..., withPhone)`).
- Age groups (`AgeGroup`, table `age_group`, V6): each is its own competition. `Team.ageGroup` and `Match.ageGroup`
  are null when the tournament has none. Draw/next round/standings take `?group=<id>` (`TournamentService.resolveGroup`,
  `StandingsService.inGroup`). `maxTeams` is per age group. Eligibility is a birth-date cutoff: `AgeGroup.bornOnOrAfter` (null = any age, V7);
  players give `dob` (required), age is computed (`TeamMember.currentAge`). Admin edits groups with
  `PUT /admin/tournaments/{tid}/age-groups/{gid}`; existing teams aren't re-checked.
  The admin dashboard returns `divisions` (one per group, or one for the whole tournament). The tournament completes
  when every group that has fixtures has played its final. Groups share the courts: new games are slotted after the
  games already on that day.
- Admin edits: `PUT /admin/tournaments/{tid}` (`UpdateTournament`: name, court, format, dates, venue, max teams, rules;
  court/format locked once fixtures exist; max teams ≥ approved teams per group; points stay 3/0).
  Age groups: `POST/PUT/DELETE /admin/tournaments/{tid}/age-groups[/{gid}]` (remove only when no teams are in it;
  can't add groups once teams joined a tournament without groups). `DELETE /admin/tournaments/{tid}` deletes everything.
- Users (Admin): `GET/POST /admin/users`, `DELETE /admin/users/{uid}` (`UserAdminService`). Removing detaches the
  account from rosters (name stays) and unassigns their games; not yourself, not the last Admin.
- Scoring is per tournament: any account on `Tournament.scorers` (scorer or player account) or an Admin can be assigned;
  never a match their own team plays in. Scorer accounts can register and play.
- `app_user` has `phone` (10 digits), `captain`, `scorer` flags (V8): set automatically on team registration / being
  added as a scorer; Admin can change them with `PATCH /admin/users/{uid}`. Phones are exactly 10 digits everywhere.
- Registration can include `players` (added to the roster in the same request, same checks as `addPlayer`).
- Players by phone: one team per competition (tournament or age group) and at most `MAX_AGE_GROUPS` (2) age groups per
  tournament (`RegistrationService.requireNotOnAnotherTeam`). A user can register a team in up to 2 age groups; the
  `/me/tournaments/{tid}/team` endpoints take `?teamId=` to pick which.
- `GET /admin/players` lists every roster entry (captains included) for the Admin's Players tab.
- Scorers are Admin-only: no public scorer list, and public match endpoints drop `scorerName` (`MatchDto.withoutScorerName`).
- Scoring is by team; `NewEvent.playerId/playerName/jerseyNo` stay optional on the API for per-player stats later.
- Draws are drafts first (`Match.published = false`, V10): hidden from public reads, scorers and players; no scoring,
  walkovers or next round until `POST .../schedule/publish`. `DELETE .../schedule` discards a draft (and its setup).
  Standings show pools only once published, and mark qualifiers from the `DrawSetup`.
- `Tournament.courts` (V10): courts the venue has; the draw setup's default.

