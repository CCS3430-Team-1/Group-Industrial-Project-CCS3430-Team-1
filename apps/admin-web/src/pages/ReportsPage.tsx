import { Button, Card, FormErrorSummary, Stack, StatusBadge } from "@welead/ui";
import {
  reportsApi,
  type ReportFigures,
  type ReportPeriod,
} from "../api/reportsClient";
import { CsvDownloadButton } from "../components/CsvDownloadButton";
import { formatEuros } from "../format";
import { DonationSplitChart } from "../reports/DonationSplitChart";
import {
  formatMonthChange,
  formatMonthRange,
  getMonthChange,
} from "../reports/format";
import { MonthlyFiguresTable } from "../reports/MonthlyFiguresTable";
import { MonthlyTrendChart } from "../reports/MonthlyTrendChart";
import "../styles/reports.css";
import { useApiData } from "../useApiData";

const ALL_TIME: ReportPeriod = {};

function loadFigures(period: ReportPeriod, signal: AbortSignal) {
  return reportsApi.getFigures(period, signal);
}

function ReportTotals({ totals, months }: ReportFigures) {
  const change = getMonthChange(months);
  const cards = [
    { label: "Total donated", value: formatEuros(totals.totalAmountCents) },
    { label: "Donations", value: String(totals.donationCount) },
    {
      label: "Average donation",
      value: formatEuros(totals.averageAmountCents),
    },
  ];

  return (
    <div className="report-totals">
      {cards.map((item, index) => (
        <Card key={item.label}>
          <p className="report-total__label">{item.label}</p>
          <p className="report-total__value">{item.value}</p>
          {index === 0 && change !== null && (
            <p
              className={`report-total__change ${change > 0 ? "report-total__change--up" : ""}`}
            >
              {formatMonthChange(change)}
            </p>
          )}
        </Card>
      ))}
    </div>
  );
}

function ReportDetails({ months, split }: ReportFigures) {
  if (months.length === 0) {
    return (
      <Card title="No donations yet">
        <p className="admin-page-description">
          The charts and table appear here after the first paid donation.
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="report-charts">
        <Card
          title="Monthly trend"
          subtitle={formatMonthRange(months)}
          actions={
            <CsvDownloadButton path="/reports/export" name="monthly-report" />
          }
        >
          <MonthlyTrendChart months={months} />
        </Card>
        <Card title="One-off vs recurring" subtitle="Amount donated by type">
          <DonationSplitChart split={split} />
        </Card>
      </div>
      <Card title="Monthly figures" subtitle="Newest month first">
        <MonthlyFiguresTable months={months} />
      </Card>
    </>
  );
}

export function ReportsPage() {
  const {
    data: figures,
    errorMessage,
    isLoading,
    retry,
  } = useApiData(ALL_TIME, loadFigures);

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Reports</h1>
          <p className="admin-page-description">
            Read-only aggregated totals, monthly trends, and one-off versus
            monthly donation splits.
          </p>
        </div>
        <StatusBadge tone="info">Read-only</StatusBadge>
      </Stack>

      {errorMessage && (
        <Stack gap="md" align="start">
          <FormErrorSummary
            title="Unable to load the figures"
            message={errorMessage}
          />
          <Button
            variant="secondary"
            size="sm"
            loading={isLoading}
            onClick={retry}
          >
            Try again
          </Button>
        </Stack>
      )}
      {!errorMessage && !figures && (
        <p className="admin-page-description" role="status">
          Loading figures...
        </p>
      )}
      {figures && (
        <>
          <ReportTotals {...figures} />
          <ReportDetails {...figures} />
          <p className="admin-readonly-note">
            Only paid donations are counted, by payment date.
          </p>
        </>
      )}
    </Stack>
  );
}
