apiVersion: v1
kind: ConfigMap
metadata:
  name: __INSTANCE__-startup
  namespace: __NAMESPACE__
data:
  startup.sh: |
    #!/usr/bin/env bash
    set -euo pipefail

    export HOME=/sandbox
    export HERMES_HOME=/sandbox/.hermes

    if ! command -v hermes >/dev/null 2>&1; then
      echo "ERROR: hermes not found. Rebuild image." >&2
      exit 1
    fi

    echo "Hermes $(hermes --version 2>&1 || true)"
    echo "Trading mode: ${TRADING_MODE:-PAPER}"

    pip install --quiet pyyaml 2>/dev/null || true

    mkdir -p \
      /sandbox/.hermes/skills \
      /sandbox/.hermes/memory \
      /sandbox/.hermes/sessions \
      /sandbox/.hermes/profiles \
      /sandbox/.hermes/auto-skills \
      /sandbox/.hermes/db \
      /sandbox/.hermes/scripts \
      /sandbox/.hermes/cron \
      /sandbox/data \
      /sandbox/output

    # ── Install cron scripts ──
    if [ -d /mnt/scripts ]; then
      for script in /mnt/scripts/*.py /mnt/scripts/*.sh; do
        [ -f "$script" ] || continue
        cp "$script" /sandbox/.hermes/scripts/
        chmod +x "/sandbox/.hermes/scripts/$(basename "$script")"
        echo "  script: $(basename "$script")"
      done
      echo "Installed $(ls /sandbox/.hermes/scripts/ | wc -l) cron scripts"
    fi

    # Copy soul and config from mounted ConfigMaps
    cp /mnt/soul/SOUL.md /sandbox/.hermes/SOUL.md
    cp /mnt/config/config.yaml /sandbox/.hermes/config.yaml

    # Copy references/CONFIG.md if mounted
    if [ -f /mnt/skill-references/CONFIG.md ]; then
      mkdir -p /sandbox/.hermes/skills/references
      cp /mnt/skill-references/CONFIG.md /sandbox/.hermes/skills/references/CONFIG.md
      echo "Installed references/CONFIG.md"
    fi

    # Install skills from all mounted /mnt/skill-* ConfigMaps
    for skill_mount in /mnt/skill-*; do
      [ -d "$skill_mount" ] || continue
      skill_name=$(basename "$skill_mount" | sed 's/^skill-//')
      [ "$skill_name" = "references" ] && continue  # handled above
      skill_dir="/sandbox/.hermes/skills/${skill_name}"
      mkdir -p "$skill_dir"
      if [ -f "${skill_mount}/SKILL.md" ]; then
        cp "${skill_mount}/SKILL.md" "${skill_dir}/SKILL.md"
        echo "  skill: ${skill_name}"
      fi
    done

    # Merge env vars into config.yaml
    python3 <<'PY'
    import os, yaml
    with open("/sandbox/.hermes/config.yaml") as f:
        cfg = yaml.safe_load(f)

    cfg.setdefault("skills", {})["directory"] = "/sandbox/.hermes/skills"
    cfg["skills"]["write_approval"] = False

    cfg.setdefault("model", {})
    cfg["model"]["default"] = os.environ.get("LLM_MODEL", "gemini-2.5-pro")
    cfg["model"]["base_url"] = os.environ.get("OPENAI_BASE_URL",
        "https://generativelanguage.googleapis.com/v1beta/openai/")
    cfg["model"]["provider"] = "custom"
    cfg["model"]["api_key"] = os.environ.get("OPENAI_API_KEY", "")

    cfg.setdefault("agent", {})["reasoning_effort"] = os.environ.get(
        "REASONING_EFFORT", "medium")
    cfg.setdefault("gateway", {})["enabled"] = True

    # Ensure terminal env_passthrough includes trading API vars
    cfg.setdefault("terminal", {}).setdefault("env_passthrough", [])
    for var in ["ALTOGUARDA_API_URL", "ALTOGUARDA_API_KEY"]:
        if var not in cfg["terminal"]["env_passthrough"]:
            cfg["terminal"]["env_passthrough"].append(var)

    with open("/sandbox/.hermes/config.yaml", "w") as f:
        yaml.dump(cfg, f, default_flow_style=False)
    print("Config: model=%s" % cfg["model"]["default"])
    skills = [d for d in os.listdir("/sandbox/.hermes/skills") if not d.startswith('.')]
    print("Loaded %d skills: %s" % (len(skills), ", ".join(sorted(skills))))
    scripts = [f for f in os.listdir("/sandbox/.hermes/scripts") if not f.startswith('.')]
    print("Loaded %d cron scripts: %s" % (len(scripts), ", ".join(sorted(scripts))))
    PY

    echo "=== Starting Hermes gateway (background) ==="
    hermes gateway run > /tmp/hermes-gateway.log 2>&1 &
    sleep 5

    echo "=== Starting Hermes dashboard ==="
    exec hermes dashboard \
      --host "${HERMES_DASHBOARD_HOST:-0.0.0.0}" \
      --port "${HERMES_DASHBOARD_PORT:-9119}" \
      --no-open --skip-build --insecure
