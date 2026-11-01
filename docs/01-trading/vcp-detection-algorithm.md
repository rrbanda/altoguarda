# VCP Detection Algorithm — Mechanical Specification

**Status:** DRAFT  
**Resolves:** GAP-S1 (gap-analysis.md)  
**Used by:** `evaluate-setup` skill, `scan-market` skill, `backtest-strategy` skill

---

## Why this document exists

The `evaluate-setup` skill describes VCP in human-readable terms:
"2-4 contractions, each progressively shallower." That's correct but
not implementable. This document translates Minervini's VCP methodology
into an algorithm that produces identical results on identical inputs.

**Academic context:** Algorithmic VCP detection is widely acknowledged as
the hardest part of automating SEPA. Base patterns vary 5-26 weeks, taper
ratios are subjective, and "volume drying up" has no universal definition.
This specification defines our interpretation — it is a SIMPLIFICATION of
Minervini's discretionary process, not a replacement.

---

## Step 0 — SEPA Trend Template Gate (prerequisite)

VCP detection runs ONLY on stocks that pass all 8 SEPA criteria.
These are boolean checks on daily data:

```python
def passes_sepa(bars, rs_rating):
    sma_50  = mean(close[-50:])
    sma_150 = mean(close[-150:])
    sma_200 = mean(close[-200:])
    current = close[-1]
    high_52w = max(high[-252:])
    low_52w  = min(low[-252:])
    sma_200_1mo_ago = mean(close[-220:-200])  # 200 SMA from ~1 month ago

    return all([
        current > sma_150,                          # 1. Price > 150 SMA
        current > sma_200,                          # 2. Price > 200 SMA
        sma_150 > sma_200,                          # 3. 150 SMA > 200 SMA
        sma_200 > sma_200_1mo_ago,                  # 4. 200 SMA trending up ≥ 1 month
        sma_50 > sma_150,                           # 5. 50 SMA > 150 SMA
        current > sma_50,                           # 6. Price > 50 SMA
        current >= low_52w * 1.25,                  # 7. ≥ 25% above 52-week low
        current >= high_52w * 0.75,                 # 8. Within 25% of 52-week high
        rs_rating >= 70,                            # RS rating ≥ 70
    ])
```

If ANY criterion fails, the stock is NOT a VCP candidate. Stop here.

---

## Step 1 — Base Detection

A "base" is a consolidation period where the stock trades sideways
after an uptrend. Detect it by finding the transition from trending
to range-bound.

### 1a. Identify the base start

The base starts at the most recent swing high before the consolidation:

```python
def find_base_start(bars, lookback=120):
    """Find the highest high in the lookback window that was followed
    by a decline of at least BASE_MIN_DEPTH_PCT."""
    highs = [b.high for b in bars[-lookback:]]
    peak_idx = argmax(highs)
    peak_price = highs[peak_idx]

    # Verify a meaningful decline followed
    subsequent_low = min(b.low for b in bars[-lookback + peak_idx:])
    decline_pct = (peak_price - subsequent_low) / peak_price * 100

    if decline_pct < BASE_MIN_DEPTH_PCT:  # CONFIG: default 8%
        return None  # No real base — still trending

    return peak_idx, peak_price
```

### 1b. Identify the base end

The base ends at today (we're evaluating whether it's ready NOW):

```python
base_start_price = peak_price
base_low = min(b.low for b in bars[peak_idx:])
base_depth_pct = (base_start_price - base_low) / base_start_price * 100
base_length_days = len(bars) - peak_idx  # trading days
```

### 1c. Base qualification

```python
BASE_MIN_DEPTH_PCT = 8      # Too shallow = no real consolidation
BASE_MAX_DEPTH_PCT = 35     # Too deep = too much damage, weak stock
BASE_MIN_LENGTH_DAYS = 15   # 3 weeks minimum
BASE_MAX_LENGTH_DAYS = 130  # 26 weeks maximum (6 months)

def base_qualifies(depth_pct, length_days):
    return (BASE_MIN_DEPTH_PCT <= depth_pct <= BASE_MAX_DEPTH_PCT
            and BASE_MIN_LENGTH_DAYS <= length_days <= BASE_MAX_LENGTH_DAYS)
```

