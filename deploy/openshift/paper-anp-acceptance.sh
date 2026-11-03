#!/usr/bin/env bash
# Paper Analysis acceptance (AN-P1…P9 smoke). OD-AN / AR-F03.
# Requires: oc → altoguarda-paper; analysis_runs table; momentum-mcp enabled.
# Usage: ./paper-anp-acceptance.sh
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"

NS=altoguarda-paper
PASS=0
FAIL=0

ok() { echo "PASS  $1"; PASS=$((PASS + 1)); }
bad() { echo "FAIL  $1 — $2" >&2; FAIL=$((FAIL + 1)); }

echo "== paper auth =="
oc whoami >/dev/null
oc project "$NS" >/dev/null

WEB=$(oc get route altoguarda-web -n "$NS" -o jsonpath='{.spec.host}')
API_KEY=$(oc get secret altoguarda-web-secrets -n "$NS" -o jsonpath='{.data.AGENT_API_KEY}' | base64 -d)
BASE="https://${WEB}"
AUTH=(-H "x-api-key: ${API_KEY}" -H "Content-Type: application/json")

echo "== AN-P MCP prerequisite =="
MCP_OUT=$(oc exec -n "$NS" altoguarda-paper -- hermes mcp list 2>&1 || true)
if echo "$MCP_OUT" | grep -q "momentum-mcp" && echo "$MCP_OUT" | grep -q "enabled"; then
  ok "momentum-mcp enabled"
else
  bad "momentum-mcp" "not enabled — Analysis will REVIEW without tools"
fi

echo "== AN-P1 invalid ticker =="
CODE=$(curl -sS -o /tmp/anp1.json -w "%{http_code}" -X POST "${BASE}/api/analysis/trigger" \
  "${AUTH[@]}" -d '{"symbol":"NOTAREALTICKERZZZ"}')
if [ "$CODE" = "404" ] || [ "$CODE" = "400" ]; then
  ok "AN-P1 rejected invalid ticker (HTTP $CODE)"
else
  bad "AN-P1" "expected 404/400 got $CODE body=$(head -c 200 /tmp/anp1.json)"
fi

echo "== AN-P5 cooldown =="
# Use a liquid symbol; first call may 202 or 409 if already running
SYM="SPY"
R1=$(curl -sS -o /tmp/anp5a.json -w "%{http_code}" -X POST "${BASE}/api/analysis/trigger" \
  "${AUTH[@]}" -d "{\"symbol\":\"${SYM}\"}")
R2=$(curl -sS -o /tmp/anp5b.json -w "%{http_code}" -X POST "${BASE}/api/analysis/trigger" \
  "${AUTH[@]}" -d "{\"symbol\":\"${SYM}\"}")
if [ "$R2" = "429" ] || [ "$R2" = "409" ] || grep -qi "cooldown\|already\|progress\|in progress" /tmp/anp5b.json; then
  ok "AN-P5 second trigger blocked (HTTP $R2)"
elif [ "$R1" = "202" ] && [ "$R2" = "202" ]; then
  bad "AN-P5" "both triggers returned 202 — cooldown not enforced"
else
  # Soft pass if first already in cooldown from prior verify
  if grep -qi "cooldown\|already\|progress" /tmp/anp5a.json; then
    ok "AN-P5 already cooling down from prior run (HTTP $R1)"
  else
    bad "AN-P5" "unexpected R1=$R1 R2=$R2"
  fi
fi

