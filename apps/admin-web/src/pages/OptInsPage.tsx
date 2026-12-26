import { Button, Card, Stack, type TableColumn } from "@welead/ui";
import {
  fetchOptIns,
  OPT_INS_EXPORT_PATH,
  removeOptIn,
} from "../api/optIns";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CsvDownloadButton } from "../components/CsvDownloadButton";
import { ListTable } from "../components/ListTable";
import { RowActionMessage } from "../components/RowActionMessage";
import { SearchField } from "../components/SearchField";
import { formatDate } from "../format";
import type { OptIn } from "../types";
import { useApiData } from "../useApiData";
import { usePagedSearch } from "../usePagedSearch";
import { useRowAction } from "../useRowAction";

const OPT_IN_COLUMNS: TableColumn<OptIn>[] = [
  { key: "fullName", header: "Name", cell: (row) => row.fullName },
  { key: "email", header: "Email", cell: (row) => row.email },
  {
    key: "optInAt",
    header: "Opted in",
    cell: (row) => formatDate(row.optInAt),
  },
];

export function OptInsPage() {
  const list = usePagedSearch();
  const optIns = useApiData(list.query, fetchOptIns);
  const removal = useRowAction<OptIn>({
    list: optIns,
    run: (optIn) => removeOptIn(optIn.email),
    onPageChange: list.handlePageChange,
  });

  const columns: TableColumn<OptIn>[] = [
    ...OPT_IN_COLUMNS,
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Remove ${row.fullName}`}
          loading={removal.busyRow?.email === row.email}
          disabled={removal.busyRow !== null}
          onClick={() => removal.select(row)}
        >
          Remove
        </Button>
      ),
    },
  ];

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Newsletter opt-ins</h1>
          <p className="admin-page-description">
            Donors who asked for news and have paid at least once.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
      </Stack>

      <Card
        title="Opt-in list"
        subtitle="Newest first. The CSV file always has the full list."
        actions={<CsvDownloadButton path={OPT_INS_EXPORT_PATH} name="opt-ins" />}
      >
        <Stack gap="md">
          <div className="admin-donation-filters">
            <SearchField
              id="opt-in-search"
              value={list.search}
              onChange={list.handleSearchChange}
            />
          </div>

          <RowActionMessage
            errorTitle="Unable to remove this person"
            errorMessage={removal.errorMessage}
          >
            {removal.doneRow && `${removal.doneRow.fullName} is off the list.`}
          </RowActionMessage>

          <ListTable
            name="opt-ins"
            caption="Newsletter opt-ins"
            columns={columns}
            state={optIns}
            rowKey={(row) => `${row.email}-${row.optInAt}`}
            className="admin-opt-ins-table"
            onPageChange={list.handlePageChange}
            onPageSizeChange={list.handlePageSizeChange}
          />
        </Stack>
      </Card>

      {removal.selected && (
        <ConfirmDialog
          title={`Remove ${removal.selected.fullName}?`}
          confirmLabel="Remove"
          cancelLabel="Cancel"
          onConfirm={() => void removal.confirm()}
          onCancel={removal.cancel}
        >
          <p>
            {removal.selected.email} will leave this list and the CSV export.
            They come back only if they ask for news again when they donate.
          </p>
          <p>
            If they are already in the newsletter service, unsubscribe them
            there too.
          </p>
        </ConfirmDialog>
      )}
    </Stack>
  );
}
