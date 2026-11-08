"""
Dashboard MCP server — exposes trading plan and watchlist tools to Hermes.

Each tool makes an HTTP call back to the Altoguarda web app API using
ALTOGUARDA_API_URL and ALTOGUARDA_API_KEY from the environment.
"""

import os
import json
import asyncio

import httpx
from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import Tool, TextContent

API_URL = os.environ.get("ALTOGUARDA_API_URL", "http://localhost:3456")
API_KEY = os.environ.get("ALTOGUARDA_API_KEY", "")

server = Server("dashboard-mcp")


async def api_request(
    method: str, path: str, body: dict | None = None
) -> dict:
    headers = {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
    }
    url = f"{API_URL.rstrip('/')}{path}"
    async with httpx.AsyncClient(timeout=30) as client:
        if method == "GET":
            r = await client.get(url, headers=headers)
        elif method == "POST":
            r = await client.post(url, headers=headers, json=body or {})
        elif method == "PUT":
            r = await client.put(url, headers=headers, json=body or {})
        elif method == "DELETE":
            r = await client.delete(url, headers=headers)
        else:
            return {"error": f"Unsupported method: {method}"}
        r.raise_for_status()
        return r.json()


@server.list_tools()
async def list_tools() -> list[Tool]:
    return [
        Tool(
            name="get_trading_plan",
            description=(
                "Get the user's current trading plan including their symbol "
                "watchlist, strategy type, trader profile, and risk parameter "
                "overrides."
            ),
            inputSchema={
                "type": "object",
                "properties": {},
                "required": [],
            },
        ),
        Tool(
            name="update_trading_plan",
            description=(
                "Update the user's trading plan. Can set strategy, symbols, "
                "risk overrides, or trader profile. Symbols replace the full "
                "existing list."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "strategy": {
                        "type": "string",
                        "description": (
                            "Strategy template ID: MOMENTUM_BREAKOUT, "
                            "TREND_PULLBACK, CONSERVATIVE_RS, or CUSTOM."
                        ),
                    },
                    "symbols": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": (
                            "Full list of symbols to set (replaces existing). "
                            "Use uppercase tickers like AAPL, NVDA."
                        ),
                    },
                    "riskOverrides": {
                        "type": "object",
                        "description": "Risk parameter overrides.",
                    },
                    "traderProfile": {
                        "type": "object",
                        "description": (
                            "Trader profile with experience, capital, risk "
                            "appetite, and goal."
                        ),
                        "properties": {
                            "experienceLevel": {
                                "type": "string",
                                "enum": [
                                    "BEGINNER",
                                    "INTERMEDIATE",
                                    "ADVANCED",
                                ],
                            },
                            "capitalAmount": {"type": "number"},
                            "riskAppetite": {
                                "type": "string",
                                "enum": [
                                    "CONSERVATIVE",
                                    "MODERATE",
                                    "AGGRESSIVE",
                                ],
                            },
                            "tradingGoal": {
                                "type": "string",
                                "enum": [
                                    "LEARN",
                                    "GROW",
                                    "INCOME",
                                    "COMPOUND",
                                ],
                            },
                            "annualReturnTarget": {"type": "number"},
                            "maxAcceptableLossPct": {"type": "number"},
                            "completedAt": {"type": "string"},
                        },
                    },
                    "notes": {
                        "type": "string",
                        "description": "Optional notes.",
                    },
                },
                "required": [],
            },
        ),
        Tool(
            name="get_watchlist",
            description=(
                "Get the active watchlist with symbols, pivot prices, and "
                "proximity to buy points."
            ),
            inputSchema={
                "type": "object",
                "properties": {},
                "required": [],
            },
        ),
        Tool(
            name="add_to_watchlist",
            description=(
                "Add a stock symbol to the watchlist with optional buy point, "
                "alert price, setup type, and notes."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "symbol": {
                        "type": "string",
                        "description": "Stock ticker symbol (e.g. AAPL).",
                    },
                    "buyPoint": {
                        "type": "number",
                        "description": "Buy point / pivot price level.",
                    },
                    "alertPrice": {
                        "type": "number",
                        "description": "Price level to trigger an alert.",
                    },
                    "setupType": {
                        "type": "string",
                        "description": (
                            "Setup type: VCP, PULLBACK, BREAKOUT, "
                            "RS_LEADER, SEPA."
                        ),
                    },
                    "notes": {
                        "type": "string",
                        "description": "Notes about this watchlist entry.",
                    },
                },
                "required": ["symbol"],
            },
        ),
        Tool(
            name="remove_from_watchlist",
            description="Remove a stock symbol from the watchlist.",
            inputSchema={
                "type": "object",
                "properties": {
                    "symbol": {
                        "type": "string",
                        "description": "Stock ticker symbol to remove.",
                    },
                },
                "required": ["symbol"],
            },
        ),
        Tool(
            name="suggest_universe",
            description=(
                "Suggest a curated list of stocks for a trading strategy "
                "based on current market conditions, regime, and broker "
                "movers. Use during onboarding or when the user wants to "
                "refresh their trading universe."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "strategy": {
                        "type": "string",
                        "description": (
                            "Strategy template ID: MOMENTUM_BREAKOUT, "
                            "TREND_PULLBACK, CONSERVATIVE_RS, or CUSTOM."
                        ),
                    },
                },
                "required": ["strategy"],
            },
        ),
        Tool(
            name="draft_proposal",
            description=(
                "Create a risk-gated trade proposal with automatic position "
                "sizing. Returns ALLOW, BLOCK, or REQUIRES_REVIEW. The user "
                "must approve before any order is placed."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "symbol": {
                        "type": "string",
                        "description": "Stock ticker symbol (e.g. AAPL).",
                    },
                    "side": {
                        "type": "string",
                        "enum": ["BUY", "SELL"],
                        "description": "Trade direction.",
                    },
                    "setupType": {
                        "type": "string",
                        "description": (
                            "Setup type: VCP, PULLBACK, BREAKOUT, "
                            "RS_LEADER, SEPA, PEAD."
                        ),
                    },
                    "entryPrice": {
                        "type": "number",
                        "description": "Entry price level.",
                    },
                    "stopPrice": {
                        "type": "number",
                        "description": "Stop-loss price level.",
                    },
                    "targetPrice": {
                        "type": "number",
                        "description": "Profit target price level.",
                    },
                    "rationale": {
                        "type": "string",
                        "description": "Brief trade thesis.",
                    },
                    "catalyst": {
                        "type": "string",
                        "description": "What triggers entry.",
                    },
                },
                "required": [
                    "symbol",
                    "side",
                    "setupType",
                    "entryPrice",
                    "stopPrice",
                    "targetPrice",
                ],
            },
        ),
    ]


