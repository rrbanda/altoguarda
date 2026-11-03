# Discover — Tell · Show · Tell

**PRD:** AR-F02 · **Spec:** [`feature-discovery.md`](feature-discovery.md) · **Mode:** paper first  
**Use this doc for:** demos, walkthroughs, onboarding (“what is this and why should I care?”)

Each beat is **Tell** (set expectation) → **Show** (what you do / what appears) → **Tell** (what it means).

---

## Big picture

### Tell
Discover is your swing-trading **short list that stays alive**. It watches the market, keeps only credible setups, and tells you what needs attention — without placing orders for you.

### Show
Open **Discover**. You should see:
- A **briefing** (what changed / what to look at)
- Three columns: **Qualified → On Deck → Actionable**
- Cards with score, distance to pivot, and a short explanation

### Tell
You are not looking at a random AI “top 10.” You are looking at a **pipeline**: structure first, then “getting close,” then “ready to plan a trade” — with **you** still approving any real order.

---

## Beat 1 — Why it exists

### Tell
Swing traders waste hours re-screening charts and lose track of which setups are still valid.

### Show
Point at the three columns and the briefing. Contrast with a disposable ranked list that disappears after one session.

### Tell
Discover’s job is **fewer, better names over days** — not more buy signals.

---

## Beat 2 — Refresh the pipeline (real scan)

### Tell
“Refresh Pipeline” runs a **real** scan: broker data → fixed rules (SEPA, price/volume floors) → save to the board → optional AI explanation. AI does not invent who qualifies.

### Show
1. Click **Refresh Pipeline**.
2. Watch progress (universe → bars → SEPA → enrichment).
3. When status is **COMPLETED**, columns update; junk (pennies / absurd pivots) should be gone.
4. Ops check (paper): `./deploy/openshift/paper-verify-discover.sh` → expect `junk=[]` and `COMPLETED`.

### Tell
Rules are **deterministic** (same math every time). AI only **enriches** names that already passed. That is intentional — helpful AI, not a mock list.

---

## Beat 3 — Read the board

### Tell
Read left to right: worth tracking → forming → almost time.

### Show

| Column | Show them | Means |
|--------|-----------|--------|
| **Qualified** | SEPA passers, scores, short “why” | Intact uptrend structure — watch, don’t rush |
| **On Deck** | Near pivot, draft plan forming | Setup is tightening — prepare |
| **Actionable** | Near entry + plan | Attention now — still no auto-order |

Remind: **Watchlist** in the sidebar is a *different* feature (your own buy-point alerts).

### Tell
Empty On Deck / Actionable after a fresh scan can be normal. Quality over filling columns.

---

## Beat 4 — Open a name (chart + plan)

### Tell
Every name should answer: *Why this? Where’s the level? What’s the plan?*

### Show
1. Click a card → wide detail opens.
2. Chart: live (or last) price, SMA50/200, pivot / plan lines.
3. SEPA checklist + explanation (AI or deterministic fallback).
4. Trade plan auto-drafts if none saved; edit and **Save** when you agree.

### Tell
The chart and plan are tied to **real prices**, not placeholder labels. AI writes the story; levels come from data and rules.

---

## Beat 5 — Promote, reject, hand off

### Tell
You stay in control of priority and risk. The system suggests; it does not fire the broker.

### Show
1. **Promote / demote / reject** with a reason when something is wrong.
2. Near-pivot names may **auto-promote** Qualified → On Deck (deterministic).
3. From **Actionable**, hand off → trade proposal → risk gate → **your approval**.

### Tell
Discover ends where Altoguarda’s safety model begins: **human approval before any order**. Learning may record lessons; it never auto-loosens risk caps.

---

## Beat 6 — How AI is used (correctly)

### Tell
AI is the **research assistant**, not the scoring engine or the broker.

### Show
Mention (or open) skills in spirit: enrichment (`evaluate-candidate`), UI guidance (`dashboard-discovery`), morning Discover section (`morning-briefing`). Emphasize web owns SEPA/scores.

### Tell
That split is the product’s uniqueness: **disciplined discovery + helpful AI**, not “chat bot picks stocks.”

---

## One-minute close (Tell)

Discover helps a swing trader **see what matters today, remember what was valid yesterday, and walk a vetted idea into a human-approved trade** — with rules deciding eligibility and AI explaining the work.

**Deeper reference:** [`feature-discovery.md`](feature-discovery.md) · **README:** repo root Discover section.