---

## Step 2 — Contraction Detection

A contraction is a swing from a local high to a local low within the base.
Successive contractions should get SHALLOWER (less volatile).

### 2a. Find swing highs and lows within the base

Use a simple N-bar pivot detection:

```python
PIVOT_WINDOW = 5  # A swing high/low must be the extreme of N bars each side

def find_swing_points(bars):
    """Identify local highs and lows using pivot window."""
    swings = []
    for i in range(PIVOT_WINDOW, len(bars) - PIVOT_WINDOW):
        # Swing high: bar[i].high > all neighbors within window
        if bars[i].high == max(b.high for b in bars[i-PIVOT_WINDOW:i+PIVOT_WINDOW+1]):
            swings.append(('HIGH', i, bars[i].high))
        # Swing low: bar[i].low < all neighbors within window
        if bars[i].low == min(b.low for b in bars[i-PIVOT_WINDOW:i+PIVOT_WINDOW+1]):
            swings.append(('LOW', i, bars[i].low))
    return sorted(swings, key=lambda x: x[1])
```

### 2b. Pair swings into contractions

A contraction is a HIGH → LOW pair (decline within the base):

```python
def extract_contractions(swings):
    """Pair consecutive HIGH→LOW swings into contractions."""
    contractions = []
    i = 0
    while i < len(swings) - 1:
        if swings[i][0] == 'HIGH' and swings[i+1][0] == 'LOW':
            high_price = swings[i][2]
            low_price = swings[i+1][2]
            depth_pct = (high_price - low_price) / high_price * 100
            contractions.append({
                'high_idx': swings[i][1],
                'low_idx': swings[i+1][1],
                'high_price': high_price,
                'low_price': low_price,
                'depth_pct': depth_pct,
            })
            i += 2
        else:
            i += 1
    return contractions
```

### 2c. Filter meaningful contractions

Ignore noise — contractions smaller than 2% are just random fluctuation:

```python
CONTRACTION_MIN_DEPTH_PCT = 2.0   # Below this is noise
CONTRACTION_MIN_BARS = 3          # At least 3 bars per contraction

def filter_contractions(contractions):
    return [c for c in contractions
            if c['depth_pct'] >= CONTRACTION_MIN_DEPTH_PCT
            and (c['low_idx'] - c['high_idx']) >= CONTRACTION_MIN_BARS]
```

---

## Step 3 — Taper Validation

The defining feature of VCP: each contraction is SHALLOWER than the last.

```python
def validate_taper(contractions):
    """Check that contractions get progressively shallower."""
    if len(contractions) < 2:
        return False, "Need at least 2 contractions"

    # Each contraction should be shallower than the previous
    for i in range(1, len(contractions)):
        ratio = contractions[i]['depth_pct'] / contractions[i-1]['depth_pct']
        if ratio > TAPER_MAX_RATIO:  # CONFIG: default 0.85
            return False, f"Contraction {i+1} ({contractions[i]['depth_pct']:.1f}%) " \
                          f"not shallow enough vs previous ({contractions[i-1]['depth_pct']:.1f}%)"

    # Typical taper: each contraction is 40-60% the depth of the previous
    # Allow up to 85% (TAPER_MAX_RATIO) to account for real-world noise
    return True, "Taper validates"

TAPER_MAX_RATIO = 0.85  # Max ratio of current/previous contraction depth
```

**VCP quality grading by taper:**

| Average taper ratio | Grade | Interpretation |
|---------------------|-------|----------------|
| 0.30 - 0.50 | A+ | Textbook VCP. Strong demand absorption. |
| 0.50 - 0.65 | A | Clean VCP. Normal taper. |
| 0.65 - 0.85 | B | Acceptable VCP. Some supply remaining. |
| > 0.85 | Fail | Not a VCP. Supply is not being absorbed. |

---

## Step 4 — Volume Confirmation

Volume must decline through the base, especially in the final contraction.

