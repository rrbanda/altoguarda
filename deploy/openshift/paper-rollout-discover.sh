#!/usr/bin/env bash
# Paper-only Discover rollout (AR-F02). Live namespace is intentionally skipped.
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

echo "== mirror skills (paper only) =="
"$ROOT/mirror-discover-skills.sh" paper

echo "== paper re-scan + verify =="
"$ROOT/paper-verify-discover.sh" --rescan
