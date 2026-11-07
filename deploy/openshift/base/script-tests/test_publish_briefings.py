"""Contract tests for the briefing publisher. No network."""

import importlib.util
import json
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "publish-briefings.py"
spec = importlib.util.spec_from_file_location("publish_briefings", SCRIPT)
mod = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(mod)


def briefing(**overrides):
    payload = {
        "type": "MORNING",
        "targetDate": "2026-11-06",
        "regime": "CAUTIOUS",
        "summary": "Flat book. No new buys.",
        "sections": [
            {"title": "Market Calendar", "content": "Cash session 9:30 to 16:00 ET.", "status": "OK"},
            {"title": "Action Plan", "content": "Do not open a new position.", "status": "WARNING"},
        ],
        "actionItems": ["Stay flat."],
    }
    payload.update(overrides)
    return payload


def test_accepts_briefing_fence():
    text = "notes\n```briefing\n" + json.dumps(briefing()) + "\n```\n"
    parsed, alerts, error = mod.payloads_from_text(text)
    assert error is None
    assert alerts == []
    assert parsed["type"] == "MORNING"
    assert parsed["sections"][1]["status"] == "WARNING"
    assert parsed["actionItems"] == ["Stay flat."]


def test_legacy_json_fence_uses_the_last_valid_object():
    template = briefing(
        sections=[{"title": "Market Calendar", "content": "...", "status": "OK"}]
    )
    real = briefing(summary="Real note")
    text = (
        "```json\n" + json.dumps(template) + "\n```\n"
        "```json\n" + json.dumps(real) + "\n```\n"
    )
    parsed, _, error = mod.payloads_from_text(text)
    assert error is None
    assert parsed["summary"] == "Real note"


def test_invalid_briefing_fence_is_an_error():
    text = "```briefing\n{\"type\":\"MORNING\"}\n```\n"
    parsed, _, error = mod.payloads_from_text(text)
    assert parsed is None
    assert error is not None


def test_rejects_bad_date_and_placeholder_content():
    assert mod.normalize_briefing(briefing(targetDate="2026-02-31")) is None
    assert mod.normalize_briefing(briefing(targetDate="YYYY-MM-DD")) is None
    assert mod.normalize_briefing(
        briefing(sections=[{"title": "Market Calendar", "content": "<calendar section>"}])
    ) is None


def test_alerts_fence():
    text = (
        "```alerts\n"
        + json.dumps(
            [{
                "severity": "warning",
                "category": "risk",
                "title": "Data tools down",
                "message": "Earnings calendar did not load.",
            }]
        )
        + "\n```\n```briefing\n"
        + json.dumps(briefing())
        + "\n```\n"
    )
    parsed, alerts, error = mod.payloads_from_text(text)
    assert error is None
    assert parsed is not None
    assert alerts[0]["severity"] == "WARNING"
    assert alerts[0]["category"] == "RISK"


def test_drops_template_and_transport_alerts():
    text = (
        "```alerts\n"
        + json.dumps([
            {
                "severity": "CRITICAL",
                "category": "RISK",
                "title": "Missing Stop: SYMBOL",
                "message": "Position SYMBOL has no confirmed stop-loss order.",
                "symbol": "TICKER",
            },
            {
                "severity": "CRITICAL",
                "category": "SYSTEM",
                "title": "Morning Briefing Failed",
                "message": "The run was blocked from writing its results back to the API.",
            },
            {
                "severity": "CRITICAL",
                "category": "SYSTEM",
                "title": "Broker Reconciliation Failure",
                "message": "The broker returned 401 Unauthorized.",
            },
        ])
        + "\n```\n```briefing\n"
        + json.dumps(briefing())
        + "\n```\n"
    )
    parsed, alerts, error = mod.payloads_from_text(text)
    assert error is None
    assert parsed is not None
    assert [alert["title"] for alert in alerts] == ["Broker Reconciliation Failure"]


def test_ignores_unrelated_json():
    text = "```json\n{\"counts\": {\"qualified\": 1}}\n```\n"
    parsed, alerts, error = mod.payloads_from_text(text)
    assert (parsed, alerts, error) == (None, [], None)


def main() -> int:
    tests = [value for name, value in globals().items() if name.startswith("test_")]
    failed = 0
    for test in tests:
        try:
            test()
        except Exception as exc:  # noqa: BLE001 — report every contract failure
            failed += 1
            print(f"FAIL {test.__name__}: {exc}", file=sys.stderr)
        else:
            print(f"ok {test.__name__}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
