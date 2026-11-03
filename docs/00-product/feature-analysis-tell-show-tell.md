# Analysis — Tell · Show · Tell

**PRD:** AR-F03 / AR-F05 · **Spec:** [`feature-analysis.md`](feature-analysis.md) · **Mode:** paper first  
**Use for:** demos and onboarding after Discover.

Each beat: **Tell** → **Show** → **Tell**.

---

## Big picture

### Tell
Analysis is your **AI investment committee for one stock**. It does not buy or sell. It argues the case so you can decide whether to draft a trade.

### Show
Open **Analysis** (or Discover → **Deep Analyze**). Point at: ticker/command bar, live phase strip, and (when done) the conviction verdict.

### Tell
Discover finds *what to watch*. Analysis answers *should I trade this, and how sure are we?* You remain the portfolio manager.

---

## Beat 1 — How it differs from Discover

### Tell
Discover is a wide net and a living board. Analysis is a microscope on a single name.

### Show
Glance at Discover’s three columns, then switch to Analysis’s single-symbol committee view.

### Tell
Use Discover daily; use Analysis when you are about to risk attention or capital on one idea.

---

## Beat 2 — Start a run

### Tell
We only analyze broker-valid symbols, with a short cooldown so we don’t spam the agent.

### Show
1. Enter a liquid ticker, or from Discover click **Deep Analyze** (lands on `/analysis?symbol=…&auto=1` with plan entry/stop/target when set).  
2. Confirm the left rail lists **analysis runs** (not only old proposals).  
3. Confirm live phases move (Technical → … → Risk) or a clear error.

### Tell
If the ticker is junk or halted, we fail **before** the expensive committee run.

---

## Beat 3 — Watch the committee

### Tell
Four analysts speak in turn, then bull and bear fight, then three risk voices weigh in. That structure is inspired by research multi-agent trading desks — adapted so no AI can approve an order.

### Show
During the stream: persona states, tool calls, short thinking/writing snippets. Afterward: click phases and read summaries.

### Tell
Disagreement is a feature. A clean “everyone loves it” pitch without a bear case is less trustworthy.

---

## Beat 4 — Conviction and next step

### Tell
The verdict is a **recommendation tier** (STRONG_BUY → SELL), not a broker instruction.

### Show
Point at Verdict hero. For BUY / STRONG_BUY, show the **Draft plan / proposal** control. For HOLD/SELL, show that we do **not** auto-create an executable trade.

### Tell
Any real order still needs risk checks and **your** approval. Analysis ends where Altoguarda’s safety model begins.

---

## Beat 5 — Lessons

### Tell
Past reflections on this ticker or similar setups can be injected so the committee doesn’t repeat known mistakes blindly.

### Show
If lessons exist, open the Lessons phase; if not, note “early learning loop.”

### Tell
Lessons inform judgment; they never raise risk caps by themselves.

---

## One-minute close (Tell)

Analysis helps a swing trader **slow down, hear both sides, and only then start a proposal** — with AI as the committee and the human as the final decision-maker.

**Full definition:** [`feature-analysis.md`](feature-analysis.md) · **Target UI/journeys:** [`feature-analysis-ux-journey.md`](feature-analysis-ux-journey.md)
