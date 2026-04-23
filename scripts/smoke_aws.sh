#!/usr/bin/env bash
# Smoke check for deployed API (Cadence_System_Design_v1.md §14 / exit gates).
# Usage: CADENCE_API_URL=https://your-alb-or-origin ./scripts/smoke_aws.sh
set -euo pipefail
BASE_URL="${CADENCE_API_URL:-http://127.0.0.1:8000}"
BASE_URL="${BASE_URL%/}"
curl -fsS "${BASE_URL}/health" >/dev/null
echo "ok: GET ${BASE_URL}/health"