@server.call_tool()
async def call_tool(name: str, arguments: dict) -> list[TextContent]:
    try:
        if name == "get_trading_plan":
            data = await api_request("GET", "/api/settings/trading-plan")
            return [TextContent(type="text", text=json.dumps(data))]

        if name == "update_trading_plan":
            data = await api_request(
                "PUT", "/api/settings/trading-plan", arguments
            )
            return [TextContent(type="text", text=json.dumps(data))]

        if name == "get_watchlist":
            data = await api_request("GET", "/api/watchlist")
            return [TextContent(type="text", text=json.dumps(data))]

        if name == "add_to_watchlist":
            data = await api_request("POST", "/api/watchlist", arguments)
            return [TextContent(type="text", text=json.dumps(data))]

        if name == "remove_from_watchlist":
            symbol = (arguments.get("symbol") or "").upper()
            watchlist = await api_request("GET", "/api/watchlist")
            items = watchlist.get("watchlist", [])
            match = next(
                (w for w in items if w.get("symbol") == symbol), None
            )
            if not match:
                return [
                    TextContent(
                        type="text",
                        text=json.dumps(
                            {
                                "removed": False,
                                "symbol": symbol,
                                "summary": (
                                    f"{symbol} is not on the watchlist."
                                ),
                            }
                        ),
                    )
                ]
            await api_request("DELETE", f"/api/watchlist/{match['id']}")
            return [
                TextContent(
                    type="text",
                    text=json.dumps(
                        {
                            "removed": True,
                            "symbol": symbol,
                            "summary": (
                                f"{symbol} removed from watchlist."
                            ),
                        }
                    ),
                )
            ]

        if name == "suggest_universe":
            data = await api_request(
                "POST", "/api/universe/suggest", arguments
            )
            return [TextContent(type="text", text=json.dumps(data))]

        if name == "draft_proposal":
            data = await api_request(
                "POST", "/api/proposals/draft", arguments
            )
            return [TextContent(type="text", text=json.dumps(data))]

        return [
            TextContent(
                type="text",
                text=json.dumps({"error": f"Unknown tool: {name}"}),
            )
        ]
    except httpx.HTTPStatusError as e:
        return [
            TextContent(
                type="text",
                text=json.dumps(
                    {
                        "error": (
                            f"API error ({e.response.status_code}): "
                            f"{e.response.text[:200]}"
                        )
                    }
                ),
            )
        ]
    except Exception as e:
        return [
            TextContent(
                type="text",
                text=json.dumps({"error": str(e)}),
            )
        ]


async def main():
    async with stdio_server() as (read_stream, write_stream):
        await server.run(read_stream, write_stream)


if __name__ == "__main__":
    asyncio.run(main())
