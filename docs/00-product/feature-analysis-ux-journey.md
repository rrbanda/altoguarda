# Analysis — Target UI/UX & User Journeys

**Status:** TARGET VISION (docs before redesign)  
**Feature:** AR-F03 / AR-F05 · [`feature-analysis.md`](feature-analysis.md)  
**Honesty:** Current Analysis page is a **functional prototype** — dense but visually flat, card-heavy, and easy to read as “another AI dashboard.” This doc defines the **intended** ultra-rich experience. Do **not** treat today’s UI as the product bar.

**Design constraints (repo + brand):**
- Stay inside Altoguarda’s existing shell (nav, PAPER badge, typography tokens) — elevate Analysis, don’t invent a second product.
- Avoid generic AI-slop looks: purple/indigo gradients, glow stacks, emoji-as-UI, floating promo stickers on the hero.
- Safety-critical: PAPER/LIVE always visible; conviction ≠ order; Draft Plan never looks like “Submit to broker.”

---

## 1. Product feel (one sentence)

Analysis should feel like **watching a professional desk deliberate in real time** — cinematic enough to hold attention, calm enough to trust, ending in a clear verdict you control.

---

## 2. Visual north star

| Layer | Intent | Target treatment |
|-------|--------|------------------|
| **Atmosphere** | Focus room, not spreadsheet | Soft radial wash behind the active symbol; subtle grid or tape texture at ~4% opacity — depth without neon |
| **Hero** | Conviction is the only loud thing | Full-bleed verdict band after complete: rating wordmarks (BUY / HOLD / SELL…), one thesis sentence, suggested levels as typography not chip soup |
| **Committee** | People/roles, not icons in boxes | Six phase “stations” on a horizontal journey rail; active station expands; completed stations stay readable at a glance |
| **Live stream** | Theater of work | Tool calls as a slim ticker under the active persona; thinking as a single ephemeral line (not a chat wall) |
| **Evidence** | Readable research | Phase detail as magazine columns: pull-quote + bullets + signal row — not nested Cards inside Cards |
| **Motion** | Presence, not noise | 2–3 intentional motions: phase advance crossfade, verdict reveal (rating settles), progress rail fill. No perpetual pulse on idle UI |
| **Empty** | Teach in 10 seconds | One composition: brand-consistent headline, one sentence, one CTA (“Analyze a symbol” / “Open from Discover”) — no stat strips |

**Anti-patterns (current → kill):**
- Generic empty “Getting started” checklist as the hero
- Every section wrapped in identical bordered cards
- Lucide icon grid that could belong to any SaaS
- Verdict buried below the fold under pipeline chrome
- Draft Plan styled like a primary “trade now” broker button

---

## 3. Information architecture (target layout)

