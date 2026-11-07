#!/usr/bin/env bash
# No-agent discover scan trigger.
# Calls POST /api/discover/scan to populate the candidate pipeline.
# Runs as no_agent — stdout is delivered verbatim, no LLM involved.
set -euo pipefail

API="${ALTOGUARDA_API_URL:-http://altoguarda-web:3000}"
KEY="${ALTOGUARDA_API_KEY:-}"

HEADERS=(-H "Content-Type: application/json")
[ -n "$KEY" ] && HEADERS+=(-H "x-api-key: $KEY")

RESP=$(curl -s -w "\n%{http_code}" -X POST "${API}/api/discover/scan" \
  "${HEADERS[@]}" -d '{}')

HTTP_CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')

if [ "$HTTP_CODE" = "202" ] || [ "$HTTP_CODE" = "200" ]; then
  echo "discover-scan: $BODY"
elif [ "$HTTP_CODE" = "409" ]; then
  echo "discover-scan: scan already in progress"
  echo "$BODY"
else
  echo "discover-scan ERROR (HTTP $HTTP_CODE): $BODY"
  exit 1
fi
