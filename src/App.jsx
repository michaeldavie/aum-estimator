import { useState, useMemo } from "react";
import SliderInput from "./components/SliderInput";
import PortfolioChart from "./components/PortfolioChart";
import FeeEditorModal from "./components/FeeEditorModal";
import { runSimulation, solveEquivalent, solveBreakEven } from "./utils/simulation";
import "./App.css";

const fmt = {
  dollar: (v) => `$${v.toLocaleString()}`,
  millions: (v) => v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(2)} million`
    : `$${Math.round(v / 1_000)} thousand`,
  compact: (v) => v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(2)}M`
    : `$${Math.round(v / 1_000)}K`,
  percent: (v) => `${v.toFixed(2)}%`,
  age: (v) => `${v} yrs`,
  pct: (v) => `${v}%`,
  signedCompact: (v) => `${v < 0 ? "−" : "+"}${fmt.compact(Math.abs(v))}`,
};

function downloadCSV(dataPoints) {
  const headers = [
    'Age',
    'Unadvised Portfolio',
    'AUM Advisor Portfolio',
    'Fee-Only Advisor Portfolio',
    'AUM Annual Fees',
    'AUM Weighted Avg Fee %',
    'AUM Cumulative Fees',
    'Fee-Only Annual Fee',
    'Fee-Only Cumulative Fees',
  ];
  const rows = dataPoints.map((r) => [
    r.age,
    r.withoutFee,
    r.withFee,
    r.withFeeOnly,
    r.annualFees,
    r.effectiveRate.toFixed(3),
    r.cumulativeFees,
    r.feeOnlyAnnualFee,
    r.cumulativeFeeOnly,
  ]);
  const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'aum-fee-estimate.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function fmtBP(v) {
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `$${m % 1 === 0 ? m : m.toFixed(1)}M`;
  }
  return `$${v / 1_000}K`;
}

function tierLabel(i, breakpoints) {
  const from = i === 0 ? 0 : breakpoints[i - 1];
  const to = i < breakpoints.length ? breakpoints[i] : null;
  if (to === null) return `Above ${fmtBP(from)}`;
  if (i === 0) return `First ${fmtBP(to)}`;
  return `${fmtBP(from)} – ${fmtBP(to)}`;
}

function breakEvenEquityText(r, params) {
  if (r.status === "depleted") return "Advised portfolio runs out";
  if (r.status === "always") return "Pays off at any unadvised equity %";
  if (r.status === "never") return "Never pays off through allocation alone";
  return `Pays off if unadvised equity ≤ ${r.value}% (vs. ${params.advisedEquity}% advised)`;
}

function breakEvenGapText(r, params) {
  if (r.status === "depleted") return "";
  if (r.status === "always") return params.behaviourGap > 0
    ? "Already pays off at today's behaviour gap"
    : "Already pays off with no behaviour gap";
  if (r.status === "never") return "Behaviour gap would need to exceed 10%/yr";
  return `or if behaviour gap ≥ ${r.value.toFixed(2)}%/yr (at ${params.unadvisedEquity}% equity)`;
}

const SOLVE_MODES = [
  { key: "spending", label: "Retirement spending" },
  { key: "contribution", label: "Annual contribution" },
  { key: "retirementAge", label: "Retirement age" },
];

const DEFAULT = {
  currentAge: 45,
  retirementAge: 65,
  lifeExpectancy: 90,
  startingValue: 1_000_000,
  annualContribution: 30_000,
  // Advised 80/20 blends to 5.5%; unadvised 60/40 blends to 4.5%, less a 0.2%/yr
  // behaviour gap = 4.3%. Reflects the less-risk counterfactual from RR ep. 435.
  equityReturn: 6.5,
  bondReturn: 1.5,
  advisedEquity: 80,
  unadvisedEquity: 60,
  behaviourGap: 0.2,
  feeTiers: [1.25, 0.95, 0.60, 0.33, 0.26, 0.20],
  feeBreakpoints: [500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000],
  retirementSpending: 120_000,
  feeOnlyAmount: 5_000,
  feeOnlyPeriod: 5,
};

