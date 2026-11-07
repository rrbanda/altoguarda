#!/usr/bin/env python3
"""Pre-run script for the end-of-day review cron job.

Fetches positions, orders, reconciliation, and performance data
for the agent to analyze in the EOD review.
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
    return {
        "latest": best,
        "note": "This is the newest runAt in the payload. Ignore older rows.",
    }


print(
    "Use only these sections. Do not call curl, the terminal, Alpaca, "
    "or get_earnings_calendar. If earningsDays is null, the date is not "
    "on file. Report a broker authentication failure only when Broker "
    "Health says authenticated is false, or the newest reconciliation "
    "row has positionsMatch false.\n"
)

fmt("Market Clock", get("/api/market/clock"))
fmt("Broker Health", get("/api/health/broker"))
fmt("Open Positions", get("/api/portfolio/positions"))
fmt("Open Orders (stops/targets)", get("/api/orders?status=open"))
fmt("Today's Fills", get("/api/orders?status=filled"))
fmt("Reconciliation", newest_reconciliation(get("/api/health/reconciliation")))
fmt("Risk Summary", get("/api/risk"))
fmt("Risk Events (last 10)", get("/api/risk/events?limit=10"))
fmt("Stress Test", get("/api/risk/stress"))
fmt("Performance Stats", get("/api/performance/stats"))
fmt("Recent Trades", get("/api/performance/trades"))
fmt("Discover Briefing", get("/api/discover/briefing"))
fmt("Alerts", get("/api/alerts"))
