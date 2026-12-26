import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportSplit } from "../api/reportsClient";
import { formatEuros } from "../format";
import { formatDonationCount, formatWholeEuros } from "./format";

const CHART_SIZE = { width: 480, height: 260 };

export interface DonationSplitChartProps {
  split: ReportSplit;
}

export function DonationSplitChart({ split }: DonationSplitChartProps) {
  const rows = [
    { label: "One-off", ...split.oneOff, fill: "var(--wl-color-primary)" },
    { label: "Monthly", ...split.monthly, fill: "var(--wl-color-secondary-active)" },
  ];
  const summary = rows
    .map((row) => `${row.label}: ${formatEuros(row.amountCents)} from ${formatDonationCount(row.count)}`)
    .join(". ");

  return (
    <figure className="report-chart" aria-label={`One-off vs recurring. ${summary}.`}>
      <ResponsiveContainer width="100%" height={CHART_SIZE.height} initialDimension={CHART_SIZE}>
        <BarChart data={rows} margin={{ top: 24, right: 24, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--wl-color-border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis tickFormatter={formatWholeEuros} tickLine={false} axisLine={false} width={64} />
          <Tooltip
            separator=": "
            cursor={{ fill: "var(--wl-color-surface-muted)" }}
            formatter={(value, _name, item) => [
              `${formatEuros(Number(value))} from ${formatDonationCount(item.payload.count)}`,
              "Donated",
            ]}
          />
          <Bar dataKey="amountCents" maxBarSize={72} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList
              dataKey="amountCents"
              position="top"
              fill="var(--wl-color-text)"
              formatter={(value) => formatEuros(Number(value))}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
