#!/usr/bin/env bash
# Build, test, commit and push both apps. Nothing is pushed unless everything passes.
# Usage: ./ship.sh "commit message"
set -euo pipefail
cd "$(dirname "$0")"

msg="${1:-}"
if [ -z "$msg" ]; then
  echo "Usage: ./ship.sh \"what changed\"" >&2
  exit 1
fi

step() { printf '\n\033[1;33m▶ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✖ %s — nothing was pushed.\033[0m\n' "$1" >&2; exit 1; }

step "Backend: build and test (hoops-api)"
(cd hoops-api && mvn -q package) || fail "Backend build or tests failed"

step "Frontend: type-check (hoops-web)"
(cd hoops-web && npm run -s typecheck) || fail "Frontend type-check failed"

step "Commit"
git add -A
if git diff --cached --quiet; then
  echo "No changes to commit."
else
  git commit -q -m "$msg"
  git log --oneline -1
fi

step "Push"
git push -q || fail "git push failed"

printf '\n\033[1;32m✔ Pushed. Render and Vercel will redeploy in a couple of minutes.\033[0m\n'
