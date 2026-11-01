#!/usr/bin/env python3
"""Pre-run script for the morning-briefing cron job.

Fetches current trading state from the Altoguarda web app and outputs
structured context for the Hermes agent to reason over.
"""
import json
import os
import sys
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
watchlist = get("/api/watchlist")
alerts = get("/api/alerts?unread=true")
risk = get("/api/risk")
orders = get("/api/orders?status=open")
health = get("/api/health")

fmt("Account", account)
fmt("Open Positions", positions)
fmt("Open Orders", orders)
fmt("Risk Summary", risk)
fmt("Watchlist", watchlist)
fmt("Unread Alerts", alerts)
fmt("System Health", health)
