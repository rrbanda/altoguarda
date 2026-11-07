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

    # Order skills must not be on the model. Skip the copy, and delete any
    # copy a previous boot left on the persistent Hermes home.
    rm -rf /sandbox/.hermes/skills/execute-entry /sandbox/.hermes/skills/approve-trade

    # Install skills from all mounted /mnt/skill-* ConfigMaps
    for skill_mount in /mnt/skill-*; do
      [ -d "$skill_mount" ] || continue
      skill_name=$(basename "$skill_mount" | sed 's/^skill-//')
      [ "$skill_name" = "references" ] && continue  # handled above
      case "$skill_name" in
        execute-entry|approve-trade) continue ;;
      esac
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

    # The model does not receive the API key, a terminal, or code execution.
    # Cron scripts still see the pod environment.
    cfg.setdefault("tools", {}).setdefault("code_execution", {})["enabled"] = "off"
    cfg.setdefault("tools", {}).setdefault("file_operations", {})["enabled"] = "off"
    cfg.setdefault("terminal", {})["enabled"] = False
    cfg["terminal"]["env_passthrough"] = []

    with open("/sandbox/.hermes/config.yaml", "w") as f:
        yaml.dump(cfg, f, default_flow_style=False)
    print("Config: model=%s" % cfg["model"]["default"])
    skills = [d for d in os.listdir("/sandbox/.hermes/skills") if not d.startswith('.')]
    print("Loaded %d skills: %s" % (len(skills), ", ".join(sorted(skills))))
    scripts = [f for f in os.listdir("/sandbox/.hermes/scripts") if not f.startswith('.')]
    print("Loaded %d cron scripts: %s" % (len(scripts), ", ".join(sorted(scripts))))
    PY

    # A previous boot may have scheduled web calls. Drop them before the
    # gateway reads jobs.json when this pod cannot authenticate.
    if [ -z "${ALTOGUARDA_API_KEY:-}" ] && [ -s /sandbox/.hermes/cron/jobs.json ]; then
      python3 - <<'PY'
    import json
    from pathlib import Path
    path = Path("/sandbox/.hermes/cron/jobs.json")
    data = json.loads(path.read_text() or "{}")
    drop = {"publish-briefings", "pre-market-scan", "auto-trade"}
    jobs = data.get("jobs", [])
    kept = [job for job in jobs if job.get("name") not in drop]
    if len(kept) != len(jobs):
        data["jobs"] = kept
        path.write_text(json.dumps(data, indent=2) + "\n")
        print("removed web API cron jobs; ALTOGUARDA_API_KEY is unset")
    PY
    fi

    echo "=== Starting Hermes gateway (background) ==="
    hermes gateway run > /tmp/hermes-gateway.log 2>&1 &
    sleep 5

    # Hermes does not schedule the cronjobs: block in config.yaml.
    # jobs.json is the schedule. Keep the publisher present across restarts.
    # These scripts call the web app. Skip them when this agent has no API key
    # rather than registering jobs that fail on every tick.
    if [ -n "${ALTOGUARDA_API_KEY:-}" ]; then
      if ! hermes cron list --all 2>/dev/null | grep -F 'publish-briefings' >/dev/null; then
        hermes cron create "*/10 * * * *" \
          "Publish briefing fences from cron output. No LLM." \
          --name publish-briefings \
          --script publish-briefings.py \
          --no-agent \
          --deliver local \
          || echo "WARN: could not register publish-briefings"
      fi

      if ! hermes cron list --all 2>/dev/null | grep -F 'pre-market-scan' >/dev/null; then
        hermes cron create "0 8 * * 1-5" \
          "Trigger the Discover scan pipeline. No LLM." \
          --name pre-market-scan \
          --script pre-market-scan.sh \
          --no-agent \
          --deliver local \
          || echo "WARN: could not register pre-market-scan"
      fi
    else
      echo "WARN: ALTOGUARDA_API_KEY unset; not scheduling web API cron jobs"
    fi

    # Paper only. The live agent must not schedule auto-approve.
    if [ "__INSTANCE__" != "altoguarda-live" ] && [ -n "${ALTOGUARDA_API_KEY:-}" ]; then
      if ! hermes cron list --all 2>/dev/null | grep -F 'auto-trade' >/dev/null; then
        hermes cron create "30 9,11,13,15 * * 1-5" \
          "Trigger the auto-trade pipeline. No LLM." \
          --name auto-trade \
          --script auto-trade.sh \
          --no-agent \
          --deliver local \
          || echo "WARN: could not register auto-trade"
      fi
    fi

    # Schedules are America/New_York wall clock. HERMES_TIMEZONE must be set.
    # Per-job timezone keys in config.yaml are ignored by Hermes.
    # The cron CLI rejects '#'. Create with a Saturday placeholder; the
    # python block below stores the first-Saturday expression croniter accepts.
    if ! hermes cron list --all 2>/dev/null | grep -F 'monthly-review' >/dev/null; then
      hermes cron create "0 10 * * 6" \
        "Follow the monthly-review skill. Use only the pre-run sections. Do not call curl or the terminal. End with one briefing fence. publish-briefings.py POSTs it." \
        --name monthly-review \
        --skill monthly-review \
        --script performance-data.py \
        --deliver local \
        || echo "WARN: could not register monthly-review"
    fi
    if ! hermes cron list --all 2>/dev/null | grep -F 'quarterly-review' >/dev/null; then
      hermes cron create "0 10 * * 6" \
        "Follow the quarterly-strategy-review skill. Use only the pre-run sections. Do not call curl or the terminal. End with one briefing fence. publish-briefings.py POSTs it." \
        --name quarterly-review \
        --skill quarterly-strategy-review \
        --script performance-data.py \
        --deliver local \
        || echo "WARN: could not register quarterly-review"
    fi

    pin_schedule() {
      local name="$1"
      local expr="$2"
      # grep must read the whole list. grep -q under pipefail exits early,
      # the cron command gets SIGPIPE, and the pin is skipped.
      if hermes cron list --all 2>/dev/null | grep -F "$name" >/dev/null; then
        hermes cron edit "$name" --schedule "$expr" \
          || echo "WARN: could not reschedule $name"
      fi
    }
    pin_schedule pre-market-scan "0 8 * * 1-5"
    pin_schedule morning-briefing "30 8 * * 1-5"
    if [ "__INSTANCE__" != "altoguarda-live" ]; then
      pin_schedule auto-trade "30 9,11,13,15 * * 1-5"
    fi
    pin_schedule watchlist-check "*/15 9-15 * * 1-5"
    pin_schedule eod-review "15 16 * * 1-5"
    pin_schedule broker-reconciliation "30 16 * * 1-5"
    pin_schedule weekly-review "0 10 * * 6"

    # First Saturday of the month, and of Jan/Apr/Jul/Oct. The CLI regex
    # rejects '#', which croniter and the scheduler accept.
    python3 - <<'PY'
    import json
    from cron.jobs import compute_next_run
    from hermes_time import now
    path = "/sandbox/.hermes/cron/jobs.json"
    data = json.load(open(path))
    base = now().isoformat()
    want = {
        "monthly-review": "0 10 * * 6#1",
        "quarterly-review": "0 10 * 1,4,7,10 6#1",
    }
    for job in data.get("jobs", []):
        expr = want.get(job.get("name"))
        if not expr:
            continue
        job.setdefault("schedule", {})
        job["schedule"]["kind"] = "cron"
        job["schedule"]["expr"] = expr
        job["schedule"]["display"] = expr
        job["next_run_at"] = compute_next_run({"kind": "cron", "expr": expr}, base)
        print("pinned", job["name"], job["next_run_at"])
    json.dump(data, open(path, "w"), indent=2)
    PY

    echo "=== Starting Hermes dashboard ==="
    exec hermes dashboard \
      --host "${HERMES_DASHBOARD_HOST:-0.0.0.0}" \
      --port "${HERMES_DASHBOARD_PORT:-9119}" \
      --no-open --skip-build --insecure
