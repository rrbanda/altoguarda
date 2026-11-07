#!/usr/bin/env python3
"""Publish briefing JSON that a Hermes cron run already wrote to disk.

The morning, EOD, weekly, monthly, and quarterly jobs must not curl
POST /api/briefings. Tirith blocks that call from the unattended terminal
tool, so the dashboard never sees the note. This script runs as a no-agent
cron job. The scheduler executes it directly. It reads cron output, takes
the last valid briefing object, and POSTs it with the agent API key.

A future run ends with a ```briefing fence. Older runs used a ```json
fence. Both are accepted when the object matches the /api/briefings
contract. An optional ```alerts fence is posted to /api/alerts.

Empty stdout means nothing new. The cron delivery stays silent.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

BRIEFING_TYPES = {"MORNING", "EOD", "WEEKLY", "MONTHLY", "QUARTERLY"}
STATUSES = {"OK", "WARNING", "CRITICAL"}
SEVERITIES = {"CRITICAL", "WARNING", "INFO"}
CATEGORIES = {"TRADE", "RISK", "DATA", "SYSTEM", "WATCHLIST"}
SOURCE_JOBS = {
    "morning-briefing",
    "eod-review",
    "weekly-review",
    "monthly-review",
    "quarterly-review",
    "watchlist-check",
}
FENCE = re.compile(r"```([A-Za-z0-9_-]*)[ \t]*\n(.*?)```", re.S)
PLACEHOLDER = re.compile(r"^(<[^>\n]+>|\.\.\.|TODO)$", re.I)
TEMPLATE_TOKEN = re.compile(r"\b(SYMBOL|TICKER)\b")
TRANSPORT_FAILURE = re.compile(
    r"blocked from writing|writ(?:e|ing).{0,40}back to the API|could not be written",
    re.I,
)
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def hermes_home() -> Path:
    return Path(os.environ.get("HERMES_HOME", str(Path.home() / ".hermes")))


def ledger_path() -> Path:
    return hermes_home() / "cron" / "briefing-publish-ledger.json"


def load_ledger() -> dict:
    path = ledger_path()
    if not path.is_file():
        return {"posted": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"posted": []}
    if not isinstance(data, dict) or not isinstance(data.get("posted"), list):
        return {"posted": []}
    return data


def save_ledger(data: dict) -> None:
    path = ledger_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    os.chmod(tmp, 0o600)
    tmp.replace(path)


def _digest(payload: dict) -> str:
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(raw).hexdigest()


def _json_values(text: str) -> list:
    values = []
    decoder = json.JSONDecoder()
    index = 0
    while index < len(text):
        while index < len(text) and text[index] in " \t\r\n":
            index += 1
        if index >= len(text):
            break
        try:
            value, end = decoder.raw_decode(text, index)
        except json.JSONDecodeError:
            index += 1
            continue
        values.append(value)
        index = end
    return values


def normalize_briefing(obj: object) -> dict | None:
    if not isinstance(obj, dict):
        return None
    kind = obj.get("type")
    if not isinstance(kind, str) or kind.upper() not in BRIEFING_TYPES:
        return None
    target = obj.get("targetDate")
    if not isinstance(target, str) or not DATE.fullmatch(target):
        return None
    try:
        datetime.strptime(target, "%Y-%m-%d")
    except ValueError:
        return None
    sections = obj.get("sections")
    if not isinstance(sections, list) or not sections:
        return None
    clean_sections = []
    for section in sections:
        if not isinstance(section, dict):
            return None
        title = section.get("title")
        content = section.get("content")
        if not isinstance(title, str) or not title.strip():
            return None
        if not isinstance(content, str) or not content.strip():
            return None
        if PLACEHOLDER.fullmatch(content.strip()) or PLACEHOLDER.fullmatch(title.strip()):
            return None
        item = {"title": title.strip(), "content": content}
        status = section.get("status")
        if status is not None:
            if not isinstance(status, str) or status.upper() not in STATUSES:
                return None
            item["status"] = status.upper()
        clean_sections.append(item)
    out: dict = {
        "type": kind.upper(),
        "targetDate": target,
        "sections": clean_sections,
    }
    regime = obj.get("regime")
    if isinstance(regime, str) and regime.strip():
        out["regime"] = regime.strip()
    summary = obj.get("summary")
    if isinstance(summary, str) and summary.strip():
        out["summary"] = summary.strip()
    actions = obj.get("actionItems")
    if actions is not None:
        if not isinstance(actions, list) or not all(
            isinstance(item, str) and item.strip() for item in actions
        ):
            return None
        out["actionItems"] = [item.strip() for item in actions]
    return out


def normalize_alert(obj: object) -> dict | None:
    if not isinstance(obj, dict):
        return None
    severity = obj.get("severity")
    category = obj.get("category")
    title = obj.get("title")
    message = obj.get("message")
    if not isinstance(severity, str) or severity.upper() not in SEVERITIES:
        return None
    if not isinstance(category, str) or category.upper() not in CATEGORIES:
        return None
    if not isinstance(title, str) or not title.strip() or PLACEHOLDER.fullmatch(title.strip()):
        return None
    if not isinstance(message, str) or not message.strip() or PLACEHOLDER.fullmatch(message.strip()):
        return None
    symbol = obj.get("symbol")
    blob = " ".join(
        part for part in (title, message, symbol if isinstance(symbol, str) else "") if part
    )
    if TEMPLATE_TOKEN.search(blob) or TRANSPORT_FAILURE.search(blob):
        return None
    out = {
        "severity": severity.upper(),
        "category": category.upper(),
        "title": title.strip(),
        "message": message.strip(),
    }
    symbol = obj.get("symbol")
    if isinstance(symbol, str) and symbol.strip() and not PLACEHOLDER.fullmatch(symbol.strip()):
        out["symbol"] = symbol.strip()
    return out


def payloads_from_text(text: str) -> tuple[dict | None, list[dict], str | None]:
    """Return (briefing, alerts, error).

    A ```briefing fence that does not validate is an error. Template alerts
    and notes about the blocked curl write are dropped. Other fences are
    skipped when they are not a briefing or an alert.
    """
    briefing = None
    alerts: list[dict] = []
    for lang, body in FENCE.findall(text):
        kind = lang.lower()
        if kind not in {"briefing", "json", "alerts"}:
            continue
        values = _json_values(body)
        if kind == "alerts":
            for value in values:
                candidates = value if isinstance(value, list) else [value]
                for candidate in candidates:
                    alert = normalize_alert(candidate)
                    if alert is not None:
                        alerts.append(alert)
            continue
        for value in values:
            parsed = normalize_briefing(value)
            if parsed is not None:
                briefing = parsed
            elif kind == "briefing":
                return None, [], "briefing fence did not match the /api/briefings contract"
            alert = normalize_alert(value)
            if alert is not None and kind == "json":
                alerts.append(alert)
    return briefing, alerts, None


def source_output_files() -> list[Path]:
    home = hermes_home()
    jobs_file = home / "cron" / "jobs.json"
    if not jobs_file.is_file():
        return []
    try:
        jobs = json.loads(jobs_file.read_text(encoding="utf-8")).get("jobs", [])
    except (OSError, json.JSONDecodeError):
        return []
    files: list[Path] = []
    output = home / "cron" / "output"
    for job in jobs:
        if not isinstance(job, dict) or job.get("name") not in SOURCE_JOBS:
            continue
        job_dir = output / str(job.get("id", ""))
        if not job_dir.is_dir():
            continue
        files.extend(path for path in job_dir.glob("*.md") if path.is_file())
    return sorted(files, key=lambda path: path.name)


def post_json(path: str, payload: dict) -> tuple[int, dict]:
    api = os.environ.get("ALTOGUARDA_API_URL", "http://altoguarda-web:3000").rstrip("/")
    key = os.environ.get("ALTOGUARDA_API_KEY", "")
    if not key:
        raise RuntimeError("ALTOGUARDA_API_KEY is unset")
    body = json.dumps(payload).encode()
    request = urllib.request.Request(
        f"{api}{path}",
        data=body,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "x-api-key": key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read().decode()
            parsed = json.loads(raw) if raw else {}
            return response.status, parsed if isinstance(parsed, dict) else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:300]
        raise RuntimeError(f"POST {path} failed with HTTP {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"POST {path} failed: {exc.reason}") from exc


def publish(dry_run: bool = False) -> int:
    ledger = load_ledger()
    seen = set()
    seen_alert_titles: set[str] = set()
    for item in ledger["posted"]:
        if not isinstance(item, dict):
            continue
        if item.get("digest"):
            seen.add(item["digest"])
        if item.get("alertKey"):
            seen.add(item["alertKey"])
        if item.get("endpoint") == "/api/alerts" and item.get("when"):
            seen_alert_titles.add(str(item["when"]))
    published = 0
    errors = 0
    for path in source_output_files():
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            print(f"skip {path.name}: {exc}", file=sys.stderr)
            errors += 1
            continue
        briefing, alerts, error = payloads_from_text(text)
        if error:
            print(f"invalid {path.name}: {error}", file=sys.stderr)
            errors += 1
            continue
        if briefing is None and not alerts:
            continue
        items: list[tuple[str, dict]] = []
        if briefing is not None:
            items.append(("/api/briefings", briefing))
        items.extend(("/api/alerts", alert) for alert in alerts)
        for endpoint, payload in items:
            digest = _digest({"endpoint": endpoint, "payload": payload})
            alert_key = None
            if endpoint == "/api/alerts":
                alert_key = "|".join(
                    [
                        str(payload.get("category") or ""),
                        str(payload.get("title") or ""),
                        str(payload.get("symbol") or ""),
                    ]
                )
                if alert_key in seen or str(payload.get("title") or "") in seen_alert_titles:
                    continue
            if digest in seen:
                continue
            label = payload.get("type") or payload.get("severity")
            when = payload.get("targetDate") or payload.get("title")
            if dry_run:
                print(f"dry-run {endpoint} {label} {when} from {path.name}")
                published += 1
                continue
            status, body = post_json(endpoint, payload)
            if status not in {200, 201}:
                print(f"unexpected HTTP {status} for {endpoint}", file=sys.stderr)
                errors += 1
                continue
            record = {
                "digest": digest,
                "alertKey": alert_key,
                "endpoint": endpoint,
                "label": label,
                "when": when,
                "source": path.name,
                "status": status,
                "id": body.get("briefingId") or body.get("id"),
            }
            ledger["posted"].append(record)
            seen.add(digest)
            if alert_key:
                seen.add(alert_key)
                seen_alert_titles.add(str(payload.get("title") or ""))
            published += 1
            print(f"published {endpoint} {label} {when} HTTP {status}")
    if not dry_run and published:
        save_ledger(ledger)
    if errors:
        return 1
    return 0


def main() -> int:
    dry_run = "--dry-run" in sys.argv[1:]
    try:
        return publish(dry_run=dry_run)
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
