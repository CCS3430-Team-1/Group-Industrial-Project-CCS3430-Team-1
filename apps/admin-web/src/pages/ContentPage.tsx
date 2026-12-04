import { Card, Stack, StatusBadge } from "@welead/ui";

/** Manager-only donation page content editor (implemented in T21). */
export function ContentPage() {
  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Page content</h1>
          <p className="admin-page-description">
            Update the public donation page&apos;s why-donate copy, impact numbers, and IBAN details.
          </p>
        </div>
        <StatusBadge tone="warning">Manager only</StatusBadge>
      </Stack>

      <Card
        title="Donation page content editor"
        subtitle="Protected by the MANAGER role guard; connects to GET/PUT /api/v1/admin/content in T21."
      >
        <p className="admin-page-description">
          Changes saved here update the public donation page immediately once wired in T21.
        </p>
      </Card>
    </Stack>
  );
}
