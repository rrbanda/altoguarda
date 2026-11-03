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

# Restart the agent workload only — never altoguarda-web (skills mount on the agent).
DEPLOY=$(oc get deploy -n "$NS" -o name 2>/dev/null \
  | grep -E "deploy/(altoguarda-${ENV}|hermes|.*agent)" \
  | grep -v 'altoguarda-web' \
  | head -1 || true)
if [ -n "${DEPLOY:-}" ]; then
  echo "Restarting $DEPLOY so skill mounts refresh..."
  oc rollout restart -n "$NS" "$DEPLOY" || true
else
  POD=$(oc get pods -n "$NS" -o name 2>/dev/null \
    | grep -E "pod/(altoguarda-${ENV}|hermes|.*agent)" \
    | grep -v 'altoguarda-web' \
    | head -1 || true)
  if [ -n "${POD:-}" ]; then
    echo "Restarting agent ${POD} so mounts refresh..."
    oc delete -n "$NS" "$POD" --wait=false
  else
    echo "No agent deploy/pod in $NS — ConfigMaps applied; restart agent when it exists."
  fi
fi

echo "Done. Verify with:"
echo "  oc get pods -n $NS"
echo "  oc exec -n $NS deploy/altoguarda-$ENV -- grep -n 'Discover Pipeline Changes' /sandbox/.hermes/skills/morning-briefing/SKILL.md | head"
