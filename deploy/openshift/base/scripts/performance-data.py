#!/usr/bin/env python3
"""Pre-run script for periodic review cron jobs (weekly/monthly/quarterly).

Fetches performance data and trade history for the agent to analyze.
"""
import json
import os
import urllib.request
import urllib.error

API = os.environ.get("ALTOGUARDA_API_URL", "http://altoguarda-web:3000")
KEY = os.environ.get("ALTOGUARDA_API_KEY", "")


def get(path):
    headers = {"Accept": "application/json"}
    if KEY:
        headers["Authorization"] = f"Bearer {KEY}"
    req = urllib.request.Request(f"{API}{path}", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode())
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        return {"error": str(e)}


def fmt(label, data):
    print(f"## {label}\n")
    print(f"```json\n{json.dumps(data, indent=2, default=str)}\n```\n")


def newest_reconciliation(payload):
    if not isinstance(payload, dict):
        return payload
    rows = []
    latest = payload.get("latest")
    if isinstance(latest, dict):
        rows.append(latest)
    history = payload.get("history")
    if isinstance(history, list):
        rows.extend(row for row in history if isinstance(row, dict))
    if not rows:
        return payload
    best = max(rows, key=lambda row: str(row.get("runAt") or ""))
    return {"latest": best, "note": "Newest runAt. Ignore older rows."}


fmt("Account", get("/api/portfolio/account"))
fmt("Open Positions", get("/api/portfolio/positions"))
fmt("Broker Health", get("/api/health/broker"))
fmt("Reconciliation", newest_reconciliation(get("/api/health/reconciliation")))
fmt("Performance Stats", get("/api/performance/stats"))
fmt("Trade History", get("/api/performance/trades"))
fmt("Risk Summary", get("/api/risk"))
fmt("Regime", get("/api/market/regime"))
fmt("Strategy Config", get("/api/settings/config"))
