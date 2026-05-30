# AUM Fee Estimator

A single-page tool for visualizing the long-term drag of assets-under-management (AUM) advisory fees on a retirement portfolio — and comparing it against a fee-only advisory model.

**Live demo:** https://blog.michaeldavie.ca/aum-estimator/

## What it does

Runs three parallel year-by-year simulations and overlays them on a single chart:

- **Unadvised** — no advisory fees
- **AUM Advisor** — pays tiered percentage fees each year
- **Fee-Only Advisor** — pays a flat fee every N years (configurable)

The gap between the lines is the opportunity cost: not just fees paid, but investment growth foregone on those fees.

**Equivalence card:** choose a variable (retirement spending, annual contributions, or retirement age) and see what the unadvised investor could do differently and still match the AUM investor's end-of-life portfolio.

**Summary cards** show lifetime fees paid and portfolio value lost side-by-side for both advisor types.

**CSV export** downloads the full year-by-year data for both simulations.

## Inputs

All adjustable with sliders. The AUM fee schedule is also editable via a popup that lets you set custom breakpoints and rates.

| Input | Default |
|-------|---------|
| Current age | 45 |
| Retirement age | 65 |
| Life expectancy | 90 |
| Starting portfolio value | $1,000,000 |
| Annual contribution (working years) | $30,000 |
| Annual retirement spending | $120,000 |
| Real annual return | 5% |
| Fee-only advisory fee | $5,000 |
| Fee-only period | Every 5 years |
| AUM fee tiers (6 tiers, rates + breakpoints) | See below |

## AUM fee tiers

The tiered fee model mirrors common advisor fee schedules. Both breakpoints and rates are adjustable — rates via sliders, breakpoints via the "Edit" popup:

| Tier | Default breakpoint | Default rate |
|------|--------------------|--------------|
| 1    | $0 – $500K         | 1.25% |
| 2    | $500K – $1M        | 0.95% |
| 3    | $1M – $2M          | 0.60% |
| 4    | $2M – $5M          | 0.33% |
| 5    | $5M – $10M         | 0.26% |
| 6    | $10M+              | 0.20% |

## Tech

React 19 + Vite + Recharts. No backend, no build-time data — everything runs in the browser.

## Local development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
```

Deployed automatically to GitHub Pages on every push to `main`.
