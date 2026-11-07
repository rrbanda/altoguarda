# Agent

Status: **As built.** Route: `/chat`. Requirement: AR-F14.

This is the conversation with Hermes. You can ask it to explain a name, a position, or a briefing. The thread keeps the server mode in view so a paper conversation is not mistaken for a live one.

## What you use it for

Explanations, follow-up questions, and ad-hoc reading of evidence the agent can see through its skills. A prompt can be passed in the `prompt` query so another screen can open the thread with a starting question.

## What it will not do

The chat does not approve a proposal, submit an order, flip `TRADING_MODE`, or open the trading gate. Those controls are on [Proposals](proposals.md) and [Risk](risk.md), and they run in the web app. The model has no terminal and no broker credentials. See [The agent](../the-agent.md).
