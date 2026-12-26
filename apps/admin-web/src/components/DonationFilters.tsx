import { FieldError } from "@welead/ui";
import type { DonationFilterValues } from "../types";
import { SearchField } from "./SearchField";

interface DonationFiltersProps {
  filters: DonationFilterValues;
  dateError: string | null;
  onFilterChange: (changes: Partial<DonationFilterValues>) => void;
}

export function DonationFilters({
  filters,
  dateError,
  onFilterChange,
}: DonationFiltersProps) {
  const dateErrorId = dateError ? "donation-date-error" : undefined;

  return (
    <div>
      <div className="admin-donation-filters">
        <SearchField
          id="donation-search"
          value={filters.search}
          onChange={(search) => onFilterChange({ search })}
        />

        <div className="admin-donation-filter">
          <label htmlFor="donation-status">Status</label>
          <select
            id="donation-status"
            value={filters.status}
            onChange={(event) =>
              onFilterChange({
                status: event.target.value as DonationFilterValues["status"],
              })
            }
          >
            <option value="">All statuses</option>
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-type">Type</label>
          <select
            id="donation-type"
            value={filters.type}
            onChange={(event) =>
              onFilterChange({
                type: event.target.value as DonationFilterValues["type"],
              })
            }
          >
            <option value="">All types</option>
            <option value="MONTHLY">Monthly</option>
            <option value="ONE_OFF">One-off</option>
          </select>
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-from-date">From date</label>
          <input
            id="donation-from-date"
            type="date"
            value={filters.fromDate}
            aria-invalid={Boolean(dateError)}
            aria-describedby={dateErrorId}
            onChange={(event) =>
              onFilterChange({ fromDate: event.target.value })
            }
          />
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-to-date">To date</label>
          <input
            id="donation-to-date"
            type="date"
            value={filters.toDate}
            aria-invalid={Boolean(dateError)}
            aria-describedby={dateErrorId}
            onChange={(event) => onFilterChange({ toDate: event.target.value })}
          />
        </div>
      </div>

      <FieldError id={dateErrorId} message={dateError} />
    </div>
  );
}
