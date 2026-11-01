#!/usr/bin/env bash
# Deploy SwingRB Hermes agent to OpenShift.
#
# Prerequisites:
#   - oc login to the cluster as cluster-admin
#   - The hermes-agent namespace must exist with hermes-runtime:v2026.9.24
#   - Edit 02-secret.yaml with real credentials before running
#
# Usage:
#   cd deploy/openshift
#   ./deploy.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NAMESPACE="swingrb"

echo "=== SwingRB OpenShift Deployment ==="

# Step 1: Namespace
echo "[1/7] Creating namespace..."
oc apply -f "${SCRIPT_DIR}/00-namespace.yaml"

# Step 2: RBAC (cross-namespace image pull + privileged SCC)
echo "[2/7] Applying RBAC..."
oc apply -f "${SCRIPT_DIR}/01-rbac.yaml"

# Step 3: Secret (must be edited with real values first)
echo "[3/7] Applying secret..."
if grep -q 'REPLACE_WITH' "${SCRIPT_DIR}/02-secret.yaml"; then
  echo "ERROR: Edit 02-secret.yaml and replace placeholder values before deploying." >&2
  echo "  Copy the API key from the hermes-agent namespace:" >&2
  echo "    oc get secret hermes-agent-auth -n hermes-agent -o jsonpath='{.data.llm-api-key}' | base64 -d" >&2
  exit 1
fi
oc apply -f "${SCRIPT_DIR}/02-secret.yaml"

# Step 4: ConfigMaps (config, soul, startup, openshell policy)
echo "[4/7] Applying ConfigMaps..."
oc apply -f "${SCRIPT_DIR}/03-config.yaml"
oc apply -f "${SCRIPT_DIR}/04-soul.yaml"
oc apply -f "${SCRIPT_DIR}/05-startup.yaml"
oc apply -f "${SCRIPT_DIR}/07-openshell-policy.yaml"

# Step 5: Skill ConfigMaps (generated from product-skills/)
echo "[5/7] Generating and applying skill ConfigMaps..."
bash "${SCRIPT_DIR}/06-skills-configmaps.sh" "${NAMESPACE}" | oc apply -f -

# Step 6: Service + Routes
echo "[6/7] Applying Service and Routes..."
oc apply -f "${SCRIPT_DIR}/08-service.yaml"
oc apply -f "${SCRIPT_DIR}/09-routes.yaml"

# Step 7: Sandbox CRD (creates the pod)
echo "[7/7] Applying Sandbox..."
oc apply -f "${SCRIPT_DIR}/10-sandbox.yaml"

echo ""
echo "=== Deployment complete ==="
echo ""
echo "Waiting for pod to start..."
oc wait --for=condition=Ready sandbox/swingrb -n "${NAMESPACE}" --timeout=120s 2>/dev/null || true

echo ""
echo "Pod status:"
oc get pods -n "${NAMESPACE}"

echo ""
DASHBOARD_HOST=$(oc get route swingrb -n "${NAMESPACE}" -o jsonpath='{.spec.host}' 2>/dev/null || echo "pending")
API_HOST=$(oc get route swingrb-api -n "${NAMESPACE}" -o jsonpath='{.spec.host}' 2>/dev/null || echo "pending")
echo "Dashboard: https://${DASHBOARD_HOST}"
echo "API:       https://${API_HOST}"
