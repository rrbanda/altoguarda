#!/usr/bin/env bash
# Deploy Altoguarda Hermes agent instances to OpenShift.
#
# Creates two isolated namespaces:
#   altoguarda-paper — Paper trading (common + paper + dashboard skills)
#   altoguarda-live  — Live trading  (common + live  + dashboard skills)
#
# Prerequisites:
#   - oc login to the cluster as cluster-admin
#   - hermes-agent namespace with hermes-runtime:v2026.9.24 image
#   - Edit paper/secret.yaml and live/secret.yaml with real credentials
#
# Usage:
#   cd deploy/openshift
#   ./deploy.sh           # deploy both
#   ./deploy.sh paper     # deploy paper only
#   ./deploy.sh live      # deploy live only
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BASE="${SCRIPT_DIR}/base"
TARGET="${1:-both}"

render_template() {
  local tpl="$1" namespace="$2" instance="$3"
  sed -e "s/__NAMESPACE__/${namespace}/g" -e "s/__INSTANCE__/${instance}/g" "$tpl"
}

deploy_instance() {
  local mode="$1"         # paper | live
  local namespace="altoguarda-${mode}"
  local instance="altoguarda-${mode}"
  local instance_dir="${SCRIPT_DIR}/${mode}"

  echo ""
  echo "=============================="
  echo "  Deploying: ${instance}"
  echo "  Namespace: ${namespace}"
  echo "  Mode:      ${mode}"
  echo "=============================="

  # Secrets: user must copy secret.yaml.example → secret.yaml and fill in real values.
  # secret.yaml is gitignored — only the .example template is committed.
  if [ ! -f "${instance_dir}/secret.yaml" ]; then
    echo "ERROR: ${mode}/secret.yaml not found." >&2
    echo "  Create it from the example:" >&2
    echo "    cp ${mode}/secret.yaml.example ${mode}/secret.yaml" >&2
    echo "  Then fill in real values. The file is gitignored." >&2
    echo "  Copy the API key from the existing deployment:" >&2
    echo "    oc get secret hermes-agent-auth -n hermes-agent -o jsonpath='{.data.llm-api-key}' | base64 -d" >&2
    return 1
  fi
  if grep -q 'REPLACE_WITH' "${instance_dir}/secret.yaml"; then
    echo "ERROR: ${mode}/secret.yaml still has placeholder values." >&2
    echo "  Replace all REPLACE_WITH_* values with real credentials." >&2
    return 1
  fi

  echo "[1/7] Namespace..."
  render_template "${BASE}/namespace.yaml.tpl" "$namespace" "$instance" | oc apply -f -

  echo "[2/7] RBAC..."
  render_template "${BASE}/rbac.yaml.tpl" "$namespace" "$instance" | oc apply -f -

  echo "[3/7] Secret..."
  oc apply -f "${instance_dir}/secret.yaml"

  echo "[4/7] ConfigMaps (config, soul, startup, policy)..."
  oc apply -f "${instance_dir}/config.yaml"
  oc apply -f "${instance_dir}/soul.yaml"
  render_template "${BASE}/startup.yaml.tpl" "$namespace" "$instance" | oc apply -f -
  oc apply -f "${instance_dir}/openshell-policy.yaml"

  echo "[5/8] Cron Scripts ConfigMap..."
  oc create configmap "${instance}-scripts" \
    --from-file="${BASE}/scripts/" \
    --namespace="$namespace" \
    --dry-run=client -o yaml | oc apply -f -

  echo "[6/8] Skill ConfigMaps..."
  local categories
  case "$mode" in
    paper) categories=(common paper dashboard) ;;
    live)  categories=(common live dashboard)  ;;
  esac
  bash "${BASE}/skills-configmaps.sh" "$namespace" "${categories[@]}" | oc apply -f -

  echo "[7/8] Service + Routes..."
  render_template "${BASE}/service.yaml.tpl" "$namespace" "$instance" | oc apply -f -
  render_template "${BASE}/routes.yaml.tpl" "$namespace" "$instance" | oc apply -f -

  echo "[8/8] Sandbox..."
  bash "${BASE}/sandbox.yaml.tpl.sh" "$namespace" "$instance" "${categories[@]}" | oc apply -f -

  echo ""
  echo "Waiting for pod..."
  oc wait --for=condition=Ready sandbox/"${instance}" -n "$namespace" --timeout=120s 2>/dev/null || true

  echo ""
  echo "Pod status:"
  oc get pods -n "$namespace"

  local dashboard_host api_host
  dashboard_host=$(oc get route "$instance" -n "$namespace" -o jsonpath='{.spec.host}' 2>/dev/null || echo "pending")
  api_host=$(oc get route "${instance}-api" -n "$namespace" -o jsonpath='{.spec.host}' 2>/dev/null || echo "pending")
  echo ""
  echo "${instance} Dashboard: https://${dashboard_host}"
  echo "${instance} API:       https://${api_host}"
}

case "$TARGET" in
  paper)
    deploy_instance paper
    ;;
  live)
    deploy_instance live
    ;;
  both|"")
    deploy_instance paper
    deploy_instance live
    ;;
  *)
    echo "Usage: $0 [paper|live|both]" >&2
    exit 1
    ;;
esac

echo ""
echo "=== Deployment complete ==="