```python
def validate_volume(bars, contractions):
    """Check that volume dries up through the base."""
    vol_50_avg = mean(b.volume for b in bars[-50:])

    # Volume in the final contraction
    final = contractions[-1]
    final_bars = bars[final['high_idx']:final['low_idx']+1]
    final_avg_vol = mean(b.volume for b in final_bars)

    # Volume ratio: final contraction vs 50-day average
    vol_ratio = final_avg_vol / vol_50_avg

    if vol_ratio > VOL_DRYUP_MAX_RATIO:  # CONFIG: default 0.70
        return False, f"Volume too high in final contraction ({vol_ratio:.0%} of average)"

    # Check the last 5 bars specifically — should be very quiet
    last_5_avg = mean(b.volume for b in bars[-5:])
    last_5_ratio = last_5_avg / vol_50_avg

    return True, {
        'final_contraction_vol_ratio': vol_ratio,
        'last_5_days_vol_ratio': last_5_ratio,
        'quality': 'A+' if last_5_ratio < 0.30 else 'A' if last_5_ratio < 0.50 else 'B',
    }

VOL_DRYUP_MAX_RATIO = 0.70  # Volume in final contraction must be < 70% of average
```

---

## Step 5 — Pivot Point Identification

The pivot is the breakout level — the highest price in the final contraction.

```python
def identify_pivot(bars, contractions):
    """The pivot is the high of the final contraction."""
    final = contractions[-1]
    pivot_price = final['high_price']

    # Current price should be within VCP_PIVOT_PROXIMITY_PCT of the pivot
    current = bars[-1].close
    distance_pct = (pivot_price - current) / pivot_price * 100

    if distance_pct > VCP_PIVOT_PROXIMITY_PCT:  # CONFIG: default 5%
        return None, f"Price is {distance_pct:.1f}% below pivot — not ready"

    if current > pivot_price:
        return pivot_price, "Price is ABOVE pivot — breakout may have occurred"

    return pivot_price, f"Price is {distance_pct:.1f}% below pivot — approaching"

VCP_PIVOT_PROXIMITY_PCT = 5.0  # Must be within 5% of pivot to be actionable
```

---

## Step 6 — Prior Uptrend Validation

A VCP must form after a strong uptrend (supply absorbing after demand surge).

```python
def validate_prior_uptrend(bars, base_start_idx):
    """Check that there was a strong uptrend before the base formed."""
    # Look at the 40 trading days (~8 weeks) before the base
    pre_base = bars[max(0, base_start_idx - 40):base_start_idx]
    if len(pre_base) < 20:
        return False, "Insufficient data before base"

    start_price = pre_base[0].close
    end_price = pre_base[-1].close
    gain_pct = (end_price - start_price) / start_price * 100

    if gain_pct < PRIOR_UPTREND_MIN_PCT:  # CONFIG: default 20%
        return False, f"Prior uptrend only {gain_pct:.1f}% (need {PRIOR_UPTREND_MIN_PCT}%)"

    return True, f"Prior uptrend: {gain_pct:.1f}%"

PRIOR_UPTREND_MIN_PCT = 20.0  # Must have gained ≥ 20% before base
```

---

## Complete VCP Score