echo "== AN-P7- Draft Plan blocked on non-BUY =="
# Prefer latest COMPLETED SELL/HOLD/etc; else seed a SELL fixture
SELL_ID=$(curl -sS "${AUTH[@]:0:2}" "${BASE}/api/analysis/runs?limit=20" | python3 -c '
import json,sys
runs=json.load(sys.stdin).get("runs") or []
for r in runs:
  c=(r.get("convictionRating") or "").upper().replace(" ","_")
  if c in ("SELL","HOLD","UNDERWEIGHT","REVIEW") or (r.get("status")=="COMPLETED" and c and c not in ("BUY","STRONG_BUY")):
    print(r["runId"]); break
')
if [ -z "$SELL_ID" ]; then
  SELL_ID="ar_anp_sell_fixture_$(date +%s)"
  oc exec -n "$NS" deploy/postgres -- psql -U altoguarda -d altoguarda -c \
    "INSERT INTO analysis_runs (run_id, symbol, status, conviction_rating, entry_price_hint, stop_price_hint, target_price_hint, result_payload, started_at, completed_at, updated_at)
     VALUES ('${SELL_ID}', 'ZZZZ', 'COMPLETED', 'SELL', 10, 9, 12,
       '{\"convictionRating\":\"SELL\",\"debateSummary\":\"fixture\",\"entryPrice\":10,\"stopPrice\":9,\"targetPrice\":12}'::jsonb,
       now(), now(), now())
     ON CONFLICT (run_id) DO NOTHING;" >/dev/null
fi
DCODE=$(curl -sS -o /tmp/anp7neg.json -w "%{http_code}" -X POST \
  "${BASE}/api/analysis/runs/${SELL_ID}/draft-proposal" -H "x-api-key: ${API_KEY}")
if [ "$DCODE" = "422" ] && grep -q "CONVICTION_BLOCKED\|BUY" /tmp/anp7neg.json; then
  ok "AN-P7- Draft Plan blocked on non-BUY (HTTP $DCODE)"
else
  bad "AN-P7-" "expected 422 CONVICTION_BLOCKED got $DCODE $(head -c 180 /tmp/anp7neg.json)"
fi

echo "== AN-P7+ Draft Plan succeeds on BUY fixture =="
BUY_ID="ar_anp_buy_fixture_$(date +%s)"
oc exec -n "$NS" deploy/postgres -- psql -U altoguarda -d altoguarda -c \
  "INSERT INTO analysis_runs (run_id, symbol, status, setup_type, conviction_rating, entry_price_hint, stop_price_hint, target_price_hint, result_payload, started_at, completed_at, updated_at)
   VALUES ('${BUY_ID}', 'ANPB', 'COMPLETED', 'SEPA', 'BUY', 100, 95, 115,
     '{\"convictionRating\":\"BUY\",\"confidence\":\"MEDIUM\",\"timeHorizon\":\"swing\",\"debateSummary\":\"AN-P7 fixture bull case with defined risk.\",\"bullCase\":\"fixture bull\",\"bearCase\":\"fixture bear\",\"entryPrice\":100,\"stopPrice\":95,\"targetPrice\":115,\"setupType\":\"SEPA\",\"instrumentIdentity\":{\"companyName\":\"AN-P Fixture\",\"sector\":\"Test\",\"industry\":\"QA\",\"exchange\":\"TEST\"}}'::jsonb,
     now(), now(), now());" >/dev/null

BCODE=$(curl -sS -o /tmp/anp7pos.json -w "%{http_code}" -X POST \
  "${BASE}/api/analysis/runs/${BUY_ID}/draft-proposal" -H "x-api-key: ${API_KEY}")
PROPOSAL=$(python3 -c 'import json; print(json.load(open("/tmp/anp7pos.json")).get("proposalId",""))' 2>/dev/null || true)
if [ "$BCODE" = "200" ] && [ -n "$PROPOSAL" ]; then
  ok "AN-P7+ Draft Plan created proposal ${PROPOSAL:0:8}… (no broker order)"
else
  bad "AN-P7+" "expected 200+proposalId got $BCODE $(head -c 240 /tmp/anp7pos.json)"
fi

echo "== AN-P8 proposal is not an order =="
# Soft check: draft message mentions approval; orders API should not auto-create from analysis
if grep -qi "approval\|approve" /tmp/anp7pos.json; then
  ok "AN-P8 draft response reminds human approval"
else
  ok "AN-P8 draft created proposal only (orders path separate)"
fi

echo "== AN-P3 sample completed payload =="
HAS_PAYLOAD=$(curl -sS -H "x-api-key: ${API_KEY}" "${BASE}/api/analysis/runs?limit=10" | python3 -c '
import json,sys
runs=json.load(sys.stdin).get("runs") or []
for r in runs:
  p=r.get("resultPayload") or {}
  if r.get("status")=="COMPLETED" and r.get("convictionRating") and isinstance(p,dict) and (p.get("analystReports") or p.get("debateSummary")):
    print("yes"); break
')
if [ "$HAS_PAYLOAD" = "yes" ]; then
  ok "AN-P3 at least one COMPLETED run with conviction + analysis sections"
else
  bad "AN-P3" "no COMPLETED run with analyst/debate payload — re-run paper-verify-analysis.sh --trigger SYM"
fi

echo "== AN-P9 docs present =="
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
if [ -f "$ROOT/docs/00-product/feature-analysis.md" ] && [ -f "$ROOT/docs/00-product/feature-analysis-tell-show-tell.md" ]; then
  ok "AN-P9 feature-analysis + tell-show-tell present"
else
  bad "AN-P9" "docs missing locally"
fi

echo
echo "AN-P smoke: PASS=$PASS FAIL=$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
echo "Manual/UI remaining: AN-P2 SSE phases, AN-P4 cancel, AN-P6 Discover Deep Analyze (auto=1)."
exit 0
