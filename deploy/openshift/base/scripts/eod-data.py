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


positions = get("/api/portfolio/positions")
orders_open = get("/api/orders?status=open")
orders_filled = get("/api/orders?status=filled")
reconciliation = get("/api/health/reconciliation")
risk = get("/api/risk")
performance = get("/api/performance/stats")
trades = get("/api/performance/trades")
alerts = get("/api/alerts")

fmt("Open Positions", positions)
fmt("Open Orders (stops/targets)", orders_open)
fmt("Today's Fills", orders_filled)
fmt("Reconciliation Status", reconciliation)
fmt("Risk Summary", risk)
fmt("Performance Stats", performance)
fmt("Recent Trades", trades)
fmt("Alerts", alerts)
