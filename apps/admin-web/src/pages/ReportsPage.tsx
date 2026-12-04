import { Card, Stack, StatusBadge } from "@welead/ui";

/** Read-only reporting view accessible to both MANAGER and REPORTER roles (implemented in T22). */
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

      <Card
        title="Donation summary"
        subtitle="Accessible to Managers and Reporters; connects to /api/v1/reports/* in T22."
      >
        <p className="admin-readonly-note">
          This workspace shows aggregated donation figures only and never exposes individual donor
          details or editing controls.
        </p>
      </Card>
    </Stack>
  );
}