```python
def detect_vcp(bars, rs_rating):
    """Full VCP detection pipeline. Returns GO/WAIT/NO_GO with details."""

    # Gate: SEPA template
    if not passes_sepa(bars, rs_rating):
        return 'NO_GO', 'Failed SEPA trend template'

    # Step 1: Base detection
    base = find_base_start(bars)
    if not base:
        return 'WAIT', 'No base detected — stock is still trending'

    peak_idx, peak_price = base
    depth = calculate_base_depth(bars, peak_idx)
    length = calculate_base_length(bars, peak_idx)

    if not base_qualifies(depth, length):
        return 'NO_GO', f'Base depth {depth:.1f}% or length {length}d out of range'

    # Step 2: Contractions
    swings = find_swing_points(bars[peak_idx:])
    contractions = extract_contractions(swings)
    contractions = filter_contractions(contractions)

    if len(contractions) < 2:
        return 'WAIT', f'Only {len(contractions)} contractions — need 2-4'

    if len(contractions) > 4:
        return 'NO_GO', f'{len(contractions)} contractions — pattern is stale'

    # Step 3: Taper validation
    taper_ok, taper_msg = validate_taper(contractions)
    if not taper_ok:
        return 'NO_GO', taper_msg

    # Step 4: Volume confirmation
    vol_ok, vol_result = validate_volume(bars, contractions)
    if not vol_ok:
        return 'NO_GO', vol_result

    # Step 5: Pivot identification
    pivot, pivot_msg = identify_pivot(bars, contractions)
    if not pivot:
        return 'WAIT', pivot_msg

    # Step 6: Prior uptrend
    uptrend_ok, uptrend_msg = validate_prior_uptrend(bars, peak_idx)
    if not uptrend_ok:
        return 'NO_GO', uptrend_msg

    # Calculate composite quality grade
    avg_taper = mean(contractions[i]['depth_pct'] / contractions[i-1]['depth_pct']
                     for i in range(1, len(contractions)))
    vol_quality = vol_result['quality']
    taper_grade = 'A+' if avg_taper < 0.50 else 'A' if avg_taper < 0.65 else 'B'
    overall = min(taper_grade, vol_quality, key=lambda g: ['A+','A','B','C'].index(g))

    return 'GO', {
        'contractions': len(contractions),
        'taper_ratio': avg_taper,
        'taper_grade': taper_grade,
        'volume_grade': vol_quality,
        'overall_grade': overall,
        'pivot_price': pivot,
        'base_depth_pct': depth,
        'base_length_days': length,
        'stop_level': contractions[-1]['low_price'],  # Below last contraction low
    }
```

---

## CONFIG.md Parameters (new)

| Variable | Value | Notes |
|----------|-------|-------|
| `VCP_BASE_MIN_DEPTH_PCT` | 8% | Minimum base depth to be considered |
| `VCP_BASE_MAX_DEPTH_PCT` | 35% | Maximum base depth (too deep = damaged) |
| `VCP_BASE_MIN_LENGTH_DAYS` | 15 | ~3 weeks minimum |
| `VCP_BASE_MAX_LENGTH_DAYS` | 130 | ~6 months maximum |
| `VCP_PIVOT_WINDOW` | 5 | Bars each side for swing detection |
| `VCP_CONTRACTION_MIN_DEPTH_PCT` | 2.0% | Minimum contraction depth (filter noise) |
| `VCP_CONTRACTION_MIN_BARS` | 3 | Minimum bars per contraction |
| `VCP_TAPER_MAX_RATIO` | 0.85 | Maximum allowed ratio current/previous depth |
| `VCP_VOL_DRYUP_MAX_RATIO` | 0.70 | Max volume ratio in final contraction |
| `VCP_PIVOT_PROXIMITY_PCT` | 5.0% | Must be within this % of pivot to be actionable |
| `VCP_PRIOR_UPTREND_MIN_PCT` | 20% | Minimum gain in the 8 weeks before base |
| `VCP_MIN_CONTRACTIONS` | 2 | Minimum contractions for a valid VCP |
| `VCP_MAX_CONTRACTIONS` | 4 | More than this = stale pattern |

---

## Limitations and Honest Caveats

1. **This is a simplification.** Minervini uses decades of experience to
   judge pattern quality. We use pivot detection with a fixed window. Our
   VCP detection will find patterns Minervini would skip, and miss patterns
   he would trade.

2. **Pivot window sensitivity.** `PIVOT_WINDOW = 5` is a tradeoff. Smaller
   values find more (noisier) swings. Larger values miss subtle contractions.
   This parameter MUST be validated in backtesting.

3. **Not all VCPs are equal.** The quality grading (A+/A/B) is an
   approximation. A clean-looking chart that scores "B" might be better
   than a messy chart that technically scores "A." This is where the LLM's
   chart analysis adds value — as a SUPPLEMENTARY check, not the primary one.

4. **Backtesting this algorithm is required.** The specific parameter values
   above are starting points. They need walk-forward optimization on
   historical data before live trading. See `backtest-strategy` skill.
