#!/usr/bin/env python3
"""Pre-run script for the watchlist-check cron job.

Fetches watchlist entries and current quotes, computes proximity to
buy points. Outputs wakeAgent=false when nothing is approaching,
so the agent is not invoked and no tokens are spent.
"""
import json
import os
import sys
import urllib.request
import urllib.error

API = os.environ.get("ALTOGUARDA_API_URL", "http://altoguarda-web:3000")
KEY = os.environ.get("ALTOGUARDA_API_KEY", "")
PROXIMITY_PCT = float(os.environ.get("WATCHLIST_PROXIMITY_PCT", "3.0"))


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


watchlist = get("/api/watchlist")
if "error" in watchlist or not isinstance(watchlist, list):
    # Can't fetch watchlist — wake agent to report the issue
    print(json.dumps({"wakeAgent": True}))
    print(f"\n## Error\nCould not fetch watchlist: {watchlist}")
    sys.exit(0)

if not watchlist:
    print(json.dumps({"wakeAgent": False}))
    sys.exit(0)

symbols = [e["symbol"] for e in watchlist if "symbol" in e]
if not symbols:
    print(json.dumps({"wakeAgent": False}))
    sys.exit(0)

quotes = get(f"/api/quotes?symbols={','.join(symbols)}")

approaching = []
for entry in watchlist:
    sym = entry.get("symbol", "")
    buy_point = entry.get("buy_point") or entry.get("buyPoint")
    if not sym or not buy_point:
        continue
    buy_point = float(buy_point)
    quote = quotes.get(sym, {}) if isinstance(quotes, dict) else {}
    price = quote.get("last") or quote.get("price") or quote.get("close")
    if price is None:
        continue
    price = float(price)
    distance_pct = ((buy_point - price) / buy_point) * 100
    status = "IN_ZONE" if distance_pct <= 0.5 else (
        "APPROACHING" if distance_pct <= PROXIMITY_PCT else "WATCHING")
    entry_info = {
        "symbol": sym,
        "price": price,
        "buy_point": buy_point,
        "distance_pct": round(distance_pct, 2),
        "status": status,
        "stop": entry.get("stop_price") or entry.get("stop"),
        "notes": entry.get("notes", ""),
    }
    if status in ("IN_ZONE", "APPROACHING"):
        approaching.append(entry_info)

if not approaching:
    print(json.dumps({"wakeAgent": False}))
    sys.exit(0)

# Something is approaching — wake the agent
print(json.dumps({"wakeAgent": True}))
print(f"\n## Watchlist Proximity Alert\n")
print(f"**{len(approaching)} symbol(s) approaching buy points:**\n")
print(f"```json\n{json.dumps(approaching, indent=2)}\n```")
