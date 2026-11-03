#!/usr/bin/env bash
# Paper-mode Analysis health check (AR-F03 / OD-AN-03).
# Requires: oc logged into the sandbox with altoguarda-paper access.
# Schema: analysis_runs must exist (npx drizzle-kit push against paper DB).
# Usage: ./paper-verify-analysis.sh [--trigger SYMBOL]
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"

TRIGGER_SYMBOL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --trigger)
      TRIGGER_SYMBOL="${2:-}"
      if [ -z "$TRIGGER_SYMBOL" ]; then
        echo "Usage: $0 [--trigger SYMBOL]" >&2
        exit 1
      fi
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--trigger SYMBOL]"
      exit 0
      ;;
    *)
      echo "Unknown arg: $1" >&2
      echo "Usage: $0 [--trigger SYMBOL]" >&2
      exit 1
      ;;
  esac
done

NS=altoguarda-paper
# Analysis can take several minutes; ~20 min default poll window.
POLL_ATTEMPTS="${POLL_ATTEMPTS:-120}"
POLL_SLEEP_SEC="${POLL_SLEEP_SEC:-10}"

echo "== paper auth =="
oc whoami >/dev/null
oc project "$NS" >/dev/null

WEB=$(oc get route altoguarda-web -n "$NS" -o jsonpath='{.spec.host}')
API_KEY=$(oc get secret altoguarda-web-secrets -n "$NS" -o jsonpath='{.data.AGENT_API_KEY}' | base64 -d)
BASE="https://${WEB}"

echo "== paper MCP (momentum-mcp) =="
MCP_OUT=$(oc exec -n "$NS" altoguarda-paper -- hermes mcp list 2>&1 || true)
echo "$MCP_OUT" | tail -8
if ! echo "$MCP_OUT" | grep -q "momentum-mcp"; then
  echo "WARNING: momentum-mcp not listed — committee will fail closed / REVIEW" >&2
fi

echo "== paper web pods =="
oc get pods -n "$NS" -l app=altoguarda-web
IMG=$(oc get deploy altoguarda-web -n "$NS" -o jsonpath='{.spec.template.spec.containers[0].image}')
echo "image=$IMG"
echo "Waiting for altoguarda-web rollout..."
oc rollout status deployment/altoguarda-web -n "$NS" --timeout=300s

EXPECT_RUN_ID=""
SYMBOL_FILTER=""

if [ -n "$TRIGGER_SYMBOL" ]; then
  SYMBOL_FILTER=$(echo "$TRIGGER_SYMBOL" | tr '[:lower:]' '[:upper:]')
  echo "== trigger paper analysis ($SYMBOL_FILTER) =="
  RESP=$(curl -sS -X POST "$BASE/api/analysis/trigger" \
    -H "Content-Type: application/json" \
    -H "x-api-key: ${API_KEY}" \
    -d "{\"symbol\":\"${SYMBOL_FILTER}\"}")
  echo "$RESP"
  EXPECT_RUN_ID=$(echo "$RESP" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("runId",""))')
  if [ -z "$EXPECT_RUN_ID" ]; then
    echo "No runId in trigger response" >&2
    exit 1
  fi
fi

echo "== paper Analysis snapshot (persist=1) =="
POLL_URL="$BASE/api/analysis/trigger?persist=1"
if [ -n "$SYMBOL_FILTER" ]; then
  POLL_URL="${POLL_URL}&symbol=${SYMBOL_FILTER}"
fi

print_summary() {
  local payload="$1"
  local expect_id="$2"
  local symbol_filter="$3"
  python3 - "$payload" "$expect_id" "$symbol_filter" <<'PY'
import json,sys
data=json.loads(sys.argv[1])
expect=sys.argv[2] or ""
symbol=(sys.argv[3] or "").upper()
runs=data.get("runs") or []
if isinstance(data, list):
  runs=data
terminal=("COMPLETED","REVIEW","FAILED")
chosen=None
if expect:
  for r in runs:
    if str(r.get("runId") or "")==expect:
      chosen=r
      break
elif symbol:
  for r in runs:
    if str(r.get("symbol") or "").upper()==symbol and str(r.get("status") or "") in terminal:
      chosen=r
      break
  if chosen is None:
    for r in runs:
      if str(r.get("symbol") or "").upper()==symbol:
        chosen=r
        break
else:
  for r in runs:
    if str(r.get("status") or "") in terminal:
      chosen=r
      break
  if chosen is None and runs:
    chosen=runs[0]
if not chosen:
  print(json.dumps({"ok":False,"error":"no runs","count":len(runs)}, indent=2))
  raise SystemExit(4)
status=str(chosen.get("status") or "")
summary={
  "runId": chosen.get("runId"),
  "symbol": chosen.get("symbol"),
  "status": status,
  "convictionRating": chosen.get("convictionRating"),
  "ok": status in terminal,
}
print(json.dumps(summary, indent=2))
if status not in terminal:
  raise SystemExit(11)  # still running
if status=="FAILED":
  raise SystemExit(3)
PY
}

if [ -n "$EXPECT_RUN_ID" ]; then
  echo "Polling $POLL_URL (expect runId=$EXPECT_RUN_ID)"
  for i in $(seq 1 "$POLL_ATTEMPTS"); do
    LATEST=$(curl -sS -H "x-api-key: ${API_KEY}" "$POLL_URL")
    set +e
    OUT=$(print_summary "$LATEST" "$EXPECT_RUN_ID" "$SYMBOL_FILTER" 2>&1)
    code=$?
    set -e
    echo "t=$((i * POLL_SLEEP_SEC))s $OUT"
    if [ $code -eq 0 ]; then
      echo "Paper Analysis verify OK."
      exit 0
    fi
    if [ $code -eq 3 ]; then
      echo "Paper Analysis ended FAILED." >&2
      exit 3
    fi
    if [ $code -eq 11 ]; then
      sleep "$POLL_SLEEP_SEC"
      continue
    fi
    if [ $code -eq 4 ]; then
      sleep "$POLL_SLEEP_SEC"
      continue
    fi
    echo "poll helper failed (exit $code)" >&2
    exit "$code"
  done
  echo "timeout waiting for analysis run $EXPECT_RUN_ID" >&2
  exit 2
fi

# No trigger: one-shot snapshot of latest persisted run(s)
LATEST=$(curl -sS -H "x-api-key: ${API_KEY}" "$POLL_URL")
echo "$LATEST" | python3 -c 'import json,sys; d=json.load(sys.stdin); runs=d.get("runs") or (d if isinstance(d,list) else []); print(json.dumps({"count":len(runs),"latest":[{"runId":r.get("runId"),"symbol":r.get("symbol"),"status":r.get("status"),"convictionRating":r.get("convictionRating")} for r in runs[:5]]}, indent=2))'
print_summary "$LATEST" "" "" || true
echo "Paper Analysis snapshot OK."
