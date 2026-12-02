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
