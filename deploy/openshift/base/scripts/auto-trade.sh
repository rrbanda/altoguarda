#!/usr/bin/env bash
# No-agent auto-trade trigger.
# Calls POST /api/discover/auto-trade and logs the response.
# Runs as no_agent — stdout is delivered verbatim, no LLM involved.
set -euo pipefail

API="${ALTOGUARDA_API_URL:-http://altoguarda-web:3000}"
KEY="${ALTOGUARDA_API_KEY:-}"

HEADERS=(-H "Content-Type: application/json")
[ -n "$KEY" ] && HEADERS+=(-H "x-api-key: $KEY")

RESP=$(curl -s -w "\n%{http_code}" -X POST "${API}/api/discover/auto-trade" \
  "${HEADERS[@]}" -d '{}')

HTTP_CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')

if [ "$HTTP_CODE" = "202" ] || [ "$HTTP_CODE" = "200" ]; then
  echo "auto-trade: $BODY"
elif [ "$HTTP_CODE" = "403" ]; then
  echo "auto-trade BLOCKED (403): PAPER_AUTO_APPROVE not set or LIVE mode"
  echo "$BODY"
  exit 1
else
  echo "auto-trade ERROR (HTTP $HTTP_CODE): $BODY"
  exit 1
fi
