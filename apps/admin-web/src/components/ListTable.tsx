import {
  Button,
  FormErrorSummary,
  Stack,
  Table,
  type TableColumn,
} from "@welead/ui";
import type { ApiDataState } from "../useApiData";
import { DonationPagination } from "./DonationPagination";

interface PagedList<Row> {
  items: Row[];
  page: number;
  pageSize: number;
  total: number;
}

interface ListTableProps<Row> {
  name: string;
  caption: string;
  columns: TableColumn<Row>[];
  state: ApiDataState<PagedList<Row>>;
  rowKey: (row: Row) => string;
  className?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function ListTable<Row>({
  name,
  caption,
  columns,
  state,
  rowKey,
  className = "",
  onPageChange,
  onPageSizeChange,
}: ListTableProps<Row>) {
  const { data: list, errorMessage, isLoading, retry } = state;
  const isRefreshing = isLoading && Boolean(list);

  if (errorMessage) {
    return (
      <Stack gap="md" align="start">
        <FormErrorSummary
          title={`Unable to load ${name}`}
          message={errorMessage}
        />
        <Button
          variant="secondary"
          size="sm"
          loading={isLoading}
          onClick={retry}
        >
          Try again
        </Button>
      </Stack>
    );
  }

  return (
    <div
      className={`admin-donations-list ${isRefreshing ? "admin-donations-list--loading" : ""}`}
      aria-busy={isLoading}
    >
      <Table
        caption={caption}
        hideCaption
        columns={columns}
        data={list?.items ?? []}
        rowKey={rowKey}
        loading={!list}
        loadingMessage={`Loading ${name}...`}
        emptyMessage={`No matching ${name}.`}
        striped
        className={`admin-donations-table ${className}`}
      />
      {list && (
        <DonationPagination
          label={`Pages of ${name}`}
          page={list.page}
          pageSize={list.pageSize}
          total={list.total}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  );
}
