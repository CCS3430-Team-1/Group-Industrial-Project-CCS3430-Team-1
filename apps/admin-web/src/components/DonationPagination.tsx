const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const MAX_PAGE_BUTTONS = 5;

interface DonationPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function getPageNumbers(page: number, totalPages: number): number[] {
  const end = Math.min(totalPages, Math.max(1, page - 2) + MAX_PAGE_BUTTONS - 1);
  const start = Math.max(1, end - MAX_PAGE_BUTTONS + 1);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export function DonationPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: DonationPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <footer className="admin-donation-pagination" aria-label="Donation pagination">
      <div className="admin-donation-pagination__summary">
        <span className="admin-donation-pagination__range" aria-live="polite">
          {rangeStart}–{rangeEnd} / {total}
        </span>
        <label className="admin-donation-pagination__size">
          <span>Rows</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav className="admin-donation-pagination__controls" aria-label="Pages">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="m12 4-6 6 6 6" />
          </svg>
          <span>Previous</span>
        </button>

        <div className="admin-donation-pagination__numbers">
          {getPageNumbers(page, totalPages).map((pageNumber) => (
            <button
              key={pageNumber}
              type="button"
              onClick={() => onPageChange(pageNumber)}
              aria-current={pageNumber === page ? "page" : undefined}
              aria-label={`Page ${pageNumber}`}
            >
              {pageNumber}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          <span>Next</span>
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="m8 4 6 6-6 6" />
          </svg>
        </button>
      </nav>
    </footer>
  );
}
