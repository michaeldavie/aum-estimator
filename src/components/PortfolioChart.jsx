import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

function formatDollar(value) {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value}`;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="tooltip-age">Age {label}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} style={{ color: entry.color }}>
          {entry.name}: {formatDollar(entry.value)}
        </p>
      ))}
    </div>
  );
}

export default function PortfolioChart({ dataPoints, retirementAge }) {
  return (
    <ResponsiveContainer width="100%" height={400}>
      <LineChart data={dataPoints} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis
          dataKey="age"
          label={{ value: "Age", position: "insideBottom", offset: -5 }}
          tick={{ fontSize: 12 }}
        />
        <YAxis
          tickFormatter={formatDollar}
          tick={{ fontSize: 12 }}
          width={70}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend verticalAlign="top" height={36} />
        <ReferenceLine
          x={retirementAge}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          label={{ value: "Retirement", position: "insideTopRight", fontSize: 11, fill: "#64748b" }}
        />
        <Line
          type="monotone"
          dataKey="withoutFee"
          name="Without AUM Fee"
          stroke="#2563eb"
          dot={false}
          strokeWidth={2}
        />
        <Line
          type="monotone"
          dataKey="withFee"
          name="With AUM Fee"
          stroke="#dc2626"
          dot={false}
          strokeWidth={2}
          strokeDasharray="5 3"
        />
        <Line
          type="monotone"
          dataKey="cumulativeFees"
          name="Cumulative Fees Paid"
          stroke="#0891b2"
          dot={false}
          strokeWidth={2}
          strokeDasharray="3 3"
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
