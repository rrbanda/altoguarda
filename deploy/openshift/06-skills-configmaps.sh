#!/usr/bin/env bash
# Generate ConfigMap YAML for each product skill.
# Usage: ./06-skills-configmaps.sh [namespace]
#   or:  ./06-skills-configmaps.sh [namespace] | oc apply -f -
set -euo pipefail

NAMESPACE="${1:-swingrb}"
SKILLS_DIR="$(cd "$(dirname "$0")/../../product-skills" && pwd)"

# Core trading skills to deploy.
# Format: category/skill-name
SKILLS=(
  common/assess-market-regime
  common/morning-briefing
  common/scan-market
  common/evaluate-setup
  common/draft-trade-plan
  common/risk-sizing
  common/portfolio-risk-gate
  common/manage-position
  common/end-of-day-review
  common/emergency-procedures
  common/reconcile-broker
  common/watchlist-alerts
  paper/approve-trade
  paper/configure-strategy
)

first=true
for skill_path in "${SKILLS[@]}"; do
  skill_name="$(basename "$skill_path")"
  skill_file="${SKILLS_DIR}/${skill_path}/SKILL.md"
  if [ ! -f "$skill_file" ]; then
    echo "WARNING: ${skill_file} not found, skipping" >&2
    continue
  fi
  if [ "$first" = true ]; then
    first=false
  else
    echo "---"
  fi
  cat <<EOF
apiVersion: v1
kind: ConfigMap
metadata:
  name: skill-${skill_name}
  namespace: ${NAMESPACE}
  labels:
    app: swingrb
    component: skill
data:
  SKILL.md: |
$(sed 's/^/    /' "$skill_file")
EOF
done
