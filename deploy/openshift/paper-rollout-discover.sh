#!/usr/bin/env bash
# After: gh auth refresh + oc login to qn6c5 sandbox
# Usage: ./paper-rollout-discover.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:$PATH"

echo "== auth =="
gh auth status
oc whoami
oc project altoguarda-paper

echo "== wait for latest web image build on main =="
# Latest successful Build & Push Web Image on main
RUN_JSON=$(gh run list --repo rrbanda/altoguarda --branch main \
  --workflow "Build & Push Web Image" --limit 5 --json databaseId,conclusion,headSha,displayTitle,status)
echo "$RUN_JSON" | head -c 2000; echo
READY_SHA=$(echo "$RUN_JSON" | python3 -c 'import json,sys; rows=json.load(sys.stdin); 
ok=[r for r in rows if r.get("conclusion")=="success"];
print(ok[0]["headSha"] if ok else "")')
if [ -z "$READY_SHA" ]; then
  echo "No successful image build yet — wait for CI then re-run." >&2
  exit 2
fi
echo "Using image from sha=$READY_SHA"

echo "== rollout paper web =="
oc rollout restart deployment/altoguarda-web -n altoguarda-paper
oc rollout status deployment/altoguarda-web -n altoguarda-paper --timeout=300s

echo "== mirror skills =="
"$ROOT/mirror-discover-skills.sh" paper
"$ROOT/mirror-discover-skills.sh" live

echo "== paper re-scan =="
WEB_URL=$(oc get route altoguarda-web -n altoguarda-paper -o jsonpath='{.spec.host}' 2>/dev/null || true)
API_KEY=$(oc get secret altoguarda-web-secrets -n altoguarda-paper -o jsonpath='{.data.AGENT_API_KEY}' 2>/dev/null | base64 -d || true)
if [ -z "${WEB_URL:-}" ] || [ -z "${API_KEY:-}" ]; then
  echo "Could not resolve route/API key — trigger scan manually against paper web." >&2
  exit 0
fi
echo "POST https://${WEB_URL}/api/discover/scan"
curl -sS -X POST "https://${WEB_URL}/api/discover/scan" \
  -H "Content-Type: application/json" \
  -H "x-api-key: ${API_KEY}" \
  -d '{}'
echo
echo "Done. Poll Discover UI / GET /api/discover until COMPLETED."
