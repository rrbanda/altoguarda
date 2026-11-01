#!/usr/bin/env python3
"""No-agent reconciliation check.

Calls the reconciliation API and outputs results directly.
Runs as no_agent — stdout is delivered verbatim, no LLM involved.
Empty stdout when everything matches → silent tick (no notification).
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
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())
    except (urllib.error.URLError, urllib.error.HTTPError) as e:
        return {"error": str(e)}


result = get("/api/health/reconciliation")

if "error" in result:
    print(f"⚠️ Reconciliation API error: {result['error']}")
    sys.exit(1)

mismatches = result.get("mismatches", [])
status = result.get("status", "unknown")

if status == "ok" and not mismatches:
    # Nothing to report — empty stdout = silent tick
    sys.exit(0)

# Mismatches found — output for delivery
print(f"⚠️ **Broker Reconciliation: {len(mismatches)} mismatch(es)**\n")
print(f"Status: {status}")
print(f"Checked at: {result.get('checked_at', 'unknown')}\n")

for m in mismatches:
    kind = m.get("type", "unknown")
    symbol = m.get("symbol", "?")
    print(f"- **{symbol}** ({kind}): {m.get('details', m)}")

if result.get("positions_checked"):
    print(f"\nPositions checked: {result['positions_checked']}")
if result.get("orders_checked"):
    print(f"Orders checked: {result['orders_checked']}")
