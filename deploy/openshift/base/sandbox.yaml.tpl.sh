#!/usr/bin/env bash
# Generate the Sandbox CRD YAML for a Altoguarda instance.
#
# Usage:
#   ./sandbox.yaml.tpl.sh <namespace> <instance> <categories...>
#   ./sandbox.yaml.tpl.sh altoguarda-paper altoguarda-paper common paper dashboard
#   ./sandbox.yaml.tpl.sh altoguarda-live  altoguarda-live  common live  dashboard
set -euo pipefail

NAMESPACE="${1:?usage: $0 <namespace> <instance> <categories...>}"
INSTANCE="${2:?}"
shift 2
CATEGORIES=("$@")

SKILLS_DIR="$(cd "$(dirname "$0")/../../../product-skills" && pwd)"

# Collect unique skill names (and detect references/)
declare -a SKILLS=()
HAS_REFERENCES=false
for category in "${CATEGORIES[@]}"; do
  for skill_dir in "${SKILLS_DIR}/${category}"/*/; do
    [ -d "$skill_dir" ] || continue
    name="$(basename "$skill_dir")"
    if [ "$name" = "references" ]; then
      HAS_REFERENCES=true
      continue
    fi
    SKILLS+=("$name")
  done
done
# De-duplicate (paper and live override common skill names like approve-trade)
SKILLS_DEDUP=()
while IFS= read -r s; do
  SKILLS_DEDUP+=("$s")
done < <(printf '%s\n' "${SKILLS[@]}" | sort -u)
SKILLS=("${SKILLS_DEDUP[@]}")

# --- Emit YAML ---
cat <<EOF
apiVersion: agents.x-k8s.io/v1beta1
kind: Sandbox
metadata:
  name: ${INSTANCE}
  namespace: ${NAMESPACE}
  labels:
    app: ${INSTANCE}
    app.kubernetes.io/name: ${INSTANCE}
    app.kubernetes.io/part-of: altoguarda
spec:
  operatingMode: Running
  shutdownPolicy: Retain
  podTemplate:
    metadata:
      labels:
        app: ${INSTANCE}
    spec:
      serviceAccountName: openshell-sandbox
      securityContext:
        fsGroup: 1001310000
      initContainers:
        - name: openshell-supervisor-install
          image: ghcr.io/nvidia/openshell/supervisor:0.0.116
          imagePullPolicy: IfNotPresent
          command: ["/openshell-sandbox", "copy-self", "/opt/openshell/bin/openshell-sandbox"]
          securityContext:
            runAsUser: 0
          volumeMounts:
            - name: openshell-supervisor-bin
              mountPath: /opt/openshell/bin
        - name: workspace-init
          image: image-registry.openshift-image-registry.svc:5000/hermes-agent/hermes-runtime:v2026.9.24
          imagePullPolicy: Always
          securityContext:
            runAsUser: 0
          command:
            - sh
            - -c
            - |
              if [ ! -f /workspace-pvc/.workspace-initialized ]; then
                [ -d /sandbox ] && tar -C /sandbox -cf - . | tar -C /workspace-pvc -xpf -
                touch /workspace-pvc/.workspace-initialized
              fi
          volumeMounts:
            - name: workspace
              mountPath: /workspace-pvc
      containers:
        - name: agent
          image: image-registry.openshift-image-registry.svc:5000/hermes-agent/hermes-runtime:v2026.9.24
          imagePullPolicy: Always
          command: ["bash", "/mnt/startup/startup.sh"]
          ports:
            - name: dashboard
              containerPort: 9119
              protocol: TCP
            - name: api
              containerPort: 8642
              protocol: TCP
          env:
            - name: OPENSHELL_SANDBOX
              value: "${INSTANCE}"
            - name: OPENSHELL_ENDPOINT
              value: https://openshell.openshell.svc.cluster.local:8080
            - name: OPENSHELL_TLS_CA
              value: /etc/openshell-tls/ca.crt
            - name: OPENSHELL_TLS_CERT
              value: /etc/openshell-tls/tls.crt
            - name: OPENSHELL_TLS_KEY
              value: /etc/openshell-tls/tls.key
            - name: OPENSHELL_POLICY_RULES
              value: /etc/openshell/sandbox-policy.rego
            - name: OPENSHELL_POLICY_DATA
              value: /etc/openshell/policy.yaml
            - name: OPENSHELL_TELEMETRY_ENABLED
              value: "true"
            - name: OPENSHELL_SSH_SOCKET_PATH
              value: /run/openshell/ssh.sock
            - name: OPENSHELL_SANDBOX_UID
              value: "1001310000"
            - name: OPENSHELL_SANDBOX_GID
              value: "1001310000"
            - name: HOME
              value: /sandbox
            - name: HERMES_HOME
              value: /sandbox/.hermes
            - name: OPENAI_API_KEY
              valueFrom:
                secretKeyRef:
                  name: ${INSTANCE}-auth
                  key: llm-api-key
                  optional: true
            - name: OPENAI_BASE_URL
              value: https://generativelanguage.googleapis.com/v1beta/openai/
            - name: LLM_MODEL
              value: gemini-2.5-pro
            - name: TRADING_MODE
              value: "${INSTANCE##*-}"
            - name: HERMES_DASHBOARD_BASIC_AUTH_USERNAME
              value: admin
            - name: HERMES_DASHBOARD_BASIC_AUTH_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: ${INSTANCE}-auth
                  key: dashboard-password
            - name: HERMES_DASHBOARD_HOST
              value: "0.0.0.0"
            - name: HERMES_DASHBOARD_PORT
              value: "9119"
            - name: API_SERVER_ENABLED
              value: "true"
            - name: API_SERVER_HOST
              value: "0.0.0.0"
            - name: API_SERVER_PORT
              value: "8642"
            - name: API_SERVER_MODEL_NAME
              value: "${INSTANCE}"
            - name: API_SERVER_KEY
              valueFrom:
                secretKeyRef:
                  name: ${INSTANCE}-auth
                  key: api-server-key
            - name: ALTOGUARDA_API_URL
              valueFrom:
                secretKeyRef:
                  name: ${INSTANCE}-auth
                  key: altoguarda-api-url
                  optional: true
            - name: ALTOGUARDA_API_KEY
              valueFrom:
                secretKeyRef:
                  name: ${INSTANCE}-auth
                  key: altoguarda-api-key
                  optional: true
            - name: HERMES_TIMEZONE
              value: America/New_York
            - name: TZ
              value: America/New_York
            - name: PATH
              value: /sandbox/.venv/bin:/usr/local/bin:/usr/bin:/bin
          resources:
            requests:
              cpu: 250m
              memory: 512Mi
            limits:
              cpu: "2"
              memory: 2Gi
          readinessProbe:
            tcpSocket:
              port: 9119
            initialDelaySeconds: 30
            periodSeconds: 10
          securityContext:
            runAsUser: 0
            appArmorProfile:
              type: Unconfined
            capabilities:
              add: [SYS_ADMIN, NET_ADMIN, SYS_PTRACE, SYSLOG]
          volumeMounts:
            - name: openshell-supervisor-bin
              mountPath: /opt/openshell/bin
              readOnly: true
            - name: openshell-policy
              mountPath: /etc/openshell
              readOnly: true
            - name: openshell-client-tls
              mountPath: /etc/openshell-tls
              readOnly: true
            - name: workspace
              mountPath: /sandbox
            - name: startup
              mountPath: /mnt/startup
            - name: soul
              mountPath: /mnt/soul
            - name: config
              mountPath: /mnt/config
            - name: scripts
              mountPath: /mnt/scripts
EOF

if [ "$HAS_REFERENCES" = true ]; then
  cat <<EOF
            - name: skill-references
              mountPath: /mnt/skill-references
EOF
fi

for skill in "${SKILLS[@]}"; do
  cat <<EOF
            - name: skill-${skill}
              mountPath: /mnt/skill-${skill}
EOF
done

cat <<EOF
      volumes:
        - name: openshell-supervisor-bin
          emptyDir: {}
        - name: openshell-client-tls
          secret:
            secretName: openshell-client-tls
        - name: openshell-policy
          configMap:
            name: ${INSTANCE}-openshell-policy
        - name: startup
          configMap:
            name: ${INSTANCE}-startup
            defaultMode: 0755
        - name: soul
          configMap:
            name: ${INSTANCE}-soul
        - name: config
          configMap:
            name: ${INSTANCE}-config
        - name: scripts
          configMap:
            name: ${INSTANCE}-scripts
            defaultMode: 0755
EOF

if [ "$HAS_REFERENCES" = true ]; then
  cat <<EOF
        - name: skill-references
          configMap:
            name: skill-references
EOF
fi

for skill in "${SKILLS[@]}"; do
  cat <<EOF
        - name: skill-${skill}
          configMap:
            name: skill-${skill}
EOF
done

cat <<EOF
  volumeClaimTemplates:
    - metadata:
        name: workspace
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 5Gi
EOF
