#!/usr/bin/env bash
# Poll paper Discover scan until COMPLETED/NO_TRADE/FAILED.
# Usage: ./poll-paper-scan.sh [scanId]
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"

EXPECT_SCAN="${1:-}"
WEB=$(oc get route altoguarda-web -n altoguarda-paper -o jsonpath='{.spec.host}')
API_KEY=$(oc get secret altoguarda-web-secrets -n altoguarda-paper -o jsonpath='{.data.AGENT_API_KEY}' | base64 -d)
BASE="https://${WEB}"

echo "Polling $BASE (expect=${EXPECT_SCAN:-any})"
for i in $(seq 1 120); do
  LATEST=$(curl -sS -H "x-api-key: ${API_KEY}" "$BASE/api/discover")
  CAND=$(curl -sS -H "x-api-key: ${API_KEY}" "$BASE/api/discover/candidates")
  # Disable set -e around python: exit 10 means "scan finished" (not a failure).
  set +e
  python3 - "$i" "$LATEST" "$CAND" "$EXPECT_SCAN" <<'PY'
import json,sys
i=int(sys.argv[1]); d=json.loads(sys.argv[2]); c=json.loads(sys.argv[3]); expect=sys.argv[4]
scan=d.get("scan") or d.get("latest") or d
status=scan.get("status") or ""
sid=str(scan.get("scanId") or "")
cand=c.get("candidates") or {}
wl,od,ac=len(cand.get("watchlist") or []),len(cand.get("onDeck") or []),len(cand.get("actionable") or [])
all_rows=(cand.get("watchlist") or [])+(cand.get("onDeck") or [])+(cand.get("actionable") or [])
junk=[]
for x in all_rows:
  try: px=float(x.get("currentPrice"))
  except: px=None
  try: dist=float(x.get("distanceToPivotPct"))
  except: dist=None
  if (px is not None and px<5) or (dist is not None and abs(dist)>35):
    junk.append(x.get("symbol"))
print(f"t={i*10}s status={status or '?'} sid={sid[:8] or 'none'} wl={wl} od={od} ac={ac} junk={junk}")
done=status in ("COMPLETED","NO_TRADE","FAILED")
if done and (not expect or sid==expect or not sid):
  open("/tmp/ar-paper-scan-done.json","w").write(json.dumps({
    "status":status,"scanId":sid,"wl":wl,"od":od,"ac":ac,"junk":junk,
    "qualifiedCount":scan.get("qualifiedCount"),"universeSize":scan.get("universeSize"),
  },indent=2))
  raise SystemExit(10)
PY
  code=$?
  set -e
  if [ $code -eq 10 ]; then
    echo DONE; cat /tmp/ar-paper-scan-done.json
    echo "=== paper web pods ==="
    oc get pods -n altoguarda-paper -l app=altoguarda-web
    echo "=== paper agent pods ==="
    oc get pods -n altoguarda-paper | head -20
    exit 0
  fi
  if [ $code -ne 0 ]; then
    echo "poll helper failed (exit $code)" >&2
    exit "$code"
  fi
  sleep 10
done
echo "timeout waiting for scan" >&2
exit 2
