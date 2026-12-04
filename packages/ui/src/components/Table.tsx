import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../utils/cn";
import { Button } from "./Button";

export type TableAlign = "left" | "center" | "right";

export interface TableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  align?: TableAlign;
  width?: string;
  headerClassName?: string;
  cellClassName?: string;
}

export interface TableProps<T> {
  columns: ReadonlyArray<TableColumn<T>>;
  data: ReadonlyArray<T>;
  rowKey: (row: T, index: number) => string | number;
  caption?: string;
  hideCaption?: boolean;
  loading?: boolean;
  loadingMessage?: ReactNode;
  emptyMessage?: ReactNode;
  striped?: boolean;
  compact?: boolean;
  onRowClick?: (row: T) => void;
  className?: string;
}

export function Table<T>({
  columns,
  data,
  rowKey,
  caption,
  hideCaption = false,
  loading = false,
  loadingMessage = "Loading...",
  emptyMessage = "No records found.",
  striped = false,
  compact = false,
  onRowClick,
  className,
}: TableProps<T>) {
  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (!onRowClick) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div className={cn("wl-table-wrap", className)}>
      <table
        className={cn(
          "wl-table",
          striped && "wl-table--striped",
          compact && "wl-table--compact",
        )}
      >
        {caption && (
          <caption className={hideCaption ? "wl-sr-only" : "wl-table__caption"}>
            {caption}
          </caption>
        )}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={column.width ? { width: column.width } : undefined}
                className={cn(
                  `wl-table__cell--${column.align ?? "left"}`,
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td className="wl-table__state-cell" colSpan={columns.length}>
                {loadingMessage}
              </td>
            </tr>
          ) : data.length === 0 ? (
            <tr>
              <td className="wl-table__state-cell" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, index) => (
              <tr
                key={rowKey(row, index)}
                className={cn(onRowClick && "wl-table__row--clickable")}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (event) => handleRowKeyDown(event, row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      `wl-table__cell--${column.align ?? "left"}`,
                      column.cellClassName,
                    )}
                  >
                    {column.cell(row, index)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  previousLabel?: string;
  nextLabel?: string;
  summary?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  previousLabel = "Previous",
  nextLabel = "Next",
  summary,
  ariaLabel = "Pagination",
  className,
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(total, currentPage * pageSize);

  return (
    <nav className={cn("wl-pagination", className)} aria-label={ariaLabel}>
      <span>{summary ?? `${start}–${end} / ${total}`}</span>
      <div className="wl-pagination__controls">
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          {previousLabel}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          {nextLabel}
        </Button>
      </div>
    </nav>
  );
}
