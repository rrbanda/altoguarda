# Analysis

Status: **As built.** Route: `/analysis`. Requirements: AR-F03, AR-F05.

Analysis is the decision brief for one symbol. You open it from Discover or directly. The web app asks Hermes for the brief and keeps the run.

## What you see

An empty state until you choose a symbol. A live run walks technical, fundamental, sentiment, news, debate, and risk. When it completes, you get a conviction, the evidence, and the archive of earlier runs on that name.

Draft Plan appears for BUY and STRONG_BUY when a proposal does not already exist. HOLD, UNDERWEIGHT, SELL, and REVIEW do not create a proposal. In LIVE mode that block is explicit. A run marked REVIEW, including a run whose analysis skill never loaded, cannot draft a plan.

The server regime in the packet is the label the web app computed. The brief is told not to replace it.

## What it will not do

Draft Plan creates a proposal. It does not submit an order. The agent stream does not post to the proposals API on its own. The web app's discover evaluation can draft a proposal from a completed buy brief without you pressing the button. Approval stays on [Trade Proposals](proposals.md).

The requirement write-up is [feature-analysis](../../00-product/feature-analysis.md).
