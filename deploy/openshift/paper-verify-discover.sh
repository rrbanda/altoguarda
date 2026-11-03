#!/usr/bin/env bash
# Paper-mode Discover health check (AR-F02).
# Requires: oc logged into the sandbox with altoguarda-paper access.
# Usage: ./paper-verify-discover.sh [--rescan]
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"

RESCAN=0
for arg in "$@"; do
  case "$arg" in
    --rescan) RESCAN=1 ;;
    -h|--help)
      echo "Usage: $0 [--rescan]"; exit 0 ;;
  esac
done

ROOT="$(cd "$(dirname "$0")" && pwd)"
NS=altoguarda-paper

echo "== paper auth =="
oc whoami >/dev/null
oc project "$NS" >/dev/null

WEB=$(oc get route altoguarda-web -n "$NS" -o jsonpath='{.spec.host}')
API_KEY=$(oc get secret altoguarda-web-secrets -n "$NS" -o jsonpath='{.data.AGENT_API_KEY}' | base64 -d)
BASE="https://${WEB}"

echo "== paper web pods =="
oc get pods -n "$NS" -l app=altoguarda-web
IMG=$(oc get deploy altoguarda-web -n "$NS" -o jsonpath='{.spec.template.spec.containers[0].image}')
echo "image=$IMG"
echo "Waiting for altoguarda-web rollout..."
oc rollout status deployment/altoguarda-web -n "$NS" --timeout=300s

echo "== paper agent / hermes (optional enrichment) =="
oc get pods -n "$NS" 2>/dev/null | grep -E 'NAME|hermes|agent|altoguarda' || true
oc get cm -n "$NS" 2>/dev/null | grep -i skill || echo "(no skill ConfigMaps found)"

if [ "$RESCAN" -eq 1 ]; then
  echo "== trigger paper scan =="
  RESP=$(curl -sS -X POST "$BASE/api/discover/scan" \
    -H "Content-Type: application/json" \
    -H "x-api-key: ${API_KEY}" \
    -d '{}')
  echo "$RESP"
  SCAN_ID=$(echo "$RESP" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("scanId",""))')
  if [ -n "$SCAN_ID" ]; then
    "$ROOT/poll-paper-scan.sh" "$SCAN_ID"
  fi
fi

echo "== paper Discover snapshot =="
LATEST=$(curl -sS -H "x-api-key: ${API_KEY}" "$BASE/api/discover")
CAND=$(curl -sS -H "x-api-key: ${API_KEY}" "$BASE/api/discover/candidates")
python3 - "$LATEST" "$CAND" <<'PY'
import json,sys
d=json.loads(sys.argv[1]); c=json.loads(sys.argv[2])
scan=d.get("scan") or d.get("latest") or d
cand=c.get("candidates") or {}
rows=(cand.get("watchlist") or [])+(cand.get("onDeck") or [])+(cand.get("actionable") or [])
junk=[]
for x in rows:
  try: px=float(x.get("currentPrice"))
  except: px=None
  try: dist=float(x.get("distanceToPivotPct"))
  except: dist=None
  reasons=[]
  if px is not None and px<5: reasons.append(f"px={px}")
  if dist is not None and abs(dist)>35: reasons.append(f"dist={dist}")
  if reasons: junk.append({"symbol":x.get("symbol"),"reasons":reasons})
print(json.dumps({
  "status": scan.get("status"),
  "scanId": scan.get("scanId"),
  "qualifiedCount": scan.get("qualifiedCount"),
  "wl": len(cand.get("watchlist") or []),
  "od": len(cand.get("onDeck") or []),
  "ac": len(cand.get("actionable") or []),
  "junk": junk,
  "ok": scan.get("status") in ("COMPLETED","NO_TRADE") and len(junk)==0,
}, indent=2))
if junk:
  raise SystemExit(3)
PY

echo "Paper Discover verify OK."