```
┌─ ANALYSIS  ·  PAPER  ·  [symbol search /]  ·  Cancel (if live) ─────────────┐
│                                                                              │
│  ┌─ CONTEXT STRIP ─────────────────────────────────────────────────────────┐│
│  │ NVDA · NVIDIA · Technology · from Discover On Deck · SEPA 7/8 · plan $… ││
│  └─────────────────────────────────────────────────────────────────────────┘│
│                                                                              │
│  LEFT RAIL (history)          MAIN STAGE                                     │
│  ┌──────────────┐             ┌─ LIVE or VERDICT ─────────────────────────┐ │
│  │ Recent runs  │             │  (during) Journey rail + live station      │ │
│  │ NVDA  BUY    │             │  (after)  Verdict hero + thesis + levels   │ │
│  │ AAPL  HOLD   │             ├────────────────────────────────────────────┤ │
│  │ …            │             │  Phase canvas (one phase at a time)        │ │
│  └──────────────┘             │  Tech | Fund | Sent | News | Debate | Risk │ │
│                               └────────────────────────────────────────────┘ │
│                               ┌─ ACTIONS ──────────────────────────────────┐ │
│                               │  [ Draft plan → ]  [ Re-run ]  [ Reject ]  │ │
│                               │  secondary: Open Discover · Copy brief     │ │
│                               └────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Desktop first** for the committee stage; on mobile: stacked — context → verdict/live → phases accordion → actions. History becomes a drawer.

---

## 4. User journeys

### J1 — From Discover (primary happy path)

| Step | User | UI |
|------|------|-----|
| 1 | On Discover, opens a Qualified/On Deck card | Detail already shows plan/chart |
| 2 | Clicks **Deep Analyze** | Route `/analysis?symbol=…` with setup + levels in context strip |
| 3 | Auto-trigger (or one confirm) | Live stage: journey rail animates; PAPER badge steady |
| 4 | Watches debate | Bull/bear split canvas; no need to scroll a chat log |
| 5 | Verdict settles | Hero rating + thesis; Discover context still visible |
| 6 | Clicks **Draft plan** | Explicit handoff to proposal draft — copy: “Creates a proposal for your approval. Does not send an order.” |
| 7 | Leaves or re-runs | History rail shows this run with conviction chip |

**Success feeling:** “The desk worked the name I already cared about.”

### J2 — Ad-hoc ticker (paper exploration)

| Step | User | UI |
|------|------|-----|
| 1 | Lands on Analysis empty | Hero empty composition + search focus (`/`) |
| 2 | Types liquid ticker | Autocomplete + broker validation feedback |
| 3 | Runs analysis | Same live → verdict path; context strip shows “Manual” not Discover |
| 4 | HOLD/SELL | Primary CTA is **Done / Back**; Draft plan muted or hidden |
| 5 | BUY | Draft plan available with same non-order copy |

**Success feeling:** “I can pressure-test any idea without leaving the app.”

### J3 — Review a past run

| Step | User | UI |
|------|------|-----|
| 1 | Opens history item | Instant verdict + phase canvas (no re-stream) |
| 2 | Tabs phases | Evidence preserved (OD-AN-03 persistence) |
| 3 | Optional re-run | Cooldown + “new run” vs overwrite clarity |

**Success feeling:** “I can come back tomorrow and still read the argument.”

### J4 — Failure / timeout / cancel

| Step | User | UI |
|------|------|-----|
| 1 | Error or cancel | Calm error panel: what failed, what data we had, Retry |
| 2 | Partial phases | Show completed phases; mark rest `REVIEW` / incomplete — never fake HOLD |

**Success feeling:** “It failed closed, not weirdly.”

### J5 — Live mode (later)

Same journeys with stricter chrome: stale banner, Draft plan locked on HOLD/UNDERWEIGHT/SELL, stronger PAPER→LIVE differentiation. Out of paper MVP polish scope until AN-P* pass.

---

## 5. Key screens (rich detail)

### 5.1 Empty / first paint
- One headline: e.g. “Put one name in front of the committee”
- One supporting line: Discover handoff or type a ticker
- Single dominant CTA; secondary text link to Discover
- Tiny footer: “AI proposes conviction. You approve every order.”

### 5.2 Live committee
- Journey rail: 6 stations with elapsed per completed phase
- Active station: large persona title + mandate one-liner + tool ticker (last 3 calls)
- One thinking line max; writing stream truncated to readable paragraph
- Stop control always reachable; never hidden in a menu

### 5.3 Verdict hero (complete)
- Rating as display type (not a tiny badge)
- Company + sector + time horizon
- One thesis paragraph (Research Manager / PM narrative — **advisory**)
- Entry / stop / target as clean figures; “suggested — not risk-checked”
- Confidence / freshness timestamp

### 5.4 Phase canvas
- **Analysts:** score meter + 3–5 signal chips + summary prose  
- **Debate:** two columns Bull | Bear + synthesis bar  
- **Risk:** three equal panels + consensus line  
- **Lessons:** compact quote cards (2–4 sentences each)

### 5.5 Actions
| Control | Style | Meaning |
|---------|--------|---------|
| Draft plan | Primary but labeled carefully | Creates proposal draft |
| Re-run | Secondary | New analysis run |
| Open in Discover | Ghost / text | If symbol is in pipeline |
| Delete run | Destructive quiet | History hygiene |

---

## 6. Motion budget (ship with redesign)

1. **Phase advance** — 200–300ms crossfade of station content  
2. **Verdict reveal** — rating fades/settles once on `analysis.complete`  
3. **Rail progress** — connector fill tracks completed phases  

No looping glow on avatars when idle.

---

## 7. Accessibility & safety copy

- Keyboard: `/` search, ↑↓ history, Tab phases, Esc clear, Confirm on Draft plan  
- Color is not the only conviction signal (text + icon + pattern)  
- Always show **PAPER** or **LIVE** in the Analysis header  
- Never show green “profit” on hypothetical R:R alone without disclaimer  

---

## 8. Acceptance for “UX not ugly” (design QA)

| ID | Criterion |
|----|-----------|
| AN-UX1 | First viewport reads as one composition (not a widget dashboard) |
| AN-UX2 | Verdict is unmistakable within 2 seconds of completion |
| AN-UX3 | Live run communicates progress without a wall of logs |
| AN-UX4 | Draft plan copy cannot be mistaken for broker submit |
| AN-UX5 | Empty, live, complete, error each have a distinct designed state |
| AN-UX6 | Discover → Analysis preserves symbol + plan context in the strip |
| AN-UX7 | History survives reload (depends on OD-AN-03) |

---

## 9. Implementation note

This vision is **ahead of** the current `analysis/page.tsx` prototype. Redesign work should follow OD-AN-01/03 and paper functional acceptance, then land UI in reviewable PRs (shell → live stage → verdict → phase canvas), using this doc + tell-show-tell as the demo script.

**Related:** [`feature-analysis-tell-show-tell.md`](feature-analysis-tell-show-tell.md) · [`docs/05-experience/ux-spec.md`](../05-experience/ux-spec.md)
