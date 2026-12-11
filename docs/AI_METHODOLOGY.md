# AI Scoring & Explainability Methodology

## 1. Metric Normalization
- **Higher-is-better:** `clamp(100 * (Value - Lower) / (Upper - Lower), 0, 100)`
- **Lower-is-better:** `clamp(100 * (Upper - Value) / (Upper - Lower), 0, 100)`
- Benchmark ranges are strictly validated (`Upper > Lower`) and labeled as prototype demonstration benchmarks (`2026.1-demo`).

## 2. Sport-Specific Rules
- **Cricket:** Legal deliveries are stored as integers. Overs display uses base-6 (`29 deliveries = 4.5 overs`), while economy divides by `legal_deliveries / 6.0` (`4.8333...`). Zero denominators return `null` ("Unavailable"), never `Infinity` or `NaN`.
- **Football:** Counting stats are normalized per 90 minutes (`minutes_played >= 30`) with separate position weights so Goalkeepers and Defenders are not penalized for fewer goals.
- **Basketball:** Enforces `made <= attempted` invariants and computes True Shooting Percentage (`TS%`) and per-36 normalization.
- **Athletics:** Running times stored in seconds (lower-is-better); field distances/heights in meters (higher-is-better). Cross-event comparisons are blocked.

## 3. Four Principal Scores
1. **Performance Score:** Weighted sum of normalized metrics divided by sum of available applicable weights (requires >= 50% coverage).
2. **Consistency Score:** `clamp(100 - 2 * MAD, 0, 100)` over at least 5 comparable observations.
3. **Improvement Score:** `clamp(50 + 2 * (recent_perf - baseline_perf), 0, 100)` over at least 3 baseline and 3 recent observations. Raw percentage change is computed separately (`(baseline - recent)/baseline * 100` for lower-is-better).
4. **Talent Discovery Score:** `0.50 * Performance + 0.30 * Improvement + 0.20 * Consistency` — computed ONLY when all three components exist.

## 4. Confidence & Fairness
- Unverified records do **not** reduce athletic ability scores; verification affects only the independent `Data Confidence` indicator (`Low`, `Moderate`, `High`).
- Missing exposure fields remain `unknown` rather than being assumed `low`.
