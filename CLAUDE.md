# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dev server

```bash
npm run dev        # starts at http://localhost:5173 with HMR
npm run build      # production build to dist/
npm run preview    # preview the production build locally
```

No test suite or linter is configured yet.

## Architecture

Single-page React app (Vite + React + Recharts) with no backend. All state lives in `App.jsx`.

**Data flow:**
1. `App.jsx` holds all slider state via `useState`. On every change, `useMemo` calls `runSimulation()` and passes results to `PortfolioChart`, the summary cards, and the data table.
2. `src/utils/simulation.js` — pure function. Returns `{ dataPoints[], totalFeesPaid }`. Runs two parallel year-by-year simulations (with/without fee). Each `dataPoint` includes: `age`, `withoutFee`, `withFee`, `annualFees`, `effectiveRate`, `cumulativeFees`.
3. `src/components/PortfolioChart.jsx` — Recharts `LineChart` with three lines on a single Y-axis: blue solid (without fee), red dashed (with fee), teal dotted (cumulative fees). Includes a `<ReferenceLine>` at retirement age.
4. `src/components/SliderInput.jsx` — reusable labeled range slider. Accepts a `format` function for display.

**Layout:** Two-column CSS grid (`320px 1fr`). Left column is the controls panel. Right column (`.results`) holds the summary cards and chart. The breakdown table sits outside `.results` at the grid level with `grid-column: 1 / -1` so it spans full width independently of the chart.

## Inputs

| Param | Default | Notes |
|---|---|---|
| currentAge | 45 | |
| retirementAge | 65 | |
| lifeExpectancy | 90 | |
| startingValue | $1,000,000 | step $10K, max $5M |
| annualContribution | $30,000 | working years only |
| retirementSpending | $120,000 | step $5K |
| realReturn | 5% | max 10% |
| feeTiers | [1.25, 0.95, 0.60, 0.33, 0.26, 0.20] | 6 tiers, rates only; breakpoints fixed |

All three age sliders share a fixed range (18–100). Ordering is enforced by clamping: if `currentAge` is dragged past `retirementAge`, `retirementAge` nudges up, and similarly for `lifeExpectancy`.

## Simulation math

**Tiered fee calculation** (`computeTieredFee` in `simulation.js`): breakpoints are fixed at $0 / $500K / $1M / $2M / $5M / $10M / ∞. Each year's fee is the sum of each tier's rate applied to the portfolio slice within that bracket.

**Year update:**
- Fee deducted first: `(portfolioWithFee - feeThisYear) * (1 + returnRate) + cashflow`
- No-fee: `portfolioNoFee * (1 + returnRate) + cashflow`
- Cashflow = `+annualContribution` before retirement, `-retirementSpending` after

**Per data point:**
- `effectiveRate` = `feeThisYear / portfolioWithFee` — the blended rate across all tiers for that year's balance
- `cumulativeFees` = running total of `feeThisYear`
- "Portfolio Value Lost to Fees" = `finalWithoutFee - finalWithFee` (opportunity cost, always larger than fees paid due to compounding)
