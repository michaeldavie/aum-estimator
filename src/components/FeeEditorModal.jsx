import { useState } from "react";

function parseAmount(s) {
  const n = parseFloat(String(s).replace(/[$,\s]/g, ""));
  return isNaN(n) ? null : n;
}

function fmtFrom(v) {
  if (v === null) return "—";
  if (v === 0) return "$0";
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `$${m % 1 === 0 ? m : m.toFixed(1)}M`;
  }
  return `$${(v / 1_000).toFixed(0)}K`;
}

export default function FeeEditorModal({ feeTiers, feeBreakpoints, onSave, onClose }) {
  const [bpDraft, setBpDraft] = useState(feeBreakpoints.map((v) => v.toLocaleString()));
  const [rateDraft, setRateDraft] = useState(feeTiers.map((v) => String(v)));
  const [error, setError] = useState(null);

  const parsedBP = bpDraft.map(parseAmount);

  function handleSave() {
    const breakpoints = parsedBP;
    const rates = rateDraft.map((s) => parseFloat(s));

    if (breakpoints.some((v) => v === null) || rates.some(isNaN)) {
      setError("All values must be valid numbers.");
      return;
    }
    if (breakpoints.some((v) => v <= 0)) {
      setError("Breakpoints must be positive values.");
      return;
    }
    for (let i = 1; i < breakpoints.length; i++) {
      if (breakpoints[i] <= breakpoints[i - 1]) {
        setError("Breakpoints must be in ascending order.");
        return;
      }
    }
    if (rates.some((r) => r < 0 || r > 10)) {
      setError("Rates must be between 0% and 10%.");
      return;
    }

    onSave(rates, breakpoints);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>AUM Fee Schedule</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="modal-hint">
          Edit the upper bound (in dollars) and rate (%) for each tier. The "From" column updates as you type.
        </p>
        <table className="fee-editor-table">
          <thead>
            <tr>
              <th>From</th>
              <th>Up to</th>
              <th>Rate (%)</th>
            </tr>
          </thead>
          <tbody>
            {feeTiers.map((_, i) => {
              const fromVal = i === 0 ? 0 : parsedBP[i - 1];
              return (
                <tr key={i}>
                  <td className="fee-from">{fmtFrom(fromVal)}</td>
                  <td>
                    {i < feeTiers.length - 1 ? (
                      <input
                        className="fee-input"
                        type="text"
                        inputMode="numeric"
                        value={bpDraft[i]}
                        onChange={(e) => {
                          const next = [...bpDraft];
                          next[i] = e.target.value;
                          setBpDraft(next);
                          setError(null);
                        }}
                      />
                    ) : (
                      <span className="fee-nolimit">No limit</span>
                    )}
                  </td>
                  <td>
                    <input
                      className="fee-input fee-rate-input"
                      type="text"
                      inputMode="decimal"
                      value={rateDraft[i]}
                      onChange={(e) => {
                        const next = [...rateDraft];
                        next[i] = e.target.value;
                        setRateDraft(next);
                        setError(null);
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {error && <p className="modal-error">{error}</p>}
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Apply</button>
        </div>
      </div>
    </div>
  );
}
