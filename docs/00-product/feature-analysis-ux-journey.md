# Analysis — Target UI/UX & User Journeys (Decision Brief)

**Status:** REDESIGN TARGET — Decision Brief (direction A)  
**Feature:** AR-F03 / AR-F05 · [`feature-analysis.md`](feature-analysis.md)  
**Lifecycle modes:** [`feature-analysis-ui-lifecycle.md`](feature-analysis-ui-lifecycle.md)

**Honesty:** Prior “desk theater / committee stations” is **retired as the primary product metaphor**. Analysis is a **decision brief** on one name: verdict first, evidence second, calm progress while live. Visual craft stays ultra-rich (atmosphere, typography, motion, magazine evidence)—rich ≠ theater-first IA.

**Design constraints (repo + brand):**
- Stay inside Altoguarda’s shell (nav, PAPER badge, typography tokens).
- Avoid generic AI-slop: purple/indigo gradients, glow stacks, emoji-as-UI, floating promo stickers.
- Safety-critical: PAPER/LIVE always visible; conviction ≠ order; Draft Plan never looks like “Submit to broker.”

---

## 1. Product feel (one sentence)

Analysis should feel like **opening a research brief and deciding**—clear enough in two seconds after complete, calm enough to trust while it runs.

---

## 2. Visual north star

| Layer | Intent | Treatment |
|-------|--------|-----------|
| **Atmosphere** | Focus room | Soft radial wash + subtle grid at ~4% opacity |
| **Hero** | Conviction is the only loud thing | Full-bleed verdict band: rating wordmark, one thesis, levels as typography |
| **Live** | Progress, not performance | Horizontal phase checklist + one ephemeral ticker line; **no** persona stations |
| **Evidence** | Readable research | Magazine tabs below the fold; default open first filled phase |
| **Archive** | Quiet history | Slim recent chips / collapsible list — never a fat competing column on empty/live |
| **Empty** | Teach in 10 seconds | One composition: headline, one sentence, ticker CTA, Discover link |
| **Motion** | Presence, not noise | Progress fill, verdict settle, tab crossfade — no perpetual idle pulse |

**Anti-patterns (kill):**
- Committee theater as the first viewport during live
- Permanent left history rail competing with the brief
- “Select a phase” empty prompt after complete
- Draft Plan styled like a primary broker submit

---

## 3. Information architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef mute fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  Head["Header<br/>Analysis and server mode"]
  subgraph desk["Complete brief"]
    direction LR
    Rail["Runs<br/>symbol and conviction"]
    Decision["Decision<br/>thesis, prices, Draft Plan"]
    Evidence["Evidence<br/>technical through lessons"]
  end
  Live["Live run<br/>progress replaces the split"]
  Empty["Empty<br/>one composition, no rail"]

  Head ==> Rail
  Rail ==> Decision
  Decision ==> Evidence


  class Head,Rail you
  class Decision agent
  class Evidence web
  class Live agent
  class Empty mute

  style desk fill:#F8FAFC,stroke:#334155,stroke-width:2px,color:#0F172A
```

No wrapping Recent chip soup. No centered 52rem column that wastes the right half of the screen.

---

## 4. User journeys

### J1 — From Discover (primary)

| Step | User | UI |
|------|------|-----|
| 1 | Deep Analyze on a card | `/analysis?symbol=…&auto=1&entry=&stop=&target=&setup=` |
| 2 | Auto-trigger | Live progress strip; PAPER steady; Discover context preserved |
| 3 | Completes | Verdict hero + thesis + levels + actions above the fold |
| 4 | Draft plan (if BUYISH) | Copy: “Creates a proposal for your approval. Does not send an order.” → navigates to `/proposals?id=…` |
| 5 | Leaves | Archive chip shows conviction; brief shows **Open proposal** when linked |

**Success:** “I opened a brief on the name I already cared about.”

### J2 — Ad-hoc ticker

| Step | User | UI |
|------|------|-----|
| 1 | Empty Analysis | One centered composition + `/` focus |
| 2 | Analyze | Same live → brief path; context = Manual |
| 3 | HOLD/SELL | Draft muted/hidden; Done / Re-run primary |
| 4 | BUY | Draft plan available |

### J3 — Past run

| Step | User | UI |
|------|------|-----|
| 1 | Select archive chip | Instant brief (no re-stream) |
| 2 | Evidence tabs | First filled phase open by default |
| 3 | Re-run | New run + cooldown clarity |

### J4 — Failure / cancel

Calm error, completed phases if any, Retry. Never fake HOLD.

### J5 — Live mode (later)

Same journeys; OD-AN-05 Draft gates already ship.

---

## 5. Acceptance (AN-UX*)

| ID | Criterion |
|----|-----------|
| AN-UX1 | First viewport reads as one composition (not a widget dashboard) |
| AN-UX2 | Verdict unmistakable within 2s of completion |
| AN-UX3 | Live communicates progress without a wall of logs or persona stations |
| AN-UX4 | Draft plan copy cannot be mistaken for broker submit |
| AN-UX5 | Empty, live, complete, error each distinct |
| AN-UX6 | Discover → Analysis preserves symbol + plan context |
| AN-UX7 | History survives reload (OD-AN-03) |

---

## References

[`feature-analysis-tell-show-tell.md`](feature-analysis-tell-show-tell.md) · [`feature-analysis-ui-lifecycle.md`](feature-analysis-ui-lifecycle.md) · [`docs/05-experience/ux-spec.md`](../05-experience/ux-spec.md)
