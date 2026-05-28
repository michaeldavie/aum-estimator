import { useState, useMemo } from "react";
import SliderInput from "./components/SliderInput";
import PortfolioChart from "./components/PortfolioChart";
import { runSimulation } from "./utils/simulation";
import "./App.css";

const fmt = {
  dollar: (v) => `$${v.toLocaleString()}`,
  millions: (v) => v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(2)} million`
    : `$${Math.round(v / 1_000)} thousand`,
  percent: (v) => `${v.toFixed(2)}%`,
  age: (v) => `${v} yrs`,
};

const TIER_LABELS = [
  "First $500K",
  "$500K – $1M",
  "$1M – $2M",
  "$2M – $5M",
  "$5M – $10M",
  "Above $10M",
];

const DEFAULT = {
  currentAge: 45,
  retirementAge: 65,
  lifeExpectancy: 90,
  startingValue: 1_000_000,
  annualContribution: 30_000,
  realReturn: 5,
  feeTiers: [1.25, 0.95, 0.60, 0.33, 0.26, 0.20],
  retirementSpending: 120_000,
};

export default function App() {
  const [params, setParams] = useState(DEFAULT);

  const set = (key) => (value) => setParams((p) => ({ ...p, [key]: value }));

  const setAge = (key) => (value) => setParams((p) => {
    const next = { ...p, [key]: value };
    if (next.retirementAge <= next.currentAge) next.retirementAge = next.currentAge + 1;
    if (next.lifeExpectancy <= next.retirementAge) next.lifeExpectancy = next.retirementAge + 1;
    return next;
  });

  const setTier = (i) => (value) => setParams((p) => {
    const feeTiers = [...p.feeTiers];
    feeTiers[i] = value;
    return { ...p, feeTiers };
  });

  const { dataPoints, totalFeesPaid } = useMemo(() => runSimulation(params), [params]);

  const last = dataPoints[dataPoints.length - 1];
  const portfolioLoss = (last?.withoutFee ?? 0) - (last?.withFee ?? 0);

  return (
    <div className="app">
      <header className="app-header">
        <h1>AUM Fee Estimator</h1>
        <p>See how advisor fees compound over your lifetime</p>
      </header>

      <main className="app-body">
        <section className="controls">
          <h2>Your Situation</h2>

          <div className="slider-group">
            <h3>Timeline</h3>
            <SliderInput label="Current Age" value={params.currentAge} min={18} max={100} step={1} onChange={setAge("currentAge")} format={fmt.age} />
            <SliderInput label="Retirement Age" value={params.retirementAge} min={18} max={100} step={1} onChange={setAge("retirementAge")} format={fmt.age} />
            <SliderInput label="Life Expectancy" value={params.lifeExpectancy} min={18} max={100} step={1} onChange={setAge("lifeExpectancy")} format={fmt.age} />
          </div>

          <div className="slider-group">
            <h3>Portfolio</h3>
            <SliderInput label="Starting Value" value={params.startingValue} min={0} max={5_000_000} step={10_000} onChange={set("startingValue")} format={fmt.dollar} />
            <SliderInput label="Annual Contribution (working years)" value={params.annualContribution} min={0} max={100_000} step={1_000} onChange={set("annualContribution")} format={fmt.dollar} />
            <SliderInput label="Annual Retirement Spending" value={params.retirementSpending} min={0} max={200_000} step={5_000} onChange={set("retirementSpending")} format={fmt.dollar} />
          </div>

          <div className="slider-group">
            <h3>Returns</h3>
            <SliderInput label="Real Annual Return" value={params.realReturn} min={0} max={10} step={0.1} onChange={set("realReturn")} format={fmt.percent} />
          </div>

          <div className="slider-group">
            <h3>AUM Fee Tiers</h3>
            {TIER_LABELS.map((label, i) => (
              <SliderInput
                key={label}
                label={label}
                value={params.feeTiers[i]}
                min={0}
                max={2}
                step={0.05}
                onChange={setTier(i)}
                format={fmt.percent}
              />
            ))}
          </div>
        </section>

        <section className="results">
          <div className="summary-cards">
            <div className="card">
              <p className="card-label">Lifetime Fees Paid</p>
              <p className="card-value">{fmt.millions(totalFeesPaid)}</p>
            </div>
            <div className="card">
              <p className="card-label">Portfolio Value Lost to Fees</p>
              <p className="card-value">{fmt.millions(Math.max(0, portfolioLoss))}</p>
            </div>
          </div>

          <div className="chart-container">
            <PortfolioChart dataPoints={dataPoints} retirementAge={params.retirementAge} />
          </div>
        </section>

        <details className="breakdown">
          <summary>Year-by-year breakdown</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Age</th>
                  <th>Without AUM Fee</th>
                  <th>With AUM Fee</th>
                  <th>Portfolio Value Lost</th>
                  <th>Annual Fees Paid</th>
                  <th>Weighted Avg Fee</th>
                  <th>Cumulative Fees Paid</th>
                </tr>
              </thead>
              <tbody>
                {dataPoints.map((row) => (
                  <tr key={row.age}>
                    <td>{row.age}</td>
                    <td>${row.withoutFee.toLocaleString()}</td>
                    <td>${row.withFee.toLocaleString()}</td>
                    <td>${(row.withoutFee - row.withFee).toLocaleString()}</td>
                    <td>${row.annualFees.toLocaleString()}</td>
                    <td>{row.effectiveRate.toFixed(3)}%</td>
                    <td>${row.cumulativeFees.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </main>
    </div>
  );
}
