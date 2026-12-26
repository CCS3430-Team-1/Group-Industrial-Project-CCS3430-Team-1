export function DonationFilters({
  search,
  status,
  type,
  fromDate,
  toDate,
  sortOrder,
  onSearchChange,
  onStatusChange,
  onTypeChange,
  onFromDateChange,
  onToDateChange,
  onSortOrderChange,
}) {
  return (
    <div>
      <div className="admin-donation-filters">
        <div className="admin-donation-filter">
          <label htmlFor="donation-search">Search</label>
          <div className="admin-donation-filter__search">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              id="donation-search"
              type="search"
              placeholder="Donor, email, or reference"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-status">Status</label>
          <select
            id="donation-status"
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-type">Type</label>
          <select
            id="donation-type"
            value={type}
            onChange={(event) => onTypeChange(event.target.value)}
          >
            <option value="">All types</option>
            <option value="Monthly">Monthly</option>
            <option value="One-off">One-off</option>
          </select>
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-from-date">From date</label>
          <input
            id="donation-from-date"
            type="date"
            value={fromDate}
            onChange={(event) => onFromDateChange(event.target.value)}
          />
        </div>

        <div className="admin-donation-filter">
          <label htmlFor="donation-to-date">To date</label>
          <input
            id="donation-to-date"
            type="date"
            value={toDate}
            onChange={(event) => onToDateChange(event.target.value)}
          />
        </div>
      </div>

      <div className="admin-donation-sort">
        <label htmlFor="donation-sort">Sort by</label>
        <select
          id="donation-sort"
          value={sortOrder}
          onChange={(event) => onSortOrderChange(event.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  );
}
