import { useMemo, useState } from "react";
import {
  Button,
  Card,
  Stack,
  StatusBadge,
  Table,
  type StatusTone,
  type TableColumn,
} from "@welead/ui";
import { DonationFilters } from "../components/DonationFilters.jsx";
import { DonationPagination } from "../components/DonationPagination.jsx";
import { INITIAL_DONATIONS } from "../sample data/donations";
import type { Donation, DonationStatus } from "../types";

const INITIAL_DONATIONS_PAGE_SIZE = 8;

const STATUS_TONE: Record<DonationStatus, StatusTone> = {
  PAID: "success",
  PENDING: "warning",
  FAILED: "danger",
};

const DONATION_COLUMNS: TableColumn<Donation>[] = [
  { key: "date", header: "Date", cell: (row) => row.date },
  {
    key: "reference",
    header: "Reference",
    cell: (row) => <code>{row.reference}</code>,
  },
  {
    key: "donorName",
    header: "Donor",
    cell: (row) => (
      <div className="admin-donation-donor">
        <span>{row.donorName}</span>
        <span>{row.donorEmail}</span>
      </div>
    ),
  },
  { key: "type", header: "Type", cell: (row) => row.type },
  { key: "method", header: "Method", cell: (row) => row.method },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    cell: (row) => `€${row.amount.toFixed(2)}`,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => (
      <StatusBadge tone={STATUS_TONE[row.status]}>{row.status}</StatusBadge>
    ),
  },
];

/** Manager-only donations view (ready to wire to `GET /api/v1/admin/donations` in T21). */
export function DonationsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(INITIAL_DONATIONS_PAGE_SIZE);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return INITIAL_DONATIONS.filter((row) => {
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const matchesType = !typeFilter || row.type === typeFilter;
      const matchesQuery =
        query.length === 0 ||
        row.donorName.toLowerCase().includes(query) ||
        row.donorEmail.toLowerCase().includes(query) ||
        row.reference.toLowerCase().includes(query);
      const matchesFromDate = !fromDate || row.date >= fromDate;
      const matchesToDate = !toDate || row.date <= toDate;
      return (
        matchesStatus &&
        matchesType &&
        matchesQuery &&
        matchesFromDate &&
        matchesToDate
      );
    }).sort((left, right) =>
      sortOrder === "newest"
        ? right.date.localeCompare(left.date)
        : left.date.localeCompare(right.date),
    );
  }, [fromDate, search, sortOrder, statusFilter, toDate, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    let start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, totalPages]);
  const rangeStart = filteredRows.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, filteredRows.length);
  const visibleRows = filteredRows.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Donations</h1>
          <p className="admin-page-description">
            Search, filter, update payment status, and export donation records
            to CSV.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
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
          <DonationFilters
            search={search}
            status={statusFilter}
            type={typeFilter}
            fromDate={fromDate}
            toDate={toDate}
            sortOrder={sortOrder}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onStatusChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            onTypeChange={(value) => {
              setTypeFilter(value);
              setPage(1);
            }}
            onFromDateChange={(value) => {
              setFromDate(value);
              setPage(1);
            }}
            onToDateChange={(value) => {
              setToDate(value);
              setPage(1);
            }}
            onSortOrderChange={(value) => {
              setSortOrder(value as "newest" | "oldest");
              setPage(1);
            }}
          />

          <div className="admin-donations-list">
            <Table
              caption="Donation records"
              hideCaption
              columns={DONATION_COLUMNS}
              data={visibleRows}
              rowKey={(row, index) => `${row.id}-${index}`}
              emptyMessage="No matching donations."
              striped
              className="admin-donations-table"
            />
            <DonationPagination
              page={page}
              pageSize={pageSize}
              total={filteredRows.length}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              pageNumbers={pageNumbers}
              onPageChange={setPage}
              onPageSizeChange={(nextPageSize) => {
                setPageSize(nextPageSize);
                setPage(1);
              }}
            />
          </div>
        </Stack>
      </Card>
    </Stack>
  );
}
