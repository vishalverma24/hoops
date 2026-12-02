#!/usr/bin/env bash
# Runs the API on http://localhost:8080 against the TEST database.
# Usage: ./run-local.sh            (reads .env)
set -euo pipefail
cd "$(dirname "$0")"
if [ -f .env ]; then set -a; . ./.env; set +a; fi
exec mvn spring-boot:run -Dspring-boot.run.profiles=test
