import { useMemo, useState } from "react";
import {
  Button,
  Card,
  Input,
  Select,
  Stack,
  StatusBadge,
  Table,
  TablePagination,
  type StatusTone,
  type TableColumn,
} from "@welead/ui";

type DonationStatus = "PAID" | "PENDING" | "FAILED";

interface AdminDonationRow {
  ref: string;
  date: string;
  donorName: string;
  amountEur: string;
  frequency: "One-off" | "Monthly";
  status: DonationStatus;
}

const SAMPLE_DONATIONS: AdminDonationRow[] = [
  {
    ref: "WL-2026-001",
    date: "2026-12-01",
    donorName: "Maria K.",
    amountEur: "€50.00",
    frequency: "Monthly",
    status: "PAID",
  },
  {
    ref: "WL-2026-002",
    date: "2026-12-02",
    donorName: "Nikos P.",
    amountEur: "€20.00",
    frequency: "One-off",
    status: "PENDING",
  },
  {
    ref: "WL-2026-003",
    date: "2026-12-03",
    donorName: "Anna D.",
    amountEur: "€100.00",
    frequency: "One-off",
    status: "FAILED",
  },
];

const STATUS_TONE: Record<DonationStatus, StatusTone> = {
  PAID: "success",
  PENDING: "warning",
  FAILED: "danger",
};

const DONATION_COLUMNS: TableColumn<AdminDonationRow>[] = [
  { key: "date", header: "Date", cell: (row) => row.date },
  { key: "ref", header: "Reference", cell: (row) => <code>{row.ref}</code> },
  { key: "donorName", header: "Donor", cell: (row) => row.donorName },
  { key: "frequency", header: "Type", cell: (row) => row.frequency },
  { key: "amountEur", header: "Amount", align: "right", cell: (row) => row.amountEur },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusBadge tone={STATUS_TONE[row.status]}>{row.status}</StatusBadge>,
  },
];

/** Manager-only donations view (ready to wire to `GET /api/v1/admin/donations` in T21). */
export function DonationsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SAMPLE_DONATIONS.filter((row) => {
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        row.donorName.toLowerCase().includes(query) ||
        row.ref.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [search, statusFilter]);

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Donations</h1>
          <p className="admin-page-description">
            Manager-only donation records, search, filters, and CSV export.
          </p>
        </div>
        <StatusBadge tone="warning">Manager only</StatusBadge>
      </Stack>

      <Card
        title="Donation list"
        subtitle="Connected to the manager workspace; full server filtering and export arrive in T21."
        actions={
          <Button variant="secondary" size="sm" disabled>
            Export CSV
          </Button>
        }
      >
        <Stack gap="md">
          <Stack direction="horizontal" gap="md" wrap>
            <Input
              id="donation-search"
              label="Search"
              type="search"
              placeholder="Search by donor or reference"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              fullWidth={false}
            />
            <Select
              id="status-filter"
              label="Status"
              placeholder="All statuses"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              options={[
                { value: "PAID", label: "Paid" },
                { value: "PENDING", label: "Pending" },
                { value: "FAILED", label: "Failed" },
              ]}
              fullWidth={false}
            />
          </Stack>

          <Table
            caption="Donation records"
            hideCaption
            columns={DONATION_COLUMNS}
            data={filteredRows}
            rowKey={(row) => row.ref}
            emptyMessage="No matching donations."
            striped
          />

          <TablePagination
            page={page}
            pageSize={25}
            total={filteredRows.length}
            onPageChange={setPage}
          />
        </Stack>
      </Card>
    </Stack>
  );
}
