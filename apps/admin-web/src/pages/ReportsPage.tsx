import { Card, Stack, StatusBadge } from "@welead/ui";
import { DonationSplitChart } from "../reports/DonationSplitChart";
import { ExportCsvButton } from "../reports/ExportCsvButton";
import { formatEuros } from "../reports/format";
import { MonthlyTrendChart } from "../reports/MonthlyTrendChart";
import { SAMPLE_SPLIT, SAMPLE_TOTALS, SAMPLE_TREND } from "../reports/sampleReport";
import "../styles/reports.css";

const TOTAL_CARDS = [
  { label: "Total donated", value: formatEuros(SAMPLE_TOTALS.totalAmountCents) },
  { label: "Donations", value: String(SAMPLE_TOTALS.donationCount) },
  { label: "Average donation", value: formatEuros(SAMPLE_TOTALS.averageAmountCents) },
];

export function ReportsPage() {
  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Reports</h1>
          <p className="admin-page-description">
            Read-only aggregated totals, monthly trends, and one-off versus monthly donation splits.
          </p>
        </div>
        <StatusBadge tone="info">Read-only</StatusBadge>
      </Stack>

      <div className="report-totals">
        {TOTAL_CARDS.map((item) => (
          <Card key={item.label}>
            <p className="report-total__label">{item.label}</p>
            <p className="report-total__value">{item.value}</p>
          </Card>
        ))}
      </div>

      <div className="report-charts">
        <Card
          title="Monthly trend"
          subtitle="Amount donated each month"
          actions={<ExportCsvButton />}
        >
          <MonthlyTrendChart trend={SAMPLE_TREND} />
        </Card>
        <Card title="One-off vs recurring" subtitle="Amount donated by type">
          <DonationSplitChart split={SAMPLE_SPLIT} />
        </Card>
      </div>

      <p className="admin-readonly-note">
        Sample figures only. Real donation figures appear here once the reporting API is connected.
      </p>
    </Stack>
  );
}