export default function App() {
  const [params, setParams] = useState(DEFAULT);
  const [solveMode, setSolveMode] = useState("spending");
  const [showFeeEditor, setShowFeeEditor] = useState(false);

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

  const { dataPoints, totalFeesPaid, totalFeeOnlyPaid, advisedReturn, unadvisedReturn } =
    useMemo(() => runSimulation(params), [params]);

  const last = dataPoints[dataPoints.length - 1];
  const portfolioLoss = (last?.withoutFee ?? 0) - (last?.withFee ?? 0);
  const feeOnlyPortfolioLoss = (last?.withoutFee ?? 0) - (last?.withFeeOnly ?? 0);
  // With identical returns the gap is pure fee drag; otherwise it also reflects the
  // different portfolios, so show a signed advised-minus-unadvised difference.
  const sameReturns = Math.abs(advisedReturn - unadvisedReturn) < 1e-9;
  const advisorWins = (last?.withFee ?? 0) >= (last?.withoutFee ?? 0);

  const breakEven = useMemo(() => ({
    aum: { equity: solveBreakEven(params, "equity", "aum"), gap: solveBreakEven(params, "gap", "aum") },
    feeOnly: { equity: solveBreakEven(params, "equity", "feeOnly"), gap: solveBreakEven(params, "gap", "feeOnly") },
  }), [params]);

  const solvedValue = useMemo(
    () => solveEquivalent(params, solveMode, last?.withFee ?? 0),
    [params, solveMode, last?.withFee]
  );

  const equivDisplay = (() => {
    if (advisorWins) return {
      label: "",
      value: "—",
      delta: "The unadvised investor ends with less than the AUM investor, so the advice covers its fee",
    };
    if (solvedValue === null) return { label: "", value: "—", delta: "Fee difference too small to calculate" };
    if (solveMode === "spending") {
      const delta = solvedValue - params.retirementSpending;
      return {
        label: "Equivalent retirement spending — same end-of-life portfolio as the AUM investor",
        value: `${fmt.dollar(solvedValue)}/yr`,
        delta: `+${fmt.dollar(delta)}/yr more`,
      };
    }
    if (solveMode === "contribution") {
      const delta = params.annualContribution - solvedValue;
      return {
        label: "Equivalent annual contribution — same end-of-life portfolio as the AUM investor",
        value: `${fmt.dollar(solvedValue)}/yr`,
        delta: `-${fmt.dollar(delta)}/yr less`,
      };
    }
    const yearsEarlier = params.retirementAge - solvedValue;
    return {
      label: "Equivalent retirement age — same end-of-life portfolio as the AUM investor",
      value: yearsEarlier === 1 ? "1 year earlier" : `${yearsEarlier} years earlier`,
      delta: `Retire at ${solvedValue} instead of ${params.retirementAge}`,
    };
  })();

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
            <SliderInput label="Equity Real Return" value={params.equityReturn} min={0} max={10} step={0.1} onChange={set("equityReturn")} format={fmt.percent} />
            <SliderInput label="Bond Real Return" value={params.bondReturn} min={0} max={5} step={0.1} onChange={set("bondReturn")} format={fmt.percent} />
            <SliderInput label="Advised Equity Allocation" value={params.advisedEquity} min={0} max={100} step={5} onChange={set("advisedEquity")} format={fmt.pct} />
            <SliderInput label="Unadvised Equity Allocation" value={params.unadvisedEquity} min={0} max={100} step={5} onChange={set("unadvisedEquity")} format={fmt.pct} />
            <SliderInput label="Unadvised Behaviour Gap" value={params.behaviourGap} min={0} max={3} step={0.1} onChange={set("behaviourGap")} format={(v) => `−${v.toFixed(2)}%/yr`} />
            <div className="returns-summary">
              <div><span>Advised return</span><strong>{fmt.percent(advisedReturn)}</strong></div>
              <div><span>Unadvised return</span><strong>{fmt.percent(unadvisedReturn)}</strong></div>
            </div>
            <p className="slider-note">
              Both advisors use the advised mix. The behaviour gap stands for selling in downturns
              and buying back later. More equity means more volatility, which this model doesn't show.
            </p>
          </div>

          <div className="slider-group">
            <h3>Fee-Only Advisor</h3>
            <SliderInput label="Advisory Fee" value={params.feeOnlyAmount} min={0} max={10_000} step={500} onChange={set("feeOnlyAmount")} format={fmt.dollar} />
            <SliderInput label="Every" value={params.feeOnlyPeriod} min={1} max={20} step={1} onChange={set("feeOnlyPeriod")} format={(v) => v === 1 ? "1 year" : `${v} years`} />
          </div>

          <div className="slider-group">
            <div className="slider-group-header">
              <h3>AUM Fee Tiers</h3>
              <button className="edit-tiers-btn" onClick={() => setShowFeeEditor(true)}>Edit</button>
            </div>
            {params.feeTiers.map((_, i) => (
              <SliderInput
                key={i}
                label={tierLabel(i, params.feeBreakpoints)}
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
              <div className="card-compare">
                <div>
                  <p className="card-compare-label">AUM Advisor</p>
                  <p className="card-value">{fmt.compact(totalFeesPaid)}</p>
                </div>
                <div>
                  <p className="card-compare-label">Fee-Only Advisor</p>
                  <p className="card-value">{fmt.compact(totalFeeOnlyPaid)}</p>
                </div>
              </div>
            </div>
            <div className="card">
              {sameReturns ? (
                <>
                  <p className="card-label">Portfolio Value Lost to Fees</p>
                  <div className="card-compare">
                    <div>
                      <p className="card-compare-label">AUM Advisor</p>
                      <p className="card-value">{fmt.compact(Math.max(0, portfolioLoss))}</p>
                    </div>
                    <div>
                      <p className="card-compare-label">Fee-Only Advisor</p>
                      <p className="card-value">{fmt.compact(Math.max(0, feeOnlyPortfolioLoss))}</p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="card-label">Ending Portfolio vs. Unadvised</p>
                  <div className="card-compare">
                    <div>
                      <p className="card-compare-label">AUM Advisor</p>
                      <p className={`card-value ${portfolioLoss > 0 ? "negative" : "positive"}`}>{fmt.signedCompact(-portfolioLoss)}</p>
                    </div>
                    <div>
                      <p className="card-compare-label">Fee-Only Advisor</p>
                      <p className={`card-value ${feeOnlyPortfolioLoss > 0 ? "negative" : "positive"}`}>{fmt.signedCompact(-feeOnlyPortfolioLoss)}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="card breakeven-card">
            <p className="card-label">Break-even: when does advice pay for itself?</p>
            <div className="card-compare">
              {[["AUM Advisor", breakEven.aum], ["Fee-Only Advisor", breakEven.feeOnly]].map(([name, be]) => (
                <div key={name}>
                  <p className="card-compare-label">{name}</p>
                  <p className="breakeven-line">{breakEvenEquityText(be.equity, params)}</p>
                  <p className="breakeven-line">{breakEvenGapText(be.gap, params)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card equivalence-card">
            <div className="equivalence-tabs">
              {SOLVE_MODES.map(({ key, label }) => (
                <button
                  key={key}
                  className={`eq-tab${solveMode === key ? " active" : ""}`}
                  onClick={() => setSolveMode(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="card-label">{equivDisplay.label}</p>
            <p className="card-value">{equivDisplay.value}</p>
            {equivDisplay.delta && <p className="card-delta">{equivDisplay.delta}</p>}
          </div>

          <div className="chart-container">
            <PortfolioChart dataPoints={dataPoints} retirementAge={params.retirementAge} />
          </div>
        </section>

        <div className="download-row">
          <button className="download-link" onClick={() => downloadCSV(dataPoints)}>
            Download year-by-year data (CSV)
          </button>
        </div>
      </main>

      {showFeeEditor && (
        <FeeEditorModal
          feeTiers={params.feeTiers}
          feeBreakpoints={params.feeBreakpoints}
          onSave={(rates, breakpoints) => {
            setParams((p) => ({ ...p, feeTiers: rates, feeBreakpoints: breakpoints }));
            setShowFeeEditor(false);
          }}
          onClose={() => setShowFeeEditor(false)}
        />
      )}
    </div>
  );
}
