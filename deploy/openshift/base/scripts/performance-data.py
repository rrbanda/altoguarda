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


account = get("/api/portfolio/account")
positions = get("/api/portfolio/positions")
performance = get("/api/performance/stats")
trades = get("/api/performance/trades")
risk = get("/api/risk")
config = get("/api/settings/config")

fmt("Account", account)
fmt("Open Positions", positions)
fmt("Performance Stats", performance)
fmt("Trade History", trades)
fmt("Risk Summary", risk)
fmt("Strategy Config", config)
