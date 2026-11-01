#!/usr/bin/env bash
# Generate ConfigMap YAML for skills belonging to one agent instance.
#
# Usage:
#   ./skills-configmaps.sh <namespace> <category> [category...]
#   ./skills-configmaps.sh altoguarda-paper common paper dashboard
#   ./skills-configmaps.sh altoguarda-live  common live  dashboard
#
# Each category maps to a subdirectory under product-skills/.
# The "references" directory (CONFIG.md) is included automatically when
# the "common" category is listed.
set -euo pipefail

NAMESPACE="${1:?usage: $0 <namespace> <category...>}"
shift
CATEGORIES=("$@")

SKILLS_DIR="$(cd "$(dirname "$0")/../../../product-skills" && pwd)"

first=true

emit_configmap() {
  local skill_name="$1" skill_file="$2"
  if [ "$first" = true ]; then first=false; else echo "---"; fi
  cat <<EOF
apiVersion: v1
kind: ConfigMap
metadata:
  name: skill-${skill_name}
  namespace: ${NAMESPACE}
  labels:
    app: altoguarda
    component: skill
data:
  SKILL.md: |
$(sed 's/^/    /' "$skill_file")
EOF
}

for category in "${CATEGORIES[@]}"; do
  category_dir="${SKILLS_DIR}/${category}"
  if [ ! -d "$category_dir" ]; then
    echo "WARNING: category directory ${category_dir} not found, skipping" >&2
    continue
  fi

  for skill_dir in "${category_dir}"/*/; do
    skill_name="$(basename "$skill_dir")"
    # references/ holds CONFIG.md, not SKILL.md — handle separately
    if [ "$skill_name" = "references" ]; then
      if [ -f "${skill_dir}/CONFIG.md" ]; then
        if [ "$first" = true ]; then first=false; else echo "---"; fi
        cat <<EOF
apiVersion: v1
kind: ConfigMap
metadata:
  name: skill-references
  namespace: ${NAMESPACE}
  labels:
    app: altoguarda
    component: skill
data:
  CONFIG.md: |
$(sed 's/^/    /' "${skill_dir}/CONFIG.md")
EOF
      fi
      continue
    fi
    skill_file="${skill_dir}/SKILL.md"
    if [ -f "$skill_file" ]; then
      emit_configmap "$skill_name" "$skill_file"
    fi
  done
done
