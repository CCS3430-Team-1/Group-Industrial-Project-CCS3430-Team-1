import { Card, Stack, StatusBadge } from "@welead/ui";

/** Manager-only newsletter opt-ins view (implemented in T21). */
export function OptInsPage() {
  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Newsletter opt-ins</h1>
          <p className="admin-page-description">
            Manage donor newsletter consent records and export subscriber lists.
          </p>
        </div>
        <StatusBadge tone="warning">Manager only</StatusBadge>
      </Stack>

      <Card
        title="Opt-in directory"
        subtitle="Protected by the MANAGER role guard; connects to GET /api/v1/admin/opt-ins in T21."
      >
        <p className="admin-page-description">
          Only staff with the Manager role can view personal donor e-mails or export newsletter
          opt-in lists.
        </p>
      </Card>
    </Stack>
  );
}
