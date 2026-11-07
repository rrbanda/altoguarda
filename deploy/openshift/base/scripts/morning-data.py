#!/usr/bin/env python3
"""Pre-run context for the morning briefing.

Reads the web app only. The model must not curl, call Alpaca, or call
momentum-mcp for prices, regime, or earnings. Earnings dates come from
Discover rows (earningsDays). A null date is unknown, not a guess.
"""
import json
import os
import urllib.request
import urllib.error
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

API = os.environ.get("ALTOGUARDA_API_URL", "http://altoguarda-web:3000")
KEY = os.environ.get("ALTOGUARDA_API_KEY", "")
ET = ZoneInfo("America/New_York")


def get(path):
    headers = {"Accept": "application/json"}
    if KEY:
        headers["Authorization"] = f"Bearer {KEY}"
    req = urllib.request.Request(f"{API}{path}", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        return {"error": str(e)}


def post(path):
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if KEY:
        headers["Authorization"] = f"Bearer {KEY}"
    req = urllib.request.Request(
        f"{API}{path}", data=b"{}", headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        return {"error": str(e)}


def fmt(label, data):
    print(f"## {label}\n")
    print(f"```json\n{json.dumps(data, indent=2, default=str)}\n```\n")


def newest_reconciliation(payload):
    """The deployed API used to return the oldest row as latest. Pick by runAt."""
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


today = datetime.now(ET).date()
start = today.isoformat()
end = (today + timedelta(days=7)).isoformat()

print(
    "Use only these sections. Do not call curl, the terminal, Alpaca, "
    "get_historical_data, run_stock_screen, or get_earnings_calendar. "
    "If earningsDays is null, the date is not on file. "
    "Report a broker authentication failure only when Broker Health "
    "says authenticated is false, or the newest reconciliation row has "
    "positionsMatch false.\n"
)

fmt("Market Clock", get("/api/market/clock"))
fmt("Exchange Calendar", get(f"/api/market/calendar?start={start}&end={end}"))
fmt("Index Quotes", get("/api/quotes?symbols=SPY,QQQ,IWM"))
fmt("Regime", get("/api/market/regime"))
fmt("Broker Health", get("/api/health/broker"))
fmt("Account", get("/api/portfolio/account"))
fmt("Open Positions", get("/api/portfolio/positions"))
fmt("Open Orders", get("/api/orders?status=open"))
fmt(
    "Reconciliation",
    newest_reconciliation(get("/api/health/reconciliation")),
)
fmt("Risk Summary", get("/api/risk"))
fmt("Risk Events (last 10)", get("/api/risk/events?limit=10"))
fmt("Stress Test", get("/api/risk/stress"))
fmt("Watchlist", get("/api/watchlist"))
fmt("Discover Briefing", get("/api/discover/briefing"))
fmt("Discover Alert Poll", post("/api/discover/alerts/poll"))
fmt("Unread Alerts", get("/api/alerts?unread=true"))
fmt("System Health", get("/api/health"))
