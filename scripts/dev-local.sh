#!/usr/bin/env bash
# Run local dependencies (Postgres + Valkey), migrate, then FastAPI, worker, and Next.js.
# Optional Nest gateway on :4001: ./scripts/dev-local.sh --gateway  or  CADENCE_DEV_GATEWAY=1
# Prereqs: Docker, uv, npm deps (make bootstrap). Configure backend/ai and apps/web env files.
# Teardown data containers: make down

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE=(docker compose -f "$ROOT/docker-compose.dev.yml")

USE_GATEWAY=0
for arg in "$@"; do
  case "$arg" in
    --gateway) USE_GATEWAY=1 ;;
    -h|--help)
      echo "Usage: $0 [--gateway]"
      echo "  --gateway   Also start Nest on http://127.0.0.1:4001 (proxy to FastAPI). Web still uses :8000 unless you change .env.local."
      exit 0
      ;;
  esac
done
if [[ "${CADENCE_DEV_GATEWAY:-}" == "1" ]]; then
  USE_GATEWAY=1
fi

if ! command -v docker &>/dev/null; then
  echo "docker not found" >&2
  exit 1
fi
if ! command -v uv &>/dev/null; then
  echo "uv not found; run: make bootstrap" >&2
  exit 1
fi
if [[ ! -d "$ROOT/apps/web/node_modules" ]]; then
  echo "apps/web/node_modules missing; run: make bootstrap" >&2
  exit 1
fi
if [[ "$USE_GATEWAY" -eq 1 ]] && [[ ! -d "$ROOT/backend/api/node_modules" ]]; then
  echo "backend/api/node_modules missing; run: make bootstrap" >&2
  exit 1
fi

wait_compose_healthy() {
  local i=0
  local max=90
  while [[ $i -lt $max ]]; do
    local ok=1
    for svc in postgres valkey; do
      local cid
      cid="$("${COMPOSE[@]}" ps -q "$svc" 2>/dev/null | head -1)"
      if [[ -z "$cid" ]]; then
        ok=0
        break
      fi
      local st
      st="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}nohealth{{end}}' "$cid" 2>/dev/null || echo unknown)"
      if [[ "$st" != "healthy" ]]; then
        ok=0
        break
      fi
    done
    if [[ "$ok" -eq 1 ]]; then
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  echo "Timeout waiting for postgres/valkey to become healthy." >&2
  return 1
}

PIDS=()
cleanup() {
  local pid
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
}

trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM

cd "$ROOT"

set +e
"${COMPOSE[@]}" up -d --wait
compose_rc=$?
set -e
if [[ "$compose_rc" -ne 0 ]]; then
  "${COMPOSE[@]}" up -d
  wait_compose_healthy
fi

echo "Running migrations..."
( cd "$ROOT/backend/ai" && uv run alembic upgrade head )

echo "Starting FastAPI :8000, worker, Next.js :3000 ..."
( cd "$ROOT/backend/ai" && exec uv run uvicorn api.main:app --reload --host 0.0.0.0 --port 8000 ) &
PIDS+=($!)

( cd "$ROOT/backend/ai" && exec uv run python -m workers.runner ) &
PIDS+=($!)

( cd "$ROOT/apps/web" && exec npm run dev ) &
PIDS+=($!)

if [[ "$USE_GATEWAY" -eq 1 ]]; then
  echo "Starting Nest gateway :4001 -> ${BACKEND_ORIGIN:-http://127.0.0.1:8000}"
  ( cd "$ROOT/backend/api" && exec env PORT=4001 BACKEND_ORIGIN="${BACKEND_ORIGIN:-http://127.0.0.1:8000}" npm run start:dev ) &
  PIDS+=($!)
  echo "Gateway: http://127.0.0.1:4001 — point NEXT_PUBLIC_API_URL here only if testing the proxy."
fi

echo "Open http://localhost:3000  (API http://localhost:8000). Ctrl+C stops app processes; Docker keeps running (make down to remove volumes)."

wait
