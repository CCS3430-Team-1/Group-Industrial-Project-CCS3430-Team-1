import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReportMonth } from "../api/reportsClient";
import { formatEuros } from "../format";
import { formatDonationCount, formatMonth, formatWholeEuros } from "./format";

const CHART_SIZE = { width: 480, height: 260 };

export interface MonthlyTrendChartProps {
  months: ReportMonth[];
}

export function MonthlyTrendChart({ months }: MonthlyTrendChartProps) {
  const rows = months.map((item) => ({ ...item, label: formatMonth(item.month) }));
  const summary = rows
    .map((row) => `${row.label}: ${formatEuros(row.amountCents)} from ${formatDonationCount(row.count)}`)
    .join(". ");

  return (
    <figure className="report-chart" aria-label={`Monthly trend. ${summary}.`}>
      <ResponsiveContainer width="100%" height={CHART_SIZE.height} initialDimension={CHART_SIZE}>
        <AreaChart data={rows} margin={{ top: 16, right: 28, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--wl-color-border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={6} />
          <YAxis tickFormatter={formatWholeEuros} tickLine={false} axisLine={false} width={64} />
          <Tooltip
            separator=": "
            formatter={(value, _name, item) => [
              `${formatEuros(Number(value))} from ${formatDonationCount(item.payload.count)}`,
              "Donated",
            ]}
          />
          <Area
            type="linear"
            dataKey="amountCents"
            stroke="var(--wl-color-primary)"
            strokeWidth={2}
            fill="var(--wl-color-primary-soft)"
            dot={{ r: 4, fill: "var(--wl-color-primary)", fillOpacity: 1 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );
}
