import { useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  FormErrorSummary,
  Stack,
  StatusBadge,
  Table,
  type StatusTone,
  type TableColumn,
} from "@welead/ui";
import {
  DonationApiError,
  fetchDonations,
  getDonationsExportPath,
} from "../api/donations";
import { useAuth } from "../auth/AuthContext";
import { CsvDownloadButton } from "../components/CsvDownloadButton";
import { DonationFilters } from "../components/DonationFilters";
import { DonationPagination } from "../components/DonationPagination";
import { formatDate, formatEuros } from "../format";
import type {
  Donation,
  DonationFilterValues,
  DonationList,
  DonationQuery,
  DonationStatus,
  DonationType,
} from "../types";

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

interface DonationResult {
  query: DonationQuery;
  donations?: DonationList;
  errorMessage?: string;
}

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

function getErrorMessage(error: unknown): string {
  const status = error instanceof DonationApiError ? error.status : undefined;
  if (status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (status === 403) {
    return "Your account doesn't have access to donations.";
  }
  return "Something went wrong. Please try again.";
}

export function DonationsPage() {
  const { refreshSession } = useAuth();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [dateError, setDateError] = useState<string | null>(null);
  const [query, setQuery] = useState(INITIAL_QUERY);
  const [result, setResult] = useState<DonationResult | null>(null);
  const filterTimer = useRef<number | undefined>(undefined);

  const isLoading = result?.query !== query;
  const donations = result?.donations;

  useEffect(() => {
    const controller = new AbortController();
    fetchDonations(query, controller.signal)
      .then((nextDonations) => {
        if (controller.signal.aborted) return;
        setResult({ query, donations: nextDonations });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DonationApiError && error.status === 401) {
          void refreshSession();
          return;
        }
        setResult({ query, errorMessage: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [query, refreshSession]);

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

  const handleRetry = () => setQuery((current) => ({ ...current }));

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
            disabled={donations?.total === 0}
          />
        }
      >
        <Stack gap="md">
          <DonationFilters
            filters={filters}
            dateError={dateError}
            onFilterChange={handleFilterChange}
          />

          {result?.errorMessage ? (
            <Stack gap="md" align="start">
              <FormErrorSummary
                title="Unable to load donations"
                message={result.errorMessage}
              />
              <Button
                variant="secondary"
                size="sm"
                loading={isLoading}
                onClick={handleRetry}
              >
                Try again
              </Button>
            </Stack>
          ) : (
            <div
              className={
                isLoading && donations
                  ? "admin-donations-list admin-donations-list--loading"
                  : "admin-donations-list"
              }
              aria-busy={isLoading}
            >
              <Table
                caption="Donation records"
                hideCaption
                columns={DONATION_COLUMNS}
                data={donations?.items ?? []}
                rowKey={(row) => row.ref}
                loading={!donations}
                loadingMessage="Loading donations..."
                emptyMessage="No matching donations."
                striped
                className="admin-donations-table"
              />
              {donations && (
                <DonationPagination
                  page={donations.page}
                  pageSize={donations.pageSize}
                  total={donations.total}
                  onPageChange={(page) =>
                    setQuery((current) => ({ ...current, page }))
                  }
                  onPageSizeChange={(pageSize) =>
                    setQuery((current) => ({ ...current, pageSize, page: 1 }))
                  }
                />
              )}
            </div>
          )}
        </Stack>
      </Card>
    </Stack>
  );
}
