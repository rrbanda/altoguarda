#!/usr/bin/env bash
# Mirror Discover-related product skills into an OpenShift agent namespace.
# Usage: ./mirror-discover-skills.sh [paper|live]
# Requires: oc logged in with access to altoguarda-paper / altoguarda-live
set -euo pipefail

ENV="${1:-paper}"
case "$ENV" in
  paper) NS=altoguarda-paper; CATS=(common paper dashboard) ;;
  live)  NS=altoguarda-live;  CATS=(common live dashboard) ;;
  *) echo "usage: $0 [paper|live]" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "$0")" && pwd)"
echo "Mirroring skills → namespace=$NS categories=${CATS[*]}"

"$ROOT/base/skills-configmaps.sh" "$NS" "${CATS[@]}" | oc apply -f -

# Prefer deployment restart (works even if label selector differs)
DEPLOY=$(oc get deploy -n "$NS" -o name 2>/dev/null | grep -E 'altoguarda-(paper|live)|hermes|agent' | head -1 || true)
if [ -z "${DEPLOY:-}" ]; then
  DEPLOY=$(oc get deploy -n "$NS" -o name 2>/dev/null | head -1 || true)
fi
if [ -n "${DEPLOY:-}" ]; then
  echo "Restarting $DEPLOY so skill mounts refresh..."
  oc rollout restart -n "$NS" "$DEPLOY" || true
else
  POD=$(oc get pods -n "$NS" --field-selector=status.phase=Running -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)
  if [ -n "${POD:-}" ]; then
    echo "Restarting agent pod $POD so mounts refresh..."
    oc delete pod -n "$NS" "$POD" --wait=false
  else
    echo "No agent deploy/pod in $NS — ConfigMaps applied; restart when workload exists."
  fi
fi

echo "Done. Verify with:"
echo "  oc get pods -n $NS"
echo "  oc exec -n $NS deploy/altoguarda-$ENV -- grep -n 'Discover Pipeline Changes' /sandbox/.hermes/skills/morning-briefing/SKILL.md | head"
