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
1. `App.jsx` holds all slider state via `useState`. On every change, `useMemo` calls `runSimulation()` and passes results to `PortfolioChart`, the summary cards, the equivalence card, and the CSV export.
2. `src/utils/simulation.js` — pure function. Returns `{ dataPoints[], totalFeesPaid, totalFeeOnlyPaid }`. Runs three parallel year-by-year simulations (unadvised / AUM fee / fee-only). Each `dataPoint` includes: `age`, `withoutFee`, `withFee`, `withFeeOnly`, `annualFees`, `effectiveRate`, `cumulativeFees`, `feeOnlyAnnualFee`, `cumulativeFeeOnly`.
3. `src/components/PortfolioChart.jsx` — Recharts `LineChart` with three lines: blue solid (Unadvised), green dashed (Fee-Only Advisor), red dashed (AUM Advisor). Includes a `<ReferenceLine>` at retirement age.
4. `src/components/SliderInput.jsx` — reusable labeled range slider. Accepts a `format` function for display.
5. `src/components/FeeEditorModal.jsx` — modal for editing AUM fee tier breakpoints and rates via text inputs. Validates on Apply (ascending breakpoints, rates 0–10%). Triggered by the "Edit" button in the AUM Fee Tiers slider group.

**Layout:** Two-column CSS grid (`320px 1fr`). Left column is the controls panel. Right column (`.results`) holds the summary cards, equivalence card, and chart. The CSV download link sits outside `.results` at the grid level with `grid-column: 1 / -1`.

## Inputs

| Param | Default | Notes |
|---|---|---|
| currentAge | 45 | |
| retirementAge | 65 | |
| lifeExpectancy | 90 | |
| startingValue | $1,000,000 | step $10K, max $5M |
| annualContribution | $30,000 | working years only |
| retirementSpending | $120,000 | step $5K |
| equityReturn | 6.5% | real, max 10% |
| bondReturn | 1.5% | real, max 5% |
| advisedEquity | 80% | equity share for both advised paths (AUM and fee-only) |
| unadvisedEquity | 60% | equity share for the unadvised path |
| behaviourGap | 0.2% | annual return drag on the unadvised path only (panic selling) |
| feeTiers | [1.25, 0.95, 0.60, 0.33, 0.26, 0.20] | 6 rates |
| feeBreakpoints | [500K, 1M, 2M, 5M, 10M] | 5 internal breakpoints; editable via modal |
| feeOnlyAmount | $5,000 | flat fee paid every feeOnlyPeriod years |
| feeOnlyPeriod | 5 | years between fee-only advisory payments |

All three age sliders share a fixed range (18–100). Ordering is enforced by clamping: if `currentAge` is dragged past `retirementAge`, `retirementAge` nudges up, and similarly for `lifeExpectancy`.

## Simulation math

**Tiered fee calculation** (`computeTieredFee` in `simulation.js`): breakpoints come from `[0, ...params.feeBreakpoints, Infinity]`. Each year's fee is the sum of each tier's rate applied to the portfolio slice within that bracket.

**Returns** (`blendedReturns`): each path's real return is `w·equityReturn + (1−w)·bondReturn`. Both advised paths use `advisedEquity`; the unadvised path uses `unadvisedEquity` and subtracts `behaviourGap`. The defaults blend to 5.5% advised and 4.3% unadvised (4.5% minus the 0.2% gap). Set both allocations equal and the gap to 0 to see pure fee drag. The rationale comes from Rational Reminder ep. 435 (Martin Schmalz on horizon-dependent risk aversion): the realistic counterfactual for an advised investor is a lower-risk portfolio, not the same portfolio without the fee. The model is deterministic, so more equity always wins; the UI notes that volatility isn't modelled.

**Year update:**
- AUM fee deducted first: `(portfolioWithFee - feeThisYear) * (1 + advisedRate) + cashflow`
- Fee-only: `(portfolioFeeOnly - feeOnlyCharge) * (1 + advisedRate) + cashflow`; charge applies when `(age - currentAge) % feeOnlyPeriod === 0`
- Unadvised: `portfolioNoFee * (1 + unadvisedRate) + cashflow`
- Cashflow = `+annualContribution` before retirement, `-retirementSpending` after

**Per data point:**
- `effectiveRate` = `feeThisYear / portfolioWithFee` — the blended rate across all tiers for that year's balance
- `cumulativeFees` / `cumulativeFeeOnly` = running totals of fees paid
- "Portfolio Value Lost to Fees" = `finalWithoutFee - finalWithFee` (opportunity cost, always larger than fees paid due to compounding). When advised and unadvised returns differ, the card becomes "Ending Portfolio vs. Unadvised" and shows a signed difference instead.

## Equivalence solver

`solveEquivalent(params, mode, targetFinalValue)` in `simulation.js` — binary search to find what the unadvised investor could do differently (spend more, contribute less, retire earlier) and still match the AUM investor's end-of-life portfolio. Three modes: `spending`, `contribution`, `retirementAge`. Returns `null` if the fee difference is too small to produce a meaningful result.

## Break-even solver

`solveBreakEven(params, mode, advisor)` in `simulation.js` — binary search for how much worse the unadvised investor must do for an advisor (`aum` or `feeOnly`) to match them at end of life. `equity` mode finds the highest unadvised equity % at which the advisor still wins; `gap` mode finds the smallest behaviour gap. Returns `{ value, status }` with status `ok`, `always`, `never`, or `depleted`. The equivalence card shows a message instead of solving when the unadvised investor already ends below the AUM investor.

