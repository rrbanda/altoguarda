---
name: dashboard-journal
description: >
  Trade journal interface for viewing, searching, and enriching journal
  entries. Shows structured trade reflections with setup screenshots,
  entry/exit rationale, rule adherence assessment, and lessons learned.
  Supports tagging, filtering, pattern recognition, and export for
  quarterly reviews.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Journal, Review, Learning, Trading, Swing-Trading]
    related_skills: [trade-journal, weekly-review, monthly-review, quarterly-strategy-review, explain-performance]
---

# Dashboard — Trade Journal

**The journal is a learning tool, not a vanity tracker. It must
surface mistakes as prominently as wins. Every closed trade MUST
have a journal entry — the system prompts for one at EOD if missing.**

**Shipped route:** `/reflections` (title Trade Reflections). `/journal` redirects there. Do not add a second reflections product. Records come from `trade-reflection`.

## Layout

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  subgraph filters["Filters"]
    direction TB
    D["Date range"]
    S["Setup type"]
    R["Result"]
    T["Tags"]
    Q["Search"]
  end
  List["Journal entries<br/>symbol, R, setup, close date, note, tags"]
  filters --> List
  class D,S,R,T,Q you
  class List web
  style filters fill:#EFF6FF,stroke:#1D4ED8,stroke-width:2px,color:#1E3A8A

```

## Journal Entry Detail

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Journal entry"]
  Sum["Trade summary"]
  Snap["Setup snapshot"]
  Entry["Entry rationale"]
  Exit["Exit analysis"]
  Rules["Rule adherence"]
  Lesson["Lessons learned"]
  Head ==> Sum ==> Snap ==> Entry ==> Exit ==> Rules ==> Lesson
  class Head,Sum you
  class Snap,Entry web
  class Exit ask
  class Rules stop
  class Lesson agent

```

## Filters

### By Date
- Date range picker with presets (This week, Last week, This month,
  Last month, This quarter, YTD, All)

### By Setup Type
- Checkboxes: VCP, Pullback, Breakout, PEAD, Other

### By Result
- Winners only (R > 0)
- Losers only (R < 0)
- Breakeven (R ≈ 0)
- Big winners (R > 2)
- Big losers (R < -0.5)

### By Tags
- Tag cloud showing all used tags with frequency
- Click tag to filter
- Multi-tag filter with AND/OR

### Full-text Search
- Search across all journal text: rationale, lessons, notes
- Highlight matches in results

## Journal Entry Creation

When a trade closes, prompt for journal entry:

1. **Auto-populated fields** (from trade data):
   - Symbol, setup, entry/exit prices, R-multiple
   - Hold period, risk amount, fill details
   - Regime at entry, regime at exit

2. **User-provided fields**:
   - Entry rationale (free text)
   - Exit analysis (free text)
   - Lessons learned (free text)
   - "Would I take this again?" (Yes / No / Maybe)
   - Tags (autocomplete from existing tags)

3. **Auto-generated fields**:
   - Rule adherence checklist (from trade data vs CONFIG.md)
   - MFE/MAE (from price data during hold)
   - Setup snapshot (chart at time of entry)

## Analytics Panel

### Pattern Recognition
- Most common tags across losses
- Most common tags across wins
- Average R by tag
- Mistake frequency trend (are you improving?)

### Streak Analysis
- Current win/loss streak
- Longest win/loss streak
- Average recovery time after a loss

### Rule Adherence Score
- % of trades that followed all rules
- Which rules are most often broken
- R-multiple for rule-following vs rule-breaking trades

## Export

- CSV: all journal entries with structured fields
- PDF: formatted journal for review meetings
- Markdown: for external sharing

## Verification

- Every closed trade has a corresponding journal entry (or pending prompt)
- Auto-populated fields match broker-confirmed trade data
- R-multiples calculated correctly from fills and initial risk
- MFE/MAE use actual intraday high/low during holding period
- Tags are stored persistently and searchable
- Rule adherence checklist matches CONFIG.md parameters at time of trade
- Setup snapshot shows chart as it appeared at entry (no future data)
- Date filters correctly handle market holidays and weekends
