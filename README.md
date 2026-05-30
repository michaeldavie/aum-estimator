# AUM Fee Estimator

A single-page tool for visualizing the long-term drag of assets-under-management (AUM) fees on a retirement portfolio.

**Live demo:** https://blog.michaeldavie.ca/aum-estimator/

## What it does

Runs two parallel year-by-year simulations — one with an advisor fee, one without — and shows the compounding cost over a lifetime. The gap between the two lines is the opportunity cost: not just fees paid, but investment growth foregone on those fees.

Inputs: current age, retirement age, life expectancy, starting portfolio value, annual contributions, retirement spending, expected real return, and six tiered fee rates. All adjustable with sliders.

Outputs: a portfolio growth chart, a cumulative-fees line, a retirement reference line, a summary of total fees paid vs. portfolio value lost, and a year-by-year breakdown table.

## Fee tiers

The tiered fee model mirrors common advisor fee schedules. Breakpoints are fixed; only the rates are adjustable:

| Tier | Breakpoint |
|------|-----------|
| 1    | $0 – $500K |
| 2    | $500K – $1M |
| 3    | $1M – $2M |
| 4    | $2M – $5M |
| 5    | $5M – $10M |
| 6    | $10M+ |

## Tech

React 19 + Vite + Recharts. No backend, no build-time data — everything runs in the browser.

## Local development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
```

Deployed automatically to GitHub Pages on every push to `main`.
