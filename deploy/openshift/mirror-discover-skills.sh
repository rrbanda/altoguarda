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

POD=$(oc get pods -n "$NS" -l app=altoguarda -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)
if [ -n "${POD:-}" ]; then
  echo "Restarting agent pod $POD so mounts refresh..."
  oc delete pod -n "$NS" "$POD" --wait=false
else
  echo "No agent pod found in $NS — ConfigMaps applied; restart manually when pod exists."
fi

echo "Done. Verify with:"
echo "  oc exec -n $NS deploy/altoguarda-$ENV -- ls /sandbox/.hermes/skills | head"
echo "  oc exec -n $NS deploy/altoguarda-$ENV -- grep -n 'Discover Pipeline Changes' /sandbox/.hermes/skills/morning-briefing/SKILL.md | head"
