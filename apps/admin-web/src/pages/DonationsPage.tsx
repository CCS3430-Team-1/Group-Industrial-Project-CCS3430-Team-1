import { useEffect, useRef, useState } from "react";
import {
  Card,
  Stack,
  StatusBadge,
  type StatusTone,
  type TableColumn,
} from "@welead/ui";
import { fetchDonations, getDonationsExportPath } from "../api/donations";
import { CsvDownloadButton } from "../components/CsvDownloadButton";
import { DonationFilters } from "../components/DonationFilters";
import { ListTable } from "../components/ListTable";
import { formatDate, formatEuros } from "../format";
import type {
  Donation,
  DonationFilterValues,
  DonationQuery,
  DonationStatus,
  DonationType,
} from "../types";
import { useApiData } from "../useApiData";

const FILTER_DELAY_MS = 300;

const VALID_YEAR = /^2\d{3}-/;

const EMPTY_FILTERS: DonationFilterValues = {
  search: "",
  status: "",
  type: "",
  fromDate: "",
  toDate: "",
};

const INITIAL_QUERY: DonationQuery = {
  ...EMPTY_FILTERS,
  page: 1,
  pageSize: 25,
};

const STATUS_TONE: Record<DonationStatus, StatusTone> = {
  PAID: "success",
  PENDING: "warning",
  FAILED: "danger",
  CANCELLED: "neutral",
};

const TYPE_LABEL: Record<DonationType, string> = {
  ONE_OFF: "One-off",
  MONTHLY: "Monthly",
};

const DONATION_COLUMNS: TableColumn<Donation>[] = [
  {
    key: "createdAt",
    header: "Date",
    cell: (row) => formatDate(row.createdAt),
  },
  {
    key: "ref",
    header: "Reference",
    cell: (row) => <code>{row.ref}</code>,
  },
  {
    key: "fullName",
    header: "Donor",
    cell: (row) => (
      <div className="admin-donation-donor">
        <span>{row.fullName}</span>
        <span>{row.email}</span>
      </div>
    ),
  },
  { key: "type", header: "Type", cell: (row) => TYPE_LABEL[row.type] },
  {
    key: "amountCents",
    header: "Amount",
    align: "right",
    cell: (row) => formatEuros(row.amountCents),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => (
      <StatusBadge tone={STATUS_TONE[row.status]}>{row.status}</StatusBadge>
    ),
  },
];

function getDateError({
  fromDate,
  toDate,
}: DonationFilterValues): string | null {
  if ([fromDate, toDate].some((date) => date && !VALID_YEAR.test(date))) {
    return "Enter a year like 2026.";
  }
  if (fromDate && toDate && fromDate > toDate) {
    return "The to date can't be before the from date.";
  }
  return null;
}

export function DonationsPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [dateError, setDateError] = useState<string | null>(null);
  const [query, setQuery] = useState(INITIAL_QUERY);
  const filterTimer = useRef<number | undefined>(undefined);
  const donations = useApiData(query, fetchDonations);

  useEffect(() => () => window.clearTimeout(filterTimer.current), []);

  const applyFilters = (nextFilters: DonationFilterValues) => {
    const nextDateError = getDateError(nextFilters);
    setDateError(nextDateError);
    if (nextDateError) return;
    setQuery((current) => ({
      ...current,
      ...nextFilters,
      search: nextFilters.search.trim(),
      page: 1,
    }));
  };

  const handleFilterChange = (changes: Partial<DonationFilterValues>) => {
    const nextFilters = { ...filters, ...changes };
    setFilters(nextFilters);
    window.clearTimeout(filterTimer.current);
    filterTimer.current = window.setTimeout(
      () => applyFilters(nextFilters),
      FILTER_DELAY_MS,
    );
  };

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Donations</h1>
          <p className="admin-page-description">
            Search, filter and export donation records.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
      </Stack>

      <Card
        title="Donation list"
        subtitle="Newest donations first."
        actions={
          <CsvDownloadButton
            path={getDonationsExportPath(query)}
            name="donations"
            disabled={donations.data?.total === 0}
          />
        }
      >
        <Stack gap="md">
          <DonationFilters
            filters={filters}
            dateError={dateError}
            onFilterChange={handleFilterChange}
          />

          <ListTable
            name="donations"
            caption="Donation records"
            columns={DONATION_COLUMNS}
            state={donations}
            rowKey={(row) => row.ref}
            onPageChange={(page) =>
              setQuery((current) => ({ ...current, page }))
            }
            onPageSizeChange={(pageSize) =>
              setQuery((current) => ({ ...current, pageSize, page: 1 }))
            }
          />
        </Stack>
      </Card>
    </Stack>
  );
}
